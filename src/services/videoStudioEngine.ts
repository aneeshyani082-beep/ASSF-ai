import {
  BuiltVideoProject,
  VideoAspectRatio,
  VideoCameraMotion,
  VideoColorGrade,
  VideoColorSettings,
  VideoHudMode,
  VideoMood,
  VideoPalette,
  VideoScene,
  VideoTransition,
  VideoVisualStyle,
} from '../types/edge';
import {
  buildRealisticSceneSvg,
  detectPhotoTheme,
  getFilmGrainPatternCanvas,
  getLightingPalette,
} from './photoStudioEngine';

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
  const lower = prompt.toLowerCase();
  const actionVerb =
    /\b(make|create|build|generate|produce|render|animate|design|craft|direct|shoot|turn)\b/.test(lower);
  const videoNoun =
    /\b(video|videos|reel|reels|short|shorts|trailer|commercial|promo video|explainer video|animation|storyboard|clip|cinema|film|movie|motion)\b/.test(
      lower
    );
  const explicitAiVideo = /\b(ai video|original video|text to video|image to video|animate this|realistic the video|realistic video)\b/.test(lower);
  return explicitAiVideo || (actionVerb && videoNoun);
}

export function detectAspectRatioFromPrompt(prompt: string): VideoAspectRatio {
  const lower = prompt.toLowerCase();
  if (/\b(9:16|vertical|reel|reels|short|shorts|tiktok|instagram story|portrait)\b/.test(lower)) {
    return '9:16';
  }
  if (/\b(1:1|square|instagram post|feed post|carousel)\b/.test(lower)) {
    return '1:1';
  }
  return '16:9';
}

export function detectMoodFromPrompt(prompt: string): VideoMood {
  const lower = prompt.toLowerCase();
  if (/\b(cyber|robot|ai|quantum|chip|tech|future|neon|hacker)\b/.test(lower)) return 'cyber';
  if (/\b(upbeat|sale|discount|party|energy|launch|shop|store|fast|promo)\b/.test(lower)) return 'upbeat';
  if (/\b(calm|nature|ocean|forest|meditat|relax|sleep|ambient|peace)\b/.test(lower)) return 'ambient';
  if (/\b(hero|inspir|dream|mission|achieve|story|education|vision)\b/.test(lower)) return 'inspiring';
  return 'cinematic';
}

export function detectColorGradeFromMood(mood: VideoMood): VideoColorGrade {
  if (mood === 'cyber') return 'teal-orange';
  if (mood === 'ambient') return 'natural';
  if (mood === 'cinematic') return 'kodak-film';
  return 'natural';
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
  const theme = detectPhotoTheme(topic);
  const lightingMap: Record<
    VideoPalette,
    'golden-hour' | 'cosmic-glow' | 'neon-night' | 'overcast-soft' | 'studio-rim'
  > = {
    cyan: 'studio-rim',
    emerald: 'overcast-soft',
    amber: 'golden-hour',
    violet: 'cosmic-glow',
    rose: 'neon-night',
    gold: 'golden-hour',
  };
  const lighting = lightingMap[palette] || 'studio-rim';
  const palColors = getLightingPalette(lighting, theme);
  return buildRealisticSceneSvg(topic, theme, lighting, palColors, sceneIdx + 1);
}

