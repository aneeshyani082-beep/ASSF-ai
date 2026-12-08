import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BuiltVideoProject,
  VideoAspectRatio,
  VideoColorGrade,
  VideoHudMode,
  VideoMood,
} from '../types/edge';
import {
  detectColorGradeFromMood,
  getSceneAtTime,
  preloadVideoProjectAssets,
  renderProjectToWebmBlob,
  renderVideoSceneFrame,
  startLiveMoodSoundtrack,
} from '../services/videoStudioEngine';
import {
  canvasToBlob,
  saveMediaToGalleryOrFile,
  triggerBlobDownload,
} from '../services/mediaDownload';
import { sound } from '../services/soundEffects';
import {
  Camera,
  Captions,
  Download,
  Film,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Smartphone,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

interface FullscreenVideoModalProps {
  project: BuiltVideoProject;
  isOpen: boolean;
  onClose: () => void;
  initialTimeSec?: number;
  initialAutoPlay?: boolean;
  aspectRatio?: VideoAspectRatio;
  colorGrade?: VideoColorGrade;
  hudMode?: VideoHudMode;
  showSubtitles?: boolean;
  resolution?: '720p' | '1080p';
  exportedWebmUrl?: string | null;
  onWebmRendered?: (url: string) => void;
}

function fmtTime(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const secs = Math.floor(s % 60);
  const tenths = Math.floor((s % 1) * 10);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${tenths}`;
}

export const FullscreenVideoModal: React.FC<FullscreenVideoModalProps> = ({
  project,
  isOpen,
  onClose,
  initialTimeSec = 0,
  initialAutoPlay = true,
  aspectRatio,
  colorGrade,
  hudMode,
  showSubtitles: initialSubtitles = true,
  resolution = '1080p',
  exportedWebmUrl: externalWebmUrl = null,
  onWebmRendered,
}) => {
  const aspect: VideoAspectRatio = aspectRatio || project.aspectRatio || '16:9';
  const mood: VideoMood = project.mood || 'cinematic';
  const grade: VideoColorGrade =
    colorGrade || project.colorGrade || detectColorGradeFromMood(mood);
  const effectiveHud: VideoHudMode = hudMode || project.hudMode || 'cinema';

  const [isPlaying, setIsPlaying] = useState<boolean>(initialAutoPlay);
  const [playheadSec, setPlayheadSec] = useState<number>(initialTimeSec);
  const [activeSceneIdx, setActiveSceneIdx] = useState<number>(0);
  const [audioOn, setAudioOn] = useState<boolean>(true);
  const [subtitlesOn, setSubtitlesOn] = useState<boolean>(initialSubtitles);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState<boolean>(false);
  const [isRenderingDownload, setIsRenderingDownload] = useState<boolean>(false);
  const [renderPct, setRenderPct] = useState<number>(0);
  const [localWebmUrl, setLocalWebmUrl] = useState<string | null>(externalWebmUrl);
  const [viewMode, setViewMode] = useState<'canvas' | 'webm'>('canvas');
  const [notice, setNotice] = useState<string | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playheadRef = useRef<number>(initialTimeSec);
  const lastSpokenSceneRef = useRef<number>(-1);
  const stopAudioRef = useRef<(() => void) | null>(null);
  const customMusicElRef = useRef<HTMLAudioElement | null>(null);
  const recordedVoiceElRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setLocalWebmUrl(externalWebmUrl || null);
  }, [externalWebmUrl]);

  const effectiveProject = useMemo<BuiltVideoProject>(
    () => ({
      ...project,
      aspectRatio: aspect,
      mood,
      colorGrade: grade,
      hudMode: effectiveHud,
    }),
    [project, aspect, mood, grade, effectiveHud]
  );

  const sceneOffsets = useMemo(() => {
    let cursor = 0;
    return effectiveProject.scenes.map((sc) => {
      const dur = Math.max(2, sc.durationSec || 4);
      const start = cursor;
      cursor += dur;
      return { start, end: cursor, duration: dur };
    });
  }, [effectiveProject.scenes]);

  const totalSec = useMemo(
    () => sceneOffsets.reduce((sum, item) => sum + item.duration, 0) || 4,
    [sceneOffsets]
  );

  const slugTitle =
    effectiveProject.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'assf-video';

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    setTimeout(() => {
      setNotice((curr) => (curr === msg ? null : curr));
    }, 3000);
  }, []);

  const stopAllAudio = useCallback(() => {
    stopAudioRef.current?.();
    stopAudioRef.current = null;
    if (customMusicElRef.current) {
      customMusicElRef.current.pause();
      customMusicElRef.current = null;
    }
    if (recordedVoiceElRef.current) {
      recordedVoiceElRef.current.pause();
      recordedVoiceElRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  // Reset state whenever opened cleanly
  useEffect(() => {
    if (!isOpen) {
      stopAllAudio();
      return;
    }
    const clampedStart = Math.max(0, Math.min(totalSec - 0.05, initialTimeSec));
    playheadRef.current = clampedStart;
    setPlayheadSec(clampedStart);
    lastSpokenSceneRef.current = -1;
    setViewMode('canvas');
    setIsPlaying(initialAutoPlay);
    preloadVideoProjectAssets(effectiveProject);
    return () => {
      stopAllAudio();
    };
  }, [isOpen, initialTimeSec, initialAutoPlay, totalSec, effectiveProject, stopAllAudio]);

  // Monitor browser native fullscreen changes
  useEffect(() => {
    if (!isOpen) return;
    const onFsChange = () => {
      setIsNativeFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, [isOpen]);

  const drawAt = useCallback(
    (timeSec: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const w = aspect === '16:9' ? 1280 : aspect === '1:1' ? 960 : 720;
      const h = aspect === '16:9' ? 720 : aspect === '1:1' ? 960 : 1280;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const idx = renderVideoSceneFrame(
        ctx,
        w,
        h,
        effectiveProject,
        timeSec,
        aspect,
        subtitlesOn,
        effectiveHud,
        grade
      );
      setActiveSceneIdx(idx);

      if (isPlaying && audioOn && lastSpokenSceneRef.current !== idx) {
        lastSpokenSceneRef.current = idx;
        const sc = effectiveProject.scenes[idx];
        if (recordedVoiceElRef.current) {
          recordedVoiceElRef.current.pause();
          recordedVoiceElRef.current = null;
        }
        if (sc?.recordedAudioUrl) {
          const voice = new Audio(sc.recordedAudioUrl);
          recordedVoiceElRef.current = voice;
          voice.play().catch(() => {});
        } else if (sc?.voiceover && typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(sc.voiceover);
          u.rate = 1.05;
          window.speechSynthesis.speak(u);
        }
      }
    },
    [aspect, effectiveProject, subtitlesOn, effectiveHud, grade, isPlaying, audioOn]
  );

  // Paint current frame while paused
  useEffect(() => {
    if (isOpen && !isPlaying && viewMode === 'canvas') {
      drawAt(playheadRef.current);
    }
  }, [isOpen, isPlaying, viewMode, drawAt]);

  // Real-time cinema RAF loop
  useEffect(() => {
    if (!isOpen || !isPlaying || viewMode !== 'canvas') {
      stopAllAudio();
      return;
    }

    if (audioOn) {
      const remaining = Math.max(3, totalSec - playheadRef.current);
      if (effectiveProject.customMusicUrl) {
        const bg = new Audio(effectiveProject.customMusicUrl);
        bg.volume = effectiveProject.musicVolume ?? 0.7;
        bg.loop = true;
        customMusicElRef.current = bg;
        bg.play().catch(() => {});
      } else {
        stopAudioRef.current = startLiveMoodSoundtrack(
          mood,
          remaining,
          effectiveProject.musicVolume ?? 0.7
        );
      }
    }

    let rafId = 0;
    let prev = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - prev) / 1000);
      prev = now;
      playheadRef.current += dt;
      if (playheadRef.current >= totalSec) {
        playheadRef.current = 0;
        lastSpokenSceneRef.current = -1;
        setPlayheadSec(0);
        setIsPlaying(false);
        stopAllAudio();
        drawAt(0);
        return;
      }
      setPlayheadSec(playheadRef.current);
      drawAt(playheadRef.current);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      stopAllAudio();
    };
  }, [isOpen, isPlaying, viewMode, audioOn, totalSec, mood, effectiveProject, drawAt, stopAllAudio]);

  const seekTo = useCallback(
    (targetSec: number) => {
      const clamped = Math.max(0, Math.min(totalSec - 0.05, targetSec));
      playheadRef.current = clamped;
      setPlayheadSec(clamped);
      lastSpokenSceneRef.current = -1;
      const { sceneIdx } = getSceneAtTime(effectiveProject.scenes, clamped);
      setActiveSceneIdx(sceneIdx);
      if (viewMode === 'canvas') {
        drawAt(clamped);
      }
    },
    [totalSec, effectiveProject.scenes, viewMode, drawAt]
  );

  // Keyboard navigation in fullscreen
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        if (viewMode === 'webm') setViewMode('canvas');
        setIsPlaying((p) => !p);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        seekTo(playheadRef.current - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        seekTo(playheadRef.current + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, seekTo, viewMode]);

  const handleToggleBrowserFullscreen = async () => {
    try {
      if (!document.fullscreenElement && rootRef.current?.requestFullscreen) {
        await rootRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // iFrame policy may restrict browser native fullscreen; modal already occupies 100% viewport cleanly
    }
  };

  const ensureRenderedWebmUrl = async (): Promise<string | null> => {
    if (localWebmUrl) return localWebmUrl;
    if (isRenderingDownload) return null;
    setIsPlaying(false);
    setIsRenderingDownload(true);
    setRenderPct(0);
    sound.playFlashTick();
    try {
      const url = await renderProjectToWebmBlob(effectiveProject, aspect, setRenderPct, {
        resolution,
        fps: effectiveProject.fps || 30,
        showSubtitles: subtitlesOn,
        hudMode: effectiveHud,
        colorGrade: grade,
        musicVolume: effectiveProject.musicVolume ?? 0.7,
      });
      if (url) {
        setLocalWebmUrl(url);
        onWebmRendered?.(url);
        return url;
      }
      return null;
    } finally {
      setIsRenderingDownload(false);
    }
  };

  const handleOneClickDownloadVideo = async () => {
    const url = await ensureRenderedWebmUrl();
    if (!url) return;
    const res = await fetch(url);
    const blob = await res.blob();
    triggerBlobDownload(blob, `${slugTitle}.webm`);
    sound.playOtaSuccess();
    showNotice(`Downloaded ${slugTitle}.webm`);
  };

  const handleSaveToGallery = async () => {
    const url = await ensureRenderedWebmUrl();
    if (!url) return;
    const res = await fetch(url);
    const blob = await res.blob();
    const mode = await saveMediaToGalleryOrFile(blob, `${slugTitle}.webm`, effectiveProject.title, true);
    sound.playOtaSuccess();
    showNotice(mode === 'shared-gallery' ? 'Sent video to Gallery / Photos' : `Saved ${slugTitle}.webm`);
  };

  const handleSnapshotPng = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawAt(playheadRef.current);
    const blob = await canvasToBlob(canvas, 'image/png', 0.96);
    triggerBlobDownload(blob, `${slugTitle}-frame.png`);
    sound.playOtaSuccess();
    showNotice(`Saved frame snapshot (${slugTitle}-frame.png)`);
  };

  if (!isOpen || typeof document === 'undefined') return null;

  const currentScene = effectiveProject.scenes[activeSceneIdx] || effectiveProject.scenes[0];

  return createPortal(
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={`${effectiveProject.title} Fullscreen Cinema Player`}
      className="fixed inset-0 z-[9999] bg-slate-950/98 backdrop-blur-md flex flex-col text-slate-100 select-none"
    >
      {/* Top Cinema Control Bar */}
      <div className="px-4 sm:px-6 py-3 bg-slate-950/90 border-b border-slate-800/90 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-cyan-400 shrink-0">
            <Film className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-semibold text-white truncate">
              {effectiveProject.title}
            </h2>
            <p className="text-[11px] font-mono tabular-nums text-slate-400 truncate">
              Scene 0{activeSceneIdx + 1}/{effectiveProject.scenes.length} · {currentScene?.headline} · {aspect} ·{' '}
              {effectiveProject.fps || 30} FPS
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {localWebmUrl && (
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setViewMode((m) => (m === 'canvas' ? 'webm' : 'canvas'));
              }}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 hover:border-cyan-400 text-xs text-cyan-300"
            >
              {viewMode === 'webm' ? 'Live Canvas' : 'Play Master .WebM'}
            </button>
          )}

          <button
            type="button"
            onClick={() => setAudioOn((a) => !a)}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-xs flex items-center gap-1.5 text-slate-200"
          >
            {audioOn ? (
              <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-slate-400" />
            )}
            <span className="hidden sm:inline">Audio</span>
          </button>

          <button
            type="button"
            onClick={() => setSubtitlesOn((s) => !s)}
            className={`px-2.5 py-1.5 rounded-lg border text-xs flex items-center gap-1.5 ${
              subtitlesOn
                ? 'bg-cyan-950/60 border-cyan-500/50 text-cyan-300'
                : 'bg-slate-900 border-slate-800 text-slate-400'
            }`}
          >
            <Captions className="w-3.5 h-3.5" />
            <span>CC</span>
          </button>

          <button
            type="button"
            onClick={handleSnapshotPng}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:border-cyan-400/60 text-xs text-slate-200 flex items-center gap-1.5"
            title="Save current frame as PNG"
          >
            <Camera className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden sm:inline">Frame .PNG</span>
          </button>

          <button
            type="button"
            onClick={handleSaveToGallery}
            disabled={isRenderingDownload}
            className="px-3 py-1.5 rounded-lg bg-slate-900 border border-emerald-500/50 hover:bg-emerald-950/50 disabled:opacity-50 text-emerald-300 text-xs font-medium flex items-center gap-1.5"
            title="Save video to Gallery / Photos / Files"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Save to Gallery</span>
          </button>

          <button
            type="button"
            onClick={handleOneClickDownloadVideo}
            disabled={isRenderingDownload}
            className="px-3.5 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 text-slate-950 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>
              {isRenderingDownload
                ? `Preparing ${renderPct}%`
                : localWebmUrl
                ? 'Download Video'
                : 'Download Video (.WebM)'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleToggleBrowserFullscreen}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white"
            title={isNativeFullscreen ? 'Exit Browser Fullscreen' : 'Expand to Display Fullscreen'}
            aria-label="Toggle Display Fullscreen"
          >
            {isNativeFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium flex items-center gap-1"
            title="Close Full Screen (Esc)"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">Close</span>
          </button>
        </div>
      </div>

      {/* Notice / Render Progress Strip */}
      {(notice || isRenderingDownload) && (
        <div className="px-6 py-1.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs font-mono">
          <span className="text-emerald-300">
            {isRenderingDownload
              ? `Rendering ${resolution} ${effectiveProject.fps || 30}fps master video (${renderPct}%)...`
              : notice}
          </span>
          {isRenderingDownload && (
            <div className="w-40 h-1.5 rounded bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-emerald-400 transition-all duration-150"
                style={{ width: `${renderPct}%` }}
              />
            </div>
          )}
        </div>
      )}

      {/* Full Home Screen Video Viewport Stage */}
      <div className="flex-1 min-h-0 flex items-center justify-center p-3 sm:p-6 bg-black relative">
        {viewMode === 'webm' && localWebmUrl ? (
          <video
            src={localWebmUrl}
            controls
            autoPlay
            className="max-h-full max-w-full rounded-xl border border-emerald-500/40 shadow-2xl"
          />
        ) : (
          <div
            onClick={() => setIsPlaying((p) => !p)}
            className="relative flex items-center justify-center max-h-full max-w-full cursor-pointer group"
            title={isPlaying ? 'Click video to Pause' : 'Click video to Play'}
          >
            <canvas
              ref={canvasRef}
              className="max-h-[calc(100vh-195px)] max-w-full w-auto h-auto rounded-xl border border-slate-800 shadow-2xl"
            />
            {!isPlaying && !isRenderingDownload && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-16 h-16 rounded-full bg-slate-950/75 border border-cyan-400/60 flex items-center justify-center text-cyan-300 shadow-xl group-hover:scale-105 transition-transform">
                  <Play className="w-7 h-7 fill-cyan-300 ml-0.5" />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Theater Scrubber & Chapter Controls */}
      <div className="px-4 sm:px-6 py-3 bg-slate-950/95 border-t border-slate-800 space-y-2.5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (viewMode === 'webm') setViewMode('canvas');
              setIsPlaying((p) => !p);
            }}
            className="px-3.5 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-xs flex items-center gap-1.5 shrink-0"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setViewMode('canvas');
              seekTo(0);
              setIsPlaying(true);
            }}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white"
            title="Restart from Beginning"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              const prevIdx = Math.max(0, activeSceneIdx - 1);
              seekTo(sceneOffsets[prevIdx]?.start || 0);
            }}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white"
            title="Previous Scene"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>

          <input
            type="range"
            min={0}
            max={totalSec}
            step={0.05}
            value={playheadSec}
            onChange={(e) => {
              setViewMode('canvas');
              seekTo(Number(e.target.value));
            }}
            aria-label="Seek video timeline"
            className="flex-1 accent-cyan-400 cursor-pointer"
          />

          <button
            type="button"
            onClick={() => {
              const nextIdx = Math.min(effectiveProject.scenes.length - 1, activeSceneIdx + 1);
              seekTo(sceneOffsets[nextIdx]?.start || 0);
            }}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white"
            title="Next Scene"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>

          <span className="font-mono tabular-nums text-xs text-slate-300 shrink-0">
            {fmtTime(playheadSec)} / {fmtTime(totalSec)}
          </span>
        </div>

        {/* Scene Chapter Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {effectiveProject.scenes.map((sc, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                setViewMode('canvas');
                seekTo(sceneOffsets[i]?.start || 0);
              }}
              className={`px-2.5 py-1 rounded text-[11px] font-mono border transition-colors ${
                activeSceneIdx === i
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 font-semibold'
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              0{i + 1}. {sc.headline.slice(0, 26)}
            </button>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
};
