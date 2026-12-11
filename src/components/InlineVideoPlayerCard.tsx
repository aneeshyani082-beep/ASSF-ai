import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { BuiltVideoProject, VideoAspectRatio, VideoColorGrade, VideoHudMode, VideoMood } from '../types/edge';
import {
  buildExtendedOfflineScenes,
  detectColorGradeFromMood,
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
  Film,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Download,
  SlidersHorizontal,
  Captions,
  PlusCircle,
  Music,
  RefreshCw,
  Camera,
  Smartphone,
  Maximize2,
  Ticket,
  X,
} from 'lucide-react';
import { FullscreenVideoModal } from './FullscreenVideoModal';
import {
  COIN_PASS_RENEW_COST,
  JUNIOR_PASS_GRANT_AMOUNT,
  MAX_EDIT_PASS_LIMIT,
} from '../utils/pillowfortGame';

interface InlineVideoPlayerCardProps {
  project: BuiltVideoProject;
  onOpenInVideoStudio?: (project: BuiltVideoProject) => void;
  videoEditPasses?: number;
  userCoins?: number;
  onConsumeEditPass?: (kind: 'image' | 'video', actionLabel?: string) => boolean;
  onRenewPassWithCoins?: (kind: 'image' | 'video' | 'both') => boolean;
  onOpenJuniorForPass?: () => void;
}

const MOOD_OPTIONS: Array<{ value: VideoMood; label: string }> = [
  { value: 'cinematic', label: 'Cinematic' },
  { value: 'cyber', label: 'Cyber' },
  { value: 'upbeat', label: 'Upbeat' },
  { value: 'ambient', label: 'Ambient' },
  { value: 'inspiring', label: 'Inspiring' },
];

const GRADE_OPTIONS: Array<{ value: VideoColorGrade; label: string }> = [
  { value: 'kodak-film', label: 'Kodak Film' },
  { value: 'natural', label: 'Natural' },
  { value: 'teal-orange', label: 'Teal & Orange' },
  { value: 'noir-contrast', label: 'Noir Cinema' },
];