export function buildOfflineVideoProject(prompt: string, sourceImage?: string): BuiltVideoProject {
  const clean = prompt.trim() || 'ASSF Advanced AI Showcase';
  const aspectRatio = detectAspectRatioFromPrompt(clean);
  const mood = detectMoodFromPrompt(clean);
  const colorGrade = detectColorGradeFromMood(mood);
  const shortTopic =
    clean
      .replace(
        /^(make|create|build|generate|produce|design|direct|animate)\s+(an?\s+)?(original\s+)?(realistic\s+)?(more\s+realistic\s+)?(ai\s+)?(short\s+)?(cinematic\s+)?(video|reel|promo|explainer|clip|film)?\s*(about|on|for|of|from)?\s*/i,
        ''
      )
      .trim()
      .slice(0, 48) || 'Original AI Vision';

  const titleCase = shortTopic.charAt(0).toUpperCase() + shortTopic.slice(1);
  const visualPool: VideoVisualStyle[] = ['cosmos', 'aurora', 'neural', 'cityscape', 'rocket'];
  const camPool: VideoCameraMotion[] = ['zoom-in', 'pan-right', 'ken-burns', 'zoom-out', 'pan-left'];
  const palPool: VideoPalette[] = ['amber', 'cyan', 'violet', 'emerald', 'gold'];

  const scenes: VideoScene[] = [
    {
      title: 'Scene 01 · Establishing Shot',
      headline: titleCase,
      caption: 'Photorealistic atmospheric lighting with smooth Steadicam depth parallax.',
      metricBadge: 'CINEMA 4K',
      voiceover: `Welcome to ${titleCase}. Experience a vivid, lifelike visual story crafted by ASSF AI.`,
      subtitle: `${titleCase} — Cinematic opening`,
      durationSec: 4,
      palette: palPool[0],
      visualStyle: visualPool[0],
      cameraMotion: camPool[0],
      sceneArtworkSvg: sourceImage ? undefined : buildProceduralSceneArtworkSvg(clean, 0, palPool[0]),
    },
    {
      title: 'Scene 02 · Atmosphere & Motion',
      headline: 'Living Depth & Detail',
      caption: clean.slice(0, 84) + (clean.length > 84 ? '...' : ''),
      metricBadge: 'SCENE II',
      voiceover: `Look closer at every light ray, reflection, and texture bringing ${clean.slice(0, 90)} to life.`,
      subtitle: clean.slice(0, 62),
      durationSec: 4,
      palette: palPool[1],
      visualStyle: visualPool[1],
      cameraMotion: camPool[1],
      sceneArtworkSvg: sourceImage ? undefined : buildProceduralSceneArtworkSvg(clean, 1, palPool[1]),
    },
    {
      title: 'Scene 03 · Dynamic Perspective',
      headline: 'Cinematic Progression',
      caption: 'Volumetric god-rays, natural camera motion, and orchestral film score.',
      metricBadge: 'FILM GRADE',
      voiceover: 'Smooth camera kinematics and ambient reflections craft an immersive real-world atmosphere.',
      subtitle: 'Volumetric lighting & synchronized audio score',
      durationSec: 4,
      palette: palPool[2],
      visualStyle: visualPool[2],
      cameraMotion: camPool[2],
      sceneArtworkSvg: sourceImage ? undefined : buildProceduralSceneArtworkSvg(clean, 2, palPool[2]),
    },
    {
      title: 'Scene 04 · Golden Finale',
      headline: 'Final Horizon',
      caption: 'Save realistic .WebM HD film to Gallery or extend with new AI scenes.',
      metricBadge: 'EXPORT HD',
      voiceover: `Your realistic AI film on ${titleCase} is ready to save to your gallery or extend anytime.`,
      subtitle: `${titleCase} · Ready to download or extend`,
      durationSec: 4,
      palette: palPool[3],
      visualStyle: visualPool[4],
      cameraMotion: camPool[3],
      sceneArtworkSvg: sourceImage ? undefined : buildProceduralSceneArtworkSvg(clean, 3, palPool[3]),
    },
  ];

  return {
    title: titleCase,
    aspectRatio,
    mood,
    colorGrade,
    hudMode: 'cinema',
    directorNotes: `Realistic multi-plane ${mood} cinema film with volumetric lighting for "${titleCase}".`,
    ...(sourceImage ? { sourceImage } : {}),
    scenes,
  };
}

