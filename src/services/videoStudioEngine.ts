import {
  BuiltPhotoProject,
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
import { getFilmGrainPatternCanvas } from './photoStudioEngine';
import {
  analyzeMediaPrompt,
  buildStoryAccurateVideoScenes,
  composeVideoBackgroundSvg,
  composeVideoCustomActorSvg,
  detectAccurateVideoIntent,
} from '../utils/universalVisualEngine';

export const DEFAULT_VIDEO_COLOR_SETTINGS: VideoColorSettings = {
  brightness: 100,
  contrast: 104,
  saturation: 108,
  warmth: 0,
  grain: 38,
  vignette: 48,
  atmosphere: 100,
};

export function isVideoRequestPrompt(prompt: string): boolean {
  return detectAccurateVideoIntent(prompt);
}

export function detectAspectRatioFromPrompt(prompt: string): VideoAspectRatio {
  const ar = analyzeMediaPrompt(prompt).aspectRatio;
  if (ar === '9:16') return '9:16';
  if (ar === '1:1') return '1:1';
  return '16:9';
}

export function detectMoodFromPrompt(prompt: string): VideoMood {
  return analyzeMediaPrompt(prompt).mood;
}

export function detectColorGradeFromMood(mood: VideoMood): VideoColorGrade {
  if (mood === 'cyber') return 'teal-orange';
  if (mood === 'ambient') return 'natural';
  if (mood === 'cinematic') return 'kodak-film';
  return 'natural';
}

export function detectActorFromPrompt(text: string): VideoActorType {
  return analyzeMediaPrompt(text).videoActor;
}

export function detectWeatherFromPrompt(text: string): VideoWeatherType {
  return analyzeMediaPrompt(text).weather;
}

export function detectTimeOfDayFromPrompt(text: string): VideoTimeOfDay {
  return analyzeMediaPrompt(text).timeOfDay;
}

const VIDEO_PALETTES: Record<VideoPalette, [string, string, string]> = {
  cyan: ['#020617', '#083344', '#22d3ee'],
  emerald: ['#022c22', '#065f46', '#34d399'],
  amber: ['#1c1917', '#451a03', '#fbbf24'],
  violet: ['#0f172a', '#2e1065', '#a78bfa'],
  rose: ['#1f0713', '#4c0519', '#fb7185'],
  gold: ['#141106', '#422006', '#facc15'],
};

export function buildProceduralSceneArtworkSvg(
  topic: string,
  sceneIdx: number,
  palette: VideoPalette = 'cyan'
): string {
  const accent = VIDEO_PALETTES[palette]?.[2] || '#22d3ee';
  return composeVideoBackgroundSvg(topic, accent, sceneIdx + 1);
}

export function detectCartoonicIntent(prompt: string): boolean {
  return /\b(cartoon|cartoonic|cartoonish|2d\s*cartoon|toon|cel[\s-]*shad|comic\s*book|looney|animated\s*cartoon)\b/i.test(prompt);
}

export function buildOfflineVideoProject(prompt: string, sourceImage?: string): BuiltVideoProject {
  const analyzed = analyzeMediaPrompt(prompt);
  const aspectRatio: VideoAspectRatio =
    analyzed.aspectRatio === '9:16' ? '9:16' : analyzed.aspectRatio === '1:1' ? '1:1' : '16:9';
  const mood = analyzed.mood;
  const isCartoonic = detectCartoonicIntent(prompt);
  const isAnime = /\b(anime|ghibli|manga)\b/i.test(prompt);
  const isPixar = /\b(pixar|3d\s*cartoon|stylized\s*3d)\b/i.test(prompt);
  const resolvedArtStyle: OpenArtStylePack = isCartoonic
    ? 'cartoon-2d'
    : isAnime
    ? 'anime-ghibli'
    : isPixar
    ? 'pixar-3d'
    : 'photoreal-cinema';
  const colorGrade =
    isCartoonic
      ? 'natural'
      : analyzed.lighting === 'neon-night'
      ? 'cyber-neon'
      : analyzed.lighting === 'golden-hour'
      ? 'warm-sunset'
      : detectColorGradeFromMood(mood);
  const scenes = buildStoryAccurateVideoScenes(analyzed.cleanPrompt, sourceImage).map((sc) => ({
    ...sc,
    artStyle: resolvedArtStyle,
    ...(isCartoonic ? { videoFx: 'halftone-pop' as VideoFxType, textAnimation: 'pop-bounce' as VideoTextAnimation } : {}),
  }));

  return {
    title: analyzed.titleCase,
    aspectRatio,
    mood,
    colorGrade,
    hudMode: 'cinema',
    artStyle: resolvedArtStyle,
    fps: /\b(60\s*fps|race|racing|supercar|speed|drone|jet|fighter|rocket|motorcycle)\b/i.test(analyzed.cleanPrompt)
      ? 60
      : 30,
    musicVolume: 0.7,
    colorSettings: { ...DEFAULT_VIDEO_COLOR_SETTINGS },
    directorNotes: `${analyzed.subjectLabel} · ${analyzed.environmentLabel} (${analyzed.timeOfDay}, ${analyzed.weather}).`,
    ...(sourceImage ? { sourceImage } : {}),
    scenes,
  };
}

export interface VideoGenerationTypeSpec {
  id: VideoGenerationType;
  label: string;
  badge: string;
  desc: string;
  artStyle: OpenArtStylePack;
  aspectRatio: VideoAspectRatio;
  mood: VideoMood;
  colorGrade: VideoColorGrade;
  fps: 30 | 60;
}

export const VIDEO_GENERATION_TYPES: VideoGenerationTypeSpec[] = [
  {
    id: 'cartoon-2d',
    label: 'Cartoonic 2D Toon',
    badge: 'CARTOONIC',
    desc: 'Bold cel ink outlines, vivid toon color pop & bouncy motion',
    artStyle: 'cartoon-2d',
    aspectRatio: '16:9',
    mood: 'upbeat',
    colorGrade: 'natural',
    fps: 30,
  },
  {
    id: 'anime-studio',
    label: 'Anime Studio',
    badge: 'ANIME',
    desc: 'Studio Ghibli painted sky bloom & warm cel motion',
    artStyle: 'anime-ghibli',
    aspectRatio: '16:9',
    mood: 'inspiring',
    colorGrade: 'warm-sunset',
    fps: 30,
  },
  {
    id: 'pixar-3d',
    label: '3D Cartoon Film',
    badge: '3D TOON',
    desc: 'Glossy 3D character lighting & rich subsurface vibrancy',
    artStyle: 'pixar-3d',
    aspectRatio: '16:9',
    mood: 'upbeat',
    colorGrade: 'teal-orange',
    fps: 60,
  },
  {
    id: 'cinematic-live',
    label: 'Real Live Cinema',
    badge: 'CINEMA',
    desc: 'IMAX 65mm anamorphic depth & volumetric lighting',
    artStyle: 'photoreal-cinema',
    aspectRatio: '16:9',
    mood: 'cinematic',
    colorGrade: 'kodak-film',
    fps: 30,
  },
  {
    id: 'cyberpunk-3d',
    label: 'Cyberpunk 3D Action',
    badge: 'CYBER 3D',
    desc: 'Raytraced neon rain glow & high-speed synth energy',
    artStyle: 'cyberpunk-3d',
    aspectRatio: '16:9',
    mood: 'cyber',
    colorGrade: 'cyber-neon',
    fps: 60,
  },
  {
    id: 'viral-reel',
    label: '9:16 Viral Hook Reel',
    badge: '9:16 REEL',
    desc: 'Fast 2.5s beat-synced cuts, center karaoke captions @ 60fps',
    artStyle: 'pixar-3d',
    aspectRatio: '9:16',
    mood: 'upbeat',
    colorGrade: 'teal-orange',
    fps: 60,
  },
  {
    id: 'product-showcase',
    label: 'Commercial Hero Ad',
    badge: 'AD PRO',
    desc: 'Studio rim macro sweeps, audio waveform & sleek callouts',
    artStyle: 'photoreal-cinema',
    aspectRatio: '16:9',
    mood: 'upbeat',
    colorGrade: 'natural',
    fps: 60,
  },
  {
    id: 'watercolor-story',
    label: 'Watercolor Storybook',
    badge: 'STORYBOOK',
    desc: 'Hand-inked watercolor wash & gentle storybook drift',
    artStyle: 'watercolor-ink',
    aspectRatio: '16:9',
    mood: 'ambient',
    colorGrade: 'natural',
    fps: 30,
  },
];

export function buildImageToVideoProject(
  sourceImage: string,
  generationType: VideoGenerationType = 'cartoon-2d',
  customPrompt?: string,
  preferredAspect?: VideoAspectRatio
): BuiltVideoProject {
  const spec = VIDEO_GENERATION_TYPES.find((t) => t.id === generationType) || VIDEO_GENERATION_TYPES[0];
  const baseTopic = (customPrompt || '').trim() || `${spec.label} visual story`;
  const aspectRatio = preferredAspect || spec.aspectRatio;
  const isCartoon = generationType === 'cartoon-2d';
  const isViral = generationType === 'viral-reel';
  const isCyber = generationType === 'cyberpunk-3d';

  const palettes: VideoPalette[] = isCartoon
    ? ['amber', 'cyan', 'rose', 'emerald']
    : isCyber
    ? ['cyan', 'violet', 'rose', 'amber']
    : ['cyan', 'emerald', 'amber', 'violet'];

  const cams: VideoCameraMotion[] = isCartoon
    ? ['zoom-in', 'pan-right', 'zoom-out', 'ken-burns']
    : ['ken-burns', 'zoom-in', 'pan-right', 'zoom-out'];

  const captions = isCartoon
    ? [
        'Vibrant cartoonic outline pass & playful cel lighting reveal.',
        'Dynamic toon motion sweep with bold comic highlights.',
        'Energetic cartoon close-up with lively atmospheric sparkles.',
        'Playful animated finale frame locked to story rhythm.',
      ]
    : [
        'Establishing animated motion cut generated from inserted photo.',
        'Smooth multi-plane Steadicam drift with depth lighting.',
        'Expressive styled atmosphere & color pass across key subject.',
        'Closing pull-back shot with polished sound & caption finish.',
      ];

  const shortTitle = (customPrompt || '').trim()
    ? `${baseTopic.slice(0, 26)} · ${spec.badge}`
    : `Photo → ${spec.label}`;

  const scenes: VideoScene[] = [0, 1, 2, 3].map((idx) => ({
    title: `Scene 0${idx + 1} · ${spec.badge}`,
    headline:
      idx === 0
        ? baseTopic.slice(0, 34)
        : isCartoon
        ? ['Toon Energy', 'Bold Cel Glow', 'Cartoon Finale'][idx - 1]
        : ['Motion In Frame', 'Atmosphere Depth', 'Final Cut'][idx - 1],
    caption: captions[idx],
    metricBadge: isCartoon ? `TOON 0${idx + 1}` : `${spec.badge} 0${idx + 1}`,
    voiceover: captions[idx],
    subtitle: captions[idx].slice(0, 72),
    durationSec: isViral ? 2.5 : 3.5,
    palette: palettes[idx % palettes.length],
    visualStyle: isCartoon ? 'particles' : isCyber ? 'neural' : 'aurora',
    cameraMotion: cams[idx % cams.length],
    motionIntensity: isCartoon || isViral ? 1.3 : 1.05,
    parallaxDepth: 1.25,
    animatedSubject: 'none',
    weatherFx: isCartoon ? 'pollen' : isCyber ? 'speedlines' : 'none',
    timeOfDay: isCyber ? 'night' : isCartoon ? 'day' : 'golden-hour',
    transition: idx === 0 ? 'dissolve' : isViral || isCartoon ? 'zoom-blur' : 'slide-left',
    transitionSec: isViral ? 0.3 : 0.45,
    videoFx: isCartoon && idx === 1 ? 'halftone-pop' : isCyber && idx === 1 ? 'glitch-rgb' : 'none',
    textAnimation: isViral ? 'karaoke' : isCartoon ? 'pop-bounce' : 'fade-up',
    captionPosition: isViral ? 'center' : 'bottom',
    sceneSfx: (['whoosh', 'sparkle-chime', 'impact-boom', 'cinema-hit'] as VideoSceneSfx[])[idx % 4],
    artStyle: spec.artStyle,
    fontStyle: isCartoon ? 'impact-bold' : isCyber ? 'cyber-mono' : 'modern-sans',
    mediaImage: sourceImage,
  }));

  return {
    title: shortTitle,
    aspectRatio,
    mood: spec.mood,
    colorGrade: spec.colorGrade,
    hudMode: isCartoon ? 'editorial' : 'cinema',
    artStyle: spec.artStyle,
    generationType,
    realismBoost: generationType === 'cinematic-live' || generationType === 'product-showcase',
    styleLock: true,
    showAudioBars: isViral || generationType === 'product-showcase',
    fps: spec.fps,
    musicVolume: 0.72,
    colorSettings: {
      ...DEFAULT_VIDEO_COLOR_SETTINGS,
      contrast: isCartoon ? 118 : 106,
      saturation: isCartoon ? 136 : 110,
      grain: isCartoon ? 0 : 28,
    },
    directorNotes: `Image-to-Video (${spec.label}): ${spec.desc}`,
    sourceImage,
    scenes,
  };
}

export function buildPhotoToVideoProject(photo: BuiltPhotoProject): BuiltVideoProject {
  const promptText = `${photo.title} ${photo.lighting} ${photo.theme}`;
  const base = buildOfflineVideoProject(promptText, photo.sourceImage);
  const styleGradeMap: Record<string, VideoColorGrade> = {
    'noir-bw': 'noir-contrast',
    'cyber-neon': 'cyber-neon',
    'warm-analog': 'warm-sunset',
    'vivid-hdr': 'teal-orange',
    'cinema-35mm': 'kodak-film',
  };
  const grade = (photo.styleGrade && styleGradeMap[photo.styleGrade]) || base.colorGrade || 'kodak-film';
  const aspectRatio: VideoAspectRatio =
    photo.aspectRatio === '9:16' ? '9:16' : photo.aspectRatio === '1:1' ? '1:1' : '16:9';

  return {
    ...base,
    title: `${photo.title} · Motion Film`,
    aspectRatio,
    colorGrade: grade,
    directorNotes: `Animated from photo composition (${photo.cameraLens}) with volumetric lighting & motion physics.`,
  };
}

export function buildExtendedOfflineScenes(
  projectTitle: string,
  existingCount: number,
  extraPrompt?: string
): VideoScene[] {
  const focus = extraPrompt?.trim() || projectTitle;
  const analyzed = analyzeMediaPrompt(focus);
  const n1 = existingCount + 1;
  const n2 = existingCount + 2;
  return [
    {
      title: `Scene 0${n1} · ${analyzed.subjectLabel}`,
      headline: `${analyzed.titleCase.split(' ').slice(0, 3).join(' ')} Evolves`,
      caption: `Continuing ${focus.slice(0, 64)} across ${analyzed.environmentLabel.toLowerCase()}.`,
      metricBadge: 'CHAPTER II',
      voiceover: `Continuing ${focus} with evolving camera motion and depth.`,
      subtitle: `Chapter ${n1}: ${focus.slice(0, 48)}`,
      durationSec: 4,
      palette: 'rose',
      visualStyle: 'aurora',
      cameraMotion: 'pan-left',
      motionIntensity: 1.18,
      parallaxDepth: 1.28,
      animatedSubject: analyzed.videoActor,
      actorSvg: composeVideoCustomActorSvg(focus, '#fb7185', n1),
      weatherFx: analyzed.weather,
      timeOfDay: analyzed.timeOfDay,
      transition: 'dissolve',
      transitionSec: 0.55,
      sceneArtworkSvg: composeVideoBackgroundSvg(focus, '#fb7185', n1),
    },
    {
      title: `Scene 0${n2} · Closing Shot`,
      headline: 'Enduring Horizon',
      caption: `Sweeping finale across ${analyzed.environmentLabel.toLowerCase()}.`,
      metricBadge: 'FINALE',
      voiceover: `${projectTitle} — closing scene.`,
      subtitle: `${projectTitle} · Closing sequence`,
      durationSec: 4,
      palette: 'gold',
      visualStyle: 'cosmos',
      cameraMotion: 'zoom-out',
      motionIntensity: 1.0,
      parallaxDepth: 1.15,
      animatedSubject: analyzed.videoActor,
      actorSvg: composeVideoCustomActorSvg(focus, '#facc15', n2),
      weatherFx: analyzed.weather,
      timeOfDay: 'sunset',
      transition: 'fade-black',
      transitionSec: 0.65,
      sceneArtworkSvg: composeVideoBackgroundSvg(focus, '#facc15', n2),
    },
  ];
}

export const OPENART_STYLE_PACKS: Array<{
  id: OpenArtStylePack;
  label: string;
  desc: string;
  grade: VideoColorGrade;
}> = [
  { id: 'photoreal-cinema', label: 'Photoreal Cinema', desc: 'Anamorphic 35mm realism & shallow depth', grade: 'kodak-film' },
  { id: 'cartoon-2d', label: '2D Cartoonic', desc: 'Bold toon ink outlines, cel pop & bouncy cartoon vibe', grade: 'natural' },
  { id: 'anime-ghibli', label: 'Anime Studio', desc: 'Painterly cel-shaded skies & luminous bloom', grade: 'warm-sunset' },
  { id: 'cyberpunk-3d', label: 'Cyberpunk 3D', desc: 'Octane neon rim lights & volumetric fog', grade: 'cyber-neon' },
  { id: 'pixar-3d', label: 'Stylized 3D', desc: 'Vivid glossy surfaces & playful subsurface bounce', grade: 'teal-orange' },
  { id: 'watercolor-ink', label: 'Watercolor Ink', desc: 'Textured paper grain & expressive pigment wash', grade: 'natural' },
  { id: 'pixel-synth', label: 'Retro Arcade', desc: 'CRT scanlines & electric synthwave contrast', grade: 'cyber-neon' },
  { id: 'noir-graphic', label: 'Noir Comic Ink', desc: 'High-contrast silver halide ink & dramatic rim', grade: 'noir-contrast' },
  { id: 'oil-impasto', label: 'Museum Oil Paint', desc: 'Rich impasto brushwork & warm gallery glaze', grade: 'warm-sunset' },
  { id: 'hologram-hud', label: 'Hologram Sci-Fi', desc: 'Volumetric HUD gridlines & cyan optical flare', grade: 'cyber-neon' },
];

export function enhanceOpenArtDirectorPrompt(
  rawPrompt: string,
  artStyle: OpenArtStylePack = 'photoreal-cinema'
): string {
  const clean = rawPrompt.trim() || 'Futuristic electric sports car driving through rain';
  const styleDescMap: Record<OpenArtStylePack, string> = {
    'photoreal-cinema': 'shot on 35mm anamorphic lens, golden-hour volumetric god rays, crisp bokeh depth',
    'cartoon-2d': 'vibrant 2D cartoon animation, bold clean ink outlines, expressive cel shading, playful bouncy motion',
    'anime-ghibli': 'hand-painted Studio Ghibli anime scenery, luminous cumulonimbus clouds, cel-shaded motion',
    'cyberpunk-3d': 'Unreal Engine 5 cyberpunk ray-traced neon reflections, holographic rain mist, 60fps tracking',
    'pixar-3d': 'stylized 3D feature animation, glossy rim lighting, vibrant subsurface color scatter',
    'watercolor-ink': 'expressive watercolor pigment washes with fine ink contours and textured ivory grain',
    'pixel-synth': 'retro synthwave arcade aesthetics, neon horizon grid, chromatic light trails',
    'noir-graphic': 'graphic novel chiaroscuro noir lighting, silver halide contrast, stark silhouette rims',
    'oil-impasto': 'museum oil impasto brushstrokes, warm amber gallery glaze, layered canvas relief',
    'hologram-hud': 'futuristic holographic blueprint projection, cyan laser telemetry mesh, 3D orbital DOF',
  };
  const suffix = styleDescMap[artStyle] || styleDescMap['photoreal-cinema'];
  if (clean.toLowerCase().includes(suffix.slice(0, 14).toLowerCase())) {
    return clean;
  }
  return `${clean}, ${suffix}, dynamic Steadicam choreography`;
}

export function regenerateClipVisual(
  scene: VideoScene,
  projectTitle: string,
  sceneIdx: number,
  artStyle?: OpenArtStylePack
): Partial<VideoScene> {
  const nextSeed = (scene.visualSeed || 1) + 1;
  const palettes: VideoPalette[] = ['cyan', 'emerald', 'violet', 'amber', 'rose', 'gold'];
  const cams: VideoCameraMotion[] = ['zoom-in', 'pan-right', 'ken-burns', 'zoom-out', 'pan-left'];
  const resolvedStyle = artStyle || scene.artStyle || 'photoreal-cinema';
  const nextPalette = resolvedStyle === 'cyberpunk-3d'
    ? (['cyan', 'violet', 'rose'][nextSeed % 3] as VideoPalette)
    : resolvedStyle === 'anime-ghibli'
    ? (['amber', 'emerald', 'cyan'][nextSeed % 3] as VideoPalette)
    : palettes[(sceneIdx + nextSeed) % palettes.length];
  const accent = VIDEO_PALETTES[nextPalette]?.[2] || '#22d3ee';
  const seedTopic = `${projectTitle} ${scene.headline} ${scene.caption} variant ${nextSeed}`;
  return {
    artStyle: resolvedStyle,
    visualSeed: nextSeed,
    palette: nextPalette,
    cameraMotion: cams[(sceneIdx + nextSeed) % cams.length],
    sceneArtworkSvg: composeVideoBackgroundSvg(seedTopic, accent, sceneIdx + nextSeed + 1),
    ...(scene.animatedSubject === 'custom-svg' || scene.actorSvg
      ? { actorSvg: composeVideoCustomActorSvg(seedTopic, accent, sceneIdx + nextSeed + 1) }
      : {}),
  };
}

export function applyBeatSyncToProject(
  project: BuiltVideoProject,
  beatDurationSec = 2.5
): BuiltVideoProject {
  const clampedBeat = Math.max(2, Math.min(5, beatDurationSec));
  const cuts: VideoTransition[] = ['zoom-blur', 'cut', 'slide-left', 'dissolve'];
  return {
    ...project,
    autoBeatSync: true,
    fps: 60,
    scenes: project.scenes.map((sc, idx) => ({
      ...sc,
      durationSec: clampedBeat,
      transition: idx === 0 ? 'dissolve' : cuts[idx % cuts.length],
      transitionSec: 0.3,
      motionIntensity: Math.max(1.25, sc.motionIntensity ?? 1.25),
      videoFx: sc.videoFx && sc.videoFx !== 'none' ? sc.videoFx : idx % 2 === 1 ? 'flash-beat' : 'none',
    })),
  };
}

export function buildViralHookVideoProject(
  topic: string,
  artStyle: OpenArtStylePack = 'cyberpunk-3d',
  sourceImage?: string
): BuiltVideoProject {
  const cleanTopic = topic.trim() || 'Next-Gen AI Creation';
  const analyzed = analyzeMediaPrompt(cleanTopic);
  const pack = OPENART_STYLE_PACKS.find((p) => p.id === artStyle) || OPENART_STYLE_PACKS[2];
  const labels = ['THE HOOK', 'THE TWIST', 'THE REVEAL', 'CALL TO ACTION'];
  const fxCycle: VideoFxType[] = ['flash-beat', 'glitch-rgb', 'light-leak', 'blur-glow'];
  const badges: VideoStickerBadge[] = ['VIRAL', 'NEW', 'PRO', 'SUBSCRIBE'];
  const baseScenes = buildStoryAccurateVideoScenes(analyzed.cleanPrompt, sourceImage);
  return {
    title: `${analyzed.titleCase} · Viral Reel`,
    aspectRatio: '9:16',
    mood: 'upbeat',
    colorGrade: pack.grade,
    hudMode: 'editorial',
    artStyle,
    styleLock: true,
    autoBeatSync: true,
    fps: 60,
    musicVolume: 0.8,
    directorNotes: `OpenArt ${pack.label} + CapCut Viral Beat-Sync Hook`,
    ...(sourceImage ? { sourceImage } : {}),
    scenes: baseScenes.map((sc, i) => ({
      ...sc,
      durationSec: 2.5,
      metricBadge: labels[i % labels.length],
      videoFx: fxCycle[i % fxCycle.length],
      textAnimation: 'karaoke',
      captionPosition: 'center',
      stickerBadge: badges[i % badges.length],
      clipSpeed: i === 1 ? 1.25 : 1.0,
      artStyle,
      transition: i === 0 ? 'dissolve' : 'zoom-blur',
      transitionSec: 0.32,
      motionIntensity: 1.35,
    })),
  };
}

// Cached rasterized SVG / source photo assets with bounded LRU eviction so 30/60fps playback stays silky smooth
const artworkImageCache = new Map<string, HTMLImageElement | 'loading' | 'error'>();

function setArtworkCacheEntry(key: string, val: HTMLImageElement | 'loading' | 'error') {
  if (artworkImageCache.size >= 64 && !artworkImageCache.has(key)) {
    const oldestKey = artworkImageCache.keys().next().value;
    if (oldestKey !== undefined) artworkImageCache.delete(oldestKey);
  }
  artworkImageCache.set(key, val);
}

function getCachedVisualImage(key: string, src: string): HTMLImageElement | null {
  const existing = artworkImageCache.get(key);
  if (existing instanceof HTMLImageElement && existing.complete && existing.naturalWidth > 0) {
    return existing;
  }
  if (existing === 'loading' || existing === 'error') {
    return null;
  }

  if (typeof Image === 'undefined') return null;
  setArtworkCacheEntry(key, 'loading');
  const img = new Image();
  img.onload = () => {
    setArtworkCacheEntry(key, img);
  };
  img.onerror = () => {
    setArtworkCacheEntry(key, 'error');
  };
  img.src = src;
  return null;
}

export async function preloadVideoProjectAssets(project: BuiltVideoProject): Promise<void> {
  const promises: Promise<void>[] = [];
  const loadSrc = (key: string, src: string) => {
    const existing = artworkImageCache.get(key);
    if (existing instanceof HTMLImageElement && existing.complete) return;
    promises.push(
      new Promise<void>((resolve) => {
        const img = new Image();
        img.onload = () => {
          setArtworkCacheEntry(key, img);
          resolve();
        };
        img.onerror = () => {
          setArtworkCacheEntry(key, 'error');
          resolve();
        };
        img.src = src;
      })
    );
  };

  if (project.sourceImage) {
    loadSrc(`src:${project.sourceImage.slice(0, 64)}`, project.sourceImage);
  }
  project.scenes.forEach((sc, idx) => {
    if (sc.mediaImage) {
      loadSrc(`media:${idx}:${sc.mediaImage.slice(0, 64)}:${sc.mediaImage.length}`, sc.mediaImage);
    }
    if (sc.sceneArtworkSvg && sc.sceneArtworkSvg.includes('<svg')) {
      const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sc.sceneArtworkSvg)}`;
      loadSrc(`svg:${idx}:${sc.sceneArtworkSvg.length}:${sc.headline}`, svgUrl);
    }
    if (sc.actorSvg && sc.actorSvg.includes('<svg')) {
      const actorUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sc.actorSvg)}`;
      loadSrc(`actor:${idx}:${sc.actorSvg.length}:${sc.headline}`, actorUrl);
    }
  });

  if (promises.length > 0) {
    await Promise.race([
      Promise.all(promises),
      new Promise<void>((r) => setTimeout(r, 1400)),
    ]);
  }
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(/\s+/);
  let line = '';
  let currY = y;
  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, currY);
      line = words[i];
      currY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, currY);
    currY += lineHeight;
  }
  return currY;
}