export const InlineVideoPlayerCard: React.FC<InlineVideoPlayerCardProps> = ({
  project,
  onOpenInVideoStudio,
  videoEditPasses,
  userCoins = 0,
  onConsumeEditPass,
  onRenewPassWithCoins,
  onOpenJuniorForPass,
}) => {
  const [currentProject, setCurrentProject] = useState<BuiltVideoProject>(project);
  const [aspect, setAspect] = useState<VideoAspectRatio>(project.aspectRatio || '16:9');
  const [mood, setMood] = useState<VideoMood>(project.mood || 'cinematic');
  const [colorGrade, setColorGrade] = useState<VideoColorGrade>(
    project.colorGrade || detectColorGradeFromMood(project.mood || 'cinematic')
  );
  const [hudMode, setHudMode] = useState<VideoHudMode>(project.hudMode || 'cinema');
  const [resolution, setResolution] = useState<'720p' | '1080p'>('720p');
  const [showSubtitles, setShowSubtitles] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [voiceOverOn, setVoiceOverOn] = useState(true);
  const [activeSceneIdx, setActiveSceneIdx] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [isExtending, setIsExtending] = useState(false);
  const [exportPct, setExportPct] = useState(0);
  const [webmUrl, setWebmUrl] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [isFullscreenOpen, setIsFullscreenOpen] = useState(false);
  const [passEmptyAlert, setPassEmptyAlert] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const elapsedRef = useRef(0);
  const lastSpokenSceneRef = useRef(-1);
  const stopAudioRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    setCurrentProject(project);
    setAspect(project.aspectRatio || '16:9');
    setMood(project.mood || 'cinematic');
    setColorGrade(project.colorGrade || detectColorGradeFromMood(project.mood || 'cinematic'));
    setHudMode(project.hudMode || 'cinema');
    setWebmUrl(null);
    elapsedRef.current = 0;
    preloadVideoProjectAssets(project).then(() => {
      // Trigger clean repaint after SVG/photo assets rasterize
      setActiveSceneIdx((x) => x);
    });
  }, [project]);

  const effectiveProject = useMemo(
    () => ({ ...currentProject, aspectRatio: aspect, mood, colorGrade, hudMode }),
    [currentProject, aspect, mood, colorGrade, hudMode]
  );

  const totalSec = useMemo(
    () => effectiveProject.scenes.reduce((s, sc) => s + Math.max(2, sc.durationSec || 4), 0),
    [effectiveProject.scenes]
  );

  const stopPlaybackAudio = useCallback(() => {
    stopAudioRef.current?.();
    stopAudioRef.current = null;
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // Ignore TTS cancel block
    }
  }, []);

  useEffect(() => {
    return () => {
      stopPlaybackAudio();
    };
  }, [stopPlaybackAudio]);

  const drawAt = useCallback(
    (elapsedSec: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const w = aspect === '16:9' ? 960 : aspect === '1:1' ? 720 : 540;
      const h = aspect === '16:9' ? 540 : aspect === '1:1' ? 720 : 960;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const sceneIdx = renderVideoSceneFrame(
        ctx,
        w,
        h,
        effectiveProject,
        elapsedSec,
        aspect,
        showSubtitles,
        hudMode,
        colorGrade
      );
      if (sceneIdx !== activeSceneIdx) {
        setActiveSceneIdx(sceneIdx);
      }

      if (isPlaying && voiceOverOn && lastSpokenSceneRef.current !== sceneIdx) {
        lastSpokenSceneRef.current = sceneIdx;
        const sc = effectiveProject.scenes[sceneIdx];
        if (sc?.voiceover && typeof window !== 'undefined' && 'speechSynthesis' in window) {
          try {
            window.speechSynthesis.cancel();
            const u = new SpeechSynthesisUtterance(sc.voiceover);
            u.rate = 1.05;
            window.speechSynthesis.speak(u);
          } catch {
            // Ignore TTS errors
          }
        }
      }
    },
    [aspect, effectiveProject, activeSceneIdx, isPlaying, voiceOverOn, showSubtitles, hudMode, colorGrade]
  );

  // Silent ambient live video motion preview even before hitting Play (with audio)
  useEffect(() => {
    if (isPlaying || webmUrl) return;
    let rafId = 0;
    let prev = performance.now();
    let lastDraw = 0;

    const idleTick = (now: number) => {
      rafId = requestAnimationFrame(idleTick);
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      elapsedRef.current = (elapsedRef.current + dt) % Math.max(2, totalSec);
      if (now - lastDraw >= 45) {
        lastDraw = now;
        drawAt(elapsedRef.current);
      }
    };
    rafId = requestAnimationFrame(idleTick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, webmUrl, totalSec, drawAt]);

  useEffect(() => {
    if (!isPlaying) {
      stopPlaybackAudio();
      return;
    }
    if (voiceOverOn) {
      stopAudioRef.current = startLiveMoodSoundtrack(mood, Math.max(4, totalSec - elapsedRef.current));
    }

    let rafId = 0;
    let prev = performance.now();
    const tick = (now: number) => {
      const dt = (now - prev) / 1000;
      prev = now;
      elapsedRef.current += dt;
      if (elapsedRef.current >= totalSec) {
        elapsedRef.current = 0;
        lastSpokenSceneRef.current = -1;
        setIsPlaying(false);
        stopPlaybackAudio();
        drawAt(0);
        return;
      }
      drawAt(elapsedRef.current);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      stopPlaybackAudio();
    };
  }, [isPlaying, totalSec, drawAt, mood, voiceOverOn, stopPlaybackAudio]);

  const slugTitle =
    currentProject.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'assf-video';

  const handleSaveVideoToGallery = async () => {
    let url = webmUrl;
    if (!url) {
      if (isExporting) return;
      setIsPlaying(false);
      setIsExporting(true);
      setExportPct(0);
      sound.playFlashTick();
      try {
        url = await renderProjectToWebmBlob(effectiveProject, aspect, setExportPct, {
          resolution,
          fps: effectiveProject.fps || 30,
          showSubtitles,
          hudMode,
          colorGrade,
        });
        if (url) setWebmUrl(url);
      } finally {
        setIsExporting(false);
      }
    }
    if (!url) return;
    sound.playFlashTick();
    const res = await fetch(url);
    const blob = await res.blob();
    const filename = `${slugTitle}.webm`;
    const mode = await saveMediaToGalleryOrFile(blob, filename, currentProject.title, true);
    setSavedNotice(mode === 'shared-gallery' ? 'Video sent to Gallery / Files' : `Downloaded ${filename}`);
    sound.playOtaSuccess();
    setTimeout(() => setSavedNotice(null), 2600);
  };

  const handleOneClickDownloadVideo = async () => {
    if (isExporting) return;
    let url = webmUrl;
    if (!url) {
      setIsPlaying(false);
      setIsExporting(true);
      setExportPct(0);
      sound.playFlashTick();
      try {
        url = await renderProjectToWebmBlob(effectiveProject, aspect, setExportPct, {
          resolution,
          fps: effectiveProject.fps || 30,
          showSubtitles,
          hudMode,
          colorGrade,
        });
        if (url) setWebmUrl(url);
      } finally {
        setIsExporting(false);
      }
    }
    if (!url) return;
    const res = await fetch(url);
    const blob = await res.blob();
    const filename = `${slugTitle}.webm`;
    triggerBlobDownload(blob, filename);
    setSavedNotice(`Downloaded ${filename}`);
    sound.playOtaSuccess();
    setTimeout(() => setSavedNotice(null), 2600);
  };

  const handleSnapshotPhoto = async (toGallery: boolean) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    sound.playFlashTick();
    drawAt(elapsedRef.current);
    const blob = await canvasToBlob(canvas, 'image/png', 0.95);
    const filename = `${slugTitle}-frame.png`;
    if (toGallery) {
      const mode = await saveMediaToGalleryOrFile(blob, filename, `${currentProject.title} Frame`, true);
      setSavedNotice(mode === 'shared-gallery' ? 'Frame sent to Gallery / Photos' : `Saved ${filename}`);
    } else {
      triggerBlobDownload(blob, filename);
      setSavedNotice(`Saved ${filename}`);
    }
    sound.playOtaSuccess();
    setTimeout(() => setSavedNotice(null), 2600);
  };

  const handleExtendVideo = async () => {
    if (isExtending || currentProject.scenes.length >= 10) return;
    if (onConsumeEditPass) {
      if ((videoEditPasses ?? 0) <= 0 || !onConsumeEditPass('video', 'Inline +2 Video Scenes')) {
        setPassEmptyAlert(true);
        sound.playAlarmTone();
        return;
      }
      setPassEmptyAlert(false);
    }
    setIsExtending(true);
    sound.playFlashTick();
    try {
      const res = await fetch('/api/assf/video/extend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: currentProject.title,
          existingScenes: currentProject.scenes,
        }),
      });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.scenes) && json.scenes.length > 0) {
          const nextProj = {
            ...currentProject,
            scenes: [...currentProject.scenes, ...json.scenes],
          };
          setCurrentProject(nextProj);
          setWebmUrl(null);
          await preloadVideoProjectAssets(nextProj);
          sound.playOtaSuccess();
          return;
        }
      }
      const fallback = buildExtendedOfflineScenes(currentProject.title, currentProject.scenes.length);
      const nextProj = { ...currentProject, scenes: [...currentProject.scenes, ...fallback] };
      setCurrentProject(nextProj);
      setWebmUrl(null);
      await preloadVideoProjectAssets(nextProj);
      sound.playOtaSuccess();
    } catch {
      const fallback = buildExtendedOfflineScenes(currentProject.title, currentProject.scenes.length);
      const nextProj = { ...currentProject, scenes: [...currentProject.scenes, ...fallback] };
      setCurrentProject(nextProj);
      setWebmUrl(null);
      await preloadVideoProjectAssets(nextProj);
      sound.playOtaSuccess();
    } finally {
      setIsExtending(false);
    }
  };

  return (
    <div className="mt-3 rounded-xl border border-violet-500/40 bg-slate-900/90 overflow-hidden">
      {/* Header Bar */}
      <div className="px-3.5 py-2.5 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold text-violet-300">
            <Film className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{currentProject.title}</span>
            {currentProject.sourceImage && (
              <span className="px-1.5 py-0.5 rounded bg-cyan-950 border border-cyan-500/40 text-[9px] font-mono text-cyan-300">
                IMG→VIDEO
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-400">
            {currentProject.scenes.length} Scenes · {totalSec}s AI Video ({aspect} · {resolution})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {videoEditPasses !== undefined && (
            <button
              type="button"
              onClick={() => {
                sound.playFlashTick();
                onOpenJuniorForPass?.();
              }}
              className={`px-2 py-1 rounded border text-[10px] font-mono font-bold flex items-center gap-1 ${
                videoEditPasses > 0
                  ? 'bg-violet-950/70 border-violet-500/40 text-violet-200'
                  : 'bg-rose-950/70 border-rose-500/60 text-rose-300 animate-pulse'
              }`}
              title="Video Edit Pass balance (claimed from Junior ASSF)"
            >
              <Ticket className="w-3 h-3" />
              <span>Vid Pass {videoEditPasses}/{MAX_EDIT_PASS_LIMIT}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (isPlaying) {
                setIsPlaying(false);
              } else {
                lastSpokenSceneRef.current = -1;
                setWebmUrl(null);
                setIsPlaying(true);
              }
            }}
            className="px-2.5 py-1 rounded bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-[11px] flex items-center gap-1"
          >
            {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          <button
            type="button"
            onClick={() => setVoiceOverOn((v) => !v)}
            className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-300 text-[11px] flex items-center gap-1"
            title="Toggle Voiceover & Soundtrack"
          >
            {voiceOverOn ? (
              <Volume2 className="w-3 h-3 text-emerald-400" />
            ) : (
              <VolumeX className="w-3 h-3 text-slate-400" />
            )}
            <span>Audio</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSubtitles((s) => !s)}
            className={`px-2 py-1 rounded border text-[11px] flex items-center gap-1 ${
              showSubtitles
                ? 'bg-cyan-950/60 border-cyan-500/50 text-cyan-300'
                : 'bg-slate-900 border-slate-700 text-slate-400'
            }`}
            title="Toggle Subtitles"
          >
            <Captions className="w-3 h-3" />
            <span>CC</span>
          </button>

          <div className="flex items-center gap-1 bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-[11px] text-slate-300">
            <Music className="w-3 h-3 text-violet-400" />
            <select
              value={mood}
              onChange={(e) => {
                setMood(e.target.value as VideoMood);
                setWebmUrl(null);
              }}
              aria-label="Video soundtrack mood"
              className="bg-transparent text-slate-200 focus:outline-none cursor-pointer"
            >
              {MOOD_OPTIONS.map((m) => (
                <option key={m.value} value={m.value} className="bg-slate-950 text-white">
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => {
              setHudMode((h) => (h === 'cinema' ? 'editorial' : 'cinema'));
              setWebmUrl(null);
            }}
            className={`px-2 py-1 rounded border text-[11px] font-semibold ${
              hudMode === 'cinema'
                ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                : 'bg-slate-900 border-slate-700 text-slate-300'
            }`}
            title="Switch between clean Cinema framing and Editorial title overlays"
          >
            {hudMode === 'cinema' ? 'Cinema HUD' : 'Titles HUD'}
          </button>

          <select
            value={colorGrade}
            onChange={(e) => {
              setColorGrade(e.target.value as VideoColorGrade);
              setWebmUrl(null);
            }}
            aria-label="Film Color Grade"
            className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-200 text-[11px] focus:outline-none cursor-pointer"
          >
            {GRADE_OPTIONS.map((g) => (
              <option key={g.value} value={g.value} className="bg-slate-950 text-white">
                {g.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              setAspect((a) => (a === '16:9' ? '9:16' : a === '9:16' ? '1:1' : '16:9'));
              setWebmUrl(null);
            }}
            className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-300 text-[11px]"
          >
            {aspect}
          </button>

          <button
            type="button"
            onClick={() => {
              setResolution((r) => (r === '720p' ? '1080p' : '720p'));
              setWebmUrl(null);
            }}
            className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-300 text-[11px]"
          >
            {resolution}
          </button>

          <button
            type="button"
            onClick={handleExtendVideo}
            disabled={isExtending || currentProject.scenes.length >= 10}
            className="px-2 py-1 rounded bg-violet-950/70 hover:bg-violet-900/80 border border-violet-500/50 text-violet-200 text-[11px] flex items-center gap-1 disabled:opacity-40"
            title="Generate 2 continuing AI scenes"
          >
            {isExtending ? <RefreshCw className="w-3 h-3 animate-spin" /> : <PlusCircle className="w-3 h-3" />}
            <span>{isExtending ? 'Extending...' : '+2 Scenes'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setIsFullscreenOpen(true);
              sound.playFlashTick();
            }}
            className="px-2.5 py-1 rounded bg-slate-900 border border-cyan-500/50 hover:border-cyan-400 text-cyan-300 font-semibold text-[11px] flex items-center gap-1"
            title="Watch in Full Home Screen"
          >
            <Maximize2 className="w-3 h-3" />
            <span>Full Screen</span>
          </button>

          <button
            type="button"
            onClick={handleOneClickDownloadVideo}
            disabled={isExporting}
            className="px-2.5 py-1 rounded bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 text-slate-950 font-bold text-[11px] flex items-center gap-1"
            title="Render and download video (.WebM)"
          >
            <Download className="w-3 h-3" />
            <span>{isExporting ? `Downloading ${exportPct}%` : 'Download Video'}</span>
          </button>

          <button
            type="button"
            onClick={handleSaveVideoToGallery}
            disabled={isExporting}
            className="px-2.5 py-1 rounded bg-slate-900 border border-emerald-500/50 hover:border-emerald-400 disabled:opacity-50 text-emerald-300 font-semibold text-[11px] flex items-center gap-1"
            title="Save video to Gallery / Photos or Files"
          >
            <Smartphone className="w-3 h-3" />
            <span>Save Gallery</span>
          </button>

          {!webmUrl && (
            <button
              type="button"
              onClick={() => handleSnapshotPhoto(false)}
              className="px-2 py-1 rounded bg-slate-900 border border-slate-700 hover:border-cyan-500/50 text-cyan-300 text-[11px] flex items-center gap-1"
              title="Download current frame as PNG photo"
            >
              <Camera className="w-3 h-3" />
              <span>Photo .PNG</span>
            </button>
          )}

          {onOpenInVideoStudio && (
            <button
              type="button"
              onClick={() => onOpenInVideoStudio(effectiveProject)}
              className="px-2.5 py-1 rounded bg-violet-400 hover:bg-violet-300 text-slate-950 font-bold text-[11px] flex items-center gap-1"
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>Edit in Video Pro</span>
            </button>
          )}
        </div>
      </div>

      {passEmptyAlert && (
        <div className="px-3.5 py-2 bg-rose-950/60 border-b border-rose-500/50 text-[11px] font-mono flex flex-wrap items-center justify-between gap-2 text-rose-200">
          <span>
            Video Edit Pass is empty (0/{MAX_EDIT_PASS_LIMIT}). Claim a free pass from Junior ASSF or renew with Coins!
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenJuniorForPass && (
              <button
                type="button"
                onClick={() => {
                  setPassEmptyAlert(false);
                  onOpenJuniorForPass();
                }}
                className="px-2.5 py-1 rounded bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold"
              >
                Get Pass (Junior ASSF)
              </button>
            )}
            {onRenewPassWithCoins && userCoins >= COIN_PASS_RENEW_COST && (
              <button
                type="button"
                onClick={() => {
                  if (onRenewPassWithCoins('video')) {
                    sound.playOtaSuccess();
                    setPassEmptyAlert(false);
                  }
                }}
                className="px-2.5 py-1 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold"
              >
                Renew +{JUNIOR_PASS_GRANT_AMOUNT} ({COIN_PASS_RENEW_COST} Coins)
              </button>
            )}
            <button
              type="button"
              onClick={() => setPassEmptyAlert(false)}
              className="p-1 text-slate-300 hover:text-white"
              aria-label="Dismiss video pass notice"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Motion Viewport */}
      <div className="p-3 bg-slate-950 flex flex-col items-center gap-2.5">
        {webmUrl ? (
          <div className="relative flex flex-col items-center gap-2">
            <video
              src={webmUrl}
              controls
              autoPlay
              className="max-h-[360px] w-auto rounded-lg border border-emerald-500/40 shadow-lg"
            />
            <button
              type="button"
              onClick={() => setIsFullscreenOpen(true)}
              className="text-[11px] text-cyan-300 hover:text-cyan-200 flex items-center gap-1"
            >
              <Maximize2 className="w-3 h-3" />
              <span>Watch in Full Home Screen</span>
            </button>
          </div>
        ) : (
          <div
            onClick={() => {
              setIsPlaying(false);
              setIsFullscreenOpen(true);
              sound.playFlashTick();
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setIsPlaying(false);
                setIsFullscreenOpen(true);
              }
            }}
            title="Click to watch in Full Home Screen"
            className="relative group cursor-pointer rounded-lg overflow-hidden"
          >
            <canvas
              ref={canvasRef}
              className="max-h-[340px] w-auto rounded-lg border border-slate-800 group-hover:border-cyan-400/70 transition-colors shadow-lg"
            />
            <div className="pointer-events-none absolute top-2.5 right-2.5 px-2.5 py-1 rounded-md bg-slate-950/80 border border-slate-700/80 text-[11px] font-medium text-cyan-300 flex items-center gap-1.5 opacity-90 group-hover:opacity-100 group-hover:border-cyan-400 transition-all">
              <Maximize2 className="w-3 h-3" />
              <span>Click for Full Screen</span>
            </div>
          </div>
        )}
        {savedNotice && (
          <div className="text-[11px] text-emerald-300 bg-emerald-950/70 border border-emerald-500/40 px-2.5 py-1 rounded">
            {savedNotice}
          </div>
        )}

        {/* Quick Scene Step Pills */}
        <div className="w-full flex flex-wrap items-center gap-1.5">
          {currentProject.scenes.map((sc, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                const startAt = currentProject.scenes
                  .slice(0, i)
                  .reduce((acc, s) => acc + Math.max(2, s.durationSec || 4), 0);
                elapsedRef.current = startAt;
                setActiveSceneIdx(i);
                setWebmUrl(null);
                drawAt(startAt);
              }}
              className={`px-2 py-1 rounded text-[10px] font-mono border transition-colors ${
                activeSceneIdx === i
                  ? 'bg-violet-500/25 border-violet-400 text-violet-200 font-semibold'
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              0{i + 1}. {sc.headline.slice(0, 22)}
            </button>
          ))}
        </div>
      </div>

      <FullscreenVideoModal
        project={effectiveProject}
        isOpen={isFullscreenOpen}
        onClose={() => setIsFullscreenOpen(false)}
        initialTimeSec={elapsedRef.current}
        initialAutoPlay={true}
        aspectRatio={aspect}
        colorGrade={colorGrade}
        hudMode={hudMode}
        showSubtitles={showSubtitles}
        resolution={resolution}
        exportedWebmUrl={webmUrl}
        onWebmRendered={(url) => setWebmUrl(url)}
      />
    </div>
  );
};
