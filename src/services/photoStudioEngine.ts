import {
  BuiltPhotoProject,
  PhotoAspect,
  PhotoLighting,
  PhotoStyleGrade,
  PhotoTheme,
} from '../types/edge';
import {
  analyzeMediaPrompt,
  composeFullPhotoSvg,
  detectAccuratePhotoIntent,
} from '../utils/universalVisualEngine';

export function isPhotoRequestPrompt(prompt: string): boolean {
  return detectAccuratePhotoIntent(prompt);
}

export function detectPhotoTheme(prompt: string): PhotoTheme {
  return analyzeMediaPrompt(prompt).photoTheme;
}

export function detectPhotoLighting(prompt: string, theme: PhotoTheme): PhotoLighting {
  const analyzed = analyzeMediaPrompt(prompt);
  if (analyzed.lighting) return analyzed.lighting;
  if (theme === 'sunset') return 'golden-hour';
  if (theme === 'city' || theme === 'cyber') return 'neon-night';
  if (theme === 'product' || theme === 'portrait') return 'studio-rim';
  if (theme === 'space') return 'cosmic-glow';
  return 'overcast-soft';
}

export function getLightingPalette(lighting: PhotoLighting, theme: PhotoTheme): [string, string, string, string] {
  if (lighting === 'golden-hour' || theme === 'sunset') {
    return ['#1e1b4b', '#c2410c', '#fb923c', '#fde68a'];
  }
  if (lighting === 'neon-night' || theme === 'city' || theme === 'cyber') {
    return ['#020617', '#1e1b4b', '#06b6d4', '#f472b6'];
  }
  if (lighting === 'cosmic-glow' || theme === 'space') {
    return ['#020617', '#172554', '#38bdf8', '#c084fc'];
  }
  if (lighting === 'studio-rim' || theme === 'product') {
    return ['#09090b', '#18181b', '#22d3ee', '#f8fafc'];
  }
  if (theme === 'ocean') {
    return ['#0c4a6e', '#0369a1', '#38bdf8', '#e0f2fe'];
  }
  return ['#0f172a', '#065f46', '#34d399', '#fef08a'];
}

export function buildRealisticSceneSvg(
  topic: string,
  _theme: PhotoTheme,
  lighting: PhotoLighting,
  palette: [string, string, string, string],
  seed = 1
): string {
  return composeFullPhotoSvg(topic, lighting, palette, seed);
}

export function buildOfflinePhotoProject(
  prompt: string,
  sourceImage?: string,
  seed = 1
): BuiltPhotoProject {
  const analyzed = analyzeMediaPrompt(prompt);
  const styleGrade: PhotoStyleGrade =
    analyzed.lighting === 'neon-night'
      ? 'cyber-neon'
      : analyzed.lighting === 'golden-hour'
      ? 'warm-analog'
      : analyzed.lighting === 'studio-rim'
      ? 'vivid-hdr'
      : 'cinema-35mm';

  return {
    title: analyzed.titleCase,
    caption: `${analyzed.lighting.replace('-', ' ')} · ${analyzed.cameraLens} · ${analyzed.subjectLabel}`,
    aspectRatio: analyzed.aspectRatio,
    lighting: analyzed.lighting,
    theme: analyzed.photoTheme,
    cameraLens: analyzed.cameraLens,
    paletteColors: analyzed.palette,
    styleGrade,
    seed,
    ...(sourceImage
      ? { sourceImage }
      : {
          sceneArtworkSvg: composeFullPhotoSvg(
            analyzed.cleanPrompt,
            analyzed.lighting,
            analyzed.palette,
            seed
          ),
        }),
  };
}

// Reusable cached subtle noise canvas + decoded photo image cache for fast HD/4K switching
let cachedNoiseCanvas: HTMLCanvasElement | null = null;
const cachedPhotoImgMap = new Map<string, HTMLImageElement>();

