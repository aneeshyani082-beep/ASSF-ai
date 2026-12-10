import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { sound } from '../services/soundEffects';
import {
  BuiltVideoProject,
  OpenArtStylePack,
  VideoActorType,
  VideoAspectRatio,
  VideoCameraMotion,
  VideoCaptionPosition,
  VideoColorGrade,
  VideoColorSettings,
  VideoFxType,
  VideoHudMode,
  VideoMood,
  VideoPalette,
  VideoScene,
  VideoStickerBadge,
  VideoTextAnimation,
  VideoTimeOfDay,
  VideoTransition,
  VideoVisualStyle,
  VideoWeatherType,
} from '../types/edge';
import {
  DEFAULT_VIDEO_COLOR_SETTINGS,
  OPENART_STYLE_PACKS,
  applyBeatSyncToProject,
  applyOfflineAiVideoEdit,
  buildExtendedOfflineScenes,
  buildOfflineVideoProject,
  buildProceduralSceneArtworkSvg,
  buildViralHookVideoProject,
  detectColorGradeFromMood,
  enhanceOpenArtDirectorPrompt,
  getSceneAtTime,
  preloadVideoProjectAssets,
  regenerateClipVisual,
  renderProjectToWebmBlob,
  renderVideoSceneFrame,
  startLiveMoodSoundtrack,
} from '../services/videoStudioEngine';
import {
  canvasToBlob,
  saveMediaToGalleryOrFile,
  triggerBlobDownload,
} from '../services/mediaDownload';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Undo2,
  Redo2,
  Scissors,
  Copy,
  Trash2,
  PlusCircle,
  MoveLeft,
  MoveRight,
  Sliders,
  Palette,
  Music,
  Wand2,
  Captions,
  Volume2,
  VolumeX,
  Grid3X3,
  Video,
  Download,
  Smartphone,
  Camera,
  Upload,
  Mic,
  Square,
  RefreshCw,
  Repeat,
  FolderOpen,
  Save,
  X,
  Film,
  Maximize2,
  Sparkles,
  Zap,
} from 'lucide-react';
import { FullscreenVideoModal } from './FullscreenVideoModal';

interface VideoEditorProProps {
  isAirGapped: boolean;
  incomingVideo?: BuiltVideoProject | null;
  onClearIncomingVideo?: () => void;
  initialPrompt?: string | null;
  onClearInitialPrompt?: () => void;
  onLogActivity?: (summary: string, category: 'chat' | 'gadget' | 'family' | 'engineering') => void;
}

type InspectorTab = 'clip' | 'effects' | 'color' | 'audio' | 'copilot';

const INITIAL_PRO_PROJECT: BuiltVideoProject = {
  title: 'NovaBuds Pro · Launch Film',
  aspectRatio: '16:9',
  mood: 'cinematic',
  colorGrade: 'kodak-film',
  hudMode: 'cinema',
  fps: 30,
  musicVolume: 0.7,
  colorSettings: { ...DEFAULT_VIDEO_COLOR_SETTINGS },
  scenes: [
    {
      title: 'Scene 01 · Establishing',
      headline: 'Pure Sound. Zero Noise.',
      caption: 'Adaptive acoustic cancellation tuned 4,000 times per second.',
      metricBadge: '48dB ANC',
      voiceover: 'Meet NovaBuds Pro. Pure studio clarity with zero outside noise.',
      subtitle: 'Pure studio clarity with zero outside noise',
      durationSec: 4,
      palette: 'cyan',
      visualStyle: 'aurora',
      cameraMotion: 'zoom-in',
      motionIntensity: 1.0,
      animatedSubject: 'product-hero',
      weatherFx: 'pollen',
      timeOfDay: 'night',
      parallaxDepth: 1.25,
      transition: 'dissolve',
      transitionSec: 0.55,
      sceneArtworkSvg: buildProceduralSceneArtworkSvg('futuristic audio studio glowing wave', 0, 'cyan'),
    },
    {
      title: 'Scene 02 · Endurance',
      headline: '48 Hours Non-Stop Power',
      caption: 'Ten-minute GaN fast charge unlocks eight full hours of playback.',
      metricBadge: '48H BATTERY',
      voiceover: 'Enjoy forty-eight hours of battery life and ultra-fast USB-C charging.',
      subtitle: '48 hours total power with 10-min rapid charge',
      durationSec: 4,
      palette: 'emerald',
      visualStyle: 'particles',
      cameraMotion: 'pan-right',
      motionIntensity: 1.05,
      animatedSubject: 'product-hero',
      weatherFx: 'pollen',
      timeOfDay: 'night',
      parallaxDepth: 1.25,
      transition: 'dissolve',
      transitionSec: 0.55,
      sceneArtworkSvg: buildProceduralSceneArtworkSvg('clean energy glowing pulse technology', 1, 'emerald'),
    },
    {
      title: 'Scene 03 · Live Speech',
      headline: 'Real-Time Translation',
      caption: 'Converse naturally across twenty-four languages directly on chip.',
      metricBadge: '24+ LANGS',
      voiceover: 'Speak naturally across twenty-four languages with instant on-chip translation.',
      subtitle: 'Instant on-chip translation across 24+ languages',
      durationSec: 4,
      palette: 'violet',
      visualStyle: 'cosmos',
      cameraMotion: 'ken-burns',
      motionIntensity: 1.1,
      animatedSubject: 'neural-core',
      weatherFx: 'stars',
      timeOfDay: 'night',
      parallaxDepth: 1.35,
      transition: 'zoom-blur',
      transitionSec: 0.55,
      sceneArtworkSvg: buildProceduralSceneArtworkSvg('global neural cosmos network light', 2, 'violet'),
    },
    {
      title: 'Scene 04 · Finale',
      headline: 'Launch Edition Ready',
      caption: 'Reserve yours today with priority worldwide delivery.',
      metricBadge: 'EDITION 2026',
      voiceover: 'Order the Launch Edition today and experience acoustic perfection.',
      subtitle: 'Launch Edition 2026 — Reserve today',
      durationSec: 4,
      palette: 'amber',
      visualStyle: 'orbits',
      cameraMotion: 'zoom-out',
      motionIntensity: 1.05,
      animatedSubject: 'earth-orbit',
      weatherFx: 'stars',
      timeOfDay: 'night',
      parallaxDepth: 1.3,
      transition: 'fade-black',
      transitionSec: 0.65,
      sceneArtworkSvg: buildProceduralSceneArtworkSvg('golden horizon sunset cinematic finale', 3, 'amber'),
    },
  ],
};

