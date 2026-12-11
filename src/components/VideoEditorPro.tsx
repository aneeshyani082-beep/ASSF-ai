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
  VideoFontStyle,
  VideoFxType,
  VideoGenerationType,
  VideoHudMode,
  VideoMood,
  VideoPalette,
  VideoRealismLens,
  VideoScene,
  VideoSceneSfx,
  VideoStickerBadge,
  VideoTextAnimation,
  VideoTimeOfDay,
  VideoTransition,
  VideoVisualStyle,
  VideoWeatherType,
  VisionSearchShotCard,
} from '../types/edge';
import {
  DEFAULT_VIDEO_COLOR_SETTINGS,
  OPENART_STYLE_PACKS,
  VIDEO_GENERATION_TYPES,
  VISION_REALISM_LENSES,
  applyBeatSyncToProject,
  applyOfflineAiVideoEdit,
  buildExtendedOfflineScenes,
  buildImageToVideoProject,
  buildOfflineVideoProject,
  buildProceduralSceneArtworkSvg,
  buildViralHookVideoProject,
  buildVisionToRealOfflineResult,
  detectColorGradeFromMood,
  enhanceOpenArtDirectorPrompt,
  generateSrtFromProject,
  getSceneAtTime,
  playSingleSceneSfx,
  preloadVideoProjectAssets,
  regenerateClipVisual,
  renderProjectToWebmBlob,
  renderStoryboardContactSheetBlob,
  renderVideoSceneFrame,
  searchVisionBlueprints,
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
  Subtitles,
  LayoutGrid,
  ListVideo,
  FlipHorizontal,
  Search,
  Globe,
  Aperture,
  Plus,
  ExternalLink,
  Image as ImageIcon,
  Ticket,
  RotateCw,
  Check,
  Sun,
} from 'lucide-react';
import { FullscreenVideoModal } from './FullscreenVideoModal';
import {
  COIN_PASS_RENEW_COST,
  JUNIOR_PASS_GRANT_AMOUNT,
  MAX_EDIT_PASS_LIMIT,
} from '../utils/pillowfortGame';

interface VideoEditorProProps {
  isAirGapped: boolean;
  incomingVideo?: BuiltVideoProject | null;
  onClearIncomingVideo?: () => void;
  initialPrompt?: string | null;
  onClearInitialPrompt?: () => void;
  onLogActivity?: (summary: string, category: 'chat' | 'gadget' | 'family' | 'engineering') => void;
  imageEditPasses?: number;
  videoEditPasses?: number;
  userCoins?: number;
  onConsumeEditPass?: (kind: 'image' | 'video', actionLabel?: string) => boolean;
  onRenewPassWithCoins?: (kind: 'image' | 'video' | 'both') => boolean;
  onOpenJuniorForPass?: () => void;
}

type StudioWorkspaceMode = 'video' | 'image';
type ImageFilterPreset =
  | 'natural'
  | 'cartoon-2d'
  | 'anime-glow'
  | 'pixar-3d'
  | 'kodak-35mm'
  | 'cyber-neon'
  | 'noir-bw'
  | 'watercolor';
type ImageAspectCrop = 'original' | '16:9' | '1:1' | '4:3' | '9:16';