function resolveSceneVisualImage(
  project: BuiltVideoProject,
  scene: VideoScene,
  sceneIdx: number
): { img: HTMLImageElement | null; isPhoto: boolean } {
  if (scene.mediaImage) {
    return {
      img: getCachedVisualImage(
        `media:${sceneIdx}:${scene.mediaImage.slice(0, 64)}:${scene.mediaImage.length}`,
        scene.mediaImage
      ),
      isPhoto: true,
    };
  }
  if (project.sourceImage) {
    return {
      img: getCachedVisualImage(`src:${project.sourceImage.slice(0, 64)}`, project.sourceImage),
      isPhoto: true,
    };
  }
  if (scene.sceneArtworkSvg && scene.sceneArtworkSvg.includes('<svg')) {
    const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(scene.sceneArtworkSvg)}`;
    return {
      img: getCachedVisualImage(
        `svg:${sceneIdx}:${scene.sceneArtworkSvg.length}:${scene.headline}`,
        svgUrl
      ),
      isPhoto: false,
    };
  }
  return { img: null, isPhoto: false };
}

function drawCoverWithCameraMotion(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  cam: VideoCameraMotion,
  t: number,
  elapsedSec: number,
  alpha: number,
  isPhoto: boolean,
  motionIntensity = 1.0,
  extraTx = 0,
  blurPx = 0,
  transform?: {
    clipScale?: number;
    panX?: number;
    panY?: number;
    flipHorizontal?: boolean;
    artStyle?: OpenArtStylePack;
  }
) {
  const amp = Math.max(0.25, Math.min(2.2, motionIntensity));
  let scale = 1.04;
  let tx = 0;
  let ty = 0;
  const smooth = 0.5 - 0.5 * Math.cos(Math.PI * t); // S-curve ease-in-out
  // Gentle gimbal/handheld organic breathing micro-drift (or bouncy cartoon sway)
  const isCartoon = transform?.artStyle === 'cartoon-2d';
  const breatheX = Math.sin(elapsedSec * (isCartoon ? 1.9 : 0.85)) * (w * (isCartoon ? 0.005 : 0.0035) * amp);
  const breatheY = Math.cos(elapsedSec * (isCartoon ? 2.6 : 1.15)) * (h * (isCartoon ? 0.006 : 0.0035) * amp);

  if (cam === 'zoom-in') {
    scale = 1.02 + smooth * 0.14 * amp;
  } else if (cam === 'zoom-out') {
    scale = 1.03 + (1 - smooth) * 0.14 * amp;
  } else if (cam === 'pan-left') {
    scale = 1.04 + 0.08 * amp;
    tx = (0.5 - smooth) * (w * 0.075 * amp);
  } else if (cam === 'pan-right') {
    scale = 1.04 + 0.08 * amp;
    tx = (smooth - 0.5) * (w * 0.075 * amp);
  } else {
    scale = 1.03 + smooth * 0.11 * amp;
    tx = Math.sin(smooth * Math.PI) * (w * 0.028 * amp);
    ty = -smooth * (h * 0.025 * amp);
  }

  const userScale = Math.max(0.75, Math.min(1.65, transform?.clipScale ?? 1));
  const userPanX = ((transform?.panX ?? 0) / 100) * w * 0.45;
  const userPanY = ((transform?.panY ?? 0) / 100) * h * 0.45;
  const flipSign = transform?.flipHorizontal ? -1 : 1;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha * (isPhoto ? 0.96 : 0.98)));
  const filterParts: string[] = [];
  const art = transform?.artStyle;
  if (art === 'cartoon-2d') {
    filterParts.push('contrast(1.42) saturate(1.65) brightness(1.06)');
  } else if (art === 'anime-ghibli') {
    filterParts.push('contrast(1.18) saturate(1.42) brightness(1.06)');
  } else if (art === 'pixar-3d') {
    filterParts.push('contrast(1.18) saturate(1.36) brightness(1.04)');
  } else if (art === 'watercolor-ink') {
    filterParts.push('contrast(0.95) saturate(1.15) brightness(1.09)');
  } else if (art === 'noir-graphic') {
    filterParts.push('grayscale(1) contrast(1.55)');
  } else if (art === 'oil-impasto') {
    filterParts.push('contrast(1.24) saturate(1.32) sepia(0.16)');
  } else if (isPhoto) {
    filterParts.push('contrast(1.06) saturate(1.12)');
  }
  if (blurPx > 0.2) filterParts.push(`blur(${blurPx.toFixed(1)}px)`);
  if (filterParts.length > 0) {
    ctx.filter = filterParts.join(' ');
  }
  ctx.translate(w / 2 + tx + breatheX + extraTx + userPanX, h / 2 + ty + breatheY + userPanY);
  ctx.scale(scale * userScale * flipSign, scale * userScale);

  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const canvasRatio = w / h;
  let drawW = w;
  let drawH = h;
  if (imgRatio > canvasRatio) {
    drawH = h;
    drawW = h * imgRatio;
  } else {
    drawW = w;
    drawH = w / imgRatio;
  }
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

// Layer A: Time-of-Day Celestial Sky Dome & Horizon Rays
function drawTimeOfDaySky(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeOfDay: VideoTimeOfDay,
  bgA: string,
  bgB: string,
  accent: string,
  elapsedSec: number,
  t: number,
  parallaxX: number
) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  if (timeOfDay === 'sunrise') {
    sky.addColorStop(0, '#0f172a');
    sky.addColorStop(0.45, '#4338ca');
    sky.addColorStop(0.75, '#ea580c');
    sky.addColorStop(1, '#1e1b4b');
  } else if (timeOfDay === 'sunset') {
    sky.addColorStop(0, '#090d16');
    sky.addColorStop(0.42, '#581c87');
    sky.addColorStop(0.76, '#dc2626');
    sky.addColorStop(1, '#020617');
  } else if (timeOfDay === 'golden-hour') {
    sky.addColorStop(0, '#1e1b4b');
    sky.addColorStop(0.5, '#7c2d12');
    sky.addColorStop(0.8, '#d97706');
    sky.addColorStop(1, '#0f172a');
  } else if (timeOfDay === 'day') {
    sky.addColorStop(0, '#0c4a6e');
    sky.addColorStop(0.55, '#0284c7');
    sky.addColorStop(1, '#0f172a');
  } else if (timeOfDay === 'night') {
    sky.addColorStop(0, '#01030a');
    sky.addColorStop(0.6, '#0b1120');
    sky.addColorStop(1, '#020617');
  } else {
    sky.addColorStop(0, bgA);
    sky.addColorStop(0.58, bgB);
    sky.addColorStop(1, '#020617');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Moving celestial body (Rising sun, Setting sun, or Moonlight glow)
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const sunX = w * 0.65 - parallaxX * 0.25;
  const sunY =
    timeOfDay === 'sunrise'
      ? h * (0.48 - t * 0.14)
      : timeOfDay === 'sunset'
      ? h * (0.34 + t * 0.14)
      : timeOfDay === 'night'
      ? h * 0.22
      : h * 0.31;
  const orbCol = timeOfDay === 'night' ? '#bae6fd' : '#fffbeb';
  const halo = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, w * 0.48);
  halo.addColorStop(0, orbCol);
  halo.addColorStop(0.18, timeOfDay === 'night' ? '#38bdf8' : '#fde047');
  halo.addColorStop(0.5, accent);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = timeOfDay === 'night' ? 0.24 : 0.42;
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);

  // Twinkling night sky stars when night
  if (timeOfDay === 'night') {
    for (let i = 0; i < 42; i++) {
      const sx = ((i * 199 + parallaxX * 0.15) % w + w) % w;
      const sy = ((i * 89) % (h * 0.65));
      ctx.globalAlpha = 0.2 + 0.55 * Math.abs(Math.sin(elapsedSec * 1.9 + i));
      ctx.fillStyle = i % 5 === 0 ? '#bae6fd' : '#ffffff';
      ctx.fillRect(sx, sy, 1.5, 1.5);
    }
  }
  ctx.restore();
}

// Layer D: 14 Real-Time Articulated Canvas Physics Actor Rigs (runs smoothly at 30/60 FPS)
function drawArticulatedActorRig(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  actor: VideoActorType,
  accent: string,
  elapsedSec: number,
  t: number,
  motionIntensity: number,
  parallaxX: number
) {
  if (actor === 'none') return;
  const scale = w / 960;
  const amp = Math.max(0.4, Math.min(2.0, motionIntensity));

  ctx.save();

  if (actor === 'car') {
    // High-speed aerodynamic sports car racing forward along wet road with spinning alloy wheels & headlight beams
    const roadY = h * 0.78;
    const bounce = Math.sin(elapsedSec * 16 * amp) * 1.6 * scale;
    const carX = w * (0.24 + t * 0.44) - parallaxX * 0.35;

    // Animated rushing road reflections & lane stripes
    ctx.save();
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.45)';
    ctx.lineWidth = 3 * scale;
    for (let i = 0; i < 7; i++) {
      const lx = (((i * 210 - elapsedSec * 560 * amp) % (w + 220)) + (w + 220)) % (w + 220) - 110;
      ctx.beginPath();
      ctx.moveTo(lx, roadY + 26 * scale);
      ctx.lineTo(lx + 75 * scale, roadY + 26 * scale);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(carX, roadY + bounce);
    ctx.scale(scale * 1.05, scale * 1.05);

    // Ground shadow + wet mirror glow
    ctx.fillStyle = 'rgba(0,0,0,0.68)';
    ctx.beginPath();
    ctx.ellipse(0, 22, 138, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Volumetric LED Headlight cones
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const beam = ctx.createLinearGradient(118, -10, 420, 20);
    beam.addColorStop(0, 'rgba(224, 242, 254, 0.72)');
    beam.addColorStop(0.5, 'rgba(56, 189, 248, 0.24)');
    beam.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(116, -8);
    ctx.lineTo(420, -32);
    ctx.lineTo(420, 32);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Taillight neon speed trail
    const tailGrad = ctx.createLinearGradient(-122, -12, -290, -12);
    tailGrad.addColorStop(0, '#fb7185');
    tailGrad.addColorStop(1, 'rgba(251, 113, 133, 0)');
    ctx.strokeStyle = tailGrad;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-122, -12);
    ctx.lineTo(-290, -10);
    ctx.stroke();

    // Supercar sculpted chassis
    const bodyGrad = ctx.createLinearGradient(-125, -45, 125, 15);
    bodyGrad.addColorStop(0, '#0f172a');
    bodyGrad.addColorStop(0.45, accent);
    bodyGrad.addColorStop(1, '#1e293b');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(-124, 6);
    ctx.lineTo(-116, -20);
    ctx.lineTo(-56, -24);
    ctx.lineTo(-14, -46);
    ctx.lineTo(48, -42);
    ctx.lineTo(118, -12);
    ctx.lineTo(126, 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Tinted glass cockpit canopy
    ctx.fillStyle = '#020617';
    ctx.beginPath();
    ctx.moveTo(-42, -23);
    ctx.lineTo(-10, -42);
    ctx.lineTo(40, -38);
    ctx.lineTo(66, -20);
    ctx.closePath();
    ctx.fill();

    // Spinning alloy wheels
    [-74, 74].forEach((wx) => {
      ctx.save();
      ctx.translate(wx, 10);
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.rotate(elapsedSec * 20 * amp);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      for (let sp = 0; sp < 5; sp++) {
        ctx.rotate((Math.PI * 2) / 5);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(16, 0);
        ctx.stroke();
      }
      ctx.restore();
    });
    ctx.restore();
  } else if (actor === 'rocket') {
    // Ascending multi-stage launch vehicle with pulsing Mach diamonds exhaust & expanding smoke clouds
    const rx = w * 0.56 - parallaxX * 0.2;
    const ry = h * (0.64 - t * 0.34) + Math.sin(elapsedSec * 28) * 1.4 * scale;

    ctx.save();
    ctx.translate(rx, ry);
    ctx.scale(scale, scale);

    // Volumetric engine ignition glow
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const flameLen = (115 + Math.sin(elapsedSec * 36) * 24) * amp;
    const plGrad = ctx.createLinearGradient(0, 62, 0, 62 + flameLen);
    plGrad.addColorStop(0, '#ffffff');
    plGrad.addColorStop(0.25, '#fde047');
    plGrad.addColorStop(0.65, '#f97316');
    plGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = plGrad;
    ctx.beginPath();
    ctx.moveTo(-16, 62);
    ctx.quadraticCurveTo(0, 62 + flameLen * 1.1, 16, 62);
    ctx.fill();

    // Expanding billowing smoke puffs
    for (let s = 0; s < 8; s++) {
      const sy = 90 + ((elapsedSec * 90 + s * 22) % 160);
      const spread = (s % 2 === 0 ? -1 : 1) * (sy - 80) * 0.42;
      const rad = 18 + (sy - 80) * 0.25;
      ctx.globalAlpha = Math.max(0, 0.32 - (sy - 90) / 520);
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(spread, sy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Sleek stainless hull + fins
    const hull = ctx.createLinearGradient(-22, -80, 22, 60);
    hull.addColorStop(0, '#f8fafc');
    hull.addColorStop(0.55, '#cbd5e1');
    hull.addColorStop(1, '#334155');
    ctx.fillStyle = hull;
    ctx.beginPath();
    ctx.moveTo(0, -108);
    ctx.quadraticCurveTo(22, -60, 20, 56);
    ctx.lineTo(-20, 56);
    ctx.quadraticCurveTo(-22, -60, 0, -108);
    ctx.fill();
    // Delta fins
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(-20, 18);
    ctx.lineTo(-38, 64);
    ctx.lineTo(-18, 56);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(20, 18);
    ctx.lineTo(38, 64);
    ctx.lineTo(18, 56);
    ctx.closePath();
    ctx.fill();
    // Glowing telemetry porthole
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, -32, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (actor === 'astronaut') {
    // Articulated spacesuit walking gait in low gravity across horizon with visor glint
    const ax = w * (0.34 + t * 0.18) - parallaxX * 0.4;
    const stride = elapsedSec * 3.2 * amp;
    const bounce = Math.abs(Math.sin(stride)) * 10 * scale;
    const ay = h * 0.68 - bounce;

    ctx.save();
    ctx.translate(ax, ay);
    ctx.scale(scale * 1.1, scale * 1.1);

    // Low-gravity surface shadow
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.ellipse(0, 74 + bounce / scale, 36, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Articulated legs
    const legA = Math.sin(stride) * 0.42;
    const legB = -legA;
    [legA, legB].forEach((ang, idx) => {
      ctx.save();
      ctx.translate(idx === 0 ? -7 : 7, 26);
      ctx.rotate(ang);
      ctx.strokeStyle = idx === 0 ? '#cbd5e1' : '#f1f5f9';
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 40);
      ctx.stroke();
      ctx.restore();
    });

    // PLSS Backpack & Torso
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.roundRect(-24, -22, 16, 44, 6);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.roundRect(-14, -26, 30, 52, 10);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.fillRect(-10, -8, 22, 4);

    // Helmet & Gold reflective visor
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(2, -42, 18, 0, Math.PI * 2);
    ctx.fill();
    const visor = ctx.createLinearGradient(-4, -52, 16, -34);
    visor.addColorStop(0, '#fde047');
    visor.addColorStop(0.5, '#d97706');
    visor.addColorStop(1, '#451a03');
    ctx.fillStyle = visor;
    ctx.beginPath();
    ctx.ellipse(6, -42, 12, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Arm swing
    ctx.save();
    ctx.translate(2, -16);
    ctx.rotate(-legA * 0.9);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(14, 26);
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  } else if (actor === 'plane' || actor === 'drone') {
    // Banked jet / cinema quad-drone flying through sky with spinning rotors / contrails
    const fx = w * (0.2 + t * 0.58);
    const fy = h * (0.34 - Math.sin(t * Math.PI) * 0.08) + Math.sin(elapsedSec * 2.2) * 8 * scale;
    const bank = Math.sin(elapsedSec * 1.5) * 0.09;

    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(bank);
    ctx.scale(scale, scale);

    // Trailing crisp contrails
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const ct = ctx.createLinearGradient(-40, 0, -280, 12);
    ct.addColorStop(0, 'rgba(255,255,255,0.65)');
    ct.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = ct;
    ctx.lineWidth = actor === 'plane' ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(-30, -8);
    ctx.lineTo(-280, -4);
    ctx.moveTo(-30, 8);
    ctx.lineTo(-280, 12);
    ctx.stroke();
    ctx.restore();

    if (actor === 'drone') {
      // Quadcopter chassis + 4 high-RPM motion-blur rotor discs + gimbal camera
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-54, -18);
      ctx.lineTo(54, 18);
      ctx.moveTo(-54, 18);
      ctx.lineTo(54, -18);
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-24, -10, 48, 20, 8);
      ctx.fill();
      ctx.stroke();
      // Gimbal LED lens
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(8, 12, 6, 0, Math.PI * 2);
      ctx.fill();
      // Spinning blurred rotor discs
      [[-54, -18], [54, -18], [-54, 18], [54, 18]].forEach(([rx, ry]) => {
        ctx.fillStyle = 'rgba(226, 232, 240, 0.28)';
        ctx.beginPath();
        ctx.ellipse(rx, ry - 4, 24, 6, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    } else {
      // Swept supersonic aircraft
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(86, 0);
      ctx.lineTo(18, -10);
      ctx.lineTo(-42, -52);
      ctx.lineTo(-54, -52);
      ctx.lineTo(-34, -8);
      ctx.lineTo(-76, -24);
      ctx.lineTo(-84, -8);
      ctx.lineTo(-68, 0);
      ctx.lineTo(-84, 8);
      ctx.lineTo(-76, 24);
      ctx.lineTo(-34, 8);
      ctx.lineTo(-54, 52);
      ctx.lineTo(-42, 52);
      ctx.lineTo(18, 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.ellipse(34, 0, 16, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Pulsing nav strobe
    if (Math.sin(elapsedSec * 6) > 0.65) {
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.arc(-10, 0, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (actor === 'whale') {
    // Articulated undulating whale swimming beneath animated ocean crests & crepuscular water rays
    const wx = w * (0.28 + t * 0.42);
    const wy = h * 0.56 + Math.sin(elapsedSec * 1.4) * 18 * scale;
    const fluke = Math.sin(elapsedSec * 3.1 * amp) * 14;

    ctx.save();
    ctx.translate(wx, wy);
    ctx.scale(scale * 1.15, scale * 1.15);

    // Underwater rising bubbles
    ctx.save();
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.55)';
    for (let b = 0; b < 8; b++) {
      const bx = 35 + ((b * 17) % 60);
      const by = -((elapsedSec * 42 + b * 24) % 130);
      ctx.beginPath();
      ctx.arc(bx, by, 2 + (b % 3), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    const wGrad = ctx.createLinearGradient(-110, -25, 95, 25);
    wGrad.addColorStop(0, '#0c4a6e');
    wGrad.addColorStop(0.6, '#0284c7');
    wGrad.addColorStop(1, '#38bdf8');
    ctx.fillStyle = wGrad;
    ctx.beginPath();
    ctx.moveTo(95, -4);
    ctx.quadraticCurveTo(45, -34, -25, -18);
    ctx.quadraticCurveTo(-75, -8, -112, fluke);
    ctx.lineTo(-132, fluke - 18);
    ctx.lineTo(-124, fluke + 2);
    ctx.lineTo(-134, fluke + 22);
    ctx.lineTo(-110, fluke + 6);
    ctx.quadraticCurveTo(-50, 24, 25, 22);
    ctx.quadraticCurveTo(80, 18, 95, -4);
    ctx.fill();
    // Flipper
    ctx.fillStyle = '#0369a1';
    ctx.beginPath();
    ctx.moveTo(22, 14);
    ctx.quadraticCurveTo(0, 42, -26, 38);
    ctx.quadraticCurveTo(0, 22, 10, 12);
    ctx.fill();
    ctx.restore();
  } else if (actor === 'runner') {
    // Articulated human sprinter in rhythmic running stride cycle
    const rx = w * (0.28 + t * 0.42);
    const phase = elapsedSec * 8.5 * amp;
    const bounce = Math.abs(Math.sin(phase)) * 8 * scale;
    const ry = h * 0.7 - bounce;

    ctx.save();
    ctx.translate(rx, ry);
    ctx.scale(scale * 1.15, scale * 1.15);

    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 56 + bounce / scale, 26, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#f8fafc';
    ctx.lineCap = 'round';
    ctx.lineWidth = 7;

    // Legs stride
    [phase, phase + Math.PI].forEach((p, idx) => {
      const hipAng = Math.sin(p) * 0.68;
      const kneeX = Math.sin(hipAng) * 24;
      const kneeY = Math.cos(hipAng) * 24;
      const footAng = hipAng - Math.max(0, -Math.cos(p)) * 0.85;
      ctx.strokeStyle = idx === 0 ? '#f8fafc' : '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(0, 12);
      ctx.lineTo(kneeX, 12 + kneeY);
      ctx.lineTo(kneeX + Math.sin(footAng) * 22, 12 + kneeY + Math.cos(footAng) * 22);
      ctx.stroke();
    });

    // Forward-leaning torso & head
    ctx.strokeStyle = accent;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(10, -24);
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(14, -37, 10, 0, Math.PI * 2);
    ctx.fill();

    // Swinging arm
    const armAng = -Math.sin(phase) * 0.72;
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(8, -20);
    ctx.lineTo(8 + Math.sin(armAng) * 22, -20 + Math.cos(armAng) * 20);
    ctx.stroke();
    ctx.restore();
  } else if (actor === 'birds') {
    // Soaring flock of V-winged birds with realistic phase-offset wingbeats
    ctx.save();
    for (let b = 0; b < 6; b++) {
      const bx = ((w * (0.18 + t * 0.56) - b * 48 * scale + Math.sin(b * 2) * 22 * scale) % (w + 160));
      const by = h * (0.24 + (b % 3) * 0.06) + Math.sin(elapsedSec * 1.8 + b) * 14 * scale;
      const flap = Math.sin(elapsedSec * 6.2 * amp + b * 0.9) * 11 * scale;
      const bs = (1.15 - b * 0.1) * scale;

      ctx.strokeStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.lineWidth = 2.6 * bs;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx - 18 * bs, by - flap);
      ctx.quadraticCurveTo(bx - 8 * bs, by - flap * 0.4 - 4 * bs, bx, by);
      ctx.quadraticCurveTo(bx + 8 * bs, by - flap * 0.4 - 4 * bs, bx + 18 * bs, by - flap);
      ctx.stroke();
    }
    ctx.restore();
  } else if (actor === 'robot') {
    // Sleek AI android silhouette with scanning optical visor & orbiting telemetry ring
    const cx = w * 0.66 - parallaxX * 0.3;
    const cy = h * 0.56 + Math.sin(elapsedSec * 1.8) * 6 * scale;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    // Robotic torso & shoulders
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-48, -10, 96, 115, 22);
    ctx.fill();
    ctx.stroke();

    // Pulsing chest arc core
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.55 + 0.35 * Math.sin(elapsedSec * 4);
    ctx.beginPath();
    ctx.arc(0, 28, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Articulated head & horizontal scanning visor
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-24, -74, 48, 54, 18);
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.stroke();

    const scanX = Math.sin(elapsedSec * 3.4) * 10;
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(-16, -52, 32, 6);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(scanX, -49, 4, 0, Math.PI * 2);
    ctx.fill();

    // Holographic rotating telemetry halo
    ctx.save();
    ctx.rotate(elapsedSec * 0.8);
    ctx.strokeStyle = accent;
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 28, 72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  } else if (actor === 'earth-orbit') {
    // Rotating space station / satellite gliding across curved luminous planetary limb
    const satX = w * (0.25 + t * 0.5);
    const satY = h * (0.38 - Math.sin(t * Math.PI) * 0.08);
    ctx.save();
    ctx.translate(satX, satY);
    ctx.rotate(-0.18 + Math.sin(elapsedSec * 0.5) * 0.05);
    ctx.scale(scale, scale);

    // Solar wings
    ctx.fillStyle = '#0369a1';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.fillRect(-105, -22, 68, 44);
    ctx.strokeRect(-105, -22, 68, 44);
    ctx.fillRect(37, -22, 68, 44);
    ctx.strokeRect(37, -22, 68, 44);
    // Main silver truss
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(-37, -7, 74, 14);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (actor === 'product-hero') {
    // Levitating flagship hardware reveal on illuminated studio plinth with reactive soundwaves
    const px = w * 0.62;
    const py = h * 0.48 + Math.sin(elapsedSec * 2.2) * 9 * scale;
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(scale, scale);

    // Reactive orbital soundwave rings
    for (let r = 0; r < 3; r++) {
      const pulse = ((elapsedSec * 0.9 + r * 0.33) % 1);
      ctx.strokeStyle = accent;
      ctx.globalAlpha = (1 - pulse) * 0.48;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 72 + pulse * 95, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Sweeping specular rim highlight across chassis
    const devGrad = ctx.createLinearGradient(-56, -82, 56, 82);
    const sweep = 0.5 + 0.4 * Math.sin(elapsedSec * 1.6);
    devGrad.addColorStop(0, '#0f172a');
    devGrad.addColorStop(sweep, '#e2e8f0');
    devGrad.addColorStop(1, '#09090b');
    ctx.fillStyle = devGrad;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-54, -82, 108, 164, 24);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, -14, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (actor === 'neural-core') {
    // True 3D projected rotating spherical neural lattice with firing synapse pulses
    const cx = w * 0.64;
    const cy = h * 0.48;
    const R = 128 * scale;
    const rotY = elapsedSec * 0.65 * amp;
    const rotX = elapsedSec * 0.32 * amp;

    ctx.save();
    const pts: Array<{ x: number; y: number; z: number }> = [];
    for (let i = 0; i < 18; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / 18);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i + rotY;
      const x0 = Math.cos(theta) * Math.sin(phi);
      const y0 = Math.cos(phi);
      const z0 = Math.sin(theta) * Math.sin(phi);
      const y1 = y0 * Math.cos(rotX) - z0 * Math.sin(rotX);
      const z1 = y0 * Math.sin(rotX) + z0 * Math.cos(rotX);
      const persp = 1.8 / (2.4 - z1);
      pts.push({ x: cx + x0 * R * persp, y: cy + y1 * R * persp, z: z1 });
    }
    ctx.strokeStyle = accent;
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const dx = pts[i].x - pts[j].x;
        const dy = pts[i].y - pts[j].y;
        if (dx * dx + dy * dy < R * R * 0.85) {
          ctx.globalAlpha = 0.25 + ((pts[i].z + 1) * 0.2);
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(pts[i].x, pts[i].y);
          ctx.lineTo(pts[j].x, pts[j].y);
          ctx.stroke();
        }
      }
    }
    pts.forEach((p, idx) => {
      const pulse = 0.45 + 0.55 * Math.abs(Math.sin(elapsedSec * 3.5 + idx));
      ctx.globalAlpha = pulse;
      ctx.fillStyle = idx % 3 === 0 ? '#ffffff' : accent;
      ctx.beginPath();
      ctx.arc(p.x, p.y, (3.2 + p.z * 1.4) * scale, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  } else if (actor === 'waterfall') {
    // Continuous cascading white-water foam ribbons + rising mist at base plunge pool
    const fx = w * 0.54;
    const topY = h * 0.34;
    const botY = h * 0.78;
    const colW = 140 * scale;

    ctx.save();
    const cliff = ctx.createLinearGradient(0, topY, 0, botY);
    cliff.addColorStop(0, 'rgba(186, 230, 253, 0.72)');
    cliff.addColorStop(1, 'rgba(224, 242, 254, 0.92)');
    ctx.fillStyle = cliff;
    ctx.fillRect(fx - colW / 2, topY, colW, botY - topY);

    ctx.strokeStyle = '#ffffff';
    for (let s = 0; s < 14; s++) {
      const sx = fx - colW * 0.45 + (s / 13) * colW * 0.9;
      const offset = ((elapsedSec * 230 * amp + s * 37) % (botY - topY));
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 2.5 * scale;
      ctx.beginPath();
      ctx.moveTo(sx, topY + offset);
      ctx.lineTo(sx, Math.min(botY, topY + offset + 38 * scale));
      ctx.stroke();
    }

    // Plunge pool splash mist puffs
    for (let m = 0; m < 6; m++) {
      const mx = fx - 70 * scale + m * 28 * scale + Math.sin(elapsedSec * 3 + m) * 8;
      const my = botY + Math.cos(elapsedSec * 4 + m) * 6;
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = '#f0f9ff';
      ctx.beginPath();
      ctx.arc(mx, my, (24 + (m % 3) * 8) * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (actor === 'train') {
    // High-speed streamlined bullet train rushing along elevated viaduct with illuminated window band
    const railY = h * 0.7;
    const tx = w * (0.15 + t * 0.65);

    ctx.save();
    // Elevated viaduct deck & passing catenary poles
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, railY + 12 * scale, w, 16 * scale);
    for (let p = 0; p < 6; p++) {
      const px = (((p * 260 - elapsedSec * 460 * amp) % (w + 260)) + (w + 260)) % (w + 260) - 130;
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 3 * scale;
      ctx.beginPath();
      ctx.moveTo(px, railY - 70 * scale);
      ctx.lineTo(px, railY + 12 * scale);
      ctx.stroke();
    }

    // Streamlined Shinkansen nose + glowing carriages
    ctx.translate(tx, railY);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(-260, -28);
    ctx.lineTo(85, -28);
    ctx.quadraticCurveTo(155, -26, 178, 8);
    ctx.lineTo(-260, 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.fillRect(-260, -8, 415, 5);
    ctx.fillStyle = '#0f172a';
    for (let wIdx = 0; wIdx < 11; wIdx++) {
      ctx.fillRect(-245 + wIdx * 29, -21, 19, 8);
    }
    ctx.restore();
  } else if (actor === 'lion-cat') {
    // Articulated golden feline / wildlife quadruped galloping across horizon with dusty savannah kicks
    const gx = w * (0.25 + t * 0.45);
    const stride = elapsedSec * 9.5 * amp;
    const bounce = Math.abs(Math.sin(stride)) * 12 * scale;
    const gy = h * 0.72 - bounce;

    ctx.save();
    ctx.translate(gx, gy);
    ctx.scale(scale, scale);

    // Savannah dust kick puffs
    for (let d = 0; d < 4; d++) {
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = '#d6d3d1';
      ctx.beginPath();
      ctx.arc(-55 - d * 24, 34 + Math.sin(stride + d) * 3, 12 + d * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Flowing tail
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-42, -6);
    ctx.quadraticCurveTo(-72, -18 + Math.sin(stride) * 14, -90, 4 + Math.cos(stride) * 10);
    ctx.stroke();

    // Articulated 4 gallop legs
    const drawLeg = (hipX: number, phase: number, col: string) => {
      const ang = Math.sin(stride + phase) * 0.65;
      ctx.save();
      ctx.translate(hipX, 6);
      ctx.rotate(ang);
      ctx.strokeStyle = col;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-4, 28);
      ctx.stroke();
      ctx.restore();
    };
    drawLeg(-32, 0.2, '#b45309');
    drawLeg(24, Math.PI + 0.3, '#b45309');

    // Muscular arched torso
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.ellipse(-2, 0, 44, 18, Math.sin(stride) * 0.08, 0, Math.PI * 2);
    ctx.fill();

    drawLeg(-26, 0, '#f59e0b');
    drawLeg(30, Math.PI, '#f59e0b');

    // Mane & head
    ctx.fillStyle = '#78350f';
    ctx.beginPath();
    ctx.arc(38, -14, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(46, -15, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(52, -18, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (actor === 'dragon') {
    // Soaring winged mythical dragon flying in wave arc & breathing fire
    const dx = w * (0.2 + t * 0.56);
    const dy = h * (0.4 - Math.sin(t * Math.PI) * 0.08) + Math.sin(elapsedSec * 3.5 * amp) * 14 * scale;
    const flap = Math.sin(elapsedSec * 7.2 * amp) * 38;

    ctx.save();
    ctx.translate(dx, dy);
    ctx.scale(scale, scale);

    // Far wing
    ctx.fillStyle = 'rgba(153, 27, 27, 0.72)';
    ctx.beginPath();
    ctx.moveTo(-10, -8);
    ctx.quadraticCurveTo(-55, -72 + flap, -105, -24 + flap * 0.8);
    ctx.lineTo(-42, 6);
    ctx.closePath();
    ctx.fill();

    // Animated breath flame cone
    const flamePulse = 0.65 + 0.35 * Math.sin(elapsedSec * 16);
    const flameGrad = ctx.createLinearGradient(52, -10, 175 * flamePulse, 14);
    flameGrad.addColorStop(0, '#fffbeb');
    flameGrad.addColorStop(0.35, '#fbbf24');
    flameGrad.addColorStop(0.75, '#ea580c');
    flameGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = flameGrad;
    ctx.beginPath();
    ctx.moveTo(54, -12);
    ctx.lineTo(168 * flamePulse, -26 + Math.sin(elapsedSec * 18) * 9);
    ctx.lineTo(164 * flamePulse, 18 + Math.cos(elapsedSec * 15) * 9);
    ctx.closePath();
    ctx.fill();

    // Serpentine tail + body
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-98, 12 + Math.sin(elapsedSec * 6) * 14);
    ctx.quadraticCurveTo(-48, -10, 18, -4);
    ctx.stroke();

    // Head & horns
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.ellipse(38, -12, 22, 12, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(28, -22);
    ctx.lineTo(12, -38);
    ctx.lineTo(36, -24);
    ctx.fill();

    // Near membranous wing
    ctx.fillStyle = 'rgba(220, 38, 38, 0.88)';
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-6, -4);
    ctx.quadraticCurveTo(-36, -86 + flap, -94, -36 + flap * 0.9);
    ctx.quadraticCurveTo(-50, -6, -6, -4);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (actor === 'fireworks') {
    // Multi-burst festival aerial fireworks across skyline
    const bursts = [
      { cx: w * 0.28, cy: h * 0.3, col: '#fbbf24', phase: 0 },
      { cx: w * 0.56, cy: h * 0.24, col: '#22d3ee', phase: 0.34 },
      { cx: w * 0.78, cy: h * 0.36, col: '#f472b6', phase: 0.67 },
    ];
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    bursts.forEach((b) => {
      const cycle = (elapsedSec * 0.65 * amp + b.phase) % 1;
      if (cycle < 0.22) {
        const lift = cycle / 0.22;
        const ry = h * 0.82 - (h * 0.82 - b.cy) * lift;
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(b.cx, ry + 26);
        ctx.lineTo(b.cx, ry);
        ctx.stroke();
      } else {
        const exp = (cycle - 0.22) / 0.78;
        const r = exp * 125 * scale;
        ctx.globalAlpha = Math.max(0, 1 - exp);
        for (let k = 0; k < 18; k++) {
          const ang = (k / 18) * Math.PI * 2;
          const px = b.cx + Math.cos(ang) * r;
          const py = b.cy + Math.sin(ang) * r + exp * exp * 28;
          ctx.strokeStyle = b.col;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(b.cx + Math.cos(ang) * (r * 0.68), b.cy + Math.sin(ang) * (r * 0.68));
          ctx.lineTo(px, py);
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(px, py, 2.2 * scale, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    });
    ctx.restore();
  } else if (actor === 'volcano') {
    // Erupting volcanic peak with pulsing lava crater, flowing magma veins & glowing embers
    const vx = w * 0.55;
    const baseY = h * 0.88;
    const peakY = h * 0.44;
    ctx.save();

    // Crater magma bloom
    const glow = ctx.createRadialGradient(vx, peakY, 10, vx, peakY, 190 * scale);
    glow.addColorStop(0, 'rgba(254, 240, 138, 0.85)');
    glow.addColorStop(0.3, 'rgba(239, 68, 68, 0.55)');
    glow.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Mountain silhouette
    ctx.fillStyle = '#1c1917';
    ctx.beginPath();
    ctx.moveTo(vx - 260 * scale, baseY);
    ctx.lineTo(vx - 46 * scale, peakY);
    ctx.lineTo(vx + 46 * scale, peakY);
    ctx.lineTo(vx + 260 * scale, baseY);
    ctx.closePath();
    ctx.fill();

    // Pulsing molten lava vein down slope
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 5 * scale;
    ctx.beginPath();
    ctx.moveTo(vx - 12 * scale, peakY + 4);
    ctx.quadraticCurveTo(vx - 35 * scale, h * 0.62, vx - 72 * scale, baseY);
    ctx.stroke();

    // Erupting lava arcs
    for (let s = 0; s < 10; s++) {
      const p = (elapsedSec * 1.15 * amp + s * 0.1) % 1;
      const dir = (s % 2 === 0 ? 1 : -1) * (25 + s * 9) * scale;
      const sx = vx + dir * p;
      const sy = peakY - Math.sin(p * Math.PI) * 110 * scale + p * p * 35;
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.fillStyle = s % 2 === 0 ? '#fde047' : '#ef4444';
      ctx.beginPath();
      ctx.arc(sx, sy, (4.5 - p * 2.5) * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (actor === 'dancer') {
    // Concert spotlight beams + animated stage performer silhouette + pulsing audio bars
    const sx = w * 0.52 + Math.sin(elapsedSec * 2.2) * 32 * scale;
    const sy = h * 0.72;
    ctx.save();

    // Sweeping concert stage beams
    ctx.globalCompositeOperation = 'screen';
    for (let b = -1; b <= 1; b++) {
      const tilt = Math.sin(elapsedSec * 1.8 + b) * 120;
      const bg = ctx.createLinearGradient(w * (0.5 + b * 0.25), 0, sx + tilt, sy + 60);
      bg.addColorStop(0, accent);
      bg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.24;
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(w * (0.5 + b * 0.25) - 18, 0);
      ctx.lineTo(w * (0.5 + b * 0.25) + 18, 0);
      ctx.lineTo(sx + tilt + 95, sy + 80);
      ctx.lineTo(sx + tilt - 95, sy + 80);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    // Articulated stage dancer pose
    const groove = Math.sin(elapsedSec * 6.5 * amp);
    ctx.translate(sx, sy);
    ctx.scale(scale, scale);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(-16 - groove * 8, 34);
    ctx.moveTo(0, -18);
    ctx.lineTo(18 + groove * 6, 34);
    ctx.moveTo(0, -64);
    ctx.lineTo(0, -18);
    ctx.moveTo(0, -56);
    ctx.lineTo(-32, -74 - groove * 18);
    ctx.moveTo(0, -56);
    ctx.lineTo(34, -76 + groove * 18);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, -78, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

function drawCustomActorSprite(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  img: HTMLImageElement,
  accent: string,
  elapsedSec: number,
  t: number,
  motionIntensity: number,
  parallaxShift: number
) {
  const amp = Math.max(0.3, Math.min(2.0, motionIntensity));
  const bobY = Math.sin(elapsedSec * 2.4 * amp) * (h * 0.022);
  const glideX = (t - 0.5) * (w * 0.08 * amp) - parallaxShift * 0.4;
  const rot = Math.sin(elapsedSec * 1.7 * amp) * 0.035;
  const breath = 1 + Math.sin(elapsedSec * 2.8) * 0.028;

  const targetH = Math.min(h * 0.56, w * 0.42);
  const ratio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const drawW = targetH * ratio;
  const drawH = targetH;

  ctx.save();
  ctx.translate(w * 0.58 + glideX, h * 0.53 + bobY);
  ctx.rotate(rot);
  ctx.scale(breath, breath);

  // Subtle rim aura behind custom subject sprite
  const aura = ctx.createRadialGradient(0, 0, 12, 0, 0, Math.max(drawW, drawH) * 0.65);
  aura.addColorStop(0, accent);
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = 0.24;
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(drawW, drawH) * 0.65, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

// Layer E: Dynamic Weather & Environmental Physics Particles
function drawWeatherParticles(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  weather: VideoWeatherType,
  accent: string,
  elapsedSec: number,
  amp: number
) {
  if (!weather || weather === 'none') return;
  ctx.save();

  if (weather === 'rain') {
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.42)';
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 65; i++) {
      const rx = ((i * 157 + elapsedSec * 220) % (w + 120)) - 60;
      const ry = ((i * 113 + elapsedSec * 980 * amp) % (h + 60)) - 30;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 9, ry + 26);
      ctx.stroke();
    }
  } else if (weather === 'snow') {
    ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
    for (let i = 0; i < 45; i++) {
      const sx = ((i * 179 + Math.sin(elapsedSec * 1.4 + i) * 28) % w + w) % w;
      const sy = ((i * 97 + elapsedSec * (55 + (i % 4) * 18) * amp) % h);
      ctx.beginPath();
      ctx.arc(sx, sy, 1.5 + (i % 3) * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (weather === 'embers') {
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 32; i++) {
      const ex = ((i * 193 + Math.sin(elapsedSec * 2.2 + i) * 32) % w + w) % w;
      const ey = h - ((elapsedSec * (90 + (i % 4) * 35) + i * 63) % h);
      ctx.globalAlpha = 0.4 + 0.5 * Math.abs(Math.sin(elapsedSec * 4 + i));
      ctx.fillStyle = i % 2 === 0 ? '#fb923c' : '#fde047';
      ctx.beginPath();
      ctx.arc(ex, ey, 1.5 + (i % 3) * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (weather === 'speedlines') {
    ctx.globalCompositeOperation = 'screen';
    ctx.strokeStyle = accent;
    for (let i = 0; i < 18; i++) {
      const y = ((i * 67) % h);
      const x = (((i * 211 - elapsedSec * 1250 * amp) % (w + 260)) + (w + 260)) % (w + 260) - 130;
      ctx.globalAlpha = 0.14 + (i % 3) * 0.08;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 115, y);
      ctx.stroke();
    }
  } else if (weather === 'stars') {
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 40; i++) {
      const sx = ((i * 197 + elapsedSec * (6 + (i % 4) * 5)) % (w + 30)) - 15;
      const sy = ((i * 113) % h);
      ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(elapsedSec * 1.9 + i));
      ctx.fillStyle = i % 4 === 0 ? accent : '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy, 0.9 + (i % 3) * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (weather === 'pollen') {
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 18; i++) {
      const px = ((i * 183 + elapsedSec * (16 + i * 3)) % (w + 60)) - 30;
      const py = h * (0.18 + ((i * 29) % 68) / 100) + Math.sin(elapsedSec * 1.1 + i) * 14;
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(px, py, 2 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// Living atmospheric physics simulation per topic/visual style (clouds, god-rays, lens flare)
function drawLivingAtmosphereEffects(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  accent: string,
  elapsedSec: number,
  style: VideoVisualStyle,
  topicText: string
) {
  const lower = topicText.toLowerCase();
  const isWater =
    style === 'wave' || /\b(ocean|sea|water|beach|sunset|sunrise|lake|island|river|mountain)\b/.test(lower);

  ctx.save();

  // 1. Volumetric drifting Sunbeams / God-Rays
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let r = 0; r < 3; r++) {
    const rayBaseX = w * (0.58 + r * 0.1) + Math.sin(elapsedSec * 0.35 + r * 1.4) * (w * 0.04);
    const rayGrad = ctx.createLinearGradient(rayBaseX, 0, rayBaseX - w * 0.18, h * 0.85);
    rayGrad.addColorStop(0, accent);
    rayGrad.addColorStop(0.55, 'rgba(255,255,255,0.2)');
    rayGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.055 + 0.02 * Math.sin(elapsedSec * 0.9 + r);
    ctx.fillStyle = rayGrad;
    ctx.beginPath();
    ctx.moveTo(rayBaseX - w * 0.03, 0);
    ctx.lineTo(rayBaseX + w * 0.07, 0);
    ctx.lineTo(rayBaseX - w * 0.05, h * 0.9);
    ctx.lineTo(rayBaseX - w * 0.24, h * 0.9);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 2. Drifting atmospheric mist / high-altitude clouds
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let c = 0; c < 4; c++) {
    const cx = ((c * 340 + elapsedSec * (14 + c * 4)) % (w + 460)) - 230;
    const cy = h * (0.16 + (c % 2) * 0.28) + Math.sin(elapsedSec * 0.4 + c) * 10;
    const cw = w * (0.28 + (c % 2) * 0.1);
    const ch = h * 0.075;
    const mistGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, cw);
    mistGrad.addColorStop(0, 'rgba(255,255,255,0.32)');
    mistGrad.addColorStop(0.55, accent);
    mistGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.06;
    ctx.fillStyle = mistGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, cw, ch, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 3. Water caustics shimmer when aquatic
  if (isWater) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 14; i++) {
      const depth = i / 13;
      const ry = h * (0.58 + depth * 0.36);
      const rw = w * (0.04 + depth * 0.16) * (0.7 + 0.3 * Math.sin(elapsedSec * 2.4 + i));
      const rx = w * 0.56 + Math.sin(elapsedSec * 1.4 + i * 0.9) * (16 + depth * 28);
      ctx.globalAlpha = 0.08 + 0.1 * Math.abs(Math.sin(elapsedSec * 2.1 + i * 1.3));
      ctx.fillStyle = i % 3 === 0 ? '#fffbeb' : accent;
      ctx.fillRect(rx - rw / 2, ry, rw, 1.5 + depth * 2.5);
    }
    ctx.restore();
  }

  // 4. Anamorphic Horizon Lens Flare
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const flareY = h * (0.34 + Math.sin(elapsedSec * 0.25) * 0.03);
  const flareGrad = ctx.createLinearGradient(0, flareY, w, flareY);
  flareGrad.addColorStop(0, 'rgba(0,0,0,0)');
  flareGrad.addColorStop(0.55, accent);
  flareGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.11;
  ctx.fillStyle = flareGrad;
  ctx.fillRect(0, flareY - 1.5, w, 3);
  ctx.restore();

  ctx.restore();
}

function applyColorGradeAndOpticalFinish(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  grade: VideoColorGrade,
  elapsedSec: number,
  settings: VideoColorSettings
) {
  // Real-time exposure/contrast/saturation adjustment when customized from defaults
  const hasCustomGrade =
    Math.abs(settings.brightness - 100) > 1 ||
    Math.abs(settings.contrast - 100) > 1 ||
    Math.abs(settings.saturation - 100) > 1;
  if (hasCustomGrade && ctx.canvas) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.filter = `brightness(${settings.brightness}%) contrast(${settings.contrast}%) saturate(${settings.saturation}%)`;
    ctx.drawImage(ctx.canvas, 0, 0, w, h);
    ctx.restore();
  }

  // Warmth / Temperature shift
  if (Math.abs(settings.warmth) >= 2) {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    const amt = Math.min(0.32, Math.abs(settings.warmth) / 95);
    ctx.fillStyle =
      settings.warmth > 0
        ? `rgba(251, 146, 60, ${amt.toFixed(3)})`
        : `rgba(56, 189, 248, ${amt.toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Subtle cinematic color grade pass
  if (grade === 'kodak-film') {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(251, 191, 36, 0.14)');
    g.addColorStop(1, 'rgba(15, 23, 42, 0.24)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  } else if (grade === 'teal-orange') {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, 'rgba(6, 182, 212, 0.16)');
    g.addColorStop(1, 'rgba(249, 115, 22, 0.18)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  } else if (grade === 'noir-contrast') {
    ctx.save();
    ctx.globalCompositeOperation = 'saturation';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  } else if (grade === 'warm-sunset') {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, 'rgba(251, 113, 133, 0.18)');
    g.addColorStop(1, 'rgba(245, 158, 11, 0.22)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  } else if (grade === 'cyber-neon') {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, 'rgba(34, 211, 238, 0.22)');
    g.addColorStop(1, 'rgba(168, 85, 247, 0.22)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Animated 35mm organic film grain texture
  if (settings.grain > 0) {
    const noiseCanvas = getFilmGrainPatternCanvas();
    if (noiseCanvas) {
      const pat = ctx.createPattern(noiseCanvas, 'repeat');
      if (pat) {
        ctx.save();
        const jx = Math.floor((elapsedSec * 97) % 160);
        const jy = Math.floor((elapsedSec * 131) % 160);
        ctx.translate(-jx, -jy);
        ctx.globalAlpha = Math.min(0.85, settings.grain / 100);
        ctx.fillStyle = pat;
        ctx.fillRect(jx, jy, w + 160, h + 160);
        ctx.restore();
      }
    }
  }

  // Optical lens corner vignette
  if (settings.vignette > 0) {
    const vigAlpha = Math.min(0.85, (settings.vignette / 100) * 0.92);
    const vig = ctx.createRadialGradient(w / 2, h / 2, w * 0.34, w / 2, h / 2, w * 0.78);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(2,6,23,${vigAlpha.toFixed(3)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }
}

function applyOpenArtStylePostPass(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  artStyle: OpenArtStylePack,
  accent: string,
  elapsedSec: number
) {
  if (!artStyle || artStyle === 'photoreal-cinema') return;
  ctx.save();
  if (artStyle === 'cartoon-2d') {
    // Crisp cel-shaded toon pop + bold comic ink outlines & animated sparkles
    ctx.globalCompositeOperation = 'soft-light';
    const celLight = ctx.createRadialGradient(w * 0.5, h * 0.4, w * 0.06, w * 0.5, h * 0.5, w * 0.72);
    celLight.addColorStop(0, 'rgba(255, 255, 255, 0.26)');
    celLight.addColorStop(0.65, `${accent}18`);
    celLight.addColorStop(1, 'rgba(15, 23, 42, 0.28)');
    ctx.fillStyle = celLight;
    ctx.fillRect(0, 0, w, h);

    // Subtle toon comic dot texture along perimeter
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(2, 6, 23, 0.1)';
    for (let y = 16; y < h; y += 34) {
      ctx.beginPath();
      ctx.arc(16, y, 2.2, 0, Math.PI * 2);
      ctx.arc(w - 16, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bold hand-inked double comic frame
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 7;
    ctx.strokeRect(3.5, 3.5, w - 7, h - 7);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(9, 9, w - 18, h - 18);

    // Animated cartoon star-sparkles near corners
    const pulse = 0.65 + 0.35 * Math.sin(elapsedSec * 6.5);
    ctx.fillStyle = '#fde047';
    ctx.globalAlpha = 0.72 * pulse;
    const pts = [
      [w * 0.08, h * 0.16],
      [w * 0.91, h * 0.22],
      [w * 0.12, h * 0.82],
    ];
    for (const [sx, sy] of pts) {
      ctx.beginPath();
      ctx.moveTo(sx, sy - 9);
      ctx.lineTo(sx + 3, sy - 3);
      ctx.lineTo(sx + 9, sy);
      ctx.lineTo(sx + 3, sy + 3);
      ctx.lineTo(sx, sy + 9);
      ctx.lineTo(sx - 3, sy + 3);
      ctx.lineTo(sx - 9, sy);
      ctx.lineTo(sx - 3, sy - 3);
      ctx.closePath();
      ctx.fill();
    }
  } else if (artStyle === 'anime-ghibli') {
    ctx.globalCompositeOperation = 'screen';
    const skyBloom = ctx.createLinearGradient(0, 0, w, h * 0.65);
    skyBloom.addColorStop(0, 'rgba(125, 211, 252, 0.14)');
    skyBloom.addColorStop(0.55, 'rgba(253, 224, 71, 0.08)');
    skyBloom.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = skyBloom;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.5)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
  } else if (artStyle === 'cyberpunk-3d') {
    ctx.globalCompositeOperation = 'screen';
    const neonWash = ctx.createLinearGradient(0, 0, w, h);
    neonWash.addColorStop(0, 'rgba(34, 211, 238, 0.16)');
    neonWash.addColorStop(0.5, 'rgba(236, 72, 153, 0.12)');
    neonWash.addColorStop(1, 'rgba(168, 85, 247, 0.18)');
    ctx.fillStyle = neonWash;
    ctx.fillRect(0, 0, w, h);
  } else if (artStyle === 'pixar-3d') {
    ctx.globalCompositeOperation = 'soft-light';
    const rim = ctx.createRadialGradient(w * 0.5, h * 0.35, w * 0.08, w * 0.5, h * 0.5, w * 0.68);
    rim.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
    rim.addColorStop(1, 'rgba(14, 165, 233, 0.12)');
    ctx.fillStyle = rim;
    ctx.fillRect(0, 0, w, h);
  } else if (artStyle === 'watercolor-ink') {
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = 'rgba(254, 243, 199, 0.22)';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'multiply';
    const wash = ctx.createLinearGradient(0, 0, w, h);
    wash.addColorStop(0, 'rgba(226, 232, 240, 0.12)');
    wash.addColorStop(1, 'rgba(203, 213, 225, 0.18)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, w, h);
  } else if (artStyle === 'pixel-synth') {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.16)';
    for (let y = 0; y < h; y += 5) {
      ctx.fillRect(0, y, w, 2);
    }
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.06 + 0.02 * Math.sin(elapsedSec * 4);
    ctx.fillRect(0, 0, w, h);
  } else if (artStyle === 'noir-graphic') {
    ctx.globalCompositeOperation = 'saturation';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.88)';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.7)';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, w - 20, h - 20);
  } else if (artStyle === 'oil-impasto') {
    ctx.globalCompositeOperation = 'soft-light';
    const glaze = ctx.createRadialGradient(w * 0.45, h * 0.4, w * 0.05, w * 0.5, h * 0.5, w * 0.72);
    glaze.addColorStop(0, 'rgba(251, 191, 36, 0.24)');
    glaze.addColorStop(1, 'rgba(120, 53, 15, 0.28)');
    ctx.fillStyle = glaze;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255, 251, 235, 0.08)';
    ctx.lineWidth = 3;
    for (let k = 0; k < 14; k++) {
      const lx = ((k * 137) % w);
      const ly = ((k * 89) % h);
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx + 42, ly - 10);
      ctx.stroke();
    }
  } else if (artStyle === 'hologram-hud') {
    ctx.globalCompositeOperation = 'screen';
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.14)';
    ctx.lineWidth = 1;
    const step = 48;
    for (let gx = 0; gx < w; gx += step) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }
    for (let gy = 0; gy < h; gy += step) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }
    const scanY = ((elapsedSec * 120) % h);
    ctx.fillStyle = 'rgba(34, 211, 238, 0.12)';
    ctx.fillRect(0, scanY, w, 6);
  }
  ctx.restore();
}

function applyCapCutVideoFx(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  fx: VideoFxType,
  accent: string,
  elapsedSec: number,
  sceneLocal: number
) {
  if (!fx || fx === 'none') return;
  ctx.save();
  if (fx === 'glitch-rgb') {
    const jitter = Math.sin(elapsedSec * 29) * 9;
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = 'rgba(34, 211, 238, 0.18)';
    ctx.fillRect(jitter, h * 0.18, w, 12);
    ctx.fillRect(-jitter, h * 0.64, w, 16);
    ctx.fillStyle = 'rgba(244, 63, 94, 0.22)';
    ctx.fillRect(-jitter * 1.4, h * 0.42, w, 10);
    ctx.fillRect(jitter * 1.2, h * 0.81, w, 8);
    if (ctx.canvas && Math.sin(elapsedSec * 19) > 0.35) {
      ctx.globalAlpha = 0.28;
      ctx.drawImage(ctx.canvas, jitter, 0, w, h);
    }
  } else if (fx === 'vhs-retro') {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    for (let y = 0; y < h; y += 4) {
      ctx.fillRect(0, y, w, 1.5);
    }
    const barY = ((elapsedSec * 140) % (h + 60)) - 30;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(0, barY, w, 16);
    ctx.fillStyle = 'rgba(244, 63, 94, 0.9)';
    ctx.beginPath();
    ctx.arc(w - 86, 28, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(`REC 00:${Math.floor(elapsedSec).toString().padStart(2, '0')}`, w - 74, 32);
  } else if (fx === 'flash-beat') {
    const beatCycle = (elapsedSec * 2.0) % 1;
    if (beatCycle < 0.18) {
      const alpha = (1 - beatCycle / 0.18) * 0.34;
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }
  } else if (fx === 'light-leak') {
    ctx.globalCompositeOperation = 'screen';
    const cx = w * (0.15 + 0.7 * (0.5 + 0.5 * Math.sin(elapsedSec * 1.1)));
    const cy = h * (0.2 + 0.3 * Math.cos(elapsedSec * 0.8));
    const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, w * 0.55);
    g.addColorStop(0, 'rgba(251, 146, 60, 0.38)');
    g.addColorStop(0.45, 'rgba(244, 63, 94, 0.2)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  } else if (fx === 'shake-impact') {
    if (ctx.canvas) {
      const decay = Math.max(0.25, 1 - sceneLocal / 2.5);
      const sx = Math.sin(elapsedSec * 42) * 5 * decay;
      const sy = Math.cos(elapsedSec * 37) * 4 * decay;
      ctx.drawImage(ctx.canvas, sx, sy, w, h);
    }
  } else if (fx === 'blur-glow') {
    if (ctx.canvas) {
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.25;
      ctx.filter = 'blur(8px)';
      ctx.drawImage(ctx.canvas, 0, 0, w, h);
      ctx.filter = 'none';
    }
  } else if (fx === 'film-burn') {
    ctx.globalCompositeOperation = 'screen';
    const burnProg = 0.5 + 0.5 * Math.sin(elapsedSec * 2.2);
    const gL = ctx.createRadialGradient(w * 0.08, h * 0.2, 10, w * 0.15, h * 0.25, w * 0.52);
    gL.addColorStop(0, `rgba(251, 113, 133, ${(0.42 * burnProg).toFixed(3)})`);
    gL.addColorStop(0.5, `rgba(249, 115, 22, ${(0.24 * burnProg).toFixed(3)})`);
    gL.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gL;
    ctx.fillRect(0, 0, w, h);
  } else if (fx === 'kaleidoscope') {
    if (ctx.canvas) {
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.24;
      ctx.save();
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(ctx.canvas, 0, 0, w, h);
      ctx.restore();
    }
  } else if (fx === 'halftone-pop') {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.16)';
    for (let gy = 14; gy < h; gy += 22) {
      for (let gx = 14; gx < w; gx += 22) {
        ctx.beginPath();
        ctx.arc(gx, gy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (fx === 'letterbox-pulse') {
    const pulseBar = Math.round(h * (0.04 + 0.045 * (0.5 + 0.5 * Math.sin(elapsedSec * 3.8))));
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, w, pulseBar);
    ctx.fillRect(0, h - pulseBar, w, pulseBar);
  }
  if (fx !== 'vhs-retro') {
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.04;
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

function resolveFontFamily(fontStyle: VideoFontStyle = 'modern-sans'): string {
  if (fontStyle === 'editorial-serif') return 'Georgia, "Times New Roman", serif';
  if (fontStyle === 'cyber-mono') return '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
  if (fontStyle === 'impact-bold') return 'Impact, "Arial Black", system-ui, sans-serif';
  return 'system-ui, -apple-system, sans-serif';
}

function drawKineticSubtitles(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  text: string,
  t: number,
  sceneLocal: number,
  scaleFactor: number,
  accent: string,
  animation: VideoTextAnimation = 'fade-up',
  position: VideoCaptionPosition = 'bottom',
  hudMode: VideoHudMode = 'cinema',
  aspect: VideoAspectRatio = '16:9',
  fontStyle: VideoFontStyle = 'modern-sans'
) {
  const cleanText = text.trim().slice(0, 96);
  if (!cleanText) return;

  const barOffset = hudMode === 'cinema' ? (aspect === '16:9' ? Math.round(h * 0.068) : Math.round(h * 0.045)) : 0;
  let sy = h - barOffset - Math.round(48 * scaleFactor);
  if (position === 'center') sy = Math.round(h * 0.5 - 18 * scaleFactor);
  else if (position === 'top-banner') sy = barOffset + Math.round(28 * scaleFactor);
  else if (hudMode === 'editorial') sy = h - Math.round(74 * scaleFactor);

  ctx.save();
  let revealText = cleanText;
  let yOffset = 0;
  let scale = 1;
  let alpha = 1;
  let glitchShift = 0;

  if (animation === 'fade-up') {
    const p = Math.min(1, sceneLocal / 0.35);
    alpha = p;
    yOffset = (1 - p) * 12 * scaleFactor;
  } else if (animation === 'typewriter') {
    const charCount = Math.max(1, Math.ceil(cleanText.length * Math.min(1, t * 1.45)));
    revealText = cleanText.slice(0, charCount) + (charCount < cleanText.length ? '▌' : '');
  } else if (animation === 'pop-bounce') {
    const p = Math.min(1, sceneLocal / 0.28);
    scale = p < 0.7 ? 0.6 + (p / 0.7) * 0.52 : 1.12 - ((p - 0.7) / 0.3) * 0.12;
  } else if (animation === 'glitch-flicker') {
    glitchShift = sceneLocal < 0.65 ? Math.sin(sceneLocal * 55) * 4 * scaleFactor : 0;
  }

  const subFont = Math.round((position === 'center' ? 20 : 16) * scaleFactor);
  ctx.font = `700 ${subFont}px ${resolveFontFamily(fontStyle)}`;
  const boxPad = Math.round(36 * scaleFactor);
  const measured = ctx.measureText(revealText).width;
  const tw = Math.min(w - Math.round(44 * scaleFactor), measured + boxPad);
  const bh = Math.round((position === 'center' ? 42 : 36) * scaleFactor);

  ctx.globalAlpha = alpha;
  ctx.translate(w / 2 + glitchShift, sy + bh / 2 + yOffset);
  ctx.scale(scale, scale);

  ctx.fillStyle = position === 'neon-box' ? 'rgba(8, 15, 36, 0.88)' : 'rgba(2, 6, 23, 0.78)';
  ctx.beginPath();
  ctx.roundRect(-tw / 2, -bh / 2, tw, bh, position === 'neon-box' ? 10 : 7);
  ctx.fill();

  if (position === 'neon-box' || animation === 'karaoke') {
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(1.5, 2 * scaleFactor);
    ctx.stroke();
  }

  if (animation === 'karaoke') {
    const words = cleanText.split(/\s+/).filter(Boolean);
    const activeWordIdx = Math.min(words.length - 1, Math.floor(t * words.length * 1.08));
    let totalWordW = 0;
    const spaceW = ctx.measureText(' ').width;
    const widths = words.map((wd) => ctx.measureText(wd).width);
    totalWordW = widths.reduce((a, b) => a + b, 0) + Math.max(0, words.length - 1) * spaceW;
    const maxW = tw - 18;
    const drawScale = totalWordW > maxW ? maxW / totalWordW : 1;
    let cursorX = -(Math.min(totalWordW, maxW)) / 2;
    ctx.textAlign = 'left';
    words.forEach((wd, wi) => {
      const wdW = widths[wi] * drawScale;
      if (wi === activeWordIdx) {
        ctx.fillStyle = accent;
        ctx.fillRect(cursorX - 3, -bh * 0.34, wdW + 6, bh * 0.68);
        ctx.fillStyle = '#020617';
      } else {
        ctx.fillStyle = wi < activeWordIdx ? '#e2e8f0' : '#94a3b8';
      }
      ctx.fillText(wd, cursorX, Math.round(subFont * 0.35), wdW + 2);
      cursorX += wdW + spaceW * drawScale;
    });
  } else {
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.fillText(revealText, 0, Math.round(subFont * 0.35), tw - 16);
  }
  ctx.restore();
}

function drawStickerBadge(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  badge: VideoStickerBadge,
  accent: string,
  scaleFactor: number,
  elapsedSec: number,
  hudMode: VideoHudMode,
  aspect: VideoAspectRatio
) {
  if (!badge || badge === 'none') return;
  const labels: Record<Exclude<VideoStickerBadge, 'none'>, string> = {
    LIVE: '● LIVE',
    SUBSCRIBE: '★ SUBSCRIBE',
    '2026': '2026 PRO',
    NEW: '✦ NEW DROP',
    PRO: 'PRO STUDIO',
    VIRAL: '⚡ VIRAL CUT',
  };
  const label = labels[badge];
  if (!label) return;
  const barOffset = hudMode === 'cinema' ? (aspect === '16:9' ? Math.round(h * 0.075) : Math.round(h * 0.05)) : 16;
  ctx.save();
  const pulse = 1 + 0.03 * Math.sin(elapsedSec * 5.2);
  ctx.font = `800 ${Math.round(12 * scaleFactor)}px system-ui, sans-serif`;
  const bw = ctx.measureText(label).width + Math.round(22 * scaleFactor);
  const bh = Math.round(26 * scaleFactor);
  const bx = w - bw - Math.round(24 * scaleFactor);
  const by = barOffset + Math.round(12 * scaleFactor);
  ctx.translate(bx + bw / 2, by + bh / 2);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = badge === 'LIVE' || badge === 'VIRAL' ? '#e11d48' : 'rgba(2, 6, 23, 0.85)';
  ctx.beginPath();
  ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 6);
  ctx.fill();
  ctx.strokeStyle = badge === 'LIVE' || badge === 'VIRAL' ? '#fda4af' : accent;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(label, 0, Math.round(4.5 * scaleFactor));
  ctx.restore();
}

export interface VisionRealismLensSpec {
  id: VideoRealismLens;
  label: string;
  optics: string;
  defaultGrade: VideoColorGrade;
  fps: 30 | 60;
}

export const VISION_REALISM_LENSES: VisionRealismLensSpec[] = [
  { id: 'imax-65mm', label: 'IMAX 65mm Photoreal', optics: 'Anamorphic 50mm f/1.4 · Kodak 35mm', defaultGrade: 'kodak-film', fps: 30 },
  { id: 'drone-4k', label: '4K Aerial Drone', optics: '24mm Wide Gimbal · Smooth Horizon', defaultGrade: 'teal-orange', fps: 60 },
  { id: 'macro-product', label: 'Studio Macro Commercial', optics: '100mm Macro f/2.8 · Key Rim Light', defaultGrade: 'natural', fps: 60 },
  { id: 'wildlife-tele', label: 'National Geo Wildlife', optics: '400mm Telephoto · Natural Mist', defaultGrade: 'warm-sunset', fps: 30 },
  { id: 'scifi-unreal', label: 'Unreal Sci-Fi Cinema', optics: '35mm Raytraced Volumetric Bloom', defaultGrade: 'cyber-neon', fps: 60 },
];

export interface VisionSearchPreset {
  id: string;
  label: string;
  query: string;
  lens: VideoRealismLens;
  tags: string[];
}

export const VISION_SEARCH_PRESETS: VisionSearchPreset[] = [
  {
    id: 'tokyo-neon-chase',
    label: 'Tokyo Neon Rain Chase',
    query: 'Cinematic midnight supercar drifting through rain-soaked Shibuya neon Tokyo streets',
    lens: 'imax-65mm',
    tags: ['Supercar', 'Night Rain', 'Neon Reflections'],
  },
  {
    id: 'starship-orbit',
    label: 'Starship Orbital Launch',
    query: 'Heavy rocket launching at golden hour lifting through clouds into Earth orbit',
    lens: 'drone-4k',
    tags: ['Aerospace', 'Golden Hour', 'Launch'],
  },
  {
    id: 'himalaya-sunrise',
    label: 'Himalayan Drone Sunrise',
    query: '4K aerial drone soaring over snow-capped Himalayan peaks above golden morning clouds',
    lens: 'drone-4k',
    tags: ['Mountains', 'Aerial', 'Sunrise'],
  },
  {
    id: 'ocean-whale-deep',
    label: 'Bioluminescent Deep Ocean',
    query: 'Giant humpback whale gliding through glowing turquoise sunlit deep ocean currents',
    lens: 'wildlife-tele',
    tags: ['Ocean', 'Wildlife', 'Volumetric Rays'],
  },
  {
    id: 'mars-colony',
    label: 'Mars Habitat Sunrise',
    query: 'Futuristic astronauts walking across red Martian canyon toward solar biodome habitat',
    lens: 'scifi-unreal',
    tags: ['Mars', 'Sci-Fi', 'Astronauts'],
  },
  {
    id: 'smart-glasses-ad',
    label: 'AR Smart Glasses Reveal',
    query: 'Sleek titanium AR smart glasses floating in dark studio with holographic neural interface',
    lens: 'macro-product',
    tags: ['Product', 'Macro', 'Commercial'],
  },
  {
    id: 'nordic-train-snow',
    label: 'Nordic Express Blizzard',
    query: 'High-speed silver express train cutting across frozen snowy alpine viaduct under aurora sky',
    lens: 'imax-65mm',
    tags: ['Train', 'Snow', 'Aurora'],
  },
  {
    id: 'volcano-dragon-epic',
    label: 'Volcanic Ember Horizon',
    query: 'Ancient fire dragon rising above glowing volcanic caldera through swirling ash and embers',
    lens: 'scifi-unreal',
    tags: ['Fantasy', 'Volcano', 'Embers'],
  },
];

export function searchVisionBlueprints(query: string): VisionSearchPreset[] {
  const clean = query.toLowerCase().trim();
  if (!clean) return VISION_SEARCH_PRESETS;
  const tokens = clean.split(/\s+/).filter((t) => t.length >= 2);
  const scored = VISION_SEARCH_PRESETS.map((preset) => {
    const hay = `${preset.label} ${preset.query} ${preset.tags.join(' ')}`.toLowerCase();
    let score = 0;
    if (hay.includes(clean)) score += 10;
    for (const tk of tokens) {
      if (hay.includes(tk)) score += 3;
    }
    return { preset, score };
  }).filter((x) => x.score > 0);
  scored.sort((a, b) => b.score - a.score);
  return scored.length > 0 ? scored.map((s) => s.preset) : VISION_SEARCH_PRESETS.slice(0, 4);
}

export function buildVisionToRealOfflineResult(
  query: string,
  lens: VideoRealismLens = 'imax-65mm',
  sourceImage?: string
): {
  groundingSummary: string;
  realismSpec: string;
  sources: Array<{ title: string; uri: string }>;
  shots: VisionSearchShotCard[];
  fullProject: BuiltVideoProject;
} {
  const clean = query.trim() || 'Cinematic sunrise documentary over futuristic city';
  const lensSpec = VISION_REALISM_LENSES.find((l) => l.id === lens) || VISION_REALISM_LENSES[0];
  const analyzed = analyzeMediaPrompt(clean);
  const baseScenes = buildStoryAccurateVideoScenes(analyzed.cleanPrompt, sourceImage);
  const camCycle: VideoCameraMotion[] = ['ken-burns', 'zoom-in', 'pan-right', 'zoom-out', 'pan-left'];
  const fxCycle: VideoFxType[] = ['none', 'light-leak', 'film-burn', 'blur-glow'];
  const sfxCycle: VideoSceneSfx[] = ['whoosh', 'impact-boom', 'cinema-hit', 'sparkle-chime'];

  const upgradedScenes: VideoScene[] = baseScenes.map((sc, idx) => ({
    ...sc,
    cameraMotion: lens === 'drone-4k' ? (idx % 2 === 0 ? 'pan-right' : 'zoom-out') : camCycle[idx % camCycle.length],
    videoFx: lens === 'scifi-unreal' && idx === 1 ? 'blur-glow' : fxCycle[idx % fxCycle.length],
    sceneSfx: sfxCycle[idx % sfxCycle.length],
    artStyle: lens === 'scifi-unreal' ? 'cyberpunk-3d' : 'photoreal-cinema',
    parallaxDepth: lens === 'drone-4k' ? 1.45 : 1.25,
    motionIntensity: lensSpec.fps === 60 ? 1.2 : 1.0,
    transition: idx === 0 ? 'dissolve' : 'zoom-blur',
    transitionSec: 0.55,
  }));

  const shots: VisionSearchShotCard[] = upgradedScenes.map((sc, idx) => ({
    id: `vshot-${idx + 1}-${Date.now()}`,
    title: sc.headline || `Shot 0${idx + 1}`,
    lensLabel: `${lensSpec.label} · ${(sc.cameraMotion || 'ken-burns').toUpperCase()}`,
    tags: [
      sc.timeOfDay && sc.timeOfDay !== 'auto' ? sc.timeOfDay : analyzed.timeOfDay,
      sc.weatherFx && sc.weatherFx !== 'none' ? sc.weatherFx : 'clear optics',
      sc.palette,
    ],
    scene: sc,
  }));

  const fullProject: BuiltVideoProject = {
    title: `${analyzed.titleCase} · Real Cut`,
    aspectRatio: detectAspectRatioFromPrompt(clean),
    mood: detectMoodFromPrompt(clean),
    colorGrade: lensSpec.defaultGrade,
    hudMode: 'cinema',
    artStyle: lens === 'scifi-unreal' ? 'cyberpunk-3d' : 'photoreal-cinema',
    realismBoost: true,
    realismLens: lens,
    fps: lensSpec.fps,
    musicVolume: 0.72,
    colorSettings: {
      ...DEFAULT_VIDEO_COLOR_SETTINGS,
      contrast: 108,
      saturation: 112,
      atmosphere: 120,
      vignette: 52,
    },
    directorNotes: `Vision→Real (${lensSpec.label}): ${lensSpec.optics} · ${analyzed.subjectLabel} in ${analyzed.environmentLabel}.`,
    ...(sourceImage ? { sourceImage } : {}),
    scenes: upgradedScenes,
  };

  return {
    groundingSummary: `Synthesized ${lensSpec.label} realism sequence for "${analyzed.titleCase}" featuring ${analyzed.subjectLabel} set in ${analyzed.environmentLabel} with volumetric lighting and depth parallax.`,
    realismSpec: lensSpec.optics,
    sources: [],
    shots,
    fullProject,
  };
}

function drawVisionToRealPass(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  lens: VideoRealismLens,
  accent: string,
  elapsedSec: number,
  progress: number
) {
  ctx.save();

  // 1. Diagonal Volumetric Sun / Key-Light Shafts
  const rayX = w * (0.28 + 0.12 * Math.sin(progress * Math.PI + elapsedSec * 0.15));
  const rayGrad = ctx.createLinearGradient(rayX, 0, rayX + w * 0.34, h * 0.85);
  rayGrad.addColorStop(0, lens === 'scifi-unreal' ? 'rgba(56, 189, 248, 0.14)' : 'rgba(255, 247, 224, 0.13)');
  rayGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.04)');
  rayGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = rayGrad;
  ctx.beginPath();
  ctx.moveTo(rayX - w * 0.08, 0);
  ctx.lineTo(rayX + w * 0.16, 0);
  ctx.lineTo(rayX + w * 0.52, h);
  ctx.lineTo(rayX - w * 0.04, h);
  ctx.closePath();
  ctx.fill();

  // 2. Anamorphic Horizontal Lens Flare Streak
  const flareY = h * (lens === 'macro-product' ? 0.36 : 0.24);
  const flareX = w * (0.35 + 0.3 * Math.sin(elapsedSec * 0.22));
  const flareGrad = ctx.createLinearGradient(flareX - w * 0.38, flareY, flareX + w * 0.38, flareY);
  flareGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  flareGrad.addColorStop(0.42, `${accent}1e`);
  flareGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.28)');
  flareGrad.addColorStop(0.58, `${accent}1e`);
  flareGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = flareGrad;
  ctx.fillRect(0, flareY - 2, w, 4);

  // 3. Horizon Depth Atmospheric Haze & Specular Ground Reflection Sheen
  ctx.globalCompositeOperation = 'source-over';
  const hazeGrad = ctx.createLinearGradient(0, h * 0.56, 0, h);
  hazeGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
  hazeGrad.addColorStop(0.45, 'rgba(148, 163, 184, 0.05)');
  hazeGrad.addColorStop(1, 'rgba(2, 6, 23, 0.22)');
  ctx.fillStyle = hazeGrad;
  ctx.fillRect(0, h * 0.56, w, h * 0.44);

  // 4. Subtle 65mm Depth-of-Field Edge Falloff
  const dofGrad = ctx.createRadialGradient(w * 0.5, h * 0.48, Math.min(w, h) * 0.32, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  dofGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  dofGrad.addColorStop(1, 'rgba(2, 6, 23, 0.26)');
  ctx.fillStyle = dofGrad;
  ctx.fillRect(0, 0, w, h);

  ctx.restore();
}

export function getSceneAtTime(
  scenes: VideoScene[],
  elapsedSec: number
): { sceneIdx: number; sceneLocal: number; scene: VideoScene } {
  let accum = 0;
  for (let i = 0; i < scenes.length; i++) {
    const dur = Math.max(2, scenes[i].durationSec || 4);
    if (elapsedSec < accum + dur || i === scenes.length - 1) {
      return {
        sceneIdx: i,
        sceneLocal: Math.min(dur, Math.max(0, elapsedSec - accum)),
        scene: scenes[i],
      };
    }
    accum += dur;
  }
  return { sceneIdx: 0, sceneLocal: 0, scene: scenes[0] };
}

export function renderVideoSceneFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  project: BuiltVideoProject,
  elapsedSec: number,
  aspect: VideoAspectRatio,
  showSubtitles = true,
  hudModeOverride?: VideoHudMode,
  colorGradeOverride?: VideoColorGrade,
  showSafeGuides = false
): number {
  const scenes = project.scenes;
  if (!scenes || scenes.length === 0) return 0;

  const hudMode: VideoHudMode = hudModeOverride || project.hudMode || 'cinema';
  const colorGrade: VideoColorGrade =
    colorGradeOverride || project.colorGrade || detectColorGradeFromMood(project.mood || 'cinematic');
  const colorSettings: VideoColorSettings = {
    ...DEFAULT_VIDEO_COLOR_SETTINGS,
    ...(project.colorSettings || {}),
  };

  const totalSec = scenes.reduce((acc, s) => acc + Math.max(2, s.durationSec || 4), 0);
  const { sceneIdx, sceneLocal, scene } = getSceneAtTime(scenes, elapsedSec);
  const dur = Math.max(2, scene.durationSec || 4);
  const t = Math.min(1, Math.max(0, sceneLocal / dur));
  const clipSpeed = Math.max(0.5, Math.min(2.0, scene.clipSpeed ?? 1.0));
  const motionElapsed = elapsedSec * clipSpeed;
  const topicJoined = `${project.title} ${scene.headline} ${scene.caption}`;

  const [bgA, bgB, accent] = VIDEO_PALETTES[scene.palette] || VIDEO_PALETTES.cyan;
  const resolvedTimeOfDay: VideoTimeOfDay =
    scene.timeOfDay && scene.timeOfDay !== 'auto'
      ? scene.timeOfDay
      : detectTimeOfDayFromPrompt(topicJoined);
  const parallaxDepth = Math.max(0.4, Math.min(2.0, scene.parallaxDepth ?? 1.1));
  const incomingMotion = (scene.motionIntensity ?? 1.0) * clipSpeed;
  const parallaxShift = Math.sin(t * Math.PI) * 32 * parallaxDepth;

  // Layer 1: Dynamic Time-of-Day Celestial Sky Dome
  drawTimeOfDaySky(ctx, w, h, resolvedTimeOfDay, bgA, bgB, accent, motionElapsed, t, parallaxShift);

  // Configurable shot cut / transition engine
  const transitionType: VideoTransition = scene.transition || 'dissolve';
  const crossDur = transitionType === 'cut' ? 0 : Math.min(1.4, Math.max(0.2, scene.transitionSec ?? 0.55));
  const inTrans = sceneIdx > 0 && crossDur > 0 && sceneLocal < crossDur;
  const transProg = inTrans ? Math.min(1, sceneLocal / crossDur) : 1;
  const easeTrans = 0.5 - 0.5 * Math.cos(Math.PI * transProg);

  const incomingVis = resolveSceneVisualImage(project, scene, sceneIdx);

  const incomingTransform = {
    clipScale: scene.clipScale,
    panX: scene.panX,
    panY: scene.panY,
    flipHorizontal: scene.flipHorizontal,
    artStyle: scene.artStyle || project.artStyle,
  };

  if (inTrans && transitionType === 'dissolve') {
    const prevScene = scenes[sceneIdx - 1];
    const prevVis = resolveSceneVisualImage(project, prevScene, sceneIdx - 1);
    const prevTransform = {
      clipScale: prevScene.clipScale,
      panX: prevScene.panX,
      panY: prevScene.panY,
      flipHorizontal: prevScene.flipHorizontal,
      artStyle: prevScene.artStyle || project.artStyle,
    };
    if (prevVis.img) {
      drawCoverWithCameraMotion(
        ctx,
        prevVis.img,
        w,
        h,
        prevScene.cameraMotion || 'ken-burns',
        1,
        elapsedSec,
        1 - easeTrans,
        prevVis.isPhoto,
        prevScene.motionIntensity ?? 1.0,
        0,
        0,
        prevTransform
      );
    }
    if (incomingVis.img) {
      drawCoverWithCameraMotion(
        ctx,
        incomingVis.img,
        w,
        h,
        scene.cameraMotion || 'ken-burns',
        t,
        elapsedSec,
        easeTrans,
        incomingVis.isPhoto,
        incomingMotion,
        0,
        0,
        incomingTransform
      );
    }
  } else if (inTrans && transitionType === 'slide-left') {
    const prevScene = scenes[sceneIdx - 1];
    const prevVis = resolveSceneVisualImage(project, prevScene, sceneIdx - 1);
    const prevTransform = {
      clipScale: prevScene.clipScale,
      panX: prevScene.panX,
      panY: prevScene.panY,
      flipHorizontal: prevScene.flipHorizontal,
      artStyle: prevScene.artStyle || project.artStyle,
    };
    if (prevVis.img) {
      drawCoverWithCameraMotion(
        ctx,
        prevVis.img,
        w,
        h,
        prevScene.cameraMotion || 'ken-burns',
        1,
        elapsedSec,
        1,
        prevVis.isPhoto,
        prevScene.motionIntensity ?? 1.0,
        -easeTrans * w,
        0,
        prevTransform
      );
    }
    if (incomingVis.img) {
      drawCoverWithCameraMotion(
        ctx,
        incomingVis.img,
        w,
        h,
        scene.cameraMotion || 'ken-burns',
        t,
        elapsedSec,
        1,
        incomingVis.isPhoto,
        incomingMotion,
        (1 - easeTrans) * w,
        0,
        incomingTransform
      );
    }
  } else if (inTrans && transitionType === 'fade-black') {
    const prevScene = scenes[sceneIdx - 1];
    const prevVis = resolveSceneVisualImage(project, prevScene, sceneIdx - 1);
    const prevTransform = {
      clipScale: prevScene.clipScale,
      panX: prevScene.panX,
      panY: prevScene.panY,
      flipHorizontal: prevScene.flipHorizontal,
      artStyle: prevScene.artStyle || project.artStyle,
    };
    if (transProg < 0.5) {
      if (prevVis.img) {
        drawCoverWithCameraMotion(
          ctx,
          prevVis.img,
          w,
          h,
          prevScene.cameraMotion || 'ken-burns',
          1,
          elapsedSec,
          Math.max(0, 1 - transProg * 2),
          prevVis.isPhoto,
          prevScene.motionIntensity ?? 1.0,
          0,
          0,
          prevTransform
        );
      }
    } else if (incomingVis.img) {
      drawCoverWithCameraMotion(
        ctx,
        incomingVis.img,
        w,
        h,
        scene.cameraMotion || 'ken-burns',
        t,
        elapsedSec,
        Math.min(1, (transProg - 0.5) * 2),
        incomingVis.isPhoto,
        incomingMotion,
        0,
        0,
        incomingTransform
      );
    }
  } else if (inTrans && transitionType === 'zoom-blur') {
    const prevScene = scenes[sceneIdx - 1];
    const prevVis = resolveSceneVisualImage(project, prevScene, sceneIdx - 1);
    const prevTransform = {
      clipScale: prevScene.clipScale,
      panX: prevScene.panX,
      panY: prevScene.panY,
      flipHorizontal: prevScene.flipHorizontal,
      artStyle: prevScene.artStyle || project.artStyle,
    };
    const blurAmt = Math.sin(transProg * Math.PI) * 10;
    if (prevVis.img && transProg < 0.65) {
      drawCoverWithCameraMotion(
        ctx,
        prevVis.img,
        w,
        h,
        prevScene.cameraMotion || 'zoom-in',
        1,
        elapsedSec,
        1 - transProg,
        prevVis.isPhoto,
        1.4,
        0,
        blurAmt,
        prevTransform
      );
    }
    if (incomingVis.img) {
      drawCoverWithCameraMotion(
        ctx,
        incomingVis.img,
        w,
        h,
        scene.cameraMotion || 'zoom-in',
        t,
        elapsedSec,
        easeTrans,
        incomingVis.isPhoto,
        incomingMotion,
        0,
        blurAmt * 0.7,
        incomingTransform
      );
    }
  } else if (incomingVis.img) {
    drawCoverWithCameraMotion(
      ctx,
      incomingVis.img,
      w,
      h,
      scene.cameraMotion || 'ken-burns',
      t,
      elapsedSec,
      1,
      incomingVis.isPhoto,
      incomingMotion,
      0,
      0,
      incomingTransform
    );
  }

  // Layer 4: Real-Time Articulated Foreground Actor Animation (or Custom AI SVG Subject Sprite)
  const customActorImg =
    scene.actorSvg && scene.actorSvg.includes('<svg') && scene.animatedSubject !== 'none'
      ? getCachedVisualImage(
          `actor:${sceneIdx}:${scene.actorSvg.length}:${scene.headline}`,
          `data:image/svg+xml;charset=utf-8,${encodeURIComponent(scene.actorSvg)}`
        )
      : null;

  if (customActorImg) {
    drawCustomActorSprite(
      ctx,
      w,
      h,
      customActorImg,
      accent,
      elapsedSec,
      t,
      incomingMotion,
      parallaxShift
    );
  } else {
    const resolvedActor: VideoActorType =
      scene.animatedSubject && scene.animatedSubject !== 'auto'
        ? scene.animatedSubject
        : scene.mediaImage || project.sourceImage
        ? 'none'
        : detectActorFromPrompt(topicJoined);
    drawArticulatedActorRig(
      ctx,
      w,
      h,
      resolvedActor,
      accent,
      elapsedSec,
      t,
      incomingMotion,
      parallaxShift
    );
  }

  // Layer 5: Dynamic Weather Particles + Volumetric God-Rays & Atmosphere
  const resolvedWeather: VideoWeatherType =
    scene.weatherFx || detectWeatherFromPrompt(topicJoined);
  drawWeatherParticles(ctx, w, h, resolvedWeather, accent, motionElapsed, incomingMotion);

  if (colorSettings.atmosphere > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1.5, colorSettings.atmosphere / 100);
    drawLivingAtmosphereEffects(
      ctx,
      w,
      h,
      accent,
      motionElapsed,
      scene.visualStyle || 'aurora',
      topicJoined
    );
    ctx.restore();
  }

  // Layer 6: Optical color grade, film grain, OpenArt Art Style, Vision-to-Real Optics & CapCut Video FX
  applyColorGradeAndOpticalFinish(ctx, w, h, colorGrade, motionElapsed, colorSettings);
  applyOpenArtStylePostPass(ctx, w, h, scene.artStyle || project.artStyle || 'photoreal-cinema', accent, motionElapsed);
  if (project.realismBoost || (scene.artStyle || project.artStyle || 'photoreal-cinema') === 'photoreal-cinema') {
    drawVisionToRealPass(
      ctx,
      w,
      h,
      project.realismLens || 'imax-65mm',
      accent,
      motionElapsed,
      t
    );
  }
  applyCapCutVideoFx(ctx, w, h, scene.videoFx || 'none', accent, motionElapsed, sceneLocal);

  // Per-clip Fade In / Fade Out shutter curve
  const fadeSec = Math.max(0, Math.min(dur * 0.4, scene.fadeInOutSec ?? 0));
  if (fadeSec > 0) {
    let blackAlpha = 0;
    if (sceneLocal < fadeSec) blackAlpha = 1 - sceneLocal / fadeSec;
    else if (dur - sceneLocal < fadeSec) blackAlpha = 1 - (dur - sceneLocal) / fadeSec;
    if (blackAlpha > 0.01) {
      ctx.fillStyle = `rgba(2, 6, 23, ${Math.min(1, blackAlpha).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  const scaleFactor = w / (aspect === '16:9' ? 960 : aspect === '1:1' ? 720 : 540);
  const padX = Math.round((aspect === '16:9' ? 56 : 38) * scaleFactor);

  if (hudMode === 'cinema') {
    const barH = aspect === '16:9' ? Math.round(h * 0.068) : Math.round(h * 0.045);
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, w, barH);
    ctx.fillRect(0, h - barH, w, barH);

    if (sceneIdx === 0 && sceneLocal < 3.4) {
      const cardAlpha =
        sceneLocal < 0.6
          ? sceneLocal / 0.6
          : sceneLocal > 2.7
          ? Math.max(0, (3.4 - sceneLocal) / 0.7)
          : 1;
      ctx.save();
      ctx.globalAlpha = cardAlpha;
      const boxY = h - barH - Math.round(118 * scaleFactor);
      const gradBox = ctx.createLinearGradient(0, boxY, w * 0.55, boxY);
      gradBox.addColorStop(0, 'rgba(2, 6, 23, 0.72)');
      gradBox.addColorStop(1, 'rgba(2, 6, 23, 0)');
      ctx.fillStyle = gradBox;
      ctx.fillRect(padX - 16, boxY - 12, w * 0.52, Math.round(78 * scaleFactor));

      ctx.fillStyle = accent;
      ctx.font = `700 ${Math.round(12 * scaleFactor)}px monospace`;
      ctx.fillText(`ASSF AI CINEMA  ·  ${colorGrade.toUpperCase()}`, padX, boxY + Math.round(8 * scaleFactor));

      ctx.fillStyle = scene.headlineColor || '#f8fafc';
      ctx.font = `700 ${Math.round(30 * scaleFactor)}px ${resolveFontFamily(scene.fontStyle)}`;
      ctx.fillText(project.title.slice(0, 38), padX, boxY + Math.round(44 * scaleFactor));
      ctx.restore();
    } else {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
      ctx.font = `600 ${Math.round(11 * scaleFactor)}px monospace`;
      ctx.fillText(
        `${project.title.toUpperCase().slice(0, 26)}  ·  SHOT ${sceneIdx + 1}/${scenes.length}`,
        padX,
        Math.round(barH * 0.65)
      );
    }
  } else if (hudMode === 'editorial') {
    const scrim = ctx.createLinearGradient(0, 0, w * 0.85, 0);
    scrim.addColorStop(0, 'rgba(2, 6, 23, 0.78)');
    scrim.addColorStop(0.52, 'rgba(2, 6, 23, 0.34)');
    scrim.addColorStop(1, 'rgba(2, 6, 23, 0.04)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, w, h);

    const fadeAlpha = sceneLocal < 0.28 ? sceneLocal / 0.28 : 1;
    const slideIn = Math.min(1, t * 4.5);
    const easeOut = 1 - Math.pow(1 - slideIn, 3);
    const offsetX = (1 - easeOut) * (w * 0.035);
    const startY = Math.round((aspect === '16:9' ? 108 : 165) * scaleFactor);

    ctx.save();
    ctx.globalAlpha = fadeAlpha;
    ctx.fillStyle = accent;
    ctx.font = `700 ${Math.round(14 * scaleFactor)}px monospace`;
    ctx.fillText(
      `${project.title.toUpperCase().slice(0, 30)}  ·  ${scene.title.toUpperCase()}`,
      padX,
      startY - Math.round(32 * scaleFactor)
    );

    ctx.font = `800 ${Math.round(14 * scaleFactor)}px system-ui, sans-serif`;
    const badgeText = (scene.metricBadge || 'ASSF AI VIDEO').toUpperCase();
    const bw = Math.min(w - padX * 2, ctx.measureText(badgeText).width + Math.round(26 * scaleFactor));
    const bh = Math.round(30 * scaleFactor);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.roundRect(padX + offsetX, startY, bw, bh, 6);
    ctx.fill();
    ctx.fillStyle = '#020617';
    ctx.fillText(badgeText, padX + Math.round(13 * scaleFactor) + offsetX, startY + Math.round(20 * scaleFactor));

    ctx.fillStyle = scene.headlineColor || '#f8fafc';
    const hlSize = Math.round((aspect === '16:9' ? 46 : 34) * scaleFactor);
    ctx.font = `800 ${hlSize}px ${resolveFontFamily(scene.fontStyle)}`;
    const maxTextWidth = Math.round(aspect === '16:9' ? w * 0.56 : w - padX * 2);
    const nextY = wrapText(
      ctx,
      scene.headline,
      padX + offsetX,
      startY + Math.round(82 * scaleFactor),
      maxTextWidth,
      hlSize * 1.15
    );

    ctx.fillStyle = '#cbd5e1';
    const capSize = Math.round(20 * scaleFactor);
    ctx.font = `500 ${capSize}px ${resolveFontFamily(scene.fontStyle)}`;
    wrapText(ctx, scene.caption, padX + offsetX, nextY + Math.round(10 * scaleFactor), maxTextWidth, Math.round(28 * scaleFactor));
    ctx.restore();
  }

  // Real-time Animated Audio Spectrum Bars overlay (CapCut music pulse visualizer)
  if (project.showAudioBars) {
    ctx.save();
    const barCount = 24;
    const totalBarW = Math.min(w * 0.42, 340 * scaleFactor);
    const gap = Math.max(2, totalBarW / barCount * 0.32);
    const singleW = Math.max(2, (totalBarW - gap * (barCount - 1)) / barCount);
    const startBarX = w - totalBarW - padX;
    const baseBarY = hudMode === 'cinema' ? h - Math.round(h * 0.08) : h - Math.round(22 * scaleFactor);
    ctx.fillStyle = accent;
    for (let b = 0; b < barCount; b++) {
      const freq = 4.5 + (b % 5) * 1.9;
      const barH = Math.round((6 + 22 * Math.abs(Math.sin(elapsedSec * freq + b * 0.55))) * scaleFactor);
      ctx.globalAlpha = 0.72;
      ctx.fillRect(startBarX + b * (singleW + gap), baseBarY - barH, singleW, barH);
    }
    ctx.restore();
  }

  // Unified CapCut Kinetic Captions & Karaoke Highlight Layer
  if (showSubtitles) {
    const subText = scene.subtitle || scene.voiceover || '';
    if (subText) {
      drawKineticSubtitles(
        ctx,
        w,
        h,
        subText,
        t,
        sceneLocal,
        scaleFactor,
        accent,
        scene.textAnimation || 'fade-up',
        scene.captionPosition || 'bottom',
        hudMode,
        aspect,
        scene.fontStyle || 'modern-sans'
      );
    }
  }

  // CapCut Vector Sticker / Overlay Badge
  if (scene.stickerBadge && scene.stickerBadge !== 'none') {
    drawStickerBadge(
      ctx,
      w,
      h,
      scene.stickerBadge,
      accent,
      scaleFactor,
      elapsedSec,
      hudMode,
      aspect
    );
  }

  // Preview-only broadcast Rule-of-Thirds & safe margin overlay
  if (showSafeGuides) {
    ctx.save();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    [w / 3, (2 * w) / 3].forEach((gx) => {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    });
    [h / 3, (2 * h) / 3].forEach((gy) => {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    });
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.24)';
    ctx.strokeRect(w * 0.05, h * 0.05, w * 0.9, h * 0.9);
    ctx.restore();
  }

  // Precision film timeline bar (skip in Clean Raw mode)
  if (hudMode !== 'clean') {
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(0, h - 4, w, 4);
    ctx.fillStyle = accent;
    ctx.fillRect(0, h - 4, w * Math.min(1, elapsedSec / Math.max(1, totalSec)), 4);
  }

  return sceneIdx;
}

const MOOD_CHORDS: Record<VideoMood, number[][]> = {
  cinematic: [
    [130.81, 196.0, 261.63, 311.13],
    [116.54, 174.61, 233.08, 293.66],
    [103.83, 155.56, 207.65, 261.63],
    [130.81, 196.0, 246.94, 293.66],
  ],
  cyber: [
    [110.0, 164.81, 220.0, 329.63],
    [130.81, 196.0, 261.63, 392.0],
    [123.47, 185.0, 246.94, 369.99],
    [146.83, 220.0, 293.66, 440.0],
  ],
  upbeat: [
    [196.0, 246.94, 293.66, 392.0],
    [220.0, 261.63, 329.63, 440.0],
    [174.61, 220.0, 261.63, 349.23],
    [196.0, 246.94, 293.66, 392.0],
  ],
  ambient: [
    [146.83, 220.0, 261.63, 329.63],
    [130.81, 196.0, 246.94, 293.66],
  ],
  inspiring: [
    [174.61, 220.0, 261.63, 349.23],
    [196.0, 246.94, 293.66, 392.0],
    [220.0, 261.63, 329.63, 440.0],
    [174.61, 220.0, 261.63, 349.23],
  ],
};

function scheduleMoodSoundtrack(
  audioCtx: AudioContext,
  destination: AudioNode,
  mood: VideoMood,
  totalSec: number,
  musicVolume = 0.7
): Array<() => void> {
  const cleanups: Array<() => void> = [];
  if (musicVolume <= 0.01) return cleanups;
  const chords = MOOD_CHORDS[mood] || MOOD_CHORDS.cinematic;
  const masterGain = audioCtx.createGain();
  const targetPeak = Math.max(0.01, Math.min(0.16, 0.1 * musicVolume));
  masterGain.gain.setValueAtTime(0.001, audioCtx.currentTime);
  masterGain.gain.exponentialRampToValueAtTime(targetPeak, audioCtx.currentTime + 0.6);
  masterGain.gain.setValueAtTime(targetPeak, audioCtx.currentTime + Math.max(0.8, totalSec - 0.7));
  masterGain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + totalSec);

  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(mood === 'cyber' ? 1150 : 720, audioCtx.currentTime);
  filter.frequency.linearRampToValueAtTime(mood === 'cyber' ? 1700 : 1250, audioCtx.currentTime + totalSec * 0.6);
  filter.connect(masterGain);
  masterGain.connect(destination);

  const stepDur = Math.max(2, totalSec / Math.max(1, chords.length));
  chords.forEach((chord, idx) => {
    const startT = audioCtx.currentTime + idx * stepDur;
    const stopT = Math.min(audioCtx.currentTime + totalSec + 0.08, startT + stepDur);
    if (startT >= audioCtx.currentTime + totalSec) return;

    // Warm detuned string voices + sub-bass foundation
    chord.forEach((freq, noteIdx) => {
      const detunes = noteIdx === 0 ? [0] : [-4, 4];
      detunes.forEach((det) => {
        const osc = audioCtx.createOscillator();
        const noteGain = audioCtx.createGain();
        osc.type = noteIdx === 0 ? 'triangle' : mood === 'cyber' ? 'sawtooth' : 'sine';
        osc.frequency.setValueAtTime(freq, startT);
        osc.detune.setValueAtTime(det, startT);
        noteGain.gain.setValueAtTime(0.001, startT);
        noteGain.gain.exponentialRampToValueAtTime(noteIdx === 0 ? 0.34 : 0.11, startT + 0.4);
        noteGain.gain.exponentialRampToValueAtTime(0.001, stopT);
        osc.connect(noteGain);
        noteGain.connect(filter);
        osc.start(startT);
        osc.stop(stopT + 0.03);
        cleanups.push(() => {
          try {
            osc.stop();
          } catch {
            // ignore
          }
        });
      });
    });

    // Subtle upper harmonic shimmer chime on transition beat
    const shimmerFreq = (chord[2] || chord[1] || 261.63) * 2;
    const chime = audioCtx.createOscillator();
    const chimeGain = audioCtx.createGain();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(shimmerFreq, startT + 0.12);
    chimeGain.gain.setValueAtTime(0.001, startT + 0.12);
    chimeGain.gain.exponentialRampToValueAtTime(0.055, startT + 0.25);
    chimeGain.gain.exponentialRampToValueAtTime(0.001, Math.min(stopT, startT + 1.8));
    chime.connect(chimeGain);
    chimeGain.connect(masterGain);
    chime.start(startT + 0.12);
    chime.stop(Math.min(stopT, startT + 1.85));
    cleanups.push(() => {
      try {
        chime.stop();
      } catch {
        // ignore
      }
    });
  });

  return cleanups;
}

function triggerSynthSfx(
  audioCtx: AudioContext,
  destination: AudioNode,
  sfx: VideoSceneSfx,
  startAt: number,
  volume = 0.65
) {
  if (!sfx || sfx === 'none') return;
  const vol = Math.max(0.05, Math.min(0.42, volume * 0.35));
  if (sfx === 'whoosh') {
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(180, startAt);
    osc.frequency.exponentialRampToValueAtTime(920, startAt + 0.16);
    osc.frequency.exponentialRampToValueAtTime(140, startAt + 0.36);
    g.gain.setValueAtTime(0.001, startAt);
    g.gain.exponentialRampToValueAtTime(vol, startAt + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, startAt + 0.38);
    osc.connect(g);
    g.connect(destination);
    osc.start(startAt);
    osc.stop(startAt + 0.4);
  } else if (sfx === 'impact-boom' || sfx === 'cinema-hit') {
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = sfx === 'cinema-hit' ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(sfx === 'cinema-hit' ? 160 : 120, startAt);
    osc.frequency.exponentialRampToValueAtTime(38, startAt + 0.45);
    g.gain.setValueAtTime(vol * 1.25, startAt);
    g.gain.exponentialRampToValueAtTime(0.001, startAt + 0.48);
    osc.connect(g);
    g.connect(destination);
    osc.start(startAt);
    osc.stop(startAt + 0.5);
  } else if (sfx === 'glitch-zap') {
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(760, startAt);
    osc.frequency.setValueAtTime(320, startAt + 0.05);
    osc.frequency.setValueAtTime(980, startAt + 0.1);
    osc.frequency.exponentialRampToValueAtTime(210, startAt + 0.22);
    g.gain.setValueAtTime(vol * 0.7, startAt);
    g.gain.exponentialRampToValueAtTime(0.001, startAt + 0.24);
    osc.connect(g);
    g.connect(destination);
    osc.start(startAt);
    osc.stop(startAt + 0.25);
  } else if (sfx === 'cyber-riser') {
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, startAt);
    osc.frequency.exponentialRampToValueAtTime(880, startAt + 0.48);
    g.gain.setValueAtTime(0.001, startAt);
    g.gain.exponentialRampToValueAtTime(vol * 0.85, startAt + 0.42);
    g.gain.exponentialRampToValueAtTime(0.001, startAt + 0.52);
    osc.connect(g);
    g.connect(destination);
    osc.start(startAt);
    osc.stop(startAt + 0.54);
  } else if (sfx === 'sparkle-chime') {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      const t0 = startAt + idx * 0.055;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.exponentialRampToValueAtTime(vol * 0.65, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.34);
      osc.connect(g);
      g.connect(destination);
      osc.start(t0);
      osc.stop(t0 + 0.36);
    });
  }
}

export function playSingleSceneSfx(sfx: VideoSceneSfx, volume = 0.65): void {
  if (!sfx || sfx === 'none' || typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const audioCtx: AudioContext = new AudioCtx();
    triggerSynthSfx(audioCtx, audioCtx.destination, sfx, audioCtx.currentTime, volume);
    setTimeout(() => audioCtx.close().catch(() => {}), 800);
  } catch {
    // Ignore autoplay restriction
  }
}

export function scheduleProjectSceneSfx(
  audioCtx: AudioContext,
  destination: AudioNode,
  scenes: VideoScene[],
  volume = 0.65
): void {
  let cursor = 0;
  for (const sc of scenes) {
    if (sc.sceneSfx && sc.sceneSfx !== 'none') {
      triggerSynthSfx(audioCtx, destination, sc.sceneSfx, audioCtx.currentTime + cursor, volume);
    }
    cursor += Math.max(2, sc.durationSec || 4);
  }
}

export function generateSrtFromProject(project: BuiltVideoProject): string {
  const formatTime = (sec: number) => {
    const ms = Math.round((sec % 1) * 1000);
    const total = Math.floor(sec);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
  };
  let cursor = 0;
  return project.scenes
    .map((sc, i) => {
      const dur = Math.max(2, sc.durationSec || 4);
      const start = formatTime(cursor);
      const end = formatTime(cursor + dur);
      cursor += dur;
      const line = (sc.subtitle || sc.voiceover || sc.caption || sc.headline).trim();
      return `${i + 1}\n${start} --> ${end}\n${line}\n`;
    })
    .join('\n');
}

export async function renderStoryboardContactSheetBlob(
  project: BuiltVideoProject,
  aspect: VideoAspectRatio
): Promise<Blob | null> {
  if (typeof document === 'undefined' || !project.scenes.length) return null;
  await preloadVideoProjectAssets(project);

  const cellW = aspect === '9:16' ? 360 : aspect === '1:1' ? 420 : 480;
  const cellH = aspect === '9:16' ? 640 : aspect === '1:1' ? 420 : 270;
  const cols = project.scenes.length <= 2 ? project.scenes.length : aspect === '9:16' ? 3 : 2;
  const rows = Math.ceil(project.scenes.length / cols);
  const pad = 28;
  const headerH = 84;
  const sheetW = pad + cols * (cellW + pad);
  const sheetH = headerH + rows * (cellH + 48 + pad);

  const sheet = document.createElement('canvas');
  sheet.width = sheetW;
  sheet.height = sheetH;
  const sCtx = sheet.getContext('2d');
  if (!sCtx) return null;

  sCtx.fillStyle = '#020617';
  sCtx.fillRect(0, 0, sheetW, sheetH);
  sCtx.fillStyle = '#22d3ee';
  sCtx.font = 'bold 22px system-ui, sans-serif';
  sCtx.fillText(`${project.title} — Director Storyboard Sheet`, pad, 42);
  sCtx.fillStyle = '#94a3b8';
  sCtx.font = '13px monospace';
  sCtx.fillText(
    `${project.scenes.length} Scenes · ${aspect} · ${project.artStyle || 'photoreal-cinema'} · ${project.colorGrade || 'kodak-film'}`,
    pad,
    66
  );

  const frameCanvas = document.createElement('canvas');
  frameCanvas.width = cellW;
  frameCanvas.height = cellH;
  const fCtx = frameCanvas.getContext('2d');
  if (!fCtx) return null;

  let accumSec = 0;
  for (let i = 0; i < project.scenes.length; i++) {
    const sc = project.scenes[i];
    const dur = Math.max(2, sc.durationSec || 4);
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = pad + col * (cellW + pad);
    const y = headerH + row * (cellH + 48 + pad);

    renderVideoSceneFrame(fCtx, cellW, cellH, project, accumSec + dur * 0.45, aspect, true);
    sCtx.drawImage(frameCanvas, x, y);
    sCtx.strokeStyle = '#1e293b';
    sCtx.lineWidth = 2;
    sCtx.strokeRect(x, y, cellW, cellH);

    sCtx.fillStyle = '#f8fafc';
    sCtx.font = 'bold 13px monospace';
    sCtx.fillText(`#${i + 1} ${sc.headline.slice(0, 32)} (${dur}s)`, x, y + cellH + 22);
    sCtx.fillStyle = '#94a3b8';
    sCtx.font = '11px sans-serif';
    sCtx.fillText((sc.caption || sc.voiceover || '').slice(0, 56), x, y + cellH + 40);
    accumSec += dur;
  }

  return new Promise<Blob | null>((resolve) => sheet.toBlob((blob) => resolve(blob), 'image/png'));
}

export function startLiveMoodSoundtrack(
  mood: VideoMood,
  totalSec: number,
  musicVolume = 0.7
): () => void {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return () => {};
    const audioCtx: AudioContext = new AudioCtx();
    const stops = scheduleMoodSoundtrack(audioCtx, audioCtx.destination, mood, totalSec, musicVolume);
    return () => {
      stops.forEach((fn) => fn());
      audioCtx.close().catch(() => {});
    };
  } catch {
    return () => {};
  }
}

export async function renderProjectToWebmBlob(
  project: BuiltVideoProject,
  aspect: VideoAspectRatio,
  onProgress?: (pct: number) => void,
  options?: {
    resolution?: '720p' | '1080p';
    fps?: 30 | 60;
    showSubtitles?: boolean;
    hudMode?: VideoHudMode;
    colorGrade?: VideoColorGrade;
    musicVolume?: number;
  }
): Promise<string | null> {
  if (typeof document === 'undefined' || typeof MediaRecorder === 'undefined') return null;

  await preloadVideoProjectAssets(project);

  const is1080 = options?.resolution === '1080p';
  const fps = options?.fps || project.fps || 30;
  const w =
    aspect === '16:9'
      ? is1080
        ? 1920
        : 1280
      : aspect === '1:1'
      ? is1080
        ? 1080
        : 720
      : is1080
      ? 1080
      : 720;
  const h =
    aspect === '16:9'
      ? is1080
        ? 1080
        : 720
      : aspect === '1:1'
      ? is1080
        ? 1080
        : 720
      : is1080
      ? 1920
      : 1280;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  if (typeof canvas.captureStream !== 'function') return null;

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const totalSec = project.scenes.reduce((s, sc) => s + Math.max(2, sc.durationSec || 4), 0);
  const videoStream = canvas.captureStream(fps);

  let audioCtx: AudioContext | null = null;
  const combinedTracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioCtx) {
      audioCtx = new AudioCtx();
      const dest = audioCtx.createMediaStreamDestination();
      const vol = options?.musicVolume ?? project.musicVolume ?? 0.7;

      // Mix custom uploaded audio track if present, otherwise procedural mood soundtrack
      if (project.customMusicUrl) {
        try {
          const resp = await fetch(project.customMusicUrl);
          const arrBuf = await resp.arrayBuffer();
          const audioBuf = await audioCtx.decodeAudioData(arrBuf);
          const src = audioCtx.createBufferSource();
          src.buffer = audioBuf;
          src.loop = true;
          const g = audioCtx.createGain();
          g.gain.value = Math.max(0.05, Math.min(1, vol));
          src.connect(g);
          g.connect(dest);
          src.start(0);
          src.stop(audioCtx.currentTime + totalSec);
        } catch {
          scheduleMoodSoundtrack(audioCtx, dest, project.mood || 'cinematic', totalSec, vol);
        }
      } else {
        scheduleMoodSoundtrack(audioCtx, dest, project.mood || 'cinematic', totalSec, vol);
      }

      // Mix per-scene CapCut transition SFX into exported video audio stream
      scheduleProjectSceneSfx(audioCtx, dest, project.scenes, vol);

      // Schedule per-scene recorded mic voiceovers cleanly into the exported WebM audio mix
      let sceneCursor = 0;
      for (const sc of project.scenes) {
        const scDur = Math.max(2, sc.durationSec || 4);
        if (sc.recordedAudioUrl) {
          try {
            const resp = await fetch(sc.recordedAudioUrl);
            const arrBuf = await resp.arrayBuffer();
            const voiceBuf = await audioCtx.decodeAudioData(arrBuf);
            const vSrc = audioCtx.createBufferSource();
            vSrc.buffer = voiceBuf;
            const vGain = audioCtx.createGain();
            vGain.gain.value = 1.0;
            vSrc.connect(vGain);
            vGain.connect(dest);
            vSrc.start(audioCtx.currentTime + sceneCursor);
            vSrc.stop(audioCtx.currentTime + Math.min(totalSec, sceneCursor + scDur));
          } catch {
            // Skip undecodable voice clip cleanly
          }
        }
        sceneCursor += scDur;
      }

      dest.stream.getAudioTracks().forEach((tr) => combinedTracks.push(tr));
    }
  } catch {
    // Proceed with video-only WebM if audio context blocked
  }

  const finalStream = new MediaStream(combinedTracks);
  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';

  return new Promise<string | null>((resolve) => {
    const recorder = new MediaRecorder(finalStream, {
      mimeType,
      videoBitsPerSecond: is1080 ? (fps === 60 ? 11000000 : 8000000) : fps === 60 ? 6400000 : 4800000,
    });
    const chunks: Blob[] = [];

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    recorder.onstop = () => {
      audioCtx?.close().catch(() => {});
      const blob = new Blob(chunks, { type: 'video/webm' });
      resolve(URL.createObjectURL(blob));
    };

    recorder.start();
    const startMs = performance.now();
    const step = () => {
      const elapsedSec = (performance.now() - startMs) / 1000;
      renderVideoSceneFrame(
        ctx,
        w,
        h,
        project,
        Math.min(elapsedSec, totalSec),
        aspect,
        options?.showSubtitles ?? true,
        options?.hudMode,
        options?.colorGrade
      );
      onProgress?.(Math.min(100, Math.round((elapsedSec / totalSec) * 100)));
      if (elapsedSec < totalSec) {
        requestAnimationFrame(step);
      } else {
        if (recorder.state === 'recording') recorder.stop();
      }
    };
    requestAnimationFrame(step);
  });
}

// Offline deterministic AI Video Editor Copilot fallback (<2ms)
export function applyOfflineAiVideoEdit(
  project: BuiltVideoProject,
  instruction: string
): { project: BuiltVideoProject; summary: string } {
  const lower = instruction.toLowerCase();
  const next: BuiltVideoProject = {
    ...project,
    colorSettings: {
      ...DEFAULT_VIDEO_COLOR_SETTINGS,
      ...(project.colorSettings || {}),
    },
    scenes: project.scenes.map((sc) => ({ ...sc })),
  };
  const changes: string[] = [];

  if (/\b(noir|black and white|b&w|monochrome)\b/.test(lower)) {
    next.colorGrade = 'noir-contrast';
    changes.push('Applied Noir Cinema monochrome grade');
  } else if (/\b(teal|orange|blockbuster|hollywood)\b/.test(lower)) {
    next.colorGrade = 'teal-orange';
    changes.push('Switched grade to Teal & Orange');
  } else if (/\b(kodak|film|vintage|retro)\b/.test(lower)) {
    next.colorGrade = 'kodak-film';
    changes.push('Applied Kodak 35mm film color grade');
  } else if (/\b(sunset|warm|golden)\b/.test(lower)) {
    next.colorGrade = 'warm-sunset';
    next.colorSettings!.warmth = 14;
    changes.push('Applied Warm Sunset golden tone');
  } else if (/\b(cyber|neon|sci-?fi|futurist)\b/.test(lower)) {
    next.colorGrade = 'cyber-neon';
    next.mood = 'cyber';
    changes.push('Switched look to Cyber Neon + Cyber Synth score');
  }

  if (/\b(fast|faster|punchy|snappy|reel|short|energetic)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({
      ...sc,
      durationSec: Math.max(2.5, Number(((sc.durationSec || 4) * 0.75).toFixed(1))),
      transition: 'zoom-blur',
      transitionSec: 0.35,
      motionIntensity: 1.4,
    }));
    changes.push('Accelerated clip pacing (-25% duration) with zoom-blur cuts');
  } else if (/\b(slow|slower|calm|relax|cinematic|documentary)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({
      ...sc,
      durationSec: Math.min(9, Number(((sc.durationSec || 4) * 1.3).toFixed(1))),
      transition: 'dissolve',
      transitionSec: 0.85,
      motionIntensity: 0.75,
    }));
    changes.push('Slowed clip pacing with 0.85s cross-dissolves');
  }

  if (/\b(vertical|9:16|reel|tiktok|shorts)\b/.test(lower)) {
    next.aspectRatio = '9:16';
    changes.push('Re-framed canvas to 9:16 vertical');
  } else if (/\b(square|1:1)\b/.test(lower)) {
    next.aspectRatio = '1:1';
    changes.push('Re-framed canvas to 1:1 square');
  } else if (/\b(widescreen|16:9|landscape|youtube)\b/.test(lower)) {
    next.aspectRatio = '16:9';
    changes.push('Re-framed canvas to 16:9 widescreen');
  }

  if (/\b(clean|raw|no text|remove text|no hud)\b/.test(lower)) {
    next.hudMode = 'clean';
    changes.push('Set framing to Clean Raw without title HUD');
  } else if (/\b(titles|editorial|explainer)\b/.test(lower)) {
    next.hudMode = 'editorial';
    changes.push('Enabled Editorial titles & callouts HUD');
  } else if (/\b(cinema|letterbox)\b/.test(lower)) {
    next.hudMode = 'cinema';
    changes.push('Enabled Cinema 2.39:1 widescreen framing');
  }

  if (/\b(bright|brighter)\b/.test(lower)) {
    next.colorSettings!.brightness = Math.min(125, next.colorSettings!.brightness + 12);
    changes.push('Increased exposure brightness');
  } else if (/\b(dark|darker|moody)\b/.test(lower)) {
    next.colorSettings!.brightness = Math.max(78, next.colorSettings!.brightness - 12);
    next.colorSettings!.vignette = Math.min(85, next.colorSettings!.vignette + 18);
    changes.push('Deepened moody shadows & vignette');
  }

  if (/\b(60\s*fps|60fps)\b/.test(lower)) {
    next.fps = 60;
    changes.push('Set timeline render rate to 60 FPS');
  } else if (/\b(30\s*fps|30fps)\b/.test(lower)) {
    next.fps = 30;
    changes.push('Set timeline render rate to 30 FPS');
  }

  // Optional weather FX override via copilot text
  if (/\b(rain|storm|monsoon|wet)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, weatherFx: 'rain' }));
    changes.push('Added animated rain streaks across timeline');
  } else if (/\b(snow|winter|blizzard)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, weatherFx: 'snow' }));
    changes.push('Added drifting snow physics');
  } else if (/\b(embers|fire|sparks)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, weatherFx: 'embers' }));
    changes.push('Added rising ember sparks');
  } else if (/\b(speed\s*lines|velocity)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, weatherFx: 'speedlines' }));
    changes.push('Enabled high-speed motion streaks');
  }

  // Optional time-of-day override
  if (/\b(night|midnight)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, timeOfDay: 'night' }));
    changes.push('Shifted sky dome to night mode');
  } else if (/\b(sunrise|dawn)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, timeOfDay: 'sunrise' }));
    changes.push('Shifted lighting to rising dawn');
  } else if (/\b(sunset|dusk|golden hour)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, timeOfDay: 'sunset' }));
    changes.push('Shifted lighting to sunset horizon');
  }

  // Optional articulated actor injection
  if (/\b(supercar|sports car|car|racing)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, animatedSubject: 'car' }));
    changes.push('Set animated actor to Supercar');
  } else if (/\b(rocket|launch|starship)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, animatedSubject: 'rocket' }));
    changes.push('Set animated actor to Rocket Launch');
  } else if (/\b(astronaut|spacewalk)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, animatedSubject: 'astronaut' }));
    changes.push('Set animated actor to Astronaut');
  } else if (/\b(drone|quadcopter)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, animatedSubject: 'drone' }));
    changes.push('Set animated actor to Cinema Drone');
  } else if (/\b(whale|dolphin)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, animatedSubject: 'whale' }));
    changes.push('Set animated actor to Ocean Whale');
  } else if (/\b(train|bullet train)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, animatedSubject: 'train' }));
    changes.push('Set animated actor to Bullet Train');
  } else if (/\b(lions?|tigers?|cats?|dogs?|horses?|animals?|safari)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, animatedSubject: 'lion-cat' }));
    changes.push('Set animated actor to Wildlife Feline / Quadruped');
  } else if (/\b(dragons?|phoenix\w*)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, animatedSubject: 'dragon' }));
    changes.push('Set animated actor to Soaring Dragon');
  } else if (/\b(fireworks?|festivals?|birthdays?|celebrations?)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, animatedSubject: 'fireworks' }));
    changes.push('Set animated actor to Aerial Fireworks');
  } else if (/\b(volcano(?:es)?|eruptions?|lava|magma)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, animatedSubject: 'volcano' }));
    changes.push('Set animated actor to Erupting Volcano');
  } else if (/\b(dance|dancers?|dancing|concerts?|music|stage|chefs?|cook)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, animatedSubject: 'dancer' }));
    changes.push('Set animated actor to Stage Performer');
  } else {
    const analyzed = analyzeMediaPrompt(instruction);
    if (analyzed.requiresCustomActorSvg) {
      next.scenes = next.scenes.map((sc, i) => ({
        ...sc,
        animatedSubject: 'custom-svg',
        actorSvg: composeVideoCustomActorSvg(instruction, '#22d3ee', i + 1),
        sceneArtworkSvg: sc.mediaImage ? sc.sceneArtworkSvg : composeVideoBackgroundSvg(instruction, '#22d3ee', i + 1),
      }));
      changes.push(`Injected custom animated ${analyzed.subjectLabel} sprite`);
    }
  }

  // CapCut & OpenArt Pro Copilot Directives (Video FX, Art Style, Karaoke Captions, Beat Sync)
  if (/\b(cartoon|cartoonic|cartoonish|2d\s*cartoon|toon|comic\s*style)\b/.test(lower)) {
    next.artStyle = 'cartoon-2d';
    next.colorGrade = 'natural';
    next.scenes = next.scenes.map((sc) => ({
      ...sc,
      artStyle: 'cartoon-2d',
      textAnimation: 'pop-bounce',
    }));
    changes.push('Applied OpenArt 2D Cartoonic cel-shaded style');
  } else if (/\b(anime|ghibli|cel\s*shad)\b/.test(lower)) {
    next.artStyle = 'anime-ghibli';
    next.colorGrade = 'warm-sunset';
    next.scenes = next.scenes.map((sc) => ({ ...sc, artStyle: 'anime-ghibli' }));
    changes.push('Applied OpenArt Anime Studio style pack');
  } else if (/\b(cyberpunk|3d render|octane)\b/.test(lower)) {
    next.artStyle = 'cyberpunk-3d';
    next.colorGrade = 'cyber-neon';
    next.scenes = next.scenes.map((sc) => ({ ...sc, artStyle: 'cyberpunk-3d' }));
    changes.push('Applied OpenArt Cyberpunk 3D style pack');
  } else if (/\b(pixar|stylized 3d|3d\s*cartoon)\b/.test(lower)) {
    next.artStyle = 'pixar-3d';
    next.colorGrade = 'teal-orange';
    next.scenes = next.scenes.map((sc) => ({ ...sc, artStyle: 'pixar-3d' }));
    changes.push('Applied OpenArt Stylized 3D Cartoon pack');
  } else if (/\b(watercolor|ink|paint)\b/.test(lower)) {
    next.artStyle = 'watercolor-ink';
    next.scenes = next.scenes.map((sc) => ({ ...sc, artStyle: 'watercolor-ink' }));
    changes.push('Applied OpenArt Watercolor Ink style');
  } else if (/\b(pixel|arcade|8-bit|retro game)\b/.test(lower)) {
    next.artStyle = 'pixel-synth';
    next.scenes = next.scenes.map((sc) => ({ ...sc, artStyle: 'pixel-synth' }));
    changes.push('Applied OpenArt Retro Arcade style');
  } else if (/\b(noir comic|graphic ink)\b/.test(lower)) {
    next.artStyle = 'noir-graphic';
    next.colorGrade = 'noir-contrast';
    next.scenes = next.scenes.map((sc) => ({ ...sc, artStyle: 'noir-graphic' }));
    changes.push('Applied OpenArt Noir Comic Ink style');
  } else if (/\b(oil|impasto|museum)\b/.test(lower)) {
    next.artStyle = 'oil-impasto';
    next.colorGrade = 'warm-sunset';
    next.scenes = next.scenes.map((sc) => ({ ...sc, artStyle: 'oil-impasto' }));
    changes.push('Applied OpenArt Museum Oil Paint style');
  } else if (/\b(hologram|hud|blueprint)\b/.test(lower)) {
    next.artStyle = 'hologram-hud';
    next.colorGrade = 'cyber-neon';
    next.scenes = next.scenes.map((sc) => ({ ...sc, artStyle: 'hologram-hud' }));
    changes.push('Applied OpenArt Hologram Sci-Fi HUD style');
  }

  if (/\b(glitch\s*(?:fx|effect|rgb)|rgb\s*split)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, videoFx: 'glitch-rgb' }));
    changes.push('Added CapCut RGB Glitch FX overlay');
  } else if (/\b(vhs|camcorder|90s\s*tape)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, videoFx: 'vhs-retro' }));
    changes.push('Added CapCut VHS Retro tape overlay');
  } else if (/\b(film\s*burn)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, videoFx: 'film-burn' }));
    changes.push('Added organic CapCut Film Burn leak FX');
  } else if (/\b(light\s*leak)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, videoFx: 'light-leak' }));
    changes.push('Added warm CapCut Light Leak overlay');
  } else if (/\b(kaleidoscope|mirror)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, videoFx: 'kaleidoscope' }));
    changes.push('Added CapCut Kaleidoscope Mirror FX');
  } else if (/\b(halftone|comic dots)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, videoFx: 'halftone-pop' }));
    changes.push('Added Pop Halftone overlay');
  } else if (/\b(letterbox\s*pulse|pulse\s*bars)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, videoFx: 'letterbox-pulse' }));
    changes.push('Added dynamic Letterbox Pulse framing');
  } else if (/\b(strobe|beat\s*flash)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, videoFx: 'flash-beat' }));
    changes.push('Added rhythmic CapCut Beat Flash FX');
  } else if (/\b(impact\s*shake|camera\s*shake)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, videoFx: 'shake-impact' }));
    changes.push('Added CapCut Impact Shake camera FX');
  } else if (/\b(bloom|dreamy\s*glow)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, videoFx: 'blur-glow' }));
    changes.push('Added soft Dream Bloom FX');
  }

  if (/\b(audio\s*bars|visualizer|spectrum|waveform)\b/.test(lower)) {
    next.showAudioBars = true;
    changes.push('Enabled animated Audio Spectrum visualizer bars');
  }

  if (/\b(serif|editorial font|magazine)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, fontStyle: 'editorial-serif' }));
    changes.push('Switched typography to Editorial Serif');
  } else if (/\b(mono|terminal|code font)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, fontStyle: 'cyber-mono' }));
    changes.push('Switched typography to Cyber Mono');
  } else if (/\b(impact|bold poster)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, fontStyle: 'impact-bold' }));
    changes.push('Switched typography to Impact Bold');
  }

  if (/\b(whoosh|sfx|sound effects|impact boom)\b/.test(lower)) {
    const sfxList: VideoSceneSfx[] = ['whoosh', 'impact-boom', 'glitch-zap', 'sparkle-chime'];
    next.scenes = next.scenes.map((sc, i) => ({ ...sc, sceneSfx: sfxList[i % sfxList.length] }));
    changes.push('Added transition SFX cues on SFX1 audio track');
  }

  if (/\b(karaoke|word\s*highlight|capcut\s*captions)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, textAnimation: 'karaoke', captionPosition: 'center' }));
    changes.push('Enabled synced Karaoke word-highlight captions');
  } else if (/\b(typewriter)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, textAnimation: 'typewriter' }));
    changes.push('Enabled Typewriter kinetic captions');
  } else if (/\b(pop|bounce)\b/.test(lower)) {
    next.scenes = next.scenes.map((sc) => ({ ...sc, textAnimation: 'pop-bounce' }));
    changes.push('Enabled Pop-Bounce kinetic captions');
  }

  if (/\b(beat\s*sync|sync\s*cuts|viral\s*hook)\b/.test(lower)) {
    const synced = applyBeatSyncToProject(next, 2.5);
    next.scenes = synced.scenes;
    next.fps = 60;
    next.autoBeatSync = true;
    changes.push('Beat-Synced timeline to 2.5s rhythmic cuts @ 60 FPS');
  }

  if (changes.length === 0) {
    next.scenes = next.scenes.map((sc, i) => ({
      ...sc,
      transition: (['dissolve', 'zoom-blur', 'slide-left', 'fade-black'] as VideoTransition[])[i % 4],
      motionIntensity: 1.25,
      parallaxDepth: 1.35,
    }));
    changes.push('Polished scene transitions, 2.5D parallax, and Steadicam camera curves');
  }

  return {
    project: next,
    summary: changes.join(' · '),
  };
}