function fmtTimecode(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe % 1) * 10);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${tenths}`;
}

export const VideoEditorPro: React.FC<VideoEditorProProps> = ({
  isAirGapped,
  incomingVideo,
  onClearIncomingVideo,
  initialPrompt,
  onClearInitialPrompt,
  onLogActivity,
}) => {
  const [project, setProject] = useState<BuiltVideoProject>(INITIAL_PRO_PROJECT);
  const [undoStack, setUndoStack] = useState<BuiltVideoProject[]>([]);
  const [redoStack, setRedoStack] = useState<BuiltVideoProject[]>([]);

  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('clip');
  const [selectedSceneIdx, setSelectedSceneIdx] = useState<number>(0);
  const [playheadSec, setPlayheadSec] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [loopEnabled, setLoopEnabled] = useState<boolean>(false);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(true);
  const [showSubtitles, setShowSubtitles] = useState<boolean>(true);
  const [showSafeGuides, setShowSafeGuides] = useState<boolean>(false);
  const [resolution, setResolution] = useState<'720p' | '1080p'>('1080p');
  const [timelineZoom, setTimelineZoom] = useState<1 | 1.5 | 2>(1);

  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportPct, setExportPct] = useState<number>(0);
  const [exportedWebmUrl, setExportedWebmUrl] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [isFullscreenOpen, setIsFullscreenOpen] = useState<boolean>(false);

  // Copilot / Generator State
  const [aiDirectorPrompt, setAiDirectorPrompt] = useState<string>(
    'Cinematic sunrise documentary over Tokyo skyline and Pacific ocean waves'
  );
  const [selectedArtStyle, setSelectedArtStyle] = useState<OpenArtStylePack>('photoreal-cinema');
  const [aiEditCommand, setAiEditCommand] = useState<string>('');
  const [isGeneratingNew, setIsGeneratingNew] = useState<boolean>(false);
  const [isApplyingAiEdit, setIsApplyingAiEdit] = useState<boolean>(false);
  const [isExtending, setIsExtending] = useState<boolean>(false);
  const [isRecordingMic, setIsRecordingMic] = useState<boolean>(false);
  const [isImportingVideo, setIsImportingVideo] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const timelineRulerRef = useRef<HTMLDivElement>(null);
  const customMusicInputRef = useRef<HTMLInputElement>(null);
  const scenePhotoInputRef = useRef<HTMLInputElement>(null);
  const projectJsonInputRef = useRef<HTMLInputElement>(null);
  const sourceRefPhotoInputRef = useRef<HTMLInputElement>(null);
  const videoFileInputRef = useRef<HTMLInputElement>(null);

  const playheadRef = useRef<number>(0);
  const lastSpokenSceneRef = useRef<number>(-1);
  const stopAudioRef = useRef<(() => void) | null>(null);
  const customMusicAudioElRef = useRef<HTMLAudioElement | null>(null);
  const sceneVoiceAudioElRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const micChunksRef = useRef<Blob[]>([]);

  const showToast = useCallback((msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => {
      setStatusNotice((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  // Push history helper for undo/redo
  const commitProject = useCallback(
    (updater: BuiltVideoProject | ((prev: BuiltVideoProject) => BuiltVideoProject), recordHistory = true) => {
      setProject((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        if (recordHistory) {
          setUndoStack((u) => [...u.slice(-24), prev]);
          setRedoStack([]);
        }
        return next;
      });
      setExportedWebmUrl(null);
    },
    []
  );

  const handleUndo = useCallback(() => {
    setUndoStack((u) => {
      if (u.length === 0) return u;
      const previous = u[u.length - 1];
      setProject((curr) => {
        setRedoStack((r) => [...r, curr]);
        return previous;
      });
      setExportedWebmUrl(null);
      sound.playFlashTick();
      return u.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setProject((curr) => {
        setUndoStack((u) => [...u, curr]);
        return next;
      });
      setExportedWebmUrl(null);
      sound.playFlashTick();
      return r.slice(0, -1);
    });
  }, []);

  // Receive hand-off video from AI Console
  useEffect(() => {
    if (incomingVideo) {
      const normalized: BuiltVideoProject = {
        ...incomingVideo,
        aspectRatio: incomingVideo.aspectRatio || '16:9',
        mood: incomingVideo.mood || 'cinematic',
        colorGrade: incomingVideo.colorGrade || detectColorGradeFromMood(incomingVideo.mood || 'cinematic'),
        hudMode: incomingVideo.hudMode || 'cinema',
        fps: incomingVideo.fps || 30,
        musicVolume: incomingVideo.musicVolume ?? 0.7,
        colorSettings: {
          ...DEFAULT_VIDEO_COLOR_SETTINGS,
          ...(incomingVideo.colorSettings || {}),
        },
        scenes: incomingVideo.scenes.map((sc) => ({
          ...sc,
          transition: sc.transition || 'dissolve',
          transitionSec: sc.transitionSec ?? 0.55,
          motionIntensity: sc.motionIntensity ?? 1.0,
          animatedSubject: sc.animatedSubject || 'auto',
          weatherFx: sc.weatherFx || 'none',
          timeOfDay: sc.timeOfDay || 'auto',
          parallaxDepth: sc.parallaxDepth ?? 1.15,
        })),
      };
      setProject(normalized);
      setUndoStack([]);
      setRedoStack([]);
      setSelectedSceneIdx(0);
      playheadRef.current = 0;
      setPlayheadSec(0);
      setIsPlaying(false);
      setExportedWebmUrl(null);
      preloadVideoProjectAssets(normalized).then(() => {
        setPlayheadSec((x) => x);
      });
      showToast(`Loaded "${normalized.title}" into Video Editor Pro`);
      onClearIncomingVideo?.();
    }
  }, [incomingVideo, onClearIncomingVideo, showToast]);

  useEffect(() => {
    if (initialPrompt) {
      setAiDirectorPrompt(initialPrompt);
      setInspectorTab('copilot');
      onClearInitialPrompt?.();
    }
  }, [initialPrompt, onClearInitialPrompt]);

  // Preload all project media on startup & edits
  useEffect(() => {
    preloadVideoProjectAssets(project);
  }, [project]);

  const aspect: VideoAspectRatio = project.aspectRatio || '16:9';
  const hudMode: VideoHudMode = project.hudMode || 'cinema';
  const colorGrade: VideoColorGrade =
    project.colorGrade || detectColorGradeFromMood(project.mood || 'cinematic');
  const colorSettings: VideoColorSettings = useMemo(
    () => ({ ...DEFAULT_VIDEO_COLOR_SETTINGS, ...(project.colorSettings || {}) }),
    [project.colorSettings]
  );

  const sceneOffsets = useMemo(() => {
    let cursor = 0;
    return project.scenes.map((sc) => {
      const dur = Math.max(2, sc.durationSec || 4);
      const start = cursor;
      cursor += dur;
      return { start, end: cursor, dur };
    });
  }, [project.scenes]);

  const totalSec = useMemo(
    () => (sceneOffsets.length > 0 ? sceneOffsets[sceneOffsets.length - 1].end : 4),
    [sceneOffsets]
  );

  const activeScene = project.scenes[selectedSceneIdx] || project.scenes[0];

  const stopAllAudio = useCallback(() => {
    stopAudioRef.current?.();
    stopAudioRef.current = null;
    if (customMusicAudioElRef.current) {
      customMusicAudioElRef.current.pause();
      customMusicAudioElRef.current = null;
    }
    if (sceneVoiceAudioElRef.current) {
      sceneVoiceAudioElRef.current.pause();
      sceneVoiceAudioElRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  useEffect(() => {
    return () => stopAllAudio();
  }, [stopAllAudio]);

  const drawFrameAt = useCallback(
    (sec: number) => {
      const canvas = canvasRef.current;
      if (!canvas || project.scenes.length === 0) return;
      const w = aspect === '16:9' ? 960 : aspect === '1:1' ? 720 : 540;
      const h = aspect === '16:9' ? 540 : aspect === '1:1' ? 720 : 960;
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
        project,
        sec,
        aspect,
        showSubtitles,
        hudMode,
        colorGrade,
        showSafeGuides
      );

      if (isPlaying && idx !== selectedSceneIdx) {
        setSelectedSceneIdx(idx);
      }

      if (isPlaying && audioEnabled && lastSpokenSceneRef.current !== idx) {
        lastSpokenSceneRef.current = idx;
        const sc = project.scenes[idx];
        if (sceneVoiceAudioElRef.current) {
          sceneVoiceAudioElRef.current.pause();
          sceneVoiceAudioElRef.current = null;
        }
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
        if (sc?.recordedAudioUrl) {
          const el = new Audio(sc.recordedAudioUrl);
          el.playbackRate = playbackSpeed;
          el.play().catch(() => {});
          sceneVoiceAudioElRef.current = el;
        } else if (sc?.voiceover && typeof window !== 'undefined' && 'speechSynthesis' in window) {
          const utter = new SpeechSynthesisUtterance(sc.voiceover);
          utter.rate = Math.min(1.8, Math.max(0.7, 1.04 * playbackSpeed));
          window.speechSynthesis.speak(utter);
        }
      }
    },
    [
      aspect,
      project,
      showSubtitles,
      hudMode,
      colorGrade,
      showSafeGuides,
      isPlaying,
      selectedSceneIdx,
      audioEnabled,
      playbackSpeed,
    ]
  );

  // Repaint frame when paused & anything visual changes
  useEffect(() => {
    if (!isPlaying) {
      drawFrameAt(playheadRef.current);
    }
  }, [isPlaying, drawFrameAt, playheadSec]);

  // Playback loop
  useEffect(() => {
    if (!isPlaying) {
      stopAllAudio();
      return;
    }

    if (audioEnabled) {
      const vol = project.musicVolume ?? 0.7;
      if (project.customMusicUrl) {
        const musicEl = new Audio(project.customMusicUrl);
        musicEl.loop = true;
        musicEl.volume = Math.max(0, Math.min(1, vol));
        musicEl.currentTime = playheadRef.current % 30;
        musicEl.play().catch(() => {});
        customMusicAudioElRef.current = musicEl;
      } else {
        stopAudioRef.current = startLiveMoodSoundtrack(
          project.mood || 'cinematic',
          Math.max(3, (totalSec - playheadRef.current) / playbackSpeed),
          vol
        );
      }
    }

    let rafId = 0;
    let prev = performance.now();
    const tick = (now: number) => {
      const dt = ((now - prev) / 1000) * playbackSpeed;
      prev = now;
      playheadRef.current += dt;
      if (playheadRef.current >= totalSec) {
        if (loopEnabled) {
          playheadRef.current = 0;
          lastSpokenSceneRef.current = -1;
        } else {
          playheadRef.current = 0;
          lastSpokenSceneRef.current = -1;
          setPlayheadSec(0);
          setIsPlaying(false);
          stopAllAudio();
          drawFrameAt(0);
          return;
        }
      }
      setPlayheadSec(playheadRef.current);
      drawFrameAt(playheadRef.current);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      stopAllAudio();
    };
  }, [
    isPlaying,
    audioEnabled,
    playbackSpeed,
    loopEnabled,
    totalSec,
    project.mood,
    project.musicVolume,
    project.customMusicUrl,
    drawFrameAt,
    stopAllAudio,
  ]);

  // Keyboard shortcuts: Space to Play/Pause, Ctrl+Z/Y Undo/Redo
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (isInput) return;

      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => {
          if (!p) lastSpokenSceneRef.current = -1;
          return !p;
        });
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleUndo, handleRedo]);

  const seekTo = useCallback(
    (sec: number) => {
      const clamped = Math.max(0, Math.min(totalSec - 0.01, sec));
      playheadRef.current = clamped;
      setPlayheadSec(clamped);
      const { sceneIdx } = getSceneAtTime(project.scenes, clamped);
      setSelectedSceneIdx(sceneIdx);
      lastSpokenSceneRef.current = -1;
      drawFrameAt(clamped);
    },
    [totalSec, project.scenes, drawFrameAt]
  );

  // Timeline Scrubbing Handler
  const handleScrubPointer = (clientX: number) => {
    const el = timelineRulerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    seekTo(pct * totalSec);
  };

  // Update active scene helper
  const updateSelectedScene = (patch: Partial<VideoScene>, recordHistory = false) => {
    commitProject(
      (prev) => ({
        ...prev,
        scenes: prev.scenes.map((sc, i) => (i === selectedSceneIdx ? { ...sc, ...patch } : sc)),
      }),
      recordHistory
    );
  };

  // ==================== TIMELINE CLIP OPERATIONS ====================
  const handleSplitAtPlayhead = () => {
    if (project.scenes.length >= 14) {
      showToast('Maximum 14 timeline clips reached');
      return;
    }
    const { sceneIdx, sceneLocal, scene } = getSceneAtTime(project.scenes, playheadRef.current);
    const dur = Math.max(2, scene.durationSec || 4);
    if (dur < 3.5) {
      showToast('Clip must be at least 3.5s long to split');
      return;
    }
    const firstDur = Number(Math.max(2, Math.min(dur - 2, sceneLocal || dur / 2)).toFixed(1));
    const secondDur = Number(Math.max(2, dur - firstDur).toFixed(1));
    const clipA: VideoScene = { ...scene, durationSec: firstDur, title: `${scene.title} (A)` };
    const clipB: VideoScene = { ...scene, durationSec: secondDur, title: `${scene.title} (B)` };

    commitProject((prev) => ({
      ...prev,
      scenes: [...prev.scenes.slice(0, sceneIdx), clipA, clipB, ...prev.scenes.slice(sceneIdx + 1)],
    }));
    setSelectedSceneIdx(sceneIdx + 1);
    sound.playFlashTick();
    showToast(`Split Scene 0${sceneIdx + 1} at ${fmtTimecode(playheadRef.current)}`);
  };

  const handleDuplicateClip = () => {
    if (!activeScene || project.scenes.length >= 14) return;
    const copy: VideoScene = { ...activeScene, title: `${activeScene.title} · Copy` };
    commitProject((prev) => ({
      ...prev,
      scenes: [
        ...prev.scenes.slice(0, selectedSceneIdx + 1),
        copy,
        ...prev.scenes.slice(selectedSceneIdx + 1),
      ],
    }));
    setSelectedSceneIdx(selectedSceneIdx + 1);
    sound.playFlashTick();
  };

  const handleAddScene = () => {
    if (project.scenes.length >= 14) return;
    const idx = project.scenes.length + 1;
    const palettes: VideoPalette[] = ['cyan', 'emerald', 'violet', 'amber', 'rose', 'gold'];
    const pal = palettes[(idx - 1) % palettes.length];
    const newScene: VideoScene = {
      title: `Scene ${idx < 10 ? `0${idx}` : idx} · New Clip`,
      headline: 'New Visual Moment',
      caption: 'Customize scene headline, transition, camera motion, or upload a photo.',
      metricBadge: `CLIP ${idx}`,
      voiceover: 'Continuing the story with a fresh perspective.',
      subtitle: 'Continuing the story with a fresh perspective',
      durationSec: 4,
      palette: pal,
      visualStyle: 'aurora',
      cameraMotion: 'ken-burns',
      motionIntensity: 1.0,
      transition: 'dissolve',
      transitionSec: 0.55,
      sceneArtworkSvg: buildProceduralSceneArtworkSvg(project.title, idx, pal),
    };
    commitProject((prev) => ({ ...prev, scenes: [...prev.scenes, newScene] }));
    setSelectedSceneIdx(project.scenes.length);
    sound.playOtaSuccess();
  };

  const handleMoveClip = (dir: -1 | 1) => {
    const targetIdx = selectedSceneIdx + dir;
    if (targetIdx < 0 || targetIdx >= project.scenes.length) return;
    commitProject((prev) => {
      const copy = [...prev.scenes];
      const [item] = copy.splice(selectedSceneIdx, 1);
      copy.splice(targetIdx, 0, item);
      return { ...prev, scenes: copy };
    });
    setSelectedSceneIdx(targetIdx);
    sound.playFlashTick();
  };

  const handleDeleteClip = () => {
    if (project.scenes.length <= 1) {
      showToast('Project must contain at least 1 clip');
      return;
    }
    commitProject((prev) => ({
      ...prev,
      scenes: prev.scenes.filter((_, i) => i !== selectedSceneIdx),
    }));
    setSelectedSceneIdx(Math.max(0, selectedSceneIdx - 1));
    sound.playFlashTick();
  };

  // ==================== MEDIA / AUDIO UPLOADS & MIC RECORDING ====================
  const handleScenePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      updateSelectedScene({ mediaImage: dataUrl }, true);
      sound.playOtaSuccess();
      showToast(`Attached photo to Scene 0${selectedSceneIdx + 1}`);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSourceRefPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      commitProject((prev) => ({ ...prev, sourceImage: dataUrl }), true);
      sound.playOtaSuccess();
      showToast('Master photo background updated');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleUserVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsPlaying(false);
    setIsImportingVideo(true);
    sound.playFlashTick();
    showToast(`Importing video "${file.name}" for ASSF AI editing...`);

    const objectUrl = URL.createObjectURL(file);
    try {
      const videoEl = document.createElement('video');
      videoEl.muted = true;
      videoEl.playsInline = true;
      videoEl.preload = 'auto';
      videoEl.src = objectUrl;

      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Video metadata timeout')), 12000);
        videoEl.onloadeddata = () => {
          clearTimeout(timer);
          resolve();
        };
        videoEl.onerror = () => {
          clearTimeout(timer);
          reject(new Error('Unsupported video codec'));
        };
      });

      const rawDuration = Number.isFinite(videoEl.duration) && videoEl.duration > 0.4 ? videoEl.duration : 8;
      const vw = videoEl.videoWidth || 1280;
      const vh = videoEl.videoHeight || 720;
      const detectedAspect: VideoAspectRatio =
        vh > vw * 1.15 ? '9:16' : Math.abs(vw - vh) < vw * 0.12 ? '1:1' : '16:9';

      const outW = detectedAspect === '9:16' ? 720 : detectedAspect === '1:1' ? 720 : 1024;
      const outH = detectedAspect === '9:16' ? 1280 : detectedAspect === '1:1' ? 720 : 576;
      const sampleCanvas = document.createElement('canvas');
      sampleCanvas.width = outW;
      sampleCanvas.height = outH;
      const sCtx = sampleCanvas.getContext('2d');

      const fractions = rawDuration >= 5 ? [0.08, 0.34, 0.62, 0.88] : [0.15, 0.72];
      const frames: string[] = [];

      for (const frac of fractions) {
        const seekSec = Math.max(0.05, Math.min(rawDuration - 0.05, rawDuration * frac));
        await new Promise<void>((resolve) => {
          const fallbackTimer = setTimeout(() => resolve(), 2200);
          videoEl.onseeked = () => {
            clearTimeout(fallbackTimer);
            resolve();
          };
          try {
            videoEl.currentTime = seekSec;
          } catch {
            clearTimeout(fallbackTimer);
            resolve();
          }
        });
        if (sCtx) {
          sCtx.clearRect(0, 0, outW, outH);
          sCtx.drawImage(videoEl, 0, 0, outW, outH);
          frames.push(sampleCanvas.toDataURL('image/jpeg', 0.88));
        }
      }

      if (frames.length === 0) {
        throw new Error('Could not extract editable frames from video');
      }

      const cleanTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Uploaded Video Edit';
      const clipDuration = Number(Math.max(3, Math.min(8, rawDuration / frames.length)).toFixed(1));
      const palettes: VideoPalette[] = ['cyan', 'amber', 'emerald', 'violet'];
      const cams: VideoCameraMotion[] = ['ken-burns', 'zoom-in', 'pan-right', 'zoom-out'];
      const labels = ['Opening Cut', 'Main Action', 'Key Moment', 'Closing Cut'];

      const importedScenes: VideoScene[] = frames.map((imgUrl, idx) => ({
        title: `Clip 0${idx + 1} · ${labels[idx % labels.length]}`,
        headline: idx === 0 ? cleanTitle.slice(0, 42) : labels[idx % labels.length],
        caption: `Edited with ASSF AI · Cut ${idx + 1} of ${frames.length}`,
        metricBadge: `${clipDuration}S CUT`,
        voiceover:
          idx === 0
            ? `Now playing ${cleanTitle}, enhanced with ASSF AI editing.`
            : `Scene ${idx + 1} transition cut.`,
        subtitle: idx === 0 ? cleanTitle.slice(0, 64) : '',
        durationSec: clipDuration,
        palette: palettes[idx % palettes.length],
        visualStyle: 'aurora',
        cameraMotion: cams[idx % cams.length],
        motionIntensity: 0.9,
        animatedSubject: 'none',
        weatherFx: 'none',
        timeOfDay: 'auto',
        parallaxDepth: 1.05,
        transition: idx === 0 ? 'dissolve' : 'slide-left',
        transitionSec: 0.45,
        mediaImage: imgUrl,
      }));

      const nextProject: BuiltVideoProject = {
        ...project,
        title: `${cleanTitle} (AI Edit)`,
        aspectRatio: detectedAspect,
        hudMode: 'clean',
        colorGrade: 'natural',
        sourceImage: frames[0],
        scenes: importedScenes,
      };

      await preloadVideoProjectAssets(nextProject);
      commitProject(nextProject, true);
      setSelectedSceneIdx(0);
      playheadRef.current = 0;
      setPlayheadSec(0);
      setInspectorTab('copilot');
      sound.playOtaSuccess();
      showToast(`Imported "${file.name}" into ${importedScenes.length} editable AI clips`);
      onLogActivity?.(`Imported video "${file.name}" into ASSF AI Video Editor`, 'engineering');
    } catch (err) {
      console.warn('Video import notice:', err);
      showToast('Could not read video frames—try an MP4/WebM clip or upload a photo');
    } finally {
      URL.revokeObjectURL(objectUrl);
      setIsImportingVideo(false);
    }
  };

  const handleCustomMusicUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    commitProject((prev) => ({ ...prev, customMusicUrl: url, customMusicName: file.name }), true);
    sound.playOtaSuccess();
    showToast(`Loaded audio track: ${file.name}`);
    e.target.value = '';
  };

  const handleToggleMicRecord = async () => {
    if (isRecordingMic) {
      mediaRecorderRef.current?.stop();
      setIsRecordingMic(false);
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      showToast('Microphone recording unavailable in this browser');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      micChunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) micChunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(micChunksRef.current, { type: 'audio/webm' });
        const audioUrl = URL.createObjectURL(blob);
        updateSelectedScene({ recordedAudioUrl: audioUrl }, true);
        sound.playOtaSuccess();
        showToast(`Saved mic voiceover for Scene 0${selectedSceneIdx + 1}`);
      };
      mediaRecorderRef.current = rec;
      rec.start();
      setIsRecordingMic(true);
      sound.playFlashTick();
    } catch {
      showToast('Microphone access was denied or blocked');
    }
  };

  // ==================== AI DIRECTOR & COPILOT ====================
  const handleCreateNewAiVideo = async () => {
    const prompt = aiDirectorPrompt.trim();
    if (!prompt || isGeneratingNew) return;
    setIsGeneratingNew(true);
    setIsPlaying(false);
    sound.playFlashTick();
    try {
      if (!isAirGapped) {
        const res = await fetch('/api/assf/studio', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'video',
            prompt,
            context: {
              mood: project.mood,
              ...(project.sourceImage ? { sourceImage: project.sourceImage } : {}),
            },
          }),
        });
        if (res.ok) {
          const json = await res.json();
          if (Array.isArray(json.data?.scenes) && json.data.scenes.length > 0) {
            const pack = OPENART_STYLE_PACKS.find((p) => p.id === selectedArtStyle);
            const generated: BuiltVideoProject = {
              title: json.data.title || prompt.slice(0, 44),
              aspectRatio: json.data.aspectRatio || aspect,
              mood: json.data.mood || project.mood,
              colorGrade:
                selectedArtStyle !== 'photoreal-cinema' && pack
                  ? pack.grade
                  : json.data.colorGrade || detectColorGradeFromMood(json.data.mood || 'cinematic'),
              hudMode: json.data.hudMode || hudMode,
              artStyle: selectedArtStyle,
              fps: json.data.fps || project.fps || 30,
              musicVolume: project.musicVolume ?? 0.7,
              colorSettings: { ...DEFAULT_VIDEO_COLOR_SETTINGS },
              ...(project.sourceImage ? { sourceImage: project.sourceImage } : {}),
              scenes: json.data.scenes.map((sc: VideoScene) => ({
                ...sc,
                artStyle: selectedArtStyle,
                transition: sc.transition || 'dissolve',
                transitionSec: sc.transitionSec ?? 0.55,
                motionIntensity: sc.motionIntensity ?? 1.0,
                animatedSubject: sc.animatedSubject || 'auto',
                weatherFx: sc.weatherFx || 'none',
                timeOfDay: sc.timeOfDay || 'auto',
                parallaxDepth: sc.parallaxDepth ?? 1.15,
              })),
            };
            await preloadVideoProjectAssets(generated);
            commitProject(generated, true);
            setSelectedSceneIdx(0);
            playheadRef.current = 0;
            setPlayheadSec(0);
            sound.playOtaSuccess();
            showToast(`Created "${generated.title}" (${pack?.label || 'Cinema'})`);
            onLogActivity?.(`Directed Pro video "${generated.title}"`, 'engineering');
            return;
          }
        }
      }
      const baseOffline = buildOfflineVideoProject(prompt, project.sourceImage);
      const pack = OPENART_STYLE_PACKS.find((p) => p.id === selectedArtStyle);
      const offlineProj: BuiltVideoProject = {
        ...baseOffline,
        artStyle: selectedArtStyle,
        ...(selectedArtStyle !== 'photoreal-cinema' && pack ? { colorGrade: pack.grade } : {}),
        scenes: baseOffline.scenes.map((sc) => ({ ...sc, artStyle: selectedArtStyle })),
      };
      await preloadVideoProjectAssets(offlineProj);
      commitProject(offlineProj, true);
      setSelectedSceneIdx(0);
      playheadRef.current = 0;
      setPlayheadSec(0);
      sound.playOtaSuccess();
      showToast(`Generated "${offlineProj.title}" on local silicon`);
    } finally {
      setIsGeneratingNew(false);
    }
  };

  const handleBuildViralReel = async () => {
    const topic = aiDirectorPrompt.trim() || project.title;
    const viralProj = buildViralHookVideoProject(topic, selectedArtStyle, project.sourceImage);
    await preloadVideoProjectAssets(viralProj);
    commitProject(viralProj, true);
    setSelectedSceneIdx(0);
    playheadRef.current = 0;
    setPlayheadSec(0);
    sound.playOtaSuccess();
    showToast('Built 9:16 Viral Beat-Sync Reel with Karaoke Captions & OpenArt Style!');
    onLogActivity?.(`Created Viral Beat-Sync Reel "${viralProj.title}"`, 'engineering');
  };

  const handleRunAiEdit = async (customCmd?: string) => {
    const instruction = (customCmd ?? aiEditCommand).trim();
    if (!instruction || isApplyingAiEdit) return;
    setIsApplyingAiEdit(true);
    setIsPlaying(false);
    sound.playFlashTick();
    try {
      if (!isAirGapped) {
        const res = await fetch('/api/assf/video/edit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ project, instruction }),
        });
        if (res.ok) {
          const json = await res.json();
          if (json.project?.scenes?.length > 0) {
            const updatedProject: BuiltVideoProject = {
              ...project,
              ...json.project,
              fps: json.project.fps || project.fps || 30,
              scenes: json.project.scenes.map((sc: VideoScene) => ({
                ...sc,
                transition: sc.transition || 'dissolve',
                transitionSec: sc.transitionSec ?? 0.55,
                motionIntensity: sc.motionIntensity ?? 1.0,
                animatedSubject: sc.animatedSubject || 'auto',
                weatherFx: sc.weatherFx || 'none',
                timeOfDay: sc.timeOfDay || 'auto',
                parallaxDepth: sc.parallaxDepth ?? 1.15,
              })),
            };
            await preloadVideoProjectAssets(updatedProject);
            commitProject(updatedProject, true);
            if (!customCmd) setAiEditCommand('');
            sound.playOtaSuccess();
            showToast(json.summary || 'AI Copilot edits applied');
            onLogActivity?.(`AI Video Pro edit: ${json.summary || instruction.slice(0, 40)}`, 'engineering');
            return;
          }
        }
      }
      // Offline / Air-Gapped fast deterministic edit engine
      const res = applyOfflineAiVideoEdit(project, instruction);
      commitProject(res.project, true);
      if (!customCmd) setAiEditCommand('');
      sound.playOtaSuccess();
      showToast(res.summary);
    } finally {
      setIsApplyingAiEdit(false);
    }
  };

  const handleExtendScenes = async () => {
    if (isExtending || project.scenes.length >= 12) return;
    setIsExtending(true);
    sound.playFlashTick();
    try {
      if (!isAirGapped) {
        const res = await fetch('/api/assf/video/extend', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: project.title, existingScenes: project.scenes }),
        });
        if (res.ok) {
          const json = await res.json();
          if (Array.isArray(json.scenes) && json.scenes.length > 0) {
            const nextProj = {
              ...project,
              scenes: [...project.scenes, ...json.scenes],
            };
            await preloadVideoProjectAssets(nextProj);
            commitProject(nextProj, true);
            sound.playOtaSuccess();
            showToast(`Added ${json.scenes.length} AI continuation scenes`);
            return;
          }
        }
      }
      const extra = buildExtendedOfflineScenes(project.title, project.scenes.length);
      const nextProj = { ...project, scenes: [...project.scenes, ...extra] };
      await preloadVideoProjectAssets(nextProj);
      commitProject(nextProj, true);
      sound.playOtaSuccess();
      showToast('Extended timeline by +2 scenes');
    } finally {
      setIsExtending(false);
    }
  };

  // ==================== EXPORT, GALLERY & PROJECT FILE SAVE ====================
  const slugTitle =
    project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'assf-pro-video';

  const handleExportVideo = async () => {
    if (isExporting) return;
    setIsPlaying(false);
    setIsExporting(true);
    setExportPct(0);
    setExportedWebmUrl(null);
    sound.playFlashTick();
    try {
      const url = await renderProjectToWebmBlob(project, aspect, setExportPct, {
        resolution,
        fps: project.fps || 30,
        showSubtitles,
        hudMode,
        colorGrade,
        musicVolume: project.musicVolume ?? 0.7,
      });
      if (url) {
        setExportedWebmUrl(url);
        sound.playOtaSuccess();
        showToast(`Rendered ${resolution} ${project.fps || 30}fps .WebM master`);
        onLogActivity?.(`Exported Pro Video "${project.title}" (${resolution})`, 'engineering');
      }
    } finally {
      setIsExporting(false);
    }
  };

  const handleSaveExportToGallery = async () => {
    let url = exportedWebmUrl;
    if (!url) {
      if (isExporting) return;
      setIsPlaying(false);
      setIsExporting(true);
      setExportPct(0);
      sound.playFlashTick();
      try {
        url = await renderProjectToWebmBlob(project, aspect, setExportPct, {
          resolution,
          fps: project.fps || 30,
          showSubtitles,
          hudMode,
          colorGrade,
          musicVolume: project.musicVolume ?? 0.7,
        });
        if (url) setExportedWebmUrl(url);
      } finally {
        setIsExporting(false);
      }
    }
    if (!url) return;
    const res = await fetch(url);
    const blob = await res.blob();
    const mode = await saveMediaToGalleryOrFile(blob, `${slugTitle}.webm`, project.title, true);
    showToast(mode === 'shared-gallery' ? 'Sent .WebM video to Gallery / Photos' : `Downloaded ${slugTitle}.webm`);
    sound.playOtaSuccess();
  };

  const handleOneClickDownloadVideo = async () => {
    if (isExporting) return;
    let url = exportedWebmUrl;
    if (!url) {
      setIsPlaying(false);
      setIsExporting(true);
      setExportPct(0);
      sound.playFlashTick();
      try {
        url = await renderProjectToWebmBlob(project, aspect, setExportPct, {
          resolution,
          fps: project.fps || 30,
          showSubtitles,
          hudMode,
          colorGrade,
          musicVolume: project.musicVolume ?? 0.7,
        });
        if (url) setExportedWebmUrl(url);
      } finally {
        setIsExporting(false);
      }
    }
    if (!url) return;
    const res = await fetch(url);
    const blob = await res.blob();
    triggerBlobDownload(blob, `${slugTitle}.webm`);
    sound.playOtaSuccess();
    showToast(`Downloaded ${slugTitle}.webm`);
    onLogActivity?.(`Downloaded Pro Video "${project.title}" (${resolution})`, 'engineering');
  };

  const handleCapturePngFrame = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawFrameAt(playheadRef.current);
    const blob = await canvasToBlob(canvas, 'image/png', 0.96);
    triggerBlobDownload(blob, `${slugTitle}-frame.png`);
    sound.playOtaSuccess();
    showToast('Saved current frame as .PNG');
  };

  const handleSaveProjectFile = () => {
    const cleanProj: BuiltVideoProject = {
      ...project,
      customMusicUrl: undefined,
      scenes: project.scenes.map((sc) => ({ ...sc, recordedAudioUrl: undefined })),
    };
    const blob = new Blob([JSON.stringify(cleanProj, null, 2)], { type: 'application/json' });
    triggerBlobDownload(blob, `${slugTitle}.assf.json`);
    sound.playOtaSuccess();
    showToast('Saved editable project file (.assf.json)');
  };

  const handleLoadProjectFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target?.result || '{}'));
        if (Array.isArray(parsed.scenes) && parsed.scenes.length > 0) {
          await preloadVideoProjectAssets(parsed);
          commitProject(parsed, true);
          setSelectedSceneIdx(0);
          seekTo(0);
          sound.playOtaSuccess();
          showToast(`Opened project "${parsed.title || file.name}"`);
        }
      } catch {
        showToast('Invalid .assf.json project file');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden flex flex-col">
      {/* Hidden File Inputs */}
      <input ref={scenePhotoInputRef} type="file" accept="image/*" onChange={handleScenePhotoUpload} className="hidden" />
      <input ref={sourceRefPhotoInputRef} type="file" accept="image/*" onChange={handleSourceRefPhotoUpload} className="hidden" />
      <input ref={videoFileInputRef} type="file" accept="video/*,.mp4,.webm,.mov" onChange={handleUserVideoUpload} className="hidden" />
      <input ref={customMusicInputRef} type="file" accept="audio/*" onChange={handleCustomMusicUpload} className="hidden" />
      <input ref={projectJsonInputRef} type="file" accept=".json,.assf.json" onChange={handleLoadProjectFile} className="hidden" />

      {/* Top Studio Header Bar */}
      <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center text-cyan-400 shrink-0">
            <Film className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1 max-w-xs">
            <input
              type="text"
              value={project.title}
              onChange={(e) => commitProject((p) => ({ ...p, title: e.target.value }), false)}
              aria-label="Video Project Title"
              className="w-full bg-transparent text-sm font-semibold text-white border-b border-transparent hover:border-slate-700 focus:border-cyan-400 focus:outline-none truncate"
            />
            <div className="text-[11px] font-mono tabular-nums text-slate-400 flex items-center gap-2">
              <span>{project.scenes.length} Clips</span>
              <span aria-hidden="true">·</span>
              <span>{totalSec.toFixed(1)}s</span>
              <span aria-hidden="true">·</span>
              <span>{aspect}</span>
              <span aria-hidden="true">·</span>
              <span>{resolution} {project.fps || 30}fps</span>
            </div>
          </div>
        </div>

        {/* Studio Primary Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg p-0.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-30"
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-30"
              title="Redo (Ctrl+Y)"
              aria-label="Redo"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg p-0.5 text-[11px] font-mono">
            {(['16:9', '9:16', '1:1'] as VideoAspectRatio[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => commitProject((p) => ({ ...p, aspectRatio: r }), true)}
                className={`px-2 py-1 rounded whitespace-nowrap shrink-0 transition-colors ${
                  aspect === r ? 'bg-cyan-400 text-slate-950 font-semibold' : 'text-slate-400 hover:text-white'
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setResolution((r) => (r === '720p' ? '1080p' : '720p'))}
            className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 hover:border-slate-700 text-[11px] font-mono tabular-nums whitespace-nowrap shrink-0"
          >
            {resolution}
          </button>

          <button
            type="button"
            onClick={() => commitProject((p) => ({ ...p, fps: p.fps === 60 ? 30 : 60 }), true)}
            className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 hover:border-slate-700 text-[11px] font-mono tabular-nums whitespace-nowrap shrink-0"
            title="Toggle Target Export Frame Rate"
          >
            {project.fps || 30} FPS
          </button>

          <button
            type="button"
            onClick={handleSaveProjectFile}
            className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-white text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0"
            title="Save Project (.assf.json)"
          >
            <Save className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Save</span>
          </button>

          <button
            type="button"
            onClick={() => videoFileInputRef.current?.click()}
            disabled={isImportingVideo}
            className="px-2.5 py-1.5 rounded-lg bg-violet-950/60 border border-violet-500/50 hover:border-violet-400 text-violet-200 text-[11px] font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
            title="Upload your own video (.mp4 / .webm / .mov) to edit with ASSF AI"
          >
            <Upload className="w-3.5 h-3.5 text-violet-300" />
            <span>{isImportingVideo ? 'Importing...' : 'Upload Video'}</span>
          </button>

          <button
            type="button"
            onClick={() => projectJsonInputRef.current?.click()}
            className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-white text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0"
            title="Load Project (.assf.json)"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Open</span>
          </button>

          <button
            type="button"
            onClick={handleCapturePngFrame}
            className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 hover:border-cyan-400/50 text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0"
            title="Save Current Frame as .PNG"
          >
            <Camera className="w-3.5 h-3.5 text-cyan-400" />
            <span>Frame .PNG</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setIsFullscreenOpen(true);
              sound.playFlashTick();
            }}
            className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-cyan-500/50 hover:border-cyan-400 text-cyan-300 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
            title="Watch in Full Home Screen"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Full Screen</span>
          </button>

          <button
            type="button"
            onClick={handleExportVideo}
            disabled={isExporting}
            className="px-3 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 text-slate-950 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Video className="w-3.5 h-3.5" />
            <span>{isExporting ? `Rendering ${exportPct}%` : `Export ${resolution}`}</span>
          </button>

          <button
            type="button"
            onClick={handleOneClickDownloadVideo}
            disabled={isExporting}
            className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 text-slate-950 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
            title="Render and download video (.WebM)"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isExporting ? `Wait ${exportPct}%` : 'Download Video'}</span>
          </button>

          <button
            type="button"
            onClick={handleSaveExportToGallery}
            disabled={isExporting}
            className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-emerald-500/60 hover:border-emerald-400 disabled:opacity-50 text-emerald-300 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
            title="Save video to Gallery / Photos"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Gallery</span>
          </button>
        </div>
      </div>

      {/* Status Toast Strip */}
      {statusNotice && (
        <div className="px-4 py-1.5 bg-slate-900 border-b border-slate-800 text-xs font-mono text-cyan-300 flex items-center justify-between">
          <span>{statusNotice}</span>
          <button type="button" onClick={() => setStatusNotice(null)} className="text-slate-400 hover:text-white">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Split Stage: Cinema Monitor (Left) + Pro Inspector (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-slate-800">
        {/* Left 7 Cols: Preview Monitor & Transport */}
        <div className="lg:col-span-7 p-4 bg-slate-950 flex flex-col justify-between gap-3 border-b lg:border-b-0 lg:border-r border-slate-800">
          {/* Monitor Overlay Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 font-mono tabular-nums text-slate-400">
              <span className="text-slate-200 font-semibold">
                Clip {selectedSceneIdx + 1 < 10 ? `0${selectedSceneIdx + 1}` : selectedSceneIdx + 1}
              </span>
              <span aria-hidden="true">/</span>
              <span>{project.scenes.length < 10 ? `0${project.scenes.length}` : project.scenes.length}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate max-w-[200px]">{activeScene?.title}</span>
            </div>

            <div className="flex items-center gap-1.5">
              {exportedWebmUrl && (
                <button
                  type="button"
                  onClick={() => setExportedWebmUrl(null)}
                  className="px-2.5 py-1 rounded bg-slate-900 border border-slate-700 text-cyan-300 text-[11px] whitespace-nowrap shrink-0"
                >
                  Back to Live Canvas
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowSafeGuides((s) => !s)}
                className={`px-2 py-1 rounded border text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0 ${
                  showSafeGuides
                    ? 'bg-cyan-950/60 border-cyan-500/60 text-cyan-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
                title="Toggle Rule-of-Thirds & Broadcast Safe Grid (preview only)"
              >
                <Grid3X3 className="w-3 h-3" />
                <span>Grid</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSubtitles((s) => !s)}
                className={`px-2 py-1 rounded border text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0 ${
                  showSubtitles
                    ? 'bg-cyan-950/60 border-cyan-500/60 text-cyan-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <Captions className="w-3 h-3" />
                <span>CC</span>
              </button>

              <div className="flex items-center bg-slate-900 border border-slate-800 rounded p-0.5 text-[11px]">
                {(['cinema', 'editorial', 'clean'] as VideoHudMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => commitProject((p) => ({ ...p, hudMode: m }), true)}
                    className={`px-2 py-0.5 rounded capitalize whitespace-nowrap shrink-0 ${
                      hudMode === m ? 'bg-slate-800 text-white font-medium' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {m === 'editorial' ? 'Titles' : m === 'clean' ? 'Clean' : 'Cinema'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Monitor Viewport (Click to Watch in Full Home Screen) */}
          <div className="bg-black/70 border border-slate-800 rounded-lg p-3 flex items-center justify-center min-h-[300px] sm:min-h-[380px]">
            {exportedWebmUrl ? (
              <div className="flex flex-col items-center gap-2">
                <video
                  src={exportedWebmUrl}
                  controls
                  autoPlay
                  className="max-h-[400px] w-auto rounded border border-emerald-500/50"
                />
                <button
                  type="button"
                  onClick={() => setIsFullscreenOpen(true)}
                  className="text-[11px] text-cyan-300 hover:text-cyan-200 flex items-center gap-1"
                >
                  <Maximize2 className="w-3 h-3" />
                  <span>Watch Master in Full Home Screen</span>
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
                className="relative group cursor-pointer rounded overflow-hidden"
              >
                <canvas
                  ref={canvasRef}
                  className="max-h-[400px] w-auto rounded border border-slate-800 group-hover:border-cyan-400/70 transition-colors"
                />
                <div className="pointer-events-none absolute top-2.5 right-2.5 px-2.5 py-1 rounded-md bg-slate-950/80 border border-slate-700/80 text-[11px] font-medium text-cyan-300 flex items-center gap-1.5 opacity-85 group-hover:opacity-100 group-hover:border-cyan-400 transition-all">
                  <Maximize2 className="w-3 h-3" />
                  <span>Click for Full Screen</span>
                </div>
              </div>
            )}
          </div>

          {/* Precision Transport Controls */}
          <div className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => seekTo(0)}
                className="p-1.5 rounded bg-slate-950 border border-slate-800 text-slate-300 hover:text-white"
                title="Jump to Start"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => seekTo(playheadRef.current - 0.5)}
                className="px-2 py-1 rounded bg-slate-950 border border-slate-800 text-slate-300 hover:text-white text-[11px] font-mono tabular-nums"
                title="Step Back 0.5s"
              >
                -0.5s
              </button>

              <button
                type="button"
                onClick={() => {
                  if (isPlaying) {
                    setIsPlaying(false);
                  } else {
                    setExportedWebmUrl(null);
                    lastSpokenSceneRef.current = -1;
                    setIsPlaying(true);
                  }
                }}
                className="px-3.5 py-1.5 rounded bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
                title="Play / Pause (Space)"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>

              <button
                type="button"
                onClick={() => seekTo(playheadRef.current + 0.5)}
                className="px-2 py-1 rounded bg-slate-950 border border-slate-800 text-slate-300 hover:text-white text-[11px] font-mono tabular-nums"
                title="Step Forward 0.5s"
              >
                +0.5s
              </button>

              <button
                type="button"
                onClick={() => {
                  const nextIdx = Math.min(project.scenes.length - 1, selectedSceneIdx + 1);
                  seekTo(sceneOffsets[nextIdx]?.start || 0);
                }}
                className="p-1.5 rounded bg-slate-950 border border-slate-800 text-slate-300 hover:text-white"
                title="Next Clip"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="font-mono tabular-nums text-xs text-slate-200">
              <span>{fmtTimecode(playheadSec)}</span>
              <span className="text-slate-500 mx-1">/</span>
              <span className="text-slate-400">{fmtTimecode(totalSec)}</span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setLoopEnabled((l) => !l)}
                className={`p-1.5 rounded border text-xs ${
                  loopEnabled
                    ? 'bg-cyan-950/60 border-cyan-500/60 text-cyan-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
                title="Loop Playback"
              >
                <Repeat className="w-3.5 h-3.5" />
              </button>

              <select
                value={playbackSpeed}
                onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                aria-label="Playback Speed"
                className="px-2 py-1 rounded bg-slate-950 border border-slate-800 text-slate-200 text-[11px] font-mono tabular-nums focus:outline-none"
              >
                <option value={0.5}>0.5x</option>
                <option value={1}>1.0x</option>
                <option value={1.25}>1.25x</option>
                <option value={1.5}>1.5x</option>
                <option value={2}>2.0x</option>
              </select>

              <button
                type="button"
                onClick={() => setAudioEnabled((a) => !a)}
                className="p-1.5 rounded bg-slate-950 border border-slate-800 text-slate-300 hover:text-white"
                title="Toggle Audio & Voiceover"
              >
                {audioEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-400" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Right 5 Cols: Tabbed Inspector */}
        <div className="lg:col-span-5 bg-slate-900/50 flex flex-col min-h-[460px] max-h-[580px]">
          {/* Inspector Tabs */}
          <div className="grid grid-cols-5 border-b border-slate-800 bg-slate-900 text-[11px] font-medium">
            {[
              { id: 'clip', label: 'Clip', icon: Sliders },
              { id: 'effects', label: 'FX & Art', icon: Sparkles },
              { id: 'color', label: 'Color', icon: Palette },
              { id: 'audio', label: 'Audio', icon: Music },
              { id: 'copilot', label: 'AI Studio', icon: Wand2 },
            ].map((t) => {
              const Icon = t.icon;
              const active = inspectorTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setInspectorTab(t.id as InspectorTab)}
                  className={`py-2.5 px-1.5 flex items-center justify-center gap-1 border-b-2 transition-colors whitespace-nowrap ${
                    active
                      ? 'border-cyan-400 text-cyan-300 bg-slate-950/60 font-semibold'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* Inspector Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
            {/* TAB 1: CLIP PROPERTIES */}
            {inspectorTab === 'clip' && activeScene && (
              <>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">
                    Clip 0{selectedSceneIdx + 1} Properties
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => scenePhotoInputRef.current?.click()}
                      className="px-2.5 py-1 rounded bg-slate-950 border border-slate-700 hover:border-cyan-400 text-slate-200 text-[11px] flex items-center gap-1"
                    >
                      <Upload className="w-3 h-3 text-cyan-400" />
                      <span>{activeScene.mediaImage ? 'Replace Photo' : 'Upload Photo'}</span>
                    </button>
                    {activeScene.mediaImage && (
                      <button
                        type="button"
                        onClick={() => updateSelectedScene({ mediaImage: undefined }, true)}
                        className="px-2 py-1 rounded bg-slate-950 border border-slate-800 text-slate-400 hover:text-rose-400 text-[11px]"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Clip Label</label>
                    <input
                      value={activeScene.title}
                      onChange={(e) => updateSelectedScene({ title: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Badge Tag</label>
                    <input
                      value={activeScene.metricBadge}
                      onChange={(e) => updateSelectedScene({ metricBadge: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Title Headline</label>
                  <input
                    value={activeScene.headline}
                    onChange={(e) => updateSelectedScene({ headline: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-white font-semibold focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Caption Description</label>
                  <input
                    value={activeScene.caption}
                    onChange={(e) => updateSelectedScene({ caption: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Voiceover & Timed Subtitle</label>
                  <textarea
                    rows={2}
                    value={activeScene.voiceover}
                    onChange={(e) =>
                      updateSelectedScene({
                        voiceover: e.target.value,
                        subtitle: e.target.value.slice(0, 92),
                      })
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1 border-t border-slate-800">
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Duration</span>
                      <span className="font-mono tabular-nums text-cyan-300">
                        {(activeScene.durationSec || 4).toFixed(1)}s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={12}
                      step={0.5}
                      value={activeScene.durationSec || 4}
                      onChange={(e) => updateSelectedScene({ durationSec: Number(e.target.value) })}
                      className="w-full accent-cyan-400"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Motion Intensity</span>
                      <span className="font-mono tabular-nums text-cyan-300">
                        {(activeScene.motionIntensity ?? 1.0).toFixed(1)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.3}
                      max={2.0}
                      step={0.1}
                      value={activeScene.motionIntensity ?? 1.0}
                      onChange={(e) => updateSelectedScene({ motionIntensity: Number(e.target.value) })}
                      className="w-full accent-cyan-400"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Camera Motion</label>
                    <select
                      value={activeScene.cameraMotion || 'ken-burns'}
                      onChange={(e) =>
                        updateSelectedScene({ cameraMotion: e.target.value as VideoCameraMotion }, true)
                      }
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-white"
                    >
                      <option value="zoom-in">Steadicam Zoom In</option>
                      <option value="zoom-out">Steadicam Zoom Out</option>
                      <option value="pan-left">Dolly Pan Left</option>
                      <option value="pan-right">Dolly Pan Right</option>
                      <option value="ken-burns">Cinema Ken Burns</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">In Transition</label>
                    <select
                      value={activeScene.transition || 'dissolve'}
                      onChange={(e) =>
                        updateSelectedScene({ transition: e.target.value as VideoTransition }, true)
                      }
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-white"
                    >
                      <option value="dissolve">Cross Dissolve</option>
                      <option value="cut">Hard Cut</option>
                      <option value="fade-black">Fade Through Black</option>
                      <option value="slide-left">Directional Slide</option>
                      <option value="zoom-blur">Optical Zoom Blur</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Atmosphere FX</label>
                    <select
                      value={activeScene.visualStyle || 'aurora'}
                      onChange={(e) =>
                        updateSelectedScene({ visualStyle: e.target.value as VideoVisualStyle }, true)
                      }
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-white"
                    >
                      <option value="aurora">Aurora Mist</option>
                      <option value="cosmos">Deep Cosmos</option>
                      <option value="wave">Ocean Water Caustics</option>
                      <option value="cityscape">City Light Streaks</option>
                      <option value="neural">Neural Field</option>
                      <option value="particles">Floating Particles</option>
                      <option value="orbits">Orbital Rings</option>
                      <option value="rocket">Launch Arc</option>
                      <option value="bars">Spectrum Bars</option>
                      <option value="grid">Perspective Grid</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Scene Palette</label>
                    <select
                      value={activeScene.palette}
                      onChange={(e) => {
                        const pal = e.target.value as VideoPalette;
                        updateSelectedScene(
                          {
                            palette: pal,
                            ...(activeScene.mediaImage
                              ? {}
                              : {
                                  sceneArtworkSvg: buildProceduralSceneArtworkSvg(
                                    `${project.title} ${activeScene.headline}`,
                                    selectedSceneIdx,
                                    pal
                                  ),
                                }),
                          },
                          true
                        );
                      }}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-white"
                    >
                      <option value="cyan">Ocean Cyan</option>
                      <option value="emerald">Emerald Forest</option>
                      <option value="amber">Amber Horizon</option>
                      <option value="violet">Ultraviolet Dusk</option>
                      <option value="rose">Crimson Twilight</option>
                      <option value="gold">Warm Gold</option>
                    </select>
                  </div>
                </div>

                {/* Live Multi-Plane Animation Engine Controls */}
                <div className="pt-3 border-t border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">Live 3D &amp; Physics Rig</span>
                    <button
                      type="button"
                      onClick={() => {
                        commitProject(
                          (p) => ({
                            ...p,
                            scenes: p.scenes.map((s) => ({
                              ...s,
                              animatedSubject: activeScene.animatedSubject || 'auto',
                              weatherFx: activeScene.weatherFx || 'none',
                              timeOfDay: activeScene.timeOfDay || 'auto',
                              motionIntensity: activeScene.motionIntensity ?? 1.0,
                              parallaxDepth: activeScene.parallaxDepth ?? 1.15,
                            })),
                          }),
                          true
                        );
                        sound.playFlashTick();
                        showToast('Applied animation rig & weather to all clips');
                      }}
                      className="text-[11px] text-cyan-400 hover:text-cyan-300 font-medium"
                    >
                      Apply Look to All Clips
                    </button>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Animated Subject Rig</label>
                    <select
                      value={activeScene.animatedSubject || 'auto'}
                      onChange={(e) =>
                        updateSelectedScene({ animatedSubject: e.target.value as VideoActorType }, true)
                      }
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-white"
                    >
                      <option value="auto">Auto-Detect from Story</option>
                      <option value="car">Supercar / Night Cruiser</option>
                      <option value="rocket">Orbital Rocket Launch</option>
                      <option value="astronaut">Astronaut Surface Walk</option>
                      <option value="plane">Jet Aircraft Banking</option>
                      <option value="drone">Quadcopter Aerial Drone</option>
                      <option value="train">Shinkansen Bullet Train</option>
                      <option value="whale">Ocean Whale &amp; Caustics</option>
                      <option value="runner">Athletic Sprinter Gait</option>
                      <option value="birds">Migrating Bird Flock</option>
                      <option value="robot">Cybernetic AI Robot</option>
                      <option value="earth-orbit">Orbital Satellite Horizon</option>
                      <option value="lion-cat">Wildlife Feline / Quadruped</option>
                      <option value="dragon">Soaring Dragon &amp; Flame</option>
                      <option value="fireworks">Aerial Fireworks Show</option>
                      <option value="volcano">Erupting Volcano &amp; Magma</option>
                      <option value="dancer">Concert / Stage Performer</option>
                      <option value="product-hero">Floating Hardware Showcase</option>
                      <option value="neural-core">3D Rotating Neural Core</option>
                      <option value="waterfall">Cascading Waterfall &amp; Mist</option>
                      <option value="custom-svg">Custom AI Actor Sprite (SVG)</option>
                      <option value="none">None (Artwork / Photo Only)</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Weather Physics</label>
                      <select
                        value={activeScene.weatherFx || 'none'}
                        onChange={(e) =>
                          updateSelectedScene({ weatherFx: e.target.value as VideoWeatherType }, true)
                        }
                        className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-white"
                      >
                        <option value="none">Clear / None</option>
                        <option value="rain">Slanted Rain Streaks</option>
                        <option value="snow">Drifting Snowflakes</option>
                        <option value="embers">Rising Fire Embers</option>
                        <option value="speedlines">Action Speed Lines</option>
                        <option value="stars">Twinkling Starfield</option>
                        <option value="pollen">Golden Sun Pollen</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Sky Time of Day</label>
                      <select
                        value={activeScene.timeOfDay || 'auto'}
                        onChange={(e) =>
                          updateSelectedScene({ timeOfDay: e.target.value as VideoTimeOfDay }, true)
                        }
                        className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-white"
                      >
                        <option value="auto">Auto Lighting</option>
                        <option value="sunrise">Golden Sunrise</option>
                        <option value="day">Crisp Daylight</option>
                        <option value="golden-hour">Warm Golden Hour</option>
                        <option value="sunset">Crimson Sunset</option>
                        <option value="night">Deep Night Sky</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>2.5D Parallax Depth</span>
                      <span className="font-mono tabular-nums text-cyan-300">
                        {(activeScene.parallaxDepth ?? 1.15).toFixed(2)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.4}
                      max={2.0}
                      step={0.05}
                      value={activeScene.parallaxDepth ?? 1.15}
                      onChange={(e) => updateSelectedScene({ parallaxDepth: Number(e.target.value) })}
                      className="w-full accent-cyan-400"
                    />
                  </div>
                </div>
              </>
            )}

            {/* TAB 2: CAPCUT VIDEO FX, KINETIC CAPTIONS & OPENART STYLE STUDIO */}
            {inspectorTab === 'effects' && activeScene && (
              <div className="space-y-4">
                {/* OpenArt Style Model Selector + Storyboard Variant Regenerator */}
                <div className="space-y-2 pb-3 border-b border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      <span>OpenArt AI Style Engine</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const patch = regenerateClipVisual(
                          activeScene,
                          project.title,
                          selectedSceneIdx,
                          activeScene.artStyle || project.artStyle || 'photoreal-cinema'
                        );
                        updateSelectedScene(patch, true);
                        sound.playOtaSuccess();
                        showToast(`Regenerated Clip 0${selectedSceneIdx + 1} visual variant #${patch.visualSeed}`);
                      }}
                      className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-[11px] font-semibold flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Regenerate Visual Variant</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {OPENART_STYLE_PACKS.map((pack) => {
                      const activeStyle = (activeScene.artStyle || project.artStyle || 'photoreal-cinema') === pack.id;
                      return (
                        <button
                          key={pack.id}
                          type="button"
                          onClick={() => {
                            if (project.styleLock) {
                              commitProject(
                                (p) => ({
                                  ...p,
                                  artStyle: pack.id,
                                  colorGrade: pack.grade,
                                  scenes: p.scenes.map((s) => ({ ...s, artStyle: pack.id })),
                                }),
                                true
                              );
                            } else {
                              updateSelectedScene({ artStyle: pack.id }, true);
                            }
                            sound.playFlashTick();
                          }}
                          className={`px-2 py-1.5 rounded-lg border text-left transition-colors ${
                            activeStyle
                              ? 'bg-amber-950/40 border-amber-400 text-amber-100 font-semibold'
                              : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <div className="text-[11px] truncate">{pack.label}</div>
                        </button>
                      );
                    })}
                  </div>

                  <label className="flex items-center justify-between text-[11px] text-slate-300 pt-1 cursor-pointer">
                    <span>Character &amp; Style Consistency Lock (all scenes)</span>
                    <input
                      type="checkbox"
                      checked={Boolean(project.styleLock)}
                      onChange={(e) => {
                        const locked = e.target.checked;
                        const targetStyle = activeScene.artStyle || project.artStyle || 'photoreal-cinema';
                        commitProject(
                          (p) => ({
                            ...p,
                            styleLock: locked,
                            artStyle: targetStyle,
                            ...(locked ? { scenes: p.scenes.map((s) => ({ ...s, artStyle: targetStyle })) } : {}),
                          }),
                          true
                        );
                      }}
                      className="accent-amber-400"
                    />
                  </label>
                </div>

                {/* CapCut Pro Visual FX Overlays */}
                <div className="space-y-2 pb-3 border-b border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-cyan-400" />
                      <span>CapCut Video Effects (Clip 0{selectedSceneIdx + 1})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const fx = activeScene.videoFx || 'none';
                        commitProject(
                          (p) => ({
                            ...p,
                            scenes: p.scenes.map((s) => ({
                              ...s,
                              videoFx: fx,
                              textAnimation: activeScene.textAnimation || 'fade-up',
                              captionPosition: activeScene.captionPosition || 'bottom',
                            })),
                          }),
                          true
                        );
                        showToast('Applied FX & Kinetic Captions to all clips');
                      }}
                      className="text-[11px] text-cyan-400 hover:text-cyan-300"
                    >
                      Apply to All
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'none', label: 'Clean / None' },
                        { id: 'glitch-rgb', label: 'RGB Glitch' },
                        { id: 'vhs-retro', label: 'VHS Retro 90s' },
                        { id: 'flash-beat', label: 'Beat Flash' },
                        { id: 'light-leak', label: 'Cinema Leak' },
                        { id: 'shake-impact', label: 'Impact Shake' },
                        { id: 'blur-glow', label: 'Dream Bloom' },
                      ] as { id: VideoFxType; label: string }[]
                    ).map((fx) => (
                      <button
                        key={fx.id}
                        type="button"
                        onClick={() => updateSelectedScene({ videoFx: fx.id }, true)}
                        className={`px-2 py-1.5 rounded-lg border text-left text-[11px] transition-colors ${
                          (activeScene.videoFx || 'none') === fx.id
                            ? 'bg-cyan-950/50 border-cyan-400 text-cyan-100 font-semibold'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        {fx.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Speed Ramp Curve & Fade In/Out */}
                <div className="grid grid-cols-2 gap-3 pb-3 border-b border-slate-800">
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Clip Speed Ramp</span>
                      <span className="font-mono tabular-nums text-cyan-300">
                        {(activeScene.clipSpeed ?? 1.0).toFixed(2)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={2.0}
                      step={0.1}
                      value={activeScene.clipSpeed ?? 1.0}
                      onChange={(e) => updateSelectedScene({ clipSpeed: Number(e.target.value) })}
                      className="w-full accent-cyan-400"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Fade In / Fade Out</span>
                      <span className="font-mono tabular-nums text-cyan-300">
                        {(activeScene.fadeInOutSec ?? 0).toFixed(1)}s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1.2}
                      step={0.1}
                      value={activeScene.fadeInOutSec ?? 0}
                      onChange={(e) => updateSelectedScene({ fadeInOutSec: Number(e.target.value) })}
                      className="w-full accent-cyan-400"
                    />
                  </div>
                </div>

                {/* Kinetic Captions & Sticker Overlays */}
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Caption Motion</label>
                    <select
                      value={activeScene.textAnimation || 'fade-up'}
                      onChange={(e) =>
                        updateSelectedScene({ textAnimation: e.target.value as VideoTextAnimation }, true)
                      }
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-white"
                    >
                      <option value="fade-up">Fade Up</option>
                      <option value="karaoke">Karaoke Word Sync</option>
                      <option value="typewriter">Typewriter</option>
                      <option value="pop-bounce">Pop Bounce</option>
                      <option value="glitch-flicker">Glitch Flicker</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Caption Style</label>
                    <select
                      value={activeScene.captionPosition || 'bottom'}
                      onChange={(e) =>
                        updateSelectedScene({ captionPosition: e.target.value as VideoCaptionPosition }, true)
                      }
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-white"
                    >
                      <option value="bottom">Bottom Pill</option>
                      <option value="center">Center Reels</option>
                      <option value="top-banner">Top Banner</option>
                      <option value="neon-box">Neon Border</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Sticker Badge</label>
                    <select
                      value={activeScene.stickerBadge || 'none'}
                      onChange={(e) =>
                        updateSelectedScene({ stickerBadge: e.target.value as VideoStickerBadge }, true)
                      }
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-white"
                    >
                      <option value="none">None</option>
                      <option value="LIVE">● LIVE</option>
                      <option value="VIRAL">⚡ VIRAL CUT</option>
                      <option value="SUBSCRIBE">★ SUBSCRIBE</option>
                      <option value="NEW">✦ NEW DROP</option>
                      <option value="PRO">PRO STUDIO</option>
                      <option value="2026">2026 PRO</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: COLOR & OPTICAL FX */}
            {inspectorTab === 'color' && (
              <>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">Film Color Grade Presets</span>
                  <button
                    type="button"
                    onClick={() =>
                      commitProject(
                        (p) => ({
                          ...p,
                          colorGrade: 'natural',
                          colorSettings: { ...DEFAULT_VIDEO_COLOR_SETTINGS },
                        }),
                        true
                      )
                    }
                    className="text-[11px] text-cyan-400 hover:text-cyan-300"
                  >
                    Reset Grade
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    { id: 'kodak-film', label: 'Kodak 35mm' },
                    { id: 'natural', label: 'Natural Clean' },
                    { id: 'teal-orange', label: 'Teal & Orange' },
                    { id: 'noir-contrast', label: 'Noir B&W' },
                    { id: 'warm-sunset', label: 'Warm Sunset' },
                    { id: 'cyber-neon', label: 'Cyber Neon' },
                  ].map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() =>
                        commitProject((p) => ({ ...p, colorGrade: g.id as VideoColorGrade }), true)
                      }
                      className={`px-2.5 py-2 rounded-lg border text-left text-[11px] transition-colors ${
                        colorGrade === g.id
                          ? 'bg-cyan-950/50 border-cyan-400 text-white font-semibold'
                          : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-3 pt-2 border-t border-slate-800">
                  {[
                    { key: 'brightness', label: 'Brightness', min: 70, max: 130, suffix: '%' },
                    { key: 'contrast', label: 'Contrast', min: 75, max: 140, suffix: '%' },
                    { key: 'saturation', label: 'Saturation', min: 0, max: 160, suffix: '%' },
                    { key: 'warmth', label: 'Color Warmth', min: -30, max: 30, suffix: '' },
                    { key: 'grain', label: '35mm Film Grain', min: 0, max: 100, suffix: '%' },
                    { key: 'vignette', label: 'Optical Vignette', min: 0, max: 100, suffix: '%' },
                    { key: 'atmosphere', label: 'Atmospheric Light & Mist', min: 0, max: 150, suffix: '%' },
                  ].map((ctrl) => {
                    const val = colorSettings[ctrl.key as keyof VideoColorSettings];
                    return (
                      <div key={ctrl.key}>
                        <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                          <span>{ctrl.label}</span>
                          <span className="font-mono tabular-nums text-cyan-300">
                            {val}
                            {ctrl.suffix}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={ctrl.min}
                          max={ctrl.max}
                          step={1}
                          value={val}
                          onChange={(e) => {
                            const nextVal = Number(e.target.value);
                            commitProject(
                              (p) => ({
                                ...p,
                                colorSettings: {
                                  ...DEFAULT_VIDEO_COLOR_SETTINGS,
                                  ...(p.colorSettings || {}),
                                  [ctrl.key]: nextVal,
                                },
                              }),
                              false
                            );
                          }}
                          className="w-full accent-cyan-400"
                        />
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* TAB 3: AUDIO TRACKS & MIC VOICEOVER */}
            {inspectorTab === 'audio' && activeScene && (
              <>
                <div className="space-y-3">
                  <div className="font-semibold text-white">Soundtrack Mix (Track A1)</div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Built-In Film Score Mood</label>
                    <select
                      value={project.mood || 'cinematic'}
                      onChange={(e) =>
                        commitProject((p) => ({ ...p, mood: e.target.value as VideoMood }), true)
                      }
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-2 text-white"
                    >
                      <option value="cinematic">Cinematic Strings Score</option>
                      <option value="cyber">Cyber Synth Pulse</option>
                      <option value="upbeat">Upbeat Launch Rhythm</option>
                      <option value="ambient">Ambient Calm Horizon</option>
                      <option value="inspiring">Inspiring Orchestral Rise</option>
                    </select>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                      <span>Music Bed Volume</span>
                      <span className="font-mono tabular-nums text-cyan-300">
                        {Math.round((project.musicVolume ?? 0.7) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={project.musicVolume ?? 0.7}
                      onChange={(e) =>
                        commitProject((p) => ({ ...p, musicVolume: Number(e.target.value) }), false)
                      }
                      className="w-full accent-cyan-400"
                    />
                  </div>

                  <div className="pt-2 border-t border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-slate-300 font-medium">Custom Music Audio File</span>
                      {project.customMusicUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            commitProject(
                              (p) => ({ ...p, customMusicUrl: undefined, customMusicName: undefined }),
                              true
                            )
                          }
                          className="text-[11px] text-rose-400 hover:underline"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => customMusicInputRef.current?.click()}
                      className="w-full py-2 px-3 rounded-lg bg-slate-950 border border-slate-800 hover:border-cyan-400 text-slate-200 flex items-center justify-center gap-2"
                    >
                      <Upload className="w-3.5 h-3.5 text-cyan-400" />
                      <span className="truncate">
                        {project.customMusicName
                          ? `Active: ${project.customMusicName}`
                          : 'Import Background Music (.mp3 / .wav)'}
                      </span>
                    </button>
                  </div>

                  <div className="pt-3 border-t border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-white font-semibold">
                        Scene 0{selectedSceneIdx + 1} Voiceover Recording
                      </span>
                      {activeScene.recordedAudioUrl && (
                        <button
                          type="button"
                          onClick={() => updateSelectedScene({ recordedAudioUrl: undefined }, true)}
                          className="text-[11px] text-rose-400 hover:underline"
                        >
                          Delete Recording
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Record your own voice directly for this clip (mixed cleanly into exported .WebM) or use built-in AI speech synthesis.
                    </p>
                    <button
                      type="button"
                      onClick={handleToggleMicRecord}
                      className={`w-full py-2 px-3 rounded-lg font-semibold flex items-center justify-center gap-2 transition-colors ${
                        isRecordingMic
                          ? 'bg-rose-500 hover:bg-rose-400 text-white'
                          : 'bg-slate-950 border border-slate-700 hover:border-cyan-400 text-slate-200'
                      }`}
                    >
                      {isRecordingMic ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-cyan-400" />}
                      <span>
                        {isRecordingMic
                          ? `Stop Recording Scene 0${selectedSceneIdx + 1}`
                          : activeScene.recordedAudioUrl
                          ? 'Re-Record Mic Voiceover'
                          : 'Record Mic Voiceover'}
                      </span>
                    </button>
                  </div>
                </div>
              </>
            )}

            {/* TAB 4: AI VIDEO COPILOT */}
            {inspectorTab === 'copilot' && (
              <div className="space-y-4">
                <div className="p-3 rounded-lg bg-violet-950/25 border border-violet-500/35 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-violet-200">Edit Your Own Video or Photo</div>
                    <p className="text-[11px] text-slate-400 truncate">
                      Upload any video (.mp4 / .webm) or photo, then let ASSF AI restyle it below.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => videoFileInputRef.current?.click()}
                    disabled={isImportingVideo}
                    className="px-3 py-1.5 rounded-lg bg-violet-500 hover:bg-violet-400 text-white text-[11px] font-semibold flex items-center gap-1.5 shrink-0"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isImportingVideo ? 'Importing...' : 'Upload Video'}</span>
                  </button>
                </div>

                <div className="space-y-2">
                  <div className="font-semibold text-white">AI Edit Assistant</div>
                  <p className="text-[11px] text-slate-400">
                    Ask ASSF AI to adjust pacing, color grading, voiceovers, aspect framing, or transitions across the entire timeline.
                  </p>
                  <div className="flex gap-2">
                    <input
                      value={aiEditCommand}
                      onChange={(e) => setAiEditCommand(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleRunAiEdit();
                      }}
                      placeholder='e.g., "Teal & orange look, faster reel cuts"'
                      className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                    />
                    <button
                      type="button"
                      onClick={() => handleRunAiEdit()}
                      disabled={isApplyingAiEdit || !aiEditCommand.trim()}
                      className="px-3.5 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:opacity-40 text-slate-950 font-semibold whitespace-nowrap shrink-0"
                    >
                      {isApplyingAiEdit ? 'Editing...' : 'Apply'}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    {[
                      { label: 'Fast Reel Pace', cmd: 'Make pacing faster and punchy with zoom-blur cuts' },
                      { label: 'Beat Sync 60 FPS', cmd: 'Beat sync cuts to 60 fps viral hook speed' },
                      { label: 'RGB Glitch + Neon', cmd: 'Apply RGB glitch effect and Cyberpunk 3D neon look' },
                      { label: 'VHS Retro 90s', cmd: 'Apply VHS retro tape effect with Kodak film grade' },
                      { label: 'Anime Studio Look', cmd: 'Switch to Anime Ghibli painted style with golden hour' },
                      { label: 'Karaoke Captions', cmd: 'Enable synced karaoke word-highlight captions in center' },
                    ].map((q) => (
                      <button
                        key={q.label}
                        type="button"
                        onClick={() => handleRunAiEdit(q.cmd)}
                        disabled={isApplyingAiEdit}
                        className="px-2.5 py-1.5 rounded bg-slate-950 border border-slate-800 hover:border-cyan-500/60 text-slate-300 hover:text-cyan-300 text-[11px] text-left truncate"
                      >
                        {q.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleExtendScenes}
                    disabled={isExtending || project.scenes.length >= 12}
                    className="w-full py-2 px-3 rounded-lg bg-slate-950 border border-slate-700 hover:border-cyan-400 text-slate-200 flex items-center justify-center gap-2 disabled:opacity-40"
                  >
                    {isExtending ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <PlusCircle className="w-3.5 h-3.5 text-cyan-400" />}
                    <span>{isExtending ? 'Generating Continuation...' : 'Extend Project (+2 AI Scenes)'}</span>
                  </button>
                </div>

                <div className="pt-3 border-t border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">OpenArt &amp; AI Director</span>
                    <button
                      type="button"
                      onClick={() => {
                        setAiDirectorPrompt(enhanceOpenArtDirectorPrompt(aiDirectorPrompt, selectedArtStyle));
                        sound.playFlashTick();
                      }}
                      className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[11px] font-medium flex items-center gap-1"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Enhance Prompt</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {OPENART_STYLE_PACKS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedArtStyle(p.id)}
                        className={`px-2 py-0.5 rounded text-[10px] border transition-colors ${
                          selectedArtStyle === p.id
                            ? 'bg-amber-400 text-slate-950 border-amber-300 font-bold'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:text-white'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  <textarea
                    rows={2}
                    value={aiDirectorPrompt}
                    onChange={(e) => setAiDirectorPrompt(e.target.value)}
                    placeholder="Describe a new film, product commercial, documentary, or vertical reel..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => sourceRefPhotoInputRef.current?.click()}
                      className="px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-800 hover:border-slate-700 text-slate-300 text-[11px] flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Upload className="w-3.5 h-3.5 text-cyan-400" />
                      <span>{project.sourceImage ? 'Change Photo' : 'Image→Video'}</span>
                    </button>
                    {project.sourceImage && (
                      <button
                        type="button"
                        onClick={() => commitProject((p) => ({ ...p, sourceImage: undefined }), true)}
                        className="px-2 py-2 rounded-lg bg-slate-950 border border-slate-800 text-rose-400 text-[11px]"
                      >
                        Clear
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleBuildViralReel}
                      disabled={isGeneratingNew}
                      className="px-2.5 py-2 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/60 text-violet-200 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
                      title="Generate 9:16 Hook Reel with Karaoke Captions & Beat Sync"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>Viral Reel</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCreateNewAiVideo}
                      disabled={isGeneratingNew || !aiDirectorPrompt.trim()}
                      className="flex-1 py-2 px-3 rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:opacity-40 text-slate-950 font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      {isGeneratingNew ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                      <span>{isGeneratingNew ? 'Directing...' : 'Generate Film'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Multi-Track Interactive NLE Timeline */}
      <div className="bg-slate-950 p-4 space-y-3">
        {/* Clip Manipulation Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleSplitAtPlayhead}
              className="px-2.5 py-1.5 rounded bg-slate-900 border border-slate-800 hover:border-cyan-500/60 text-slate-200 text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
              title="Split Clip at Current Playhead"
            >
              <Scissors className="w-3.5 h-3.5 text-cyan-400" />
              <span>Split Clip</span>
            </button>
            <button
              type="button"
              onClick={handleDuplicateClip}
              className="px-2.5 py-1.5 rounded bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-200 text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Duplicate</span>
            </button>
            <button
              type="button"
              onClick={() => handleMoveClip(-1)}
              disabled={selectedSceneIdx === 0}
              className="p-1.5 rounded bg-slate-900 border border-slate-800 text-slate-200 hover:border-slate-700 disabled:opacity-30"
              title="Move Clip Left"
            >
              <MoveLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleMoveClip(1)}
              disabled={selectedSceneIdx >= project.scenes.length - 1}
              className="p-1.5 rounded bg-slate-900 border border-slate-800 text-slate-200 hover:border-slate-700 disabled:opacity-30"
              title="Move Clip Right"
            >
              <MoveRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleAddScene}
              className="px-2.5 py-1.5 rounded bg-slate-900 border border-slate-800 hover:border-cyan-500/60 text-cyan-300 text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Add Clip</span>
            </button>
            <button
              type="button"
              onClick={handleDeleteClip}
              disabled={project.scenes.length <= 1}
              className="px-2.5 py-1.5 rounded bg-slate-900 border border-slate-800 hover:border-rose-500/60 text-slate-300 hover:text-rose-300 disabled:opacity-30 text-xs flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
            <button
              type="button"
              onClick={() => {
                commitProject((p) => applyBeatSyncToProject(p, 2.5), true);
                sound.playOtaSuccess();
                showToast('Synced clips to 2.5s rhythmic beats @ 60 FPS');
              }}
              className="px-2.5 py-1.5 rounded bg-slate-900 border border-amber-500/50 hover:border-amber-400 text-amber-300 text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
              title="CapCut Auto Beat-Sync all clip cuts to rhythm"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Beat Sync</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 text-[11px] font-mono">
            <span className="text-slate-500">Zoom</span>
            {([1, 1.5, 2] as const).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setTimelineZoom(z)}
                className={`px-2 py-0.5 rounded border tabular-nums ${
                  timelineZoom === z
                    ? 'bg-cyan-950/60 border-cyan-500/60 text-cyan-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {z}x
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Multi-Track Canvas */}
        <div className="overflow-x-auto border border-slate-800 rounded-lg bg-slate-900/40 p-3">
          <div style={{ width: `${timelineZoom * 100}%`, minWidth: '100%' }} className="space-y-2 relative">
            {/* Time Ruler + Scrubbable Playhead Bar */}
            <div
              ref={timelineRulerRef}
              onPointerDown={(e) => {
                handleScrubPointer(e.clientX);
                const onMove = (ev: PointerEvent) => handleScrubPointer(ev.clientX);
                const onUp = () => {
                  window.removeEventListener('pointermove', onMove);
                  window.removeEventListener('pointerup', onUp);
                };
                window.addEventListener('pointermove', onMove);
                window.addEventListener('pointerup', onUp);
              }}
              className="h-6 bg-slate-950 border border-slate-800 rounded relative cursor-ew-resize select-none flex items-center justify-between px-2 text-[10px] font-mono tabular-nums text-slate-500"
              title="Click or drag anywhere to scrub timeline"
            >
              {Array.from({ length: 7 }).map((_, i) => (
                <span key={i}>{fmtTimecode((totalSec * i) / 6)}</span>
              ))}
              {/* Cyan Playhead Needle */}
              <div
                style={{ left: `${Math.min(100, Math.max(0, (playheadSec / Math.max(1, totalSec)) * 100))}%` }}
                className="absolute top-0 bottom-0 w-0.5 bg-cyan-400 pointer-events-none z-20"
              >
                <div className="w-2.5 h-2.5 -ml-[4px] -mt-0.5 bg-cyan-400 rounded-sm" />
              </div>
            </div>

            {/* Track V1: Video & Scene Clips */}
            <div className="flex items-stretch gap-1">
              <div className="w-16 shrink-0 bg-slate-950 border border-slate-800 rounded px-2 flex flex-col justify-center text-[10px] font-mono text-slate-400">
                <span className="text-slate-200 font-semibold">V1</span>
                <span>Video</span>
              </div>
              <div className="flex-1 flex gap-1 min-w-0">
                {project.scenes.map((sc, i) => {
                  const pct = (Math.max(2, sc.durationSec || 4) / Math.max(1, totalSec)) * 100;
                  const active = i === selectedSceneIdx;
                  return (
                    <button
                      key={i}
                      type="button"
                      style={{ width: `${pct}%` }}
                      onClick={() => {
                        setSelectedSceneIdx(i);
                        seekTo(sceneOffsets[i]?.start || 0);
                      }}
                      className={`text-left p-2 rounded border transition-colors min-w-[78px] overflow-hidden ${
                        active
                          ? 'bg-cyan-950/60 border-cyan-400 text-white'
                          : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-[10px] font-mono tabular-nums text-cyan-300">
                        <span>0{i + 1}</span>
                        <span>{(sc.durationSec || 4).toFixed(1)}s</span>
                      </div>
                      <div className="text-xs font-medium truncate mt-0.5">{sc.headline}</div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {sc.mediaImage ? 'Photo' : sc.visualStyle || 'aurora'} · {sc.transition || 'dissolve'}
                        {(sc.clipSpeed && sc.clipSpeed !== 1) ? ` · ${sc.clipSpeed}x` : ''}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Track FX1: CapCut Video FX, Speed & OpenArt Style Tags */}
            <div className="flex items-stretch gap-1">
              <div className="w-16 shrink-0 bg-slate-950 border border-slate-800 rounded px-2 flex flex-col justify-center text-[10px] font-mono text-slate-400">
                <span className="text-amber-300 font-semibold">FX1</span>
                <span>Effects</span>
              </div>
              <div className="flex-1 flex gap-1 min-w-0">
                {project.scenes.map((sc, i) => {
                  const pct = (Math.max(2, sc.durationSec || 4) / Math.max(1, totalSec)) * 100;
                  const fxTag = sc.videoFx && sc.videoFx !== 'none' ? sc.videoFx : sc.artStyle || project.artStyle || 'clean';
                  return (
                    <button
                      key={i}
                      type="button"
                      style={{ width: `${pct}%` }}
                      onClick={() => {
                        setSelectedSceneIdx(i);
                        setInspectorTab('effects');
                      }}
                      className={`text-left px-2 py-1 rounded border text-[10px] font-mono truncate min-w-[78px] ${
                        i === selectedSceneIdx
                          ? 'bg-amber-950/30 border-amber-400/60 text-amber-200'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {fxTag}
                      {sc.stickerBadge && sc.stickerBadge !== 'none' ? ` · ${sc.stickerBadge}` : ''}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Track T1: Titles & Subtitles */}
            <div className="flex items-stretch gap-1">
              <div className="w-16 shrink-0 bg-slate-950 border border-slate-800 rounded px-2 flex flex-col justify-center text-[10px] font-mono text-slate-400">
                <span className="text-slate-200 font-semibold">T1</span>
                <span>Titles</span>
              </div>
              <div className="flex-1 flex gap-1 min-w-0">
                {project.scenes.map((sc, i) => {
                  const pct = (Math.max(2, sc.durationSec || 4) / Math.max(1, totalSec)) * 100;
                  return (
                    <button
                      key={i}
                      type="button"
                      style={{ width: `${pct}%` }}
                      onClick={() => {
                        setSelectedSceneIdx(i);
                        setInspectorTab('clip');
                      }}
                      className={`text-left px-2 py-1.5 rounded border text-[11px] truncate min-w-[78px] ${
                        i === selectedSceneIdx
                          ? 'bg-slate-900 border-cyan-500/50 text-slate-100'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {showSubtitles ? sc.subtitle || sc.voiceover : 'Subtitles Muted'}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Track A1: Audio & Voiceover Waveform */}
            <div className="flex items-stretch gap-1">
              <div className="w-16 shrink-0 bg-slate-950 border border-slate-800 rounded px-2 flex flex-col justify-center text-[10px] font-mono text-slate-400">
                <span className="text-slate-200 font-semibold">A1</span>
                <span>Audio</span>
              </div>
              <div className="flex-1 flex gap-1 min-w-0">
                {project.scenes.map((sc, i) => {
                  const pct = (Math.max(2, sc.durationSec || 4) / Math.max(1, totalSec)) * 100;
                  return (
                    <button
                      key={i}
                      type="button"
                      style={{ width: `${pct}%` }}
                      onClick={() => {
                        setSelectedSceneIdx(i);
                        setInspectorTab('audio');
                      }}
                      className={`px-2 py-1.5 rounded border flex flex-col justify-between gap-1 min-w-[78px] overflow-hidden ${
                        i === selectedSceneIdx
                          ? 'bg-emerald-950/30 border-emerald-500/50'
                          : 'bg-slate-950 border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full text-[10px] font-mono text-emerald-300">
                        <span className="truncate">
                          {sc.recordedAudioUrl ? 'Mic Voice' : project.customMusicName ? 'Music Mix' : project.mood || 'Score'}
                        </span>
                      </div>
                      <div className="w-full h-3 flex items-end gap-0.5 opacity-80">
                        {Array.from({ length: 14 }).map((_, b) => {
                          const amp = 25 + Math.abs(Math.sin((i + 1) * 2.1 + b * 0.9)) * 75;
                          return (
                            <span
                              key={b}
                              style={{ height: `${amp}%` }}
                              className="flex-1 bg-emerald-400/70 rounded-xs"
                            />
                          );
                        })}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      <FullscreenVideoModal
        project={project}
        isOpen={isFullscreenOpen}
        onClose={() => setIsFullscreenOpen(false)}
        initialTimeSec={playheadRef.current}
        initialAutoPlay={true}
        aspectRatio={aspect}
        colorGrade={colorGrade}
        hudMode={hudMode}
        showSubtitles={showSubtitles}
        resolution={resolution}
        exportedWebmUrl={exportedWebmUrl}
        onWebmRendered={(url) => setExportedWebmUrl(url)}
      />
    </div>
  );
};