const IMAGE_FILTER_PRESETS: Array<{ id: ImageFilterPreset; label: string }> = [
  { id: 'natural', label: 'Natural Pro' },
  { id: 'cartoon-2d', label: 'Cartoonic 2D' },
  { id: 'anime-glow', label: 'Anime Glow' },
  { id: 'pixar-3d', label: '3D Cartoon' },
  { id: 'kodak-35mm', label: 'Kodak 35mm' },
  { id: 'cyber-neon', label: 'Cyber Neon' },
  { id: 'noir-bw', label: 'Noir B&W' },
  { id: 'watercolor', label: 'Watercolor' },
];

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
  imageEditPasses,
  videoEditPasses,
  userCoins = 0,
  onConsumeEditPass,
  onRenewPassWithCoins,
  onOpenJuniorForPass,
}) => {
  const [studioMode, setStudioMode] = useState<StudioWorkspaceMode>('video');
  const [passGateNotice, setPassGateNotice] = useState<'image' | 'video' | null>(null);
  const [project, setProject] = useState<BuiltVideoProject>(INITIAL_PRO_PROJECT);
  const [undoStack, setUndoStack] = useState<BuiltVideoProject[]>([]);
  const [redoStack, setRedoStack] = useState<BuiltVideoProject[]>([]);

  // Image Editor Studio State
  const [imgSrc, setImgSrc] = useState<string | null>(null);
  const [imgFilter, setImgFilter] = useState<ImageFilterPreset>('natural');
  const [imgBrightness, setImgBrightness] = useState<number>(100);
  const [imgContrast, setImgContrast] = useState<number>(104);
  const [imgSaturation, setImgSaturation] = useState<number>(108);
  const [imgWarmth, setImgWarmth] = useState<number>(0);
  const [imgVignette, setImgVignette] = useState<number>(18);
  const [imgAspect, setImgAspect] = useState<ImageAspectCrop>('original');
  const [imgRotation, setImgRotation] = useState<number>(0);
  const [imgFlipH, setImgFlipH] = useState<boolean>(false);
  const [imgOverlayText, setImgOverlayText] = useState<string>('');
  const [imgOverlayColor, setImgOverlayColor] = useState<string>('#22d3ee');
  const [imgOverlayPos, setImgOverlayPos] = useState<'top' | 'center' | 'bottom'>('bottom');
  const [imgAiCommand, setImgAiCommand] = useState<string>('');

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
  const [assetVersion, setAssetVersion] = useState<number>(0);

  // Copilot / Generator State
  const [aiDirectorPrompt, setAiDirectorPrompt] = useState<string>(
    'Cinematic sunrise documentary over Tokyo skyline and Pacific ocean waves'
  );
  const [selectedArtStyle, setSelectedArtStyle] = useState<OpenArtStylePack>('photoreal-cinema');
  const [selectedGenType, setSelectedGenType] = useState<VideoGenerationType>('cartoon-2d');
  const [aiEditCommand, setAiEditCommand] = useState<string>('');
  const [isGeneratingNew, setIsGeneratingNew] = useState<boolean>(false);
  const [isApplyingAiEdit, setIsApplyingAiEdit] = useState<boolean>(false);
  const [isExtending, setIsExtending] = useState<boolean>(false);
  const [isRecordingMic, setIsRecordingMic] = useState<boolean>(false);
  const [isImportingVideo, setIsImportingVideo] = useState<boolean>(false);
  const [bottomViewMode, setBottomViewMode] = useState<'timeline' | 'storyboard'>('timeline');
  const [isRewritingClipIdx, setIsRewritingClipIdx] = useState<number | null>(null);

  // AI Vision-to-Real Search Studio State
  const [visionSearchQuery, setVisionSearchQuery] = useState<string>('');
  const [selectedRealismLens, setSelectedRealismLens] = useState<VideoRealismLens>('imax-65mm');
  const [isSearchingVision, setIsSearchingVision] = useState<boolean>(false);
  const [visionSearchOpen, setVisionSearchOpen] = useState<boolean>(false);
  const [visionSearchResult, setVisionSearchResult] = useState<{
    mode: string;
    groundingSummary: string;
    realismSpec: string;
    sources: Array<{ title: string; uri: string }>;
    shots: VisionSearchShotCard[];
    fullProject: BuiltVideoProject;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgCanvasRef = useRef<HTMLCanvasElement>(null);
  const imageStudioInputRef = useRef<HTMLInputElement>(null);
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

  const requireStudioPass = useCallback(
    (kind: 'image' | 'video', actionLabel: string): boolean => {
      if (!onConsumeEditPass) return true;
      const available = kind === 'image' ? imageEditPasses ?? 0 : videoEditPasses ?? 0;
      if (available <= 0 || !onConsumeEditPass(kind, actionLabel)) {
        setPassGateNotice(kind);
        sound.playAlarmTone();
        showToast(
          `${kind === 'image' ? 'Image' : 'Video'} Edit Pass is empty! Claim free passes from Junior ASSF.`
        );
        return false;
      }
      setPassGateNotice(null);
      return true;
    },
    [imageEditPasses, onConsumeEditPass, showToast, videoEditPasses]
  );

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
      if (normalized.artStyle) setSelectedArtStyle(normalized.artStyle);
      if (normalized.generationType) setSelectedGenType(normalized.generationType);
      setUndoStack([]);
      setRedoStack([]);
      setSelectedSceneIdx(0);
      playheadRef.current = 0;
      setPlayheadSec(0);
      setIsPlaying(false);
      setExportedWebmUrl(null);
      preloadVideoProjectAssets(normalized).then(() => {
        setAssetVersion((v) => v + 1);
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
    preloadVideoProjectAssets(project).then(() => {
      setAssetVersion((v) => v + 1);
    });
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
        if (sc?.sceneSfx && sc.sceneSfx !== 'none') {
          playSingleSceneSfx(sc.sceneSfx, (project.musicVolume ?? 0.7) * 0.85);
        }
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

  // Repaint frame when paused & anything visual or asset load state changes
  useEffect(() => {
    if (!isPlaying) {
      drawFrameAt(playheadRef.current);
    }
  }, [isPlaying, drawFrameAt, playheadSec, assetVersion]);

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

  const handleGenerateFromInsertedImage = useCallback(
    async (imgDataUrl: string, genType: VideoGenerationType, useAiDirector = false) => {
      const spec = VIDEO_GENERATION_TYPES.find((g) => g.id === genType) || VIDEO_GENERATION_TYPES[0];
      if (!requireStudioPass('video', `Image → ${spec.label}`)) return;
      setSelectedGenType(genType);
      setIsPlaying(false);
      sound.playFlashTick();
      setSelectedArtStyle(spec.artStyle);

      const promptHint = aiDirectorPrompt.trim() || project.title || '';
      const instantProj = buildImageToVideoProject(imgDataUrl, genType, promptHint, project.aspectRatio);
      await preloadVideoProjectAssets(instantProj);
      commitProject(instantProj, true);
      setSelectedSceneIdx(0);
      playheadRef.current = 0;
      setPlayheadSec(0);
      setExportedWebmUrl(null);
      lastSpokenSceneRef.current = -1;
      setIsPlaying(true);
      sound.playOtaSuccess();
      showToast(`Image → ${spec.label} ready (${instantProj.scenes.length} clips)`);
      onLogActivity?.(`Created ${spec.label} video from inserted image`, 'engineering');

      if (!useAiDirector || isAirGapped) return;

      setIsGeneratingNew(true);
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), 5500);
      try {
        const res = await fetch('/api/assf/studio', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ac.signal,
          body: JSON.stringify({
            mode: 'video',
            prompt: `${spec.label} animated video from attached image${promptHint ? `: ${promptHint}` : ''}`,
            context: {
              mood: spec.mood,
              artStyle: spec.artStyle,
              generationType: genType,
              sourceImage: imgDataUrl,
            },
          }),
        });
        if (res.ok) {
          const json = await res.json();
          if (Array.isArray(json.data?.scenes) && json.data.scenes.length > 0) {
            const upgraded: BuiltVideoProject = {
              ...instantProj,
              title: json.data.title || instantProj.title,
              directorNotes: json.data.directorNotes || instantProj.directorNotes,
              scenes: json.data.scenes.map((sc: VideoScene, idx: number) => ({
                ...instantProj.scenes[idx % instantProj.scenes.length],
                ...sc,
                mediaImage: imgDataUrl,
                artStyle: spec.artStyle,
                animatedSubject: 'none',
              })),
            };
            await preloadVideoProjectAssets(upgraded);
            commitProject(upgraded, true);
            showToast(`AI upgraded Image → ${spec.label}`);
          }
        }
      } catch {
        // Keep fast offline Image-to-Video build
      } finally {
        clearTimeout(timer);
        setIsGeneratingNew(false);
      }
    },
    [aiDirectorPrompt, commitProject, isAirGapped, onLogActivity, project.aspectRatio, project.title, requireStudioPass, showToast]
  );

  const handleSourceRefPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      if (dataUrl) {
        void handleGenerateFromInsertedImage(dataUrl, selectedGenType, false);
      }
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
    if (!requireStudioPass('video', 'AI Director Film')) return;
    setIsGeneratingNew(true);
    setIsPlaying(false);
    sound.playFlashTick();
    try {
      if (!isAirGapped) {
        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), 5500);
        try {
          const res = await fetch('/api/assf/studio', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: ac.signal,
            body: JSON.stringify({
              mode: 'video',
              prompt,
              context: {
                mood: project.mood,
                artStyle: selectedArtStyle,
                generationType: selectedGenType,
                ...(project.sourceImage ? { sourceImage: project.sourceImage } : {}),
              },
            }),
          });
          if (res.ok) {
            const json = await res.json();
            if (Array.isArray(json.data?.scenes) && json.data.scenes.length > 0) {
              const pack = OPENART_STYLE_PACKS.find((p) => p.id === selectedArtStyle);
              const resolvedStyle: OpenArtStylePack =
                (json.data.artStyle as OpenArtStylePack) || selectedArtStyle;
              const generated: BuiltVideoProject = {
                title: json.data.title || prompt.slice(0, 44),
                aspectRatio: json.data.aspectRatio || aspect,
                mood: json.data.mood || project.mood,
                colorGrade:
                  resolvedStyle !== 'photoreal-cinema' && pack
                    ? pack.grade
                    : json.data.colorGrade || detectColorGradeFromMood(json.data.mood || 'cinematic'),
                hudMode: json.data.hudMode || hudMode,
                artStyle: resolvedStyle,
                generationType: selectedGenType,
                fps: json.data.fps || project.fps || 30,
                musicVolume: project.musicVolume ?? 0.7,
                colorSettings: { ...DEFAULT_VIDEO_COLOR_SETTINGS },
                ...(project.sourceImage ? { sourceImage: project.sourceImage } : {}),
                scenes: json.data.scenes.map((sc: VideoScene) => ({
                  ...sc,
                  artStyle: resolvedStyle,
                  ...(project.sourceImage && !sc.mediaImage ? { mediaImage: project.sourceImage } : {}),
                  transition: sc.transition || 'dissolve',
                  transitionSec: sc.transitionSec ?? 0.55,
                  motionIntensity: sc.motionIntensity ?? 1.0,
                  animatedSubject: project.sourceImage ? 'none' : sc.animatedSubject || 'auto',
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
        } catch {
          // Fast fallback below on timeout or network hiccup
        } finally {
          clearTimeout(timer);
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
    if (!requireStudioPass('video', '9:16 Viral Reel')) return;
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
    if (!requireStudioPass('video', 'AI Video Edit')) return;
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
    if (!requireStudioPass('video', '+2 AI Video Scenes')) return;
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

  const handleDownloadSrt = () => {
    const srtText = generateSrtFromProject(project);
    const blob = new Blob([srtText], { type: 'text/plain;charset=utf-8' });
    triggerBlobDownload(blob, `${slugTitle}.srt`);
    sound.playOtaSuccess();
    showToast(`Exported synchronized captions (${slugTitle}.srt)`);
  };

  const handleDownloadStoryboardPng = async () => {
    sound.playFlashTick();
    const blob = await renderStoryboardContactSheetBlob(project, aspect);
    if (!blob) {
      showToast('Could not generate storyboard sheet');
      return;
    }
    triggerBlobDownload(blob, `${slugTitle}-storyboard.png`);
    sound.playOtaSuccess();
    showToast(`Downloaded Storyboard Contact Sheet (${slugTitle}-storyboard.png)`);
  };

  const handleRewriteSingleClip = async (idx: number) => {
    const sc = project.scenes[idx];
    if (!sc || isRewritingClipIdx !== null) return;
    if (!requireStudioPass('video', `AI Rewrite Clip ${idx + 1}`)) return;
    setIsRewritingClipIdx(idx);
    sound.playFlashTick();
    try {
      if (!isAirGapped) {
        const res = await fetch('/api/assf/video/rewrite-clip', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            projectTitle: project.title,
            scene: sc,
            sceneIdx: idx,
            artStyle: sc.artStyle || project.artStyle || 'photoreal-cinema',
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.clip) {
            commitProject(
              (p) => ({
                ...p,
                scenes: p.scenes.map((item, i) => (i === idx ? { ...item, ...data.clip } : item)),
              }),
              true
            );
            sound.playOtaSuccess();
            showToast(`AI rewrote Clip 0${idx + 1}: "${data.clip.headline}"`);
            return;
          }
        }
      }
      const fallbackPatch = regenerateClipVisual(
        sc,
        project.title,
        idx,
        sc.artStyle || project.artStyle || 'photoreal-cinema'
      );
      commitProject(
        (p) => ({
          ...p,
          scenes: p.scenes.map((item, i) =>
            i === idx
              ? {
                  ...item,
                  ...fallbackPatch,
                  sceneSfx: item.sceneSfx && item.sceneSfx !== 'none' ? item.sceneSfx : 'whoosh',
                  metricBadge: `TAKE ${(fallbackPatch.visualSeed || 2)}`,
                }
              : item
          ),
        }),
        true
      );
      sound.playOtaSuccess();
      showToast(`Refreshed Clip 0${idx + 1} camera & visual style`);
    } finally {
      setIsRewritingClipIdx(null);
    }
  };

  const handleApplyStudioPreset = (
    presetId: 'product-ad' | 'science-explainer' | 'viral-hook' | 'scifi-trailer' | 'cartoon-toon'
  ) => {
    sound.playOtaSuccess();
    const baseTopic = aiDirectorPrompt.trim() || project.title || 'Future AI Device';
    if (presetId === 'cartoon-toon') {
      if (project.sourceImage) {
        void handleGenerateFromInsertedImage(project.sourceImage, 'cartoon-2d', false);
        return;
      }
      const next = buildOfflineVideoProject(`2D Cartoonic animated toon adventure: ${baseTopic}`);
      const toonProj: BuiltVideoProject = {
        ...next,
        artStyle: 'cartoon-2d',
        generationType: 'cartoon-2d',
        colorGrade: 'natural',
        hudMode: 'editorial',
        scenes: next.scenes.map((sc, i) => ({
          ...sc,
          artStyle: 'cartoon-2d',
          videoFx: i === 0 ? 'halftone-pop' : sc.videoFx || 'none',
          textAnimation: 'pop-bounce',
          sceneSfx: i % 2 === 0 ? 'sparkle-chime' : 'whoosh',
        })),
      };
      setSelectedArtStyle('cartoon-2d');
      setSelectedGenType('cartoon-2d');
      commitProject(toonProj, true);
      setSelectedSceneIdx(0);
      seekTo(0);
      setIsPlaying(true);
      showToast('Loaded Cartoonic 2D Toon Video template');
      return;
    }
    if (presetId === 'viral-hook') {
      const next = buildViralHookVideoProject(baseTopic, 'cyberpunk-3d', project.sourceImage);
      next.showAudioBars = true;
      commitProject(next, true);
      showToast('Loaded Viral 9:16 Hook Reel template');
      return;
    }
    const presetConfig: Record<
      'product-ad' | 'science-explainer' | 'scifi-trailer',
      {
        title: string;
        aspect: VideoAspectRatio;
        mood: VideoMood;
        grade: VideoColorGrade;
        artStyle: OpenArtStylePack;
        hud: VideoHudMode;
        font: VideoFontStyle;
        sfx: VideoSceneSfx;
        bars: boolean;
      }
    > = {
      'product-ad': {
        title: `${baseTopic.slice(0, 28)} · Commercial`,
        aspect: '16:9',
        mood: 'upbeat',
        grade: 'teal-orange',
        artStyle: 'pixar-3d',
        hud: 'editorial',
        font: 'modern-sans',
        sfx: 'whoosh',
        bars: true,
      },
      'science-explainer': {
        title: `${baseTopic.slice(0, 28)} · Explainer`,
        aspect: '16:9',
        mood: 'inspiring',
        grade: 'kodak-film',
        artStyle: 'watercolor-ink',
        hud: 'editorial',
        font: 'editorial-serif',
        sfx: 'sparkle-chime',
        bars: false,
      },
      'scifi-trailer': {
        title: `${baseTopic.slice(0, 28)} · Sci-Fi Cut`,
        aspect: '16:9',
        mood: 'cyber',
        grade: 'cyber-neon',
        artStyle: 'hologram-hud',
        hud: 'cinema',
        font: 'cyber-mono',
        sfx: 'impact-boom',
        bars: true,
      },
    };
    const cfg = presetConfig[presetId];
    const generated = buildOfflineVideoProject(baseTopic, project.sourceImage);
    commitProject(
      {
        ...generated,
        title: cfg.title,
        aspectRatio: cfg.aspect,
        mood: cfg.mood,
        colorGrade: cfg.grade,
        artStyle: cfg.artStyle,
        hudMode: cfg.hud,
        showAudioBars: cfg.bars,
        fps: 60,
        scenes: generated.scenes.map((sc, i) => ({
          ...sc,
          artStyle: cfg.artStyle,
          fontStyle: cfg.font,
          sceneSfx: i === 0 ? 'cinema-hit' : cfg.sfx,
          textAnimation: presetId === 'scifi-trailer' ? 'glitch-flicker' : 'fade-up',
          videoFx: presetId === 'scifi-trailer' ? 'letterbox-pulse' : i === 0 ? 'blur-glow' : 'none',
        })),
      },
      true
    );
    setSelectedSceneIdx(0);
    seekTo(0);
    showToast(`Applied Studio Template: ${cfg.title}`);
  };

  // ==================== AI VISION-TO-REAL SEARCH STUDIO ====================
  const filteredVisionPresets = useMemo(
    () => searchVisionBlueprints(visionSearchQuery),
    [visionSearchQuery]
  );

  const loadFullVisionProject = useCallback(
    async (fullProj: BuiltVideoProject, autoPlay = true) => {
      const normalized: BuiltVideoProject = {
        ...fullProj,
        realismBoost: true,
        realismLens: fullProj.realismLens || selectedRealismLens,
        colorSettings: {
          ...DEFAULT_VIDEO_COLOR_SETTINGS,
          ...(fullProj.colorSettings || {}),
          contrast: fullProj.colorSettings?.contrast ?? 108,
          saturation: fullProj.colorSettings?.saturation ?? 112,
          atmosphere: fullProj.colorSettings?.atmosphere ?? 120,
        },
        scenes: fullProj.scenes.map((sc) => ({
          ...sc,
          transition: sc.transition || 'dissolve',
          transitionSec: sc.transitionSec ?? 0.55,
          motionIntensity: sc.motionIntensity ?? 1.05,
          animatedSubject: sc.animatedSubject || 'auto',
          weatherFx: sc.weatherFx || 'none',
          timeOfDay: sc.timeOfDay || 'auto',
          parallaxDepth: sc.parallaxDepth ?? 1.25,
        })),
      };
      await preloadVideoProjectAssets(normalized);
      commitProject(normalized, true);
      setSelectedSceneIdx(0);
      playheadRef.current = 0;
      setPlayheadSec(0);
      setExportedWebmUrl(null);
      if (autoPlay) {
        lastSpokenSceneRef.current = -1;
        setIsPlaying(true);
      }
      sound.playOtaSuccess();
      showToast(`Vision → Real Ready: "${normalized.title}"`);
      onLogActivity?.(`Vision-to-Real film generated: "${normalized.title}"`, 'engineering');
    },
    [commitProject, onLogActivity, selectedRealismLens, showToast]
  );

  const handleRunVisionSearch = async (
    queryOverride?: string,
    autoGeneratePlay = false,
    lensOverride?: VideoRealismLens
  ) => {
    const query = (queryOverride ?? visionSearchQuery).trim() || aiDirectorPrompt.trim();
    const lens = lensOverride || selectedRealismLens;
    if (!query || isSearchingVision) return;
    if (autoGeneratePlay && !requireStudioPass('video', 'Vision → Real Video')) return;

    if (queryOverride !== undefined) setVisionSearchQuery(queryOverride);
    if (lensOverride) setSelectedRealismLens(lensOverride);

    setIsSearchingVision(true);
    setIsPlaying(false);
    sound.playFlashTick();

    try {
      let result: {
        mode: string;
        groundingSummary: string;
        realismSpec: string;
        sources: Array<{ title: string; uri: string }>;
        shots: VisionSearchShotCard[];
        fullProject: BuiltVideoProject;
      } | null = null;

      if (!isAirGapped) {
        const visionAc = new AbortController();
        const visionTimer = setTimeout(() => visionAc.abort(), 7500);
        try {
          const res = await fetch('/api/assf/video/vision-search', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: visionAc.signal,
            body: JSON.stringify({
              query,
              lens,
              aspectRatio: aspect,
              sourceImage: project.sourceImage,
            }),
          });
          if (res.ok) {
            const json = await res.json();
            if (json?.fullProject?.scenes?.length > 0 && Array.isArray(json.shots)) {
              result = {
                mode: json.mode || 'gemini-vision',
                groundingSummary: json.groundingSummary || '',
                realismSpec: json.realismSpec || '',
                sources: Array.isArray(json.sources) ? json.sources : [],
                shots: json.shots,
                fullProject: json.fullProject,
              };
            }
          }
        } catch {
          // Fall back cleanly to deterministic offline synthesis
        } finally {
          clearTimeout(visionTimer);
        }
      }

      if (!result) {
        const offline = buildVisionToRealOfflineResult(query, lens, project.sourceImage);
        result = {
          mode: isAirGapped ? 'offline-airgap' : 'offline-blueprint',
          ...offline,
        };
      }

      setVisionSearchResult(result);
      setAiDirectorPrompt(query);

      if (autoGeneratePlay) {
        await loadFullVisionProject(result.fullProject, true);
      } else {
        await preloadVideoProjectAssets(result.fullProject);
        setVisionSearchOpen(true);
        showToast(`Found ${result.shots.length} Vision-to-Real shots for "${query.slice(0, 28)}"`);
      }
    } finally {
      setIsSearchingVision(false);
    }
  };

  const handleInsertVisionShot = async (shot: VisionSearchShotCard) => {
    const newScene: VideoScene = {
      ...shot.scene,
      title: `Scene 0${selectedSceneIdx + 2} · ${shot.title.slice(0, 20)}`,
    };
    const nextIdx = selectedSceneIdx + 1;
    const nextScenes = [
      ...project.scenes.slice(0, nextIdx),
      newScene,
      ...project.scenes.slice(nextIdx),
    ];
    const nextProj: BuiltVideoProject = {
      ...project,
      realismBoost: true,
      realismLens: selectedRealismLens,
      scenes: nextScenes,
    };
    await preloadVideoProjectAssets(nextProj);
    commitProject(nextProj, true);
    setSelectedSceneIdx(nextIdx);
    const offsetStart = nextScenes
      .slice(0, nextIdx)
      .reduce((acc, s) => acc + Math.max(2, s.durationSec || 4), 0);
    seekTo(offsetStart);
    sound.playOtaSuccess();
    showToast(`Inserted "${shot.title}" into timeline`);
  };

  const handleApplyVisionShotLook = async (shot: VisionSearchShotCard) => {
    const nextProj: BuiltVideoProject = {
      ...project,
      realismBoost: true,
      realismLens: selectedRealismLens,
      scenes: project.scenes.map((sc, idx) =>
        idx === selectedSceneIdx
          ? {
              ...sc,
              palette: shot.scene.palette,
              visualStyle: shot.scene.visualStyle,
              weatherFx: shot.scene.weatherFx,
              timeOfDay: shot.scene.timeOfDay,
              cameraMotion: shot.scene.cameraMotion,
              artStyle: shot.scene.artStyle || 'photoreal-cinema',
              videoFx: shot.scene.videoFx || sc.videoFx,
              sceneSfx: shot.scene.sceneSfx || sc.sceneSfx,
              ...(sc.mediaImage || !shot.scene.sceneArtworkSvg
                ? {}
                : { sceneArtworkSvg: shot.scene.sceneArtworkSvg }),
            }
          : sc
      ),
    };
    await preloadVideoProjectAssets(nextProj);
    commitProject(nextProj, true);
    sound.playFlashTick();
    showToast(`Applied Vision Realism look to Clip 0${selectedSceneIdx + 1}`);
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

  // ==================== IMAGE EDITOR STUDIO ====================
  const activeImageSource =
    imgSrc || project.sourceImage || project.scenes[selectedSceneIdx]?.mediaImage || null;

  const drawImageStudioCanvas = useCallback(
    (targetCanvas: HTMLCanvasElement | null) => {
      if (!targetCanvas) return;
      const ctx = targetCanvas.getContext('2d');
      if (!ctx) return;

      const dims: Record<ImageAspectCrop, { w: number; h: number }> = {
        original: { w: 1280, h: 720 },
        '16:9': { w: 1280, h: 720 },
        '1:1': { w: 960, h: 960 },
        '4:3': { w: 1080, h: 810 },
        '9:16': { w: 720, h: 1280 },
      };

      const renderImageOrFallback = (loadedImg?: HTMLImageElement) => {
        let cw = dims[imgAspect].w;
        let ch = dims[imgAspect].h;
        if (imgAspect === 'original' && loadedImg && loadedImg.naturalWidth && loadedImg.naturalHeight) {
          const ratio = loadedImg.naturalWidth / loadedImg.naturalHeight;
          cw = 1280;
          ch = Math.max(480, Math.min(1440, Math.round(cw / ratio)));
        }
        if (targetCanvas.width !== cw || targetCanvas.height !== ch) {
          targetCanvas.width = cw;
          targetCanvas.height = ch;
        }

        ctx.clearRect(0, 0, cw, ch);
        ctx.fillStyle = '#020617';
        ctx.fillRect(0, 0, cw, ch);

        const filterParts: string[] = [
          `brightness(${imgBrightness}%)`,
          `contrast(${imgContrast}%)`,
          `saturate(${imgSaturation}%)`,
        ];
        if (imgFilter === 'cartoon-2d') {
          filterParts.push('contrast(124%) saturate(135%)');
        } else if (imgFilter === 'anime-glow') {
          filterParts.push('brightness(106%) saturate(132%) hue-rotate(-6deg)');
        } else if (imgFilter === 'pixar-3d') {
          filterParts.push('contrast(112%) saturate(126%)');
        } else if (imgFilter === 'kodak-35mm') {
          filterParts.push('sepia(14%) contrast(110%) saturate(112%)');
        } else if (imgFilter === 'cyber-neon') {
          filterParts.push('contrast(122%) saturate(148%) hue-rotate(8deg)');
        } else if (imgFilter === 'noir-bw') {
          filterParts.push('grayscale(100%) contrast(130%)');
        } else if (imgFilter === 'watercolor') {
          filterParts.push('brightness(108%) contrast(94%) saturate(118%) blur(0.4px)');
        }
        if (imgWarmth > 0) {
          filterParts.push(`sepia(${Math.min(45, imgWarmth)}%)`);
        }

        ctx.save();
        ctx.filter = filterParts.join(' ');
        ctx.translate(cw / 2, ch / 2);
        ctx.rotate((imgRotation * Math.PI) / 180);
        if (imgFlipH) ctx.scale(-1, 1);

        if (loadedImg && loadedImg.naturalWidth > 0) {
          const rotated = imgRotation % 180 !== 0;
          const drawW = rotated ? ch : cw;
          const drawH = rotated ? cw : ch;
          const imgRatio = loadedImg.naturalWidth / loadedImg.naturalHeight;
          const boxRatio = drawW / drawH;
          let rw = drawW;
          let rh = drawH;
          if (imgRatio > boxRatio) {
            rh = drawH;
            rw = drawH * imgRatio;
          } else {
            rw = drawW;
            rh = drawW / imgRatio;
          }
          ctx.drawImage(loadedImg, -rw / 2, -rh / 2, rw, rh);
        } else {
          // Styled procedural preview canvas when no photo uploaded yet
          const grad = ctx.createLinearGradient(-cw / 2, -ch / 2, cw / 2, ch / 2);
          grad.addColorStop(0, '#0f172a');
          grad.addColorStop(0.5, '#0e7490');
          grad.addColorStop(1, '#312e81');
          ctx.fillStyle = grad;
          ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
          ctx.filter = 'none';
          ctx.fillStyle = '#e2e8f0';
          ctx.font = 'bold 34px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('ASSF Image Edit Studio', 0, -18);
          ctx.fillStyle = '#94a3b8';
          ctx.font = '18px monospace';
          ctx.fillText('Upload any image or capture a video frame to start editing', 0, 22);
        }
        ctx.restore();

        // Warmth cool shift overlay
        if (imgWarmth < 0) {
          ctx.save();
          ctx.fillStyle = `rgba(56, 189, 248, ${Math.min(0.26, Math.abs(imgWarmth) * 0.005)})`;
          ctx.fillRect(0, 0, cw, ch);
          ctx.restore();
        } else if (imgWarmth > 0) {
          ctx.save();
          ctx.fillStyle = `rgba(251, 146, 60, ${Math.min(0.22, imgWarmth * 0.004)})`;
          ctx.fillRect(0, 0, cw, ch);
          ctx.restore();
        }

        // Cartoonic 2D Cel Frame Border
        if (imgFilter === 'cartoon-2d') {
          ctx.save();
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = Math.max(8, Math.round(cw * 0.01));
          ctx.strokeRect(0, 0, cw, ch);
          ctx.restore();
        }

        // Vignette
        if (imgVignette > 0) {
          const vg = ctx.createRadialGradient(cw / 2, ch / 2, cw * 0.25, cw / 2, ch / 2, cw * 0.72);
          vg.addColorStop(0, 'rgba(0,0,0,0)');
          vg.addColorStop(1, `rgba(2,6,23,${Math.min(0.85, imgVignette / 95)})`);
          ctx.fillStyle = vg;
          ctx.fillRect(0, 0, cw, ch);
        }

        // Optional Sticker Text Overlay
        if (imgOverlayText.trim()) {
          ctx.save();
          const fontSize = Math.max(26, Math.round(cw * 0.045));
          ctx.font = `900 ${fontSize}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const yPos = imgOverlayPos === 'top' ? ch * 0.14 : imgOverlayPos === 'center' ? ch * 0.5 : ch * 0.86;
          ctx.lineWidth = Math.max(4, Math.round(fontSize * 0.16));
          ctx.strokeStyle = '#020617';
          ctx.strokeText(imgOverlayText.trim(), cw / 2, yPos);
          ctx.fillStyle = imgOverlayColor;
          ctx.fillText(imgOverlayText.trim(), cw / 2, yPos);
          ctx.restore();
        }
      };

      if (activeImageSource) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => renderImageOrFallback(img);
        img.onerror = () => renderImageOrFallback();
        img.src = activeImageSource;
      } else {
        renderImageOrFallback();
      }
    },
    [
      activeImageSource,
      imgAspect,
      imgBrightness,
      imgContrast,
      imgFilter,
      imgFlipH,
      imgOverlayColor,
      imgOverlayPos,
      imgOverlayText,
      imgRotation,
      imgSaturation,
      imgVignette,
      imgWarmth,
    ]
  );

  useEffect(() => {
    if (studioMode !== 'image') return;
    drawImageStudioCanvas(imgCanvasRef.current);
  }, [studioMode, drawImageStudioCanvas]);

  const handleImageStudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      if (dataUrl) {
        setImgSrc(dataUrl);
        setStudioMode('image');
        sound.playOtaSuccess();
        showToast(`Loaded "${file.name}" into Image Editor Studio`);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCaptureVideoFrameToImageStudio = () => {
    const vc = canvasRef.current;
    if (vc && vc.width > 0 && vc.height > 0) {
      try {
        const snapUrl = vc.toDataURL('image/png');
        setImgSrc(snapUrl);
        setStudioMode('image');
        sound.playFlashTick();
        showToast('Captured live video frame into Image Editor');
        return;
      } catch {
        // Fallback to sourceImage below
      }
    }
    if (project.sourceImage || project.scenes[selectedSceneIdx]?.mediaImage) {
      setImgSrc(project.sourceImage || project.scenes[selectedSceneIdx]?.mediaImage || null);
    }
    setStudioMode('image');
  };

  const handleApplyImageStudioEdit = (mode: 'retouch' | 'cartoon' | 'commit', customInstruction?: string) => {
    if (!requireStudioPass('image', mode === 'cartoon' ? 'Cartoonic 2D Image Edit' : 'Image AI Retouch')) {
      return;
    }
    const cmd = (customInstruction ?? imgAiCommand).toLowerCase();
    if (mode === 'cartoon' || cmd.includes('cartoon') || cmd.includes('toon')) {
      setImgFilter('cartoon-2d');
      setImgContrast(122);
      setImgSaturation(134);
      setImgBrightness(104);
      showToast('Applied Cartoonic 2D Toon Image Pass (-1 Image Pass)');
    } else if (cmd.includes('anime')) {
      setImgFilter('anime-glow');
      setImgBrightness(106);
      setImgSaturation(130);
      showToast('Applied Anime Glow Image Pass (-1 Image Pass)');
    } else if (cmd.includes('noir') || cmd.includes('black') || cmd.includes('b&w')) {
      setImgFilter('noir-bw');
      setImgContrast(128);
      showToast('Applied Noir Cinema B&W (-1 Image Pass)');
    } else if (cmd.includes('cyber') || cmd.includes('neon')) {
      setImgFilter('cyber-neon');
      setImgSaturation(140);
      setImgContrast(118);
      showToast('Applied Cyber Neon Look (-1 Image Pass)');
    } else if (mode === 'retouch') {
      setImgBrightness(106);
      setImgContrast(112);
      setImgSaturation(118);
      setImgVignette(22);
      showToast('Applied Pro Clarity Retouch (-1 Image Pass)');
    } else {
      const c = imgCanvasRef.current;
      if (c) {
        const editedUrl = c.toDataURL('image/png');
        commitProject(
          (p) => ({
            ...p,
            sourceImage: editedUrl,
            scenes: p.scenes.map((sc, i) => (i === selectedSceneIdx ? { ...sc, mediaImage: editedUrl } : sc)),
          }),
          true
        );
        showToast('Stamped edited image onto project (-1 Image Pass)');
      }
    }
    sound.playOtaSuccess();
    onLogActivity?.('Edited image using Junior ASSF Image Edit Pass', 'engineering');
  };

  const handleDownloadEditedImage = async (target: 'png' | 'jpg' | 'gallery') => {
    const c = imgCanvasRef.current;
    if (!c) return;
    drawImageStudioCanvas(c);
    const mime = target === 'jpg' ? 'image/jpeg' : 'image/png';
    const ext = target === 'jpg' ? 'jpg' : 'png';
    const blob = await canvasToBlob(c, mime, 0.96);
    const filename = `${slugTitle}-edited.${ext}`;
    if (target === 'gallery') {
      const mode = await saveMediaToGalleryOrFile(blob, filename, `${project.title} Image`, true);
      showToast(mode === 'shared-gallery' ? 'Sent edited image to Gallery / Photos' : `Saved ${filename}`);
    } else {
      triggerBlobDownload(blob, filename);
      showToast(`Downloaded ${filename}`);
    }
    sound.playOtaSuccess();
  };

  const handleSendEditedImageToVideo = async () => {
    const c = imgCanvasRef.current;
    if (!c) return;
    drawImageStudioCanvas(c);
    const editedUrl = c.toDataURL('image/png');
    setStudioMode('video');
    const targetType: VideoGenerationType =
      imgFilter === 'cartoon-2d'
        ? 'cartoon-2d'
        : imgFilter === 'anime-glow'
        ? 'anime-studio'
        : imgFilter === 'pixar-3d'
        ? 'pixar-3d'
        : imgFilter === 'cyber-neon'
        ? 'cyberpunk-3d'
        : selectedGenType;
    await handleGenerateFromInsertedImage(editedUrl, targetType, false);
  };

  return (
    <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden flex flex-col">
      {/* Hidden File Inputs */}
      <input ref={imageStudioInputRef} type="file" accept="image/*" onChange={handleImageStudioUpload} className="hidden" />
      <input ref={scenePhotoInputRef} type="file" accept="image/*" onChange={handleScenePhotoUpload} className="hidden" />
      <input ref={sourceRefPhotoInputRef} type="file" accept="image/*" onChange={handleSourceRefPhotoUpload} className="hidden" />
      <input ref={videoFileInputRef} type="file" accept="video/*,.mp4,.webm,.mov" onChange={handleUserVideoUpload} className="hidden" />
      <input ref={customMusicInputRef} type="file" accept="audio/*" onChange={handleCustomMusicUpload} className="hidden" />
      <input ref={projectJsonInputRef} type="file" accept=".json,.assf.json" onChange={handleLoadProjectFile} className="hidden" />

      {/* Top Studio Mode & Junior ASSF Edit Pass Bar ("in the above") */}
      <div className="px-4 py-2 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setStudioMode('video')}
            className={`px-3 py-1 rounded-md font-bold flex items-center gap-1.5 transition-colors ${
              studioMode === 'video'
                ? 'bg-cyan-400 text-slate-950'
                : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>Video Studio</span>
          </button>
          <button
            type="button"
            onClick={() => setStudioMode('image')}
            className={`px-3 py-1 rounded-md font-bold flex items-center gap-1.5 transition-colors ${
              studioMode === 'image'
                ? 'bg-emerald-400 text-slate-950'
                : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Image Editor</span>
          </button>
        </div>

        {(videoEditPasses !== undefined || imageEditPasses !== undefined) && (
          <div className="flex flex-wrap items-center gap-2">
            {imageEditPasses !== undefined && (
              <span
                className={`px-2.5 py-1 rounded-md border flex items-center gap-1.5 tabular-nums font-bold ${
                  imageEditPasses > 0
                    ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                    : 'bg-rose-950/70 border-rose-500/60 text-rose-300 animate-pulse'
                }`}
              >
                <Ticket className="w-3.5 h-3.5" />
                <span>Image Pass: {imageEditPasses}/{MAX_EDIT_PASS_LIMIT}</span>
              </span>
            )}
            {videoEditPasses !== undefined && (
              <span
                className={`px-2.5 py-1 rounded-md border flex items-center gap-1.5 tabular-nums font-bold ${
                  videoEditPasses > 0
                    ? 'bg-violet-950/60 border-violet-500/40 text-violet-200'
                    : 'bg-rose-950/70 border-rose-500/60 text-rose-300 animate-pulse'
                }`}
              >
                <Ticket className="w-3.5 h-3.5" />
                <span>Video Pass: {videoEditPasses}/{MAX_EDIT_PASS_LIMIT}</span>
              </span>
            )}
            {onOpenJuniorForPass && (
              <button
                type="button"
                onClick={() => {
                  sound.playFlashTick();
                  onOpenJuniorForPass();
                }}
                className="px-2.5 py-1 rounded-md bg-gradient-to-r from-amber-400 to-cyan-400 hover:from-amber-300 hover:to-cyan-300 text-slate-950 font-extrabold flex items-center gap-1"
                title="Claim free Image & Video Edit Passes directly from Junior ASSF"
              >
                <Sparkles className="w-3 h-3" />
                <span>Get Pass (Junior ASSF)</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Top Studio Header Bar */}
      <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center text-cyan-400 shrink-0">
            {studioMode === 'image' ? <ImageIcon className="w-4 h-4 text-emerald-400" /> : <Film className="w-4 h-4" />}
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
              {studioMode === 'image' ? (
                <>
                  <span>Image Studio</span>
                  <span aria-hidden="true">·</span>
                  <span>{IMAGE_FILTER_PRESETS.find((f) => f.id === imgFilter)?.label}</span>
                  <span aria-hidden="true">·</span>
                  <span>{imgAspect}</span>
                </>
              ) : (
                <>
                  <span>{project.scenes.length} Clips</span>
                  <span aria-hidden="true">·</span>
                  <span>{totalSec.toFixed(1)}s</span>
                  <span aria-hidden="true">·</span>
                  <span>{aspect}</span>
                  <span aria-hidden="true">·</span>
                  <span>{resolution} {project.fps || 30}fps</span>
                </>
              )}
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
            onClick={() => sourceRefPhotoInputRef.current?.click()}
            className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/60 hover:border-amber-300 text-amber-200 text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            title="Insert an image to turn it into a Cartoonic, Anime, 3D Cartoon, or Cinematic Video"
          >
            <ImageIcon className="w-3.5 h-3.5 text-amber-300" />
            <span>Insert Image → Video</span>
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
            onClick={handleDownloadSrt}
            className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 hover:border-cyan-400/50 text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0"
            title="Export Subtitles Track (.SRT)"
          >
            <Subtitles className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">.SRT</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadStoryboardPng}
            className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 hover:border-cyan-400/50 text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0"
            title="Export Visual Director Storyboard Contact Sheet (.PNG)"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-violet-400" />
            <span className="hidden lg:inline">Storyboard</span>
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

      {/* Inline Junior ASSF Pass Gate Alert */}
      {passGateNotice && (
        <div className="px-4 py-2.5 bg-rose-950/60 border-b border-rose-500/50 text-xs font-mono flex flex-wrap items-center justify-between gap-2 text-rose-200">
          <div className="flex items-center gap-2">
            <Ticket className="w-4 h-4 text-rose-400 shrink-0" />
            <span>
              Your <strong>{passGateNotice === 'image' ? 'Image Edit Pass' : 'Video Edit Pass'}</strong> is 0/{MAX_EDIT_PASS_LIMIT}. Claim a free +{JUNIOR_PASS_GRANT_AMOUNT} Pass from Junior ASSF or renew with Coins!
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenJuniorForPass && (
              <button
                type="button"
                onClick={() => {
                  setPassGateNotice(null);
                  onOpenJuniorForPass();
                }}
                className="px-3 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold"
              >
                Get Free Pass from Junior ASSF
              </button>
            )}
            {onRenewPassWithCoins && (
              <button
                type="button"
                onClick={() => {
                  if (userCoins < COIN_PASS_RENEW_COST) {
                    onOpenJuniorForPass?.();
                    return;
                  }
                  if (onRenewPassWithCoins(passGateNotice)) {
                    sound.playOtaSuccess();
                    setPassGateNotice(null);
                    showToast(`Renewed +${JUNIOR_PASS_GRANT_AMOUNT} ${passGateNotice === 'image' ? 'Image' : 'Video'} Passes!`);
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold"
              >
                {userCoins >= COIN_PASS_RENEW_COST
                  ? `Renew +${JUNIOR_PASS_GRANT_AMOUNT} (${COIN_PASS_RENEW_COST} Coins)`
                  : `Need ${COIN_PASS_RENEW_COST} Coins`}
              </button>
            )}
            <button
              type="button"
              onClick={() => setPassGateNotice(null)}
              className="p-1 text-slate-300 hover:text-white"
              aria-label="Dismiss pass alert"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {studioMode === 'image' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-slate-800">
          {/* Left 7 Cols: Image Studio Live Canvas */}
          <div className="lg:col-span-7 p-4 bg-slate-950 flex flex-col justify-between gap-3 border-b lg:border-b-0 lg:border-r border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-mono text-emerald-300 font-semibold">
                <ImageIcon className="w-4 h-4" />
                <span>ASSF Image Editor Studio</span>
                <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-[10px] text-slate-300">
                  Pass Cost: 1 Image Pass / AI Edit
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => imageStudioInputRef.current?.click()}
                  className="px-2.5 py-1 rounded bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-[11px] flex items-center gap-1"
                >
                  <Upload className="w-3 h-3" />
                  <span>Upload Image</span>
                </button>
                <button
                  type="button"
                  onClick={handleCaptureVideoFrameToImageStudio}
                  className="px-2.5 py-1 rounded bg-slate-900 border border-slate-700 hover:border-cyan-400 text-cyan-300 text-[11px] flex items-center gap-1"
                >
                  <Camera className="w-3 h-3" />
                  <span>Grab Video Frame</span>
                </button>
              </div>
            </div>

            <div className="bg-black/70 border border-slate-800 rounded-lg p-3 flex items-center justify-center min-h-[320px] sm:min-h-[400px]">
              <canvas
                ref={imgCanvasRef}
                className="max-h-[400px] w-auto max-w-full rounded border border-slate-800 shadow-2xl"
              />
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleDownloadEditedImage('png')}
                  className="px-2.5 py-1.5 rounded bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Save .PNG</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadEditedImage('jpg')}
                  className="px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 hover:border-cyan-400 text-slate-200 font-semibold flex items-center gap-1"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>.JPG</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadEditedImage('gallery')}
                  className="px-2.5 py-1.5 rounded bg-slate-950 border border-emerald-500/50 hover:border-emerald-400 text-emerald-300 font-semibold flex items-center gap-1"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Gallery</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleSendEditedImageToVideo}
                className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-amber-400 to-violet-400 hover:from-amber-300 hover:to-violet-300 text-slate-950 font-extrabold flex items-center gap-1.5"
                title="Animate your edited image into a Cartoonic / Cinema video (-1 Video Pass)"
              >
                <Film className="w-3.5 h-3.5" />
                <span>Send Edited Image → Video (-1 Video Pass)</span>
              </button>
            </div>
          </div>

          {/* Right 5 Cols: Image Editor Pro Inspector */}
          <div className="lg:col-span-5 bg-slate-900/50 p-4 space-y-4 overflow-y-auto max-h-[580px] text-xs">
            <div className="p-3 rounded-lg bg-slate-950 border border-emerald-500/35 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>AI Image Edit Pass Tools</span>
                </span>
                <span className="text-[10px] font-mono text-slate-400">-1 Image Pass each</span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={imgAiCommand}
                  onChange={(e) => setImgAiCommand(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && imgAiCommand.trim()) {
                      handleApplyImageStudioEdit('retouch', imgAiCommand);
                    }
                  }}
                  placeholder="Describe edit: e.g. Cartoonic 2D outline, Cyber neon glow, Noir..."
                  className="flex-1 bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-white text-xs focus:outline-none focus:border-emerald-400"
                />
                <button
                  type="button"
                  onClick={() => handleApplyImageStudioEdit('retouch', imgAiCommand)}
                  className="px-3 py-1.5 rounded bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold shrink-0"
                >
                  Apply Pass
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleApplyImageStudioEdit('retouch')}
                  className="px-2.5 py-1 rounded bg-slate-900 border border-emerald-500/40 hover:border-emerald-400 text-emerald-200 font-semibold"
                >
                  AI Pro Retouch (-1 Pass)
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyImageStudioEdit('cartoon')}
                  className="px-2.5 py-1 rounded bg-amber-500/20 border border-amber-400/60 hover:border-amber-300 text-amber-200 font-semibold"
                >
                  Cartoonic 2D Toon (-1 Pass)
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyImageStudioEdit('commit')}
                  className="px-2.5 py-1 rounded bg-cyan-950/70 border border-cyan-500/50 hover:border-cyan-400 text-cyan-200 font-semibold flex items-center gap-1"
                >
                  <Check className="w-3 h-3" />
                  <span>Stamp to Project (-1 Pass)</span>
                </button>
              </div>
            </div>

            {/* Filter Packs */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-mono uppercase text-slate-400">Look &amp; Style Presets</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {IMAGE_FILTER_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setImgFilter(preset.id);
                      sound.playFlashTick();
                    }}
                    className={`px-2 py-1.5 rounded border text-[11px] font-semibold transition-colors ${
                      imgFilter === preset.id
                        ? 'bg-emerald-400 text-slate-950 border-emerald-300'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Crop, Rotate & Flip */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-mono uppercase text-slate-400">Crop Aspect &amp; Geometry</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['original', '16:9', '1:1', '4:3', '9:16'] as ImageAspectCrop[]).map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => setImgAspect(a)}
                    className={`px-2.5 py-1 rounded border text-[11px] font-mono ${
                      imgAspect === a
                        ? 'bg-cyan-400 text-slate-950 border-cyan-300 font-bold'
                        : 'bg-slate-950 border-slate-800 text-slate-300'
                    }`}
                  >
                    {a}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setImgRotation((r) => (r + 90) % 360)}
                  className="px-2.5 py-1 rounded bg-slate-950 border border-slate-800 hover:border-cyan-400 text-slate-200 flex items-center gap-1"
                >
                  <RotateCw className="w-3 h-3" />
                  <span>{imgRotation}°</span>
                </button>
                <button
                  type="button"
                  onClick={() => setImgFlipH((f) => !f)}
                  className={`px-2.5 py-1 rounded border flex items-center gap-1 ${
                    imgFlipH ? 'bg-cyan-950/60 border-cyan-400 text-cyan-200' : 'bg-slate-950 border-slate-800 text-slate-300'
                  }`}
                >
                  <FlipHorizontal className="w-3 h-3" />
                  <span>Flip</span>
                </button>
              </div>
            </div>

            {/* Color & Light Sliders */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg bg-slate-950 border border-slate-800">
              <label className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-300">
                  <span className="flex items-center gap-1"><Sun className="w-3 h-3 text-amber-400" /> Brightness</span>
                  <span className="font-mono">{imgBrightness}%</span>
                </div>
                <input type="range" min={60} max={150} value={imgBrightness} onChange={(e) => setImgBrightness(Number(e.target.value))} className="w-full accent-cyan-400" />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-300">
                  <span>Contrast</span>
                  <span className="font-mono">{imgContrast}%</span>
                </div>
                <input type="range" min={60} max={160} value={imgContrast} onChange={(e) => setImgContrast(Number(e.target.value))} className="w-full accent-cyan-400" />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-300">
                  <span>Saturation</span>
                  <span className="font-mono">{imgSaturation}%</span>
                </div>
                <input type="range" min={0} max={180} value={imgSaturation} onChange={(e) => setImgSaturation(Number(e.target.value))} className="w-full accent-emerald-400" />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-300">
                  <span>Warmth / Cool</span>
                  <span className="font-mono">{imgWarmth > 0 ? `+${imgWarmth}` : imgWarmth}</span>
                </div>
                <input type="range" min={-40} max={40} value={imgWarmth} onChange={(e) => setImgWarmth(Number(e.target.value))} className="w-full accent-amber-400" />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <div className="flex justify-between text-[11px] text-slate-300">
                  <span>Cinema Vignette</span>
                  <span className="font-mono">{imgVignette}%</span>
                </div>
                <input type="range" min={0} max={80} value={imgVignette} onChange={(e) => setImgVignette(Number(e.target.value))} className="w-full accent-violet-400" />
              </label>
            </div>

            {/* Text Sticker Overlay */}
            <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono uppercase text-slate-400">Text Title Overlay</span>
                <button
                  type="button"
                  onClick={() => {
                    setImgFilter('natural');
                    setImgBrightness(100);
                    setImgContrast(104);
                    setImgSaturation(108);
                    setImgWarmth(0);
                    setImgVignette(18);
                    setImgAspect('original');
                    setImgRotation(0);
                    setImgFlipH(false);
                    setImgOverlayText('');
                  }}
                  className="text-[11px] text-slate-400 hover:text-white underline"
                >
                  Reset Image Edits
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={imgOverlayText}
                  onChange={(e) => setImgOverlayText(e.target.value)}
                  placeholder="Optional title / caption on photo..."
                  className="flex-1 bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-white text-xs focus:outline-none focus:border-cyan-400"
                />
                <input
                  type="color"
                  value={imgOverlayColor}
                  onChange={(e) => setImgOverlayColor(e.target.value)}
                  aria-label="Text overlay color"
                  className="w-8 h-8 rounded bg-slate-900 border border-slate-700 cursor-pointer"
                />
              </div>
              <div className="flex gap-1.5">
                {(['top', 'center', 'bottom'] as const).map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => setImgOverlayPos(pos)}
                    className={`flex-1 py-1 rounded border capitalize text-[11px] ${
                      imgOverlayPos === pos
                        ? 'bg-cyan-400 text-slate-950 border-cyan-300 font-bold'
                        : 'bg-slate-900 border-slate-800 text-slate-300'
                    }`}
                  >
                    {pos}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <>
      {/* AI Vision-to-Real Search Studio Bar */}
      <div className="px-4 py-3 bg-slate-900/75 border-b border-slate-800 space-y-2.5">
        <div className="flex flex-col md:flex-row md:items-center gap-2">
          <div className="relative flex-1 min-w-0 flex items-center">
            <Search className="w-4 h-4 text-cyan-400 absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={visionSearchQuery}
              onChange={(e) => setVisionSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleRunVisionSearch(undefined, false);
                }
              }}
              placeholder="Search any AI video vision to make real (e.g., Tokyo neon rain chase, Starship launch, Himalayas drone)..."
              aria-label="Search AI Video Vision"
              className="w-full pl-9 pr-8 py-2 rounded-lg bg-slate-950 border border-slate-700/90 hover:border-slate-600 focus:border-cyan-400 focus:outline-none text-xs text-white placeholder-slate-400"
            />
            {visionSearchQuery && (
              <button
                type="button"
                onClick={() => setVisionSearchQuery('')}
                className="absolute right-2.5 text-slate-400 hover:text-white"
                aria-label="Clear search query"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-800">
              <Aperture className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <select
                value={selectedRealismLens}
                onChange={(e) => setSelectedRealismLens(e.target.value as VideoRealismLens)}
                aria-label="Camera Realism Lens"
                className="bg-transparent text-[11px] font-medium text-slate-200 focus:outline-none"
              >
                {VISION_REALISM_LENSES.map((lens) => (
                  <option key={lens.id} value={lens.id} className="bg-slate-950 text-slate-100">
                    {lens.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => handleRunVisionSearch(undefined, false)}
              disabled={isSearchingVision}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-cyan-500/60 hover:border-cyan-400 text-cyan-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
              title="Search grounded real-world visual references & extract multi-camera shots"
            >
              {isSearchingVision ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5 text-cyan-400" />}
              <span>{isSearchingVision ? 'Searching...' : 'Search Vision'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleRunVisionSearch(undefined, true)}
              disabled={isSearchingVision}
              className="px-3.5 py-2 rounded-lg bg-gradient-to-r from-cyan-400 to-emerald-400 hover:from-cyan-300 hover:to-emerald-300 text-slate-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
              title="Generate realistic AI film immediately from your searched vision"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Vision → Real</span>
            </button>
          </div>
        </div>

        {/* Trending / Filtered Vision Blueprint Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-[11px]">
          <span className="text-slate-400 font-mono uppercase text-[10px] shrink-0 mr-1">
            {visionSearchQuery.trim() ? 'Matches:' : 'Visions:'}
          </span>
          {filteredVisionPresets.slice(0, 6).map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleRunVisionSearch(preset.query, true, preset.lens)}
              className="px-2.5 py-1 rounded-md bg-slate-950 border border-slate-800 hover:border-cyan-400/70 text-slate-300 hover:text-cyan-200 whitespace-nowrap shrink-0 transition-colors"
              title={preset.query}
            >
              {preset.label}
            </button>
          ))}
          {visionSearchResult && (
            <button
              type="button"
              onClick={() => setVisionSearchOpen((o) => !o)}
              className="ml-auto px-2.5 py-1 rounded-md bg-cyan-950/60 border border-cyan-500/50 text-cyan-300 whitespace-nowrap shrink-0"
            >
              {visionSearchOpen ? 'Hide Search Results' : `View ${visionSearchResult.shots.length} Searched Shots`}
            </button>
          )}
        </div>

        {/* Image → Video Type Generation Studio Bar (Supports Cartoonic 2D Toon, Anime, 3D Cartoon & More) */}
        <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => sourceRefPhotoInputRef.current?.click()}
            className="px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            title="Insert any photo to generate a Cartoonic, Anime, 3D Cartoon, or Cinema Video"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>{project.sourceImage ? 'Change Photo' : 'Insert Image'}</span>
          </button>

          {project.sourceImage && (
            <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-950 border border-amber-400/50 shrink-0">
              <img
                src={project.sourceImage}
                alt="Inserted source frame"
                className="w-6 h-6 rounded object-cover border border-slate-700"
              />
              <button
                type="button"
                onClick={() => handleGenerateFromInsertedImage(project.sourceImage!, selectedGenType, true)}
                disabled={isGeneratingNew}
                className="text-[11px] font-semibold text-amber-300 hover:text-amber-200 px-1 disabled:opacity-50"
                title="AI-upgrade captions, story & pacing for your inserted image"
              >
                {isGeneratingNew ? 'AI Upgrading...' : 'AI Upgrade'}
              </button>
              <button
                type="button"
                onClick={() => commitProject((p) => ({ ...p, sourceImage: undefined }), true)}
                className="text-slate-400 hover:text-rose-400"
                aria-label="Clear inserted image"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          <span className="text-[10px] font-mono uppercase text-slate-400 shrink-0">
            Video Type:
          </span>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 flex-1 min-w-0">
            {VIDEO_GENERATION_TYPES.map((g) => {
              const active = selectedGenType === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    setSelectedGenType(g.id);
                    setSelectedArtStyle(g.artStyle);
                    if (project.sourceImage) {
                      void handleGenerateFromInsertedImage(project.sourceImage, g.id, false);
                    } else {
                      sound.playFlashTick();
                      const topic = aiDirectorPrompt.trim() || project.title || 'Future Story';
                      if (g.id === 'cartoon-2d') {
                        handleApplyStudioPreset('cartoon-toon');
                      } else if (g.id === 'viral-reel') {
                        handleApplyStudioPreset('viral-hook');
                      } else {
                        const base = buildOfflineVideoProject(`${g.label}: ${topic}`);
                        commitProject(
                          {
                            ...base,
                            aspectRatio: g.aspectRatio,
                            mood: g.mood,
                            artStyle: g.artStyle,
                            generationType: g.id,
                            colorGrade: g.colorGrade,
                            hudMode: g.id === 'product-showcase' ? 'editorial' : 'cinema',
                            fps: g.fps,
                            scenes: base.scenes.map((sc) => ({ ...sc, artStyle: g.artStyle })),
                          },
                          true
                        );
                        setSelectedSceneIdx(0);
                        seekTo(0);
                        setIsPlaying(true);
                        showToast(`Switched Video Type → ${g.label}`);
                      }
                    }
                  }}
                  title={g.desc}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium border whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? g.id === 'cartoon-2d'
                        ? 'bg-amber-400 text-slate-950 border-amber-300 font-bold'
                        : 'bg-cyan-400 text-slate-950 border-cyan-300 font-bold'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
                  }`}
                >
                  {g.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Grounded Vision Search Results Panel */}
        {visionSearchOpen && visionSearchResult && (
          <div className="p-3 rounded-lg bg-slate-950 border border-cyan-500/35 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1 flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="px-2 py-0.5 rounded bg-cyan-950/80 border border-cyan-500/50 text-cyan-300 font-mono">
                    {visionSearchResult.mode === 'google-search-grounded'
                      ? 'Google Search Grounded'
                      : visionSearchResult.mode === 'gemini-vision'
                      ? 'Gemini Vision Synthesis'
                      : 'On-Chip Vision Engine'}
                  </span>
                  <span className="text-amber-300 font-mono">{visionSearchResult.realismSpec}</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{visionSearchResult.groundingSummary}</p>
                {visionSearchResult.sources.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <span className="text-[10px] font-mono text-slate-400">Sources:</span>
                    {visionSearchResult.sources.map((src, sIdx) => (
                      <a
                        key={`${src.uri}-${sIdx}`}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:text-cyan-200 underline truncate max-w-[200px]"
                      >
                        <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                        <span className="truncate">{src.title}</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => loadFullVisionProject(visionSearchResult.fullProject, true)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-bold flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Play Full Real Film</span>
                </button>
                <button
                  type="button"
                  onClick={() => setVisionSearchOpen(false)}
                  className="p-1.5 rounded bg-slate-900 border border-slate-800 text-slate-400 hover:text-white"
                  aria-label="Close Vision Search Results"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
              {visionSearchResult.shots.map((shot) => (
                <div
                  key={shot.id}
                  className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800 hover:border-cyan-500/60 flex flex-col justify-between gap-2"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold text-white truncate">{shot.title}</span>
                      <span className="text-[10px] font-mono text-cyan-300 shrink-0">
                        {shot.scene.durationSec || 4}s
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-amber-300/90 truncate">{shot.lensLabel}</div>
                    <p className="text-[11px] text-slate-400 line-clamp-2">{shot.scene.caption}</p>
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {shot.tags.slice(0, 3).map((tag, idx) => (
                        <span
                          key={`${shot.id}-tag-${idx}`}
                          className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] text-slate-300 capitalize"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 pt-1 border-t border-slate-800/80">
                    <button
                      type="button"
                      onClick={() => handleInsertVisionShot(shot)}
                      className="flex-1 py-1 px-2 rounded bg-cyan-950/70 border border-cyan-500/50 hover:border-cyan-400 text-cyan-200 text-[11px] font-medium flex items-center justify-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Insert Clip</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyVisionShotLook(shot)}
                      className="py-1 px-2 rounded bg-slate-950 border border-slate-700 hover:border-amber-400 text-slate-200 text-[11px]"
                      title="Apply this shot's realism optics, palette & weather to selected clip"
                    >
                      Apply Look
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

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
                onClick={() =>
                  commitProject(
                    (p) => ({
                      ...p,
                      realismBoost: !(p.realismBoost ?? false),
                      realismLens: p.realismLens || selectedRealismLens,
                    }),
                    true
                  )
                }
                className={`px-2 py-1 rounded border text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0 ${
                  project.realismBoost
                    ? 'bg-emerald-950/60 border-emerald-500/60 text-emerald-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
                title="Toggle Vision-to-Real Volumetric Light, Anamorphic Flare & 65mm Optics"
              >
                <Aperture className="w-3 h-3" />
                <span>Realism</span>
              </button>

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
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-semibold text-white">
                    Clip 0{selectedSceneIdx + 1} Properties
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleRewriteSingleClip(selectedSceneIdx)}
                      disabled={isRewritingClipIdx !== null}
                      className="px-2.5 py-1 rounded bg-violet-950/70 border border-violet-500/60 hover:border-violet-400 text-violet-200 text-[11px] font-semibold flex items-center gap-1 disabled:opacity-50"
                      title="AI Rewrite & punch up this single clip headline, voiceover & camera"
                    >
                      <Wand2 className="w-3 h-3 text-violet-300" />
                      <span>{isRewritingClipIdx === selectedSceneIdx ? 'Rewriting...' : 'AI Rewrite Clip'}</span>
                    </button>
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

                {/* Framing Transform (Scale, Pan X/Y, Mirror Flip) */}
                <div className="pt-3 border-t border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">CapCut Transform &amp; Crop</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedScene({ flipHorizontal: !activeScene.flipHorizontal }, true)
                        }
                        className={`px-2 py-0.5 rounded border text-[11px] flex items-center gap-1 ${
                          activeScene.flipHorizontal
                            ? 'bg-cyan-950/60 border-cyan-400 text-cyan-200'
                            : 'bg-slate-950 border-slate-800 text-slate-300'
                        }`}
                      >
                        <FlipHorizontal className="w-3 h-3" />
                        <span>Mirror</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedScene({ clipScale: 1, panX: 0, panY: 0, flipHorizontal: false }, true)
                        }
                        className="text-[11px] text-slate-400 hover:text-cyan-300"
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <div className="flex justify-between text-[10px] text-slate-400 mb-0.5">
                        <span>Scale</span>
                        <span className="font-mono text-cyan-300">{(activeScene.clipScale ?? 1).toFixed(2)}x</span>
                      </div>
                      <input
                        type="range"
                        min={0.8}
                        max={1.6}
                        step={0.05}
                        value={activeScene.clipScale ?? 1}
                        onChange={(e) => updateSelectedScene({ clipScale: Number(e.target.value) })}
                        className="w-full accent-cyan-400"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px] text-slate-400 mb-0.5">
                        <span>Pan X</span>
                        <span className="font-mono text-cyan-300">{activeScene.panX ?? 0}%</span>
                      </div>
                      <input
                        type="range"
                        min={-35}
                        max={35}
                        step={1}
                        value={activeScene.panX ?? 0}
                        onChange={(e) => updateSelectedScene({ panX: Number(e.target.value) })}
                        className="w-full accent-cyan-400"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px] text-slate-400 mb-0.5">
                        <span>Pan Y</span>
                        <span className="font-mono text-cyan-300">{activeScene.panY ?? 0}%</span>
                      </div>
                      <input
                        type="range"
                        min={-35}
                        max={35}
                        step={1}
                        value={activeScene.panY ?? 0}
                        onChange={(e) => updateSelectedScene({ panY: Number(e.target.value) })}
                        className="w-full accent-cyan-400"
                      />
                    </div>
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
                        { id: 'film-burn', label: '35mm Film Burn' },
                        { id: 'kaleidoscope', label: 'Mirror Kaleid' },
                        { id: 'halftone-pop', label: 'Pop Halftone' },
                        { id: 'letterbox-pulse', label: 'Pulse Bars' },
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

                {/* Title Font Styling, Color Accent & Spectrum Visualizer */}
                <div className="grid grid-cols-2 gap-3 pb-3 border-b border-slate-800">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Title Font Style</label>
                    <select
                      value={activeScene.fontStyle || 'modern-sans'}
                      onChange={(e) =>
                        updateSelectedScene({ fontStyle: e.target.value as VideoFontStyle }, true)
                      }
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-white"
                    >
                      <option value="modern-sans">Modern Studio Sans</option>
                      <option value="editorial-serif">Editorial Magazine Serif</option>
                      <option value="cyber-mono">Cyber Telemetry Mono</option>
                      <option value="impact-bold">Bold Poster Impact</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-slate-400">Title Tint</span>
                      <input
                        type="color"
                        value={activeScene.headlineColor || '#f8fafc'}
                        onChange={(e) => updateSelectedScene({ headlineColor: e.target.value }, false)}
                        className="w-7 h-5 rounded bg-transparent border border-slate-700 cursor-pointer"
                        aria-label="Headline accent color"
                      />
                    </div>
                    <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
                      <span>Audio Visualizer Bars</span>
                      <input
                        type="checkbox"
                        checked={Boolean(project.showAudioBars)}
                        onChange={(e) =>
                          commitProject((p) => ({ ...p, showAudioBars: e.target.checked }), true)
                        }
                        className="accent-cyan-400"
                      />
                    </label>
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

                  {/* Scene Transition Sound Effects (Track SFX1) */}
                  <div className="pt-3 border-t border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-white font-semibold">
                        Transition SFX (Track SFX1 · Scene 0{selectedSceneIdx + 1})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          playSingleSceneSfx(
                            activeScene.sceneSfx || 'whoosh',
                            (project.musicVolume ?? 0.7) * 0.9
                          )
                        }
                        className="px-2 py-0.5 rounded bg-slate-950 border border-slate-700 hover:border-cyan-400 text-cyan-300 text-[11px]"
                      >
                        Test SFX
                      </button>
                    </div>
                    <select
                      value={activeScene.sceneSfx || 'none'}
                      onChange={(e) => {
                        const sfx = e.target.value as VideoSceneSfx;
                        updateSelectedScene({ sceneSfx: sfx }, true);
                        if (sfx !== 'none') playSingleSceneSfx(sfx, (project.musicVolume ?? 0.7) * 0.9);
                      }}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-white"
                    >
                      <option value="none">No SFX Cue</option>
                      <option value="whoosh">Cinematic Whoosh</option>
                      <option value="impact-boom">Sub Impact Boom</option>
                      <option value="glitch-zap">Digital Glitch Zap</option>
                      <option value="cyber-riser">Synth Riser Sweep</option>
                      <option value="cinema-hit">Trailer Brass Hit</option>
                      <option value="sparkle-chime">Sparkle Transition Chime</option>
                    </select>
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

                <div className="pt-3 border-t border-slate-800 space-y-2">
                  <div className="text-[11px] font-semibold text-slate-300">1-Click Studio Templates</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'cartoon-toon', label: '2D Cartoonic Video' },
                        { id: 'product-ad', label: 'Product Commercial' },
                        { id: 'science-explainer', label: 'STEM Explainer' },
                        { id: 'viral-hook', label: '9:16 Viral Hook' },
                        { id: 'scifi-trailer', label: 'Sci-Fi Trailer' },
                      ] as const
                    ).map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleApplyStudioPreset(tpl.id)}
                        className="px-2.5 py-1.5 rounded bg-slate-950 border border-slate-800 hover:border-cyan-400 text-slate-200 text-[11px] text-left truncate"
                      >
                        {tpl.label}
                      </button>
                    ))}
                  </div>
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

          <div className="flex items-center gap-2 text-[11px] font-mono">
            <div className="flex items-center bg-slate-900 border border-slate-800 rounded p-0.5">
              <button
                type="button"
                onClick={() => setBottomViewMode('timeline')}
                className={`px-2 py-0.5 rounded flex items-center gap-1 ${
                  bottomViewMode === 'timeline' ? 'bg-cyan-400 text-slate-950 font-semibold' : 'text-slate-400 hover:text-white'
                }`}
              >
                <ListVideo className="w-3 h-3" />
                <span>Timeline</span>
              </button>
              <button
                type="button"
                onClick={() => setBottomViewMode('storyboard')}
                className={`px-2 py-0.5 rounded flex items-center gap-1 ${
                  bottomViewMode === 'storyboard' ? 'bg-violet-400 text-slate-950 font-semibold' : 'text-slate-400 hover:text-white'
                }`}
              >
                <LayoutGrid className="w-3 h-3" />
                <span>Storyboard</span>
              </button>
            </div>
            {bottomViewMode === 'timeline' && (
              <>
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
              </>
            )}
          </div>
        </div>

        {/* Scrollable Multi-Track NLE Canvas OR Visual Storyboard Grid */}
        {bottomViewMode === 'storyboard' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 border border-slate-800 rounded-lg bg-slate-900/40 p-3">
            {project.scenes.map((sc, i) => {
              const active = i === selectedSceneIdx;
              const thumbSrc = sc.mediaImage
                ? sc.mediaImage
                : sc.sceneArtworkSvg
                ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sc.sceneArtworkSvg)}`
                : null;
              return (
                <div
                  key={i}
                  className={`rounded-lg border p-2.5 flex flex-col justify-between gap-2 transition-colors ${
                    active
                      ? 'bg-cyan-950/35 border-cyan-400'
                      : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSceneIdx(i);
                      seekTo(sceneOffsets[i]?.start || 0);
                    }}
                    className="text-left space-y-1.5"
                  >
                    <div className="relative h-24 w-full rounded overflow-hidden bg-slate-900 border border-slate-800 flex items-center justify-center">
                      {thumbSrc ? (
                        <img
                          src={thumbSrc}
                          alt={sc.headline}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Film className="w-5 h-5 text-slate-600" />
                      )}
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/85 text-[10px] font-mono text-cyan-300 border border-slate-700">
                        0{i + 1} · {(sc.durationSec || 4).toFixed(1)}s
                      </span>
                      {sc.videoFx && sc.videoFx !== 'none' && (
                        <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-amber-950/90 text-[9px] font-mono text-amber-200 border border-amber-500/40">
                          {sc.videoFx}
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-semibold text-white truncate">{sc.headline}</div>
                    <div className="text-[11px] text-slate-400 line-clamp-2">{sc.caption}</div>
                  </button>
                  <div className="flex items-center gap-1 pt-1 border-t border-slate-800/80 text-[10px]">
                    <button
                      type="button"
                      onClick={() => handleRewriteSingleClip(i)}
                      disabled={isRewritingClipIdx !== null}
                      className="flex-1 px-1.5 py-1 rounded bg-violet-950/60 border border-violet-500/50 text-violet-200 hover:border-violet-400 font-semibold truncate"
                    >
                      {isRewritingClipIdx === i ? 'Rewriting...' : 'AI Rewrite'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const patch = regenerateClipVisual(
                          sc,
                          project.title,
                          i,
                          sc.artStyle || project.artStyle || 'photoreal-cinema'
                        );
                        commitProject(
                          (p) => ({
                            ...p,
                            scenes: p.scenes.map((item, idx) => (idx === i ? { ...item, ...patch } : item)),
                          }),
                          true
                        );
                        sound.playFlashTick();
                      }}
                      className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-amber-300 hover:border-amber-400"
                      title="Regenerate OpenArt Visual"
                    >
                      Regen
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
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
            {/* Track SFX1: Transition Sound Effects Cues */}
            <div className="flex items-stretch gap-1">
              <div className="w-16 shrink-0 bg-slate-950 border border-slate-800 rounded px-2 flex flex-col justify-center text-[10px] font-mono text-slate-400">
                <span className="text-violet-300 font-semibold">SFX1</span>
                <span>Foley</span>
              </div>
              <div className="flex-1 flex gap-1 min-w-0">
                {project.scenes.map((sc, i) => {
                  const pct = (Math.max(2, sc.durationSec || 4) / Math.max(1, totalSec)) * 100;
                  const sfxTag = sc.sceneSfx && sc.sceneSfx !== 'none' ? sc.sceneSfx : 'no sfx';
                  return (
                    <button
                      key={i}
                      type="button"
                      style={{ width: `${pct}%` }}
                      onClick={() => {
                        setSelectedSceneIdx(i);
                        setInspectorTab('audio');
                        if (sc.sceneSfx && sc.sceneSfx !== 'none') {
                          playSingleSceneSfx(sc.sceneSfx, (project.musicVolume ?? 0.7) * 0.9);
                        }
                      }}
                      className={`text-left px-2 py-1 rounded border text-[10px] font-mono truncate min-w-[78px] ${
                        sc.sceneSfx && sc.sceneSfx !== 'none'
                          ? 'bg-violet-950/35 border-violet-500/50 text-violet-200'
                          : 'bg-slate-950 border-slate-800 text-slate-500 hover:text-slate-300'
                      }`}
                    >
                      ♪ {sfxTag}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
        )}
      </div>
        </>
      )}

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