export function buildExtendedOfflineScenes(
  projectTitle: string,
  existingCount: number,
  extraPrompt?: string
): VideoScene[] {
  const focus = extraPrompt?.trim() || projectTitle;
  const n1 = existingCount + 1;
  const n2 = existingCount + 2;
  return [
    {
      title: `Scene 0${n1} · Next Chapter`,
      headline: 'New Perspective',
      caption: `Continuing ${focus.slice(0, 64)} with shifting twilight lighting.`,
      metricBadge: 'EXTENDED',
      voiceover: `Continuing the visual story of ${focus}, stepping deeper into the scene.`,
      subtitle: `Chapter ${n1}: ${focus.slice(0, 48)}`,
      durationSec: 4,
      palette: 'rose',
      visualStyle: 'aurora',
      cameraMotion: 'pan-left',
      sceneArtworkSvg: buildProceduralSceneArtworkSvg(focus, n1, 'rose'),
    },
    {
      title: `Scene 0${n2} · Closing Shot`,
      headline: 'Enduring Vision',
      caption: 'Mastered with optical grain, bokeh depth, and orchestral finale.',
      metricBadge: 'FINALE',
      voiceover: `Thank you for watching ${projectTitle}.`,
      subtitle: `${projectTitle} · Closing sequence`,
      durationSec: 4,
      palette: 'gold',
      visualStyle: 'cosmos',
      cameraMotion: 'zoom-out',
      sceneArtworkSvg: buildProceduralSceneArtworkSvg(focus, n2, 'gold'),
    },
  ];
}

// Cached rasterized SVG / source photo assets so 30fps playback stays silky smooth
const artworkImageCache = new Map<string, HTMLImageElement | 'loading' | 'error'>();

function getCachedVisualImage(key: string, src: string): HTMLImageElement | null {
  const existing = artworkImageCache.get(key);
  if (existing instanceof HTMLImageElement && existing.complete && existing.naturalWidth > 0) {
    return existing;
  }
  if (existing === 'loading' || existing === 'error') {
    return null;
  }

  if (typeof Image === 'undefined') return null;
  artworkImageCache.set(key, 'loading');
  const img = new Image();
  img.onload = () => {
    artworkImageCache.set(key, img);
  };
  img.onerror = () => {
    artworkImageCache.set(key, 'error');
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
          artworkImageCache.set(key, img);
          resolve();
        };
        img.onerror = () => {
          artworkImageCache.set(key, 'error');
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
  blurPx = 0
) {
  const amp = Math.max(0.25, Math.min(2.2, motionIntensity));
  let scale = 1.04;
  let tx = 0;
  let ty = 0;
  const smooth = 0.5 - 0.5 * Math.cos(Math.PI * t); // S-curve ease-in-out
  // Gentle gimbal/handheld organic breathing micro-drift
  const breatheX = Math.sin(elapsedSec * 0.85) * (w * 0.0035 * amp);
  const breatheY = Math.cos(elapsedSec * 1.15) * (h * 0.0035 * amp);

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

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha * (isPhoto ? 0.94 : 0.98)));
  const filterParts: string[] = [];
  if (isPhoto) filterParts.push('contrast(1.06) saturate(1.12)');
  if (blurPx > 0.2) filterParts.push(`blur(${blurPx.toFixed(1)}px)`);
  if (filterParts.length > 0) {
    ctx.filter = filterParts.join(' ');
  }
  ctx.translate(w / 2 + tx + breatheX + extraTx, h / 2 + ty + breatheY);
  ctx.scale(scale, scale);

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