function loadCachedPhotoImage(mediaUrl: string): Promise<HTMLImageElement> {
  const existing = cachedPhotoImgMap.get(mediaUrl);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return Promise.resolve(existing);
  }
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => {
      if (cachedPhotoImgMap.size >= 36) {
        const oldest = cachedPhotoImgMap.keys().next().value;
        if (oldest) cachedPhotoImgMap.delete(oldest);
      }
      cachedPhotoImgMap.set(mediaUrl, el);
      resolve(el);
    };
    el.onerror = () => reject(new Error('Image load failed'));
    el.src = mediaUrl;
  });
}

export function getFilmGrainPatternCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (cachedNoiseCanvas) return cachedNoiseCanvas;
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 160;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(160, 160);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = 115 + Math.floor(Math.random() * 55);
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 16; // ultra-subtle organic optical sensor grain
  }
  ctx.putImageData(img, 0, 0);
  cachedNoiseCanvas = c;
  return c;
}

export async function renderRealisticPhotoToCanvas(
  canvas: HTMLCanvasElement,
  photo: BuiltPhotoProject,
  resolution: 'hd' | '4k' = 'hd'
): Promise<void> {
  const dims: Record<PhotoAspect, [number, number]> =
    resolution === '4k'
      ? { '16:9': [2560, 1440], '4:3': [2048, 1536], '1:1': [1920, 1920], '9:16': [1440, 2560] }
      : { '16:9': [1280, 720], '4:3': [1024, 768], '1:1': [1024, 1024], '9:16': [720, 1280] };
  const [w, h] = dims[photo.aspectRatio] || dims['16:9'];
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const [skyTop, skyBottom, accent, highlight] =
    photo.paletteColors || getLightingPalette(photo.lighting, photo.theme);

  // Layer 1: Atmospheric sky/environment multi-stop gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
  skyGrad.addColorStop(0, skyTop);
  skyGrad.addColorStop(0.55, skyBottom);
  skyGrad.addColorStop(1, '#020617');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Layer 2: Volumetric key light & atmospheric scatter glow
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const seedShift = (((photo.seed || 1) - 1) % 3) * 0.04;
  const bloomX =
    (photo.lighting === 'golden-hour' ? 0.68 : photo.lighting === 'studio-rim' ? 0.5 : 0.62 - seedShift) * w;
  const bloomY = (photo.lighting === 'studio-rim' ? 0.35 : 0.34) * h;
  const bloomGrad = ctx.createRadialGradient(bloomX, bloomY, w * 0.02, bloomX, bloomY, w * 0.68);
  bloomGrad.addColorStop(0, highlight);
  bloomGrad.addColorStop(0.32, accent);
  bloomGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.44;
  ctx.fillStyle = bloomGrad;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // Layer 3: Rasterize bespoke photographic scene SVG OR enhanced sourceImage (cached)
  const svgToDraw =
    photo.sceneArtworkSvg && photo.sceneArtworkSvg.includes('<svg')
      ? photo.sceneArtworkSvg
      : !photo.sourceImage
      ? composeFullPhotoSvg(photo.title, photo.lighting, [skyTop, skyBottom, accent, highlight], photo.seed || 1)
      : undefined;

  const mediaUrl = photo.sourceImage
    ? photo.sourceImage
    : svgToDraw
    ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgToDraw)}`
    : null;

  if (mediaUrl) {
    try {
      const img = await loadCachedPhotoImage(mediaUrl);
      ctx.save();
      if (photo.styleGrade === 'vivid-hdr') {
        ctx.filter = 'contrast(1.12) saturate(1.25)';
      } else if (photo.styleGrade === 'noir-bw') {
        ctx.filter = 'grayscale(1) contrast(1.22)';
      } else if (photo.sourceImage) {
        ctx.filter = 'contrast(1.07) saturate(1.14)';
      }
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
      ctx.drawImage(img, (w - drawW) / 2, (h - drawH) / 2, drawW, drawH);
      ctx.restore();
    } catch {
      // Proceed cleanly with atmospheric base
    }
  }

  // Layer 4: Diagonal Volumetric God-Rays & Atmospheric Horizon Haze
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let r = 0; r < 3; r++) {
    const spread = (r - 1) * w * 0.22;
    const rayGrad = ctx.createLinearGradient(bloomX, 0, bloomX + spread - w * 0.14, h * 0.86);
    rayGrad.addColorStop(0, highlight);
    rayGrad.addColorStop(0.55, accent);
    rayGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.068;
    ctx.fillStyle = rayGrad;
    ctx.beginPath();
    ctx.moveTo(bloomX - w * 0.04, 0);
    ctx.lineTo(bloomX + w * 0.04, 0);
    ctx.lineTo(bloomX + spread + w * 0.22, h);
    ctx.lineTo(bloomX + spread - w * 0.22, h);
    ctx.closePath();
    ctx.fill();
  }
  const hazeGrad = ctx.createLinearGradient(0, h * 0.44, 0, h * 0.72);
  hazeGrad.addColorStop(0, 'rgba(0,0,0,0)');
  hazeGrad.addColorStop(0.5, highlight);
  hazeGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = hazeGrad;
  ctx.fillRect(0, h * 0.44, w, h * 0.28);
  ctx.restore();

  // Layer 5: Shallow Depth-of-Field out-of-focus bokeh highlights
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const bokehCount = photo.lighting === 'neon-night' ? 16 : 9;
  for (let i = 0; i < bokehCount; i++) {
    const bx = ((i * 193 + 77 + (photo.seed || 1) * 19) % 100) * (w / 100);
    const by = ((i * 131 + 43) % 85) * (h / 100);
    const br = (14 + (i % 5) * 14) * (w / 1280);
    const bg = ctx.createRadialGradient(bx, by, 0, bx, by, br);
    bg.addColorStop(0, i % 2 === 0 ? highlight : accent);
    bg.addColorStop(0.7, accent);
    bg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = photo.lighting === 'neon-night' ? 0.18 : 0.09;
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Layer 6: Optical Film Grade Overlay & Anamorphic Streak
  if (photo.styleGrade === 'warm-analog') {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    const wg = ctx.createLinearGradient(0, 0, 0, h);
    wg.addColorStop(0, 'rgba(251, 191, 36, 0.18)');
    wg.addColorStop(1, 'rgba(124, 45, 18, 0.22)');
    ctx.fillStyle = wg;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  } else if (photo.styleGrade === 'cyber-neon') {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    const cg = ctx.createLinearGradient(0, 0, w, h);
    cg.addColorStop(0, 'rgba(34, 211, 238, 0.2)');
    cg.addColorStop(1, 'rgba(244, 114, 182, 0.2)');
    ctx.fillStyle = cg;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  } else if (photo.styleGrade === 'noir-bw') {
    ctx.save();
    ctx.globalCompositeOperation = 'saturation';
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const flareGrad = ctx.createLinearGradient(0, bloomY, w, bloomY);
  flareGrad.addColorStop(0, 'rgba(0,0,0,0)');
  flareGrad.addColorStop(0.5, highlight);
  flareGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = flareGrad;
  ctx.fillRect(0, bloomY - 2, w, 4);
  ctx.restore();

  // Layer 7: Subtle optical sensor grain for photographic texture
  const noiseCanvas = getFilmGrainPatternCanvas();
  if (noiseCanvas) {
    const pat = ctx.createPattern(noiseCanvas, 'repeat');
    if (pat) {
      ctx.save();
      ctx.globalAlpha = photo.styleGrade === 'noir-bw' ? 0.56 : 0.4;
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  // Layer 8: Natural optical lens vignette
  const vig = ctx.createRadialGradient(w / 2, h / 2, w * 0.28, w / 2, h / 2, w * 0.78);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(2,6,23,0.48)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
}