// Living atmospheric physics simulation per topic/visual style (clouds, god-rays, water caustics, rain/traffic, dust)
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
  const isCity =
    style === 'cityscape' || /\b(city|car|street|traffic|neon|night|tokyo|road|building|skyline)\b/.test(lower);
  const isSpace =
    style === 'cosmos' || style === 'rocket' || /\b(space|mars|moon|galaxy|planet|astronaut|cosmos|star)\b/.test(lower);

  ctx.save();

  // 1. Volumetric drifting Sunbeams / God-Rays (subtle real-world light scatter)
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let r = 0; r < 3; r++) {
    const rayBaseX = w * (0.58 + r * 0.1) + Math.sin(elapsedSec * 0.35 + r * 1.4) * (w * 0.04);
    const rayGrad = ctx.createLinearGradient(rayBaseX, 0, rayBaseX - w * 0.18, h * 0.85);
    rayGrad.addColorStop(0, accent);
    rayGrad.addColorStop(0.55, 'rgba(255,255,255,0.22)');
    rayGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.055 + 0.025 * Math.sin(elapsedSec * 0.9 + r);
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
    mistGrad.addColorStop(0, 'rgba(255,255,255,0.35)');
    mistGrad.addColorStop(0.55, accent);
    mistGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.065;
    ctx.fillStyle = mistGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, cw, ch, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 3. Topic-specific living physics
  if (isWater) {
    // Animated perspective water ripple & specular sun shimmer on lower third
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 16; i++) {
      const depth = i / 15; // 0 = horizon, 1 = foreground
      const ry = h * (0.58 + depth * 0.36);
      const rw = w * (0.04 + depth * 0.16) * (0.7 + 0.3 * Math.sin(elapsedSec * 2.4 + i));
      const rx = w * 0.56 + Math.sin(elapsedSec * 1.4 + i * 0.9) * (16 + depth * 28);
      ctx.globalAlpha = 0.08 + 0.11 * Math.abs(Math.sin(elapsedSec * 2.1 + i * 1.3));
      ctx.fillStyle = i % 3 === 0 ? '#fffbeb' : accent;
      ctx.fillRect(rx - rw / 2, ry, rw, 1.5 + depth * 2.5);
    }
    ctx.restore();
  } else if (isCity) {
    // Animated city vehicle light streaks & rain/wet bokeh reflections
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 6; i++) {
      const prog = ((elapsedSec * (0.45 + (i % 3) * 0.18) + i * 0.21) % 1.2) - 0.1;
      const sx = w * (0.5 + (i % 2 === 0 ? -1 : 1) * prog * 0.45);
      const sy = h * (0.72 + prog * 0.28);
      const streakLen = (35 + prog * 85) * (w / 960);
      const col = i % 2 === 0 ? '#fb7185' : '#fef08a';
      const sg = ctx.createLinearGradient(sx, sy, sx + (i % 2 === 0 ? -streakLen : streakLen), sy + 8);
      sg.addColorStop(0, col);
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.42 * (1 - Math.abs(prog - 0.5));
      ctx.strokeStyle = sg;
      ctx.lineWidth = 2.5 + prog * 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (i % 2 === 0 ? -streakLen : streakLen), sy + 10);
      ctx.stroke();
    }
    ctx.restore();
  } else if (isSpace) {
    // Multi-depth drifting cosmic micro-dust & subtle starlight twinkle
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 36; i++) {
      const speed = 4 + (i % 5) * 6;
      const sx = ((i * 197 + elapsedSec * speed) % (w + 40)) - 20;
      const sy = ((i * 113 + Math.sin(elapsedSec * 0.4 + i) * 8) % h + h) % h;
      const twinkle = 0.18 + 0.5 * Math.abs(Math.sin(elapsedSec * 1.8 + i));
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = i % 4 === 0 ? accent : '#f8fafc';
      ctx.beginPath();
      ctx.arc(sx, sy, 0.8 + (i % 3) * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 4. Organic floating dust motes / shallow depth-of-field bokeh orbs
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let b = 0; b < 9; b++) {
    const bx = ((b * 183 + elapsedSec * (14 + b * 4)) % (w + 80)) - 40;
    const by = h * (0.14 + ((b * 23) % 72) / 100) + Math.sin(elapsedSec * 0.9 + b) * 16;
    const br = (14 + (b % 4) * 12) * (w / 960);
    const orb = ctx.createRadialGradient(bx, by, 0, bx, by, br);
    orb.addColorStop(0, '#ffffff');
    orb.addColorStop(0.45, accent);
    orb.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = orb;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 5. Moving subtle Anamorphic Horizon Lens Flare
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

  const [bgA, bgB, accent] = VIDEO_PALETTES[scene.palette] || VIDEO_PALETTES.cyan;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, bgA);
  grad.addColorStop(0.58, bgB);
  grad.addColorStop(1, '#020617');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Volumetric sky / atmosphere bloom
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const bloomX = w * (0.64 + Math.sin(elapsedSec * 0.25) * 0.04);
  const bloomY = h * 0.34;
  const bloom = ctx.createRadialGradient(bloomX, bloomY, 10, bloomX, bloomY, w * 0.62);
  bloom.addColorStop(0, accent);
  bloom.addColorStop(0.42, bgB);
  bloom.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.34;
  ctx.fillStyle = bloom;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // Configurable shot cut / transition engine
  const transitionType: VideoTransition = scene.transition || 'dissolve';
  const crossDur = transitionType === 'cut' ? 0 : Math.min(1.4, Math.max(0.2, scene.transitionSec ?? 0.55));
  const inTrans = sceneIdx > 0 && crossDur > 0 && sceneLocal < crossDur;
  const transProg = inTrans ? Math.min(1, sceneLocal / crossDur) : 1;
  const easeTrans = 0.5 - 0.5 * Math.cos(Math.PI * transProg);

  const incomingVis = resolveSceneVisualImage(project, scene, sceneIdx);
  const incomingMotion = scene.motionIntensity ?? 1.0;

  if (inTrans && transitionType === 'dissolve') {
    const prevScene = scenes[sceneIdx - 1];
    const prevVis = resolveSceneVisualImage(project, prevScene, sceneIdx - 1);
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
        prevScene.motionIntensity ?? 1.0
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
        incomingMotion
      );
    }
  } else if (inTrans && transitionType === 'slide-left') {
    const prevScene = scenes[sceneIdx - 1];
    const prevVis = resolveSceneVisualImage(project, prevScene, sceneIdx - 1);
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
        -easeTrans * w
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
        (1 - easeTrans) * w
      );
    }
  } else if (inTrans && transitionType === 'fade-black') {
    const prevScene = scenes[sceneIdx - 1];
    const prevVis = resolveSceneVisualImage(project, prevScene, sceneIdx - 1);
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
          prevScene.motionIntensity ?? 1.0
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
        incomingMotion
      );
    }
  } else if (inTrans && transitionType === 'zoom-blur') {
    const prevScene = scenes[sceneIdx - 1];
    const prevVis = resolveSceneVisualImage(project, prevScene, sceneIdx - 1);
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
        blurAmt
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
        blurAmt * 0.7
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
      incomingMotion
    );
  }

  // Real-time living atmospheric physics scaled by atmosphere intensity
  if (colorSettings.atmosphere > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1.5, colorSettings.atmosphere / 100);
    drawLivingAtmosphereEffects(
      ctx,
      w,
      h,
      accent,
      elapsedSec,
      scene.visualStyle || 'aurora',
      `${project.title} ${scene.headline} ${scene.caption}`
    );
    ctx.restore();
  }

  // Optical color grade, film grain & camera vignette
  applyColorGradeAndOpticalFinish(ctx, w, h, colorGrade, elapsedSec, colorSettings);

  const scaleFactor = w / (aspect === '16:9' ? 960 : aspect === '1:1' ? 720 : 540);
  const padX = Math.round((aspect === '16:9' ? 56 : 38) * scaleFactor);

  if (hudMode === 'cinema') {
    // Sleek 2.39:1 cinemascope framing bars on widescreen (leaves >88% of scene clean & realistic)
    const barH = aspect === '16:9' ? Math.round(h * 0.068) : Math.round(h * 0.045);
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, w, barH);
    ctx.fillRect(0, h - barH, w, barH);

    // Subtle opening film title card (only fades smoothly in Scene 1 without blocking scenery)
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

      ctx.fillStyle = '#f8fafc';
      ctx.font = `700 ${Math.round(30 * scaleFactor)}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(project.title.slice(0, 38), padX, boxY + Math.round(44 * scaleFactor));
      ctx.restore();
    } else {
      // Minimal camera shot metadata inside upper letterbox bar
      ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
      ctx.font = `600 ${Math.round(11 * scaleFactor)}px monospace`;
      ctx.fillText(
        `${project.title.toUpperCase().slice(0, 26)}  ·  SHOT ${sceneIdx + 1}/${scenes.length}`,
        padX,
        Math.round(barH * 0.65)
      );
    }

    // Crisp cinema subtitle cleanly positioned above bottom bar
    if (showSubtitles) {
      const subText = (scene.subtitle || scene.voiceover || '').slice(0, 92);
      if (subText) {
        const subFont = Math.round(16 * scaleFactor);
        ctx.font = `600 ${subFont}px system-ui, -apple-system, sans-serif`;
        const tw = Math.min(w - padX * 2, ctx.measureText(subText).width + Math.round(32 * scaleFactor));
        const sy = h - barH - Math.round(44 * scaleFactor);
        ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
        ctx.beginPath();
        ctx.roundRect((w - tw) / 2, sy, tw, Math.round(34 * scaleFactor), 6);
        ctx.fill();
        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'center';
        ctx.fillText(subText, w / 2, sy + Math.round(22 * scaleFactor), tw - 16);
        ctx.textAlign = 'left';
      }
    }
  } else if (hudMode === 'editorial') {
    // Editorial / Explainer Presentation HUD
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

    ctx.fillStyle = '#f8fafc';
    const hlSize = Math.round((aspect === '16:9' ? 46 : 34) * scaleFactor);
    ctx.font = `800 ${hlSize}px system-ui, -apple-system, sans-serif`;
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
    ctx.font = `500 ${capSize}px system-ui, -apple-system, sans-serif`;
    wrapText(ctx, scene.caption, padX + offsetX, nextY + Math.round(10 * scaleFactor), maxTextWidth, Math.round(28 * scaleFactor));

    if (showSubtitles) {
      const subText = (scene.subtitle || scene.voiceover || '').slice(0, 92);
      if (subText) {
        const subFont = Math.round(15 * scaleFactor);
        ctx.font = `600 ${subFont}px system-ui, -apple-system, sans-serif`;
        const tw = Math.min(w - padX * 2, ctx.measureText(subText).width + Math.round(32 * scaleFactor));
        const sy = h - Math.round(74 * scaleFactor);
        ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
        ctx.beginPath();
        ctx.roundRect((w - tw) / 2, sy, tw, Math.round(34 * scaleFactor), 8);
        ctx.fill();
        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'center';
        ctx.fillText(subText, w / 2, sy + Math.round(22 * scaleFactor), tw - 16);
        ctx.textAlign = 'left';
      }
    }
    ctx.restore();
  } else {
    // Clean Raw Frame mode: optional crisp subtitle only when CC enabled
    if (showSubtitles) {
      const subText = (scene.subtitle || scene.voiceover || '').slice(0, 92);
      if (subText) {
        const subFont = Math.round(15 * scaleFactor);
        ctx.font = `600 ${subFont}px system-ui, -apple-system, sans-serif`;
        const tw = Math.min(w - padX * 2, ctx.measureText(subText).width + Math.round(32 * scaleFactor));
        const sy = h - Math.round(52 * scaleFactor);
        ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
        ctx.beginPath();
        ctx.roundRect((w - tw) / 2, sy, tw, Math.round(32 * scaleFactor), 6);
        ctx.fill();
        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'center';
        ctx.fillText(subText, w / 2, sy + Math.round(21 * scaleFactor), tw - 16);
        ctx.textAlign = 'left';
      }
    }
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

  if (changes.length === 0) {
    next.scenes = next.scenes.map((sc, i) => ({
      ...sc,
      transition: (['dissolve', 'zoom-blur', 'slide-left', 'fade-black'] as VideoTransition[])[i % 4],
      motionIntensity: 1.25,
    }));
    changes.push('Polished scene transitions and Steadicam camera curves');
  }

  return {
    project: next,
    summary: changes.join(' · '),
  };
}
