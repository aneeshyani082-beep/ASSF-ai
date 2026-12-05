import {
  BuiltPhotoProject,
  PhotoAspect,
  PhotoLighting,
  PhotoTheme,
} from '../types/edge';

export function isPhotoRequestPrompt(prompt: string): boolean {
  const lower = prompt.toLowerCase();
  if (/\b(video|videos|reel|reels|trailer|animation|movie|clip|film|diagram|flowchart|chart|svg|poster|flyer|banner|website|web app|report)\b/.test(lower)) {
    return false;
  }
  const verb = /\b(make|create|build|generate|draw|render|design|produce|paint|shoot|craft|give)\b/.test(lower);
  const noun =
    /\b(photo|photos|photograph|picture|pictures|image|images|wallpaper|portrait|landscape|snapshot|Artwork|realistic view|scenery|scene pic)\b/i.test(
      lower
    );
  const explicit = /\b(ai photo|ai image|realistic photo|realistic image|4k photo|hd photo|generate photo|create image|make image|make photo)\b/.test(
    lower
  );
  return explicit || (verb && noun);
}

export function detectPhotoTheme(prompt: string): PhotoTheme {
  const lower = prompt.toLowerCase();
  if (/\b(space|mars|moon|galaxy|planet|nebula|astronaut|cosmos|rocket|star)\b/.test(lower)) return 'space';
  if (/\b(ocean|sea|beach|wave|island|water|underwater|coral|lake)\b/.test(lower)) return 'ocean';
  if (/\b(sunset|sunrise|golden hour|dusk|dawn|sky|clouds)\b/.test(lower)) return 'sunset';
  if (/\b(mountain|forest|pine|nature|valley|waterfall|trees|flower|meadow|earth)\b/.test(lower)) return 'nature';
  if (/\b(city|skyline|street|cyberpunk|neon|building|car|supercar|road|bridge|tokyo|night)\b/.test(lower)) return 'city';
  if (/\b(earbud|watch|phone|laptop|shoe|bottle|product|gadget|perfume|headphones|camera)\b/.test(lower)) return 'product';
  if (/\b(portrait|person|man|woman|girl|boy|astronaut face|robot face|avatar|character)\b/.test(lower)) return 'portrait';
  if (/\b(villa|house|interior|room|temple|mosque|palace|architecture|modern building)\b/.test(lower)) return 'architecture';
  if (/\b(ai|neural|cyber|quantum|futuristic|hologram|circuit)\b/.test(lower)) return 'cyber';
  return 'nature';
}

export function detectPhotoLighting(prompt: string, theme: PhotoTheme): PhotoLighting {
  const lower = prompt.toLowerCase();
  if (/\b(sunset|sunrise|golden|warm|amber)\b/.test(lower)) return 'golden-hour';
  if (/\b(neon|night|dark|cyber|rain|club)\b/.test(lower)) return 'neon-night';
  if (/\b(studio|product|commercial|luxury|dramatic)\b/.test(lower)) return 'studio-rim';
  if (/\b(space|galaxy|nebula|cosmic|aurora|star)\b/.test(lower)) return 'cosmic-glow';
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
  theme: PhotoTheme,
  lighting: PhotoLighting,
  palette: [string, string, string, string],
  seed = 1
): string {
  const [skyTop, skyBottom, primaryAccent, highlight] = palette;
  const uid = `${theme}_${seed}`;
  const lower = topic.toLowerCase();
  const shift = ((seed - 1) % 4) * 34;

  if (theme === 'space' || /\b(space|mars|rocket|moon|star|galaxy|planet|astronaut|cosmos)\b/.test(lower)) {
    const isMars = /\b(mars|red planet)\b/.test(lower);
    const planetCore = isMars ? '#ea580c' : primaryAccent;
    const planetShadow = isMars ? '#3b0712' : '#090d26';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
      <defs>
        <radialGradient id="limb_${uid}" cx="30%" cy="28%" r="68%">
          <stop offset="0%" stop-color="#fffbeb" stop-opacity="0.98"/>
          <stop offset="28%" stop-color="${highlight}" stop-opacity="0.92"/>
          <stop offset="56%" stop-color="${planetCore}" stop-opacity="0.95"/>
          <stop offset="86%" stop-color="${planetShadow}" stop-opacity="0.98"/>
          <stop offset="100%" stop-color="#020617" stop-opacity="1"/>
        </radialGradient>
        <radialGradient id="neb_${uid}" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="${primaryAccent}" stop-opacity="0.42"/>
          <stop offset="50%" stop-color="${skyBottom}" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="#020617" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="ground_${uid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${isMars ? '#7c2d12' : '#1e293b'}"/>
          <stop offset="45%" stop-color="${isMars ? '#2e1008' : '#090d1a'}"/>
          <stop offset="100%" stop-color="#020617"/>
        </linearGradient>
        <filter id="glow_${uid}" x="-35%" y="-35%" width="170%" height="170%">
          <feGaussianBlur stdDeviation="20" result="b"/>
          <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
        <filter id="soft_${uid}" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="14"/>
        </filter>
      </defs>
      <ellipse cx="${440 - shift}" cy="220" rx="560" ry="220" fill="url(#neb_${uid})" transform="rotate(-16 440 220)" filter="url(#soft_${uid})"/>
      <ellipse cx="${880 - shift}" cy="410" rx="420" ry="150" fill="url(#neb_${uid})" opacity="0.7" transform="rotate(11 880 410)" filter="url(#soft_${uid})"/>
      <circle cx="${840 - shift}" cy="275" r="228" fill="${highlight}" opacity="0.26" filter="url(#glow_${uid})"/>
      <circle cx="${840 - shift}" cy="275" r="208" fill="url(#limb_${uid})"/>
      <ellipse cx="${795 - shift}" cy="230" rx="84" ry="42" fill="${highlight}" opacity="0.12" transform="rotate(-22 ${795 - shift} 230)"/>
      <ellipse cx="${895 - shift}" cy="325" rx="52" ry="24" fill="#020617" opacity="0.24" transform="rotate(14 ${895 - shift} 325)"/>
      <ellipse cx="${840 - shift}" cy="285" rx="355" ry="64" fill="none" stroke="${highlight}" stroke-opacity="0.5" stroke-width="5.5" transform="rotate(-14 ${840 - shift} 285)"/>
      <ellipse cx="${840 - shift}" cy="285" rx="318" ry="52" fill="none" stroke="${primaryAccent}" stroke-opacity="0.28" stroke-width="2.2" transform="rotate(-14 ${840 - shift} 285)"/>
      <path d="M0 570 L210 515 L440 555 L760 495 L1040 548 L1280 510 L1280 720 L0 720 Z" fill="#0f172a" opacity="0.72"/>
      <path d="M0 632 Q310 548 680 610 T1280 582 L1280 720 L0 720 Z" fill="url(#ground_${uid})"/>
      <path d="M0 636 Q310 552 680 614 T1280 586" fill="none" stroke="${highlight}" stroke-opacity="0.45" stroke-width="2.5"/>
      <ellipse cx="780" cy="660" rx="85" ry="18" fill="#020617" opacity="0.5"/>
      <ellipse cx="780" cy="656" rx="82" ry="14" fill="none" stroke="${highlight}" stroke-opacity="0.22" stroke-width="1.5"/>
      <g transform="translate(${365 + (seed % 2) * 35}, 468)">
        <ellipse cx="14" cy="130" rx="68" ry="12" fill="#000000" opacity="0.65"/>
        <rect x="-26" y="30" width="16" height="44" rx="6" fill="#94a3b8"/>
        <rect x="-18" y="26" width="38" height="60" rx="13" fill="#f1f5f9" stroke="#64748b" stroke-width="2"/>
        <path d="M-16 42 L18 42" stroke="${primaryAccent}" stroke-width="3" stroke-opacity="0.7"/>
        <circle cx="2" cy="9" r="22" fill="#ffffff" stroke="#94a3b8" stroke-width="2"/>
        <ellipse cx="7" cy="8" rx="14" ry="11" fill="#090d16"/>
        <ellipse cx="11" cy="5" rx="6" ry="3.5" fill="${highlight}" opacity="0.85"/>
        <path d="M-15 84 L-20 126 M16 84 L22 126" stroke="#cbd5e1" stroke-width="11" stroke-linecap="round"/>
      </g>
    </svg>`;
  }

  if (theme === 'ocean' || theme === 'sunset' || /\b(ocean|sea|beach|sunset|sunrise|lake|water|island)\b/.test(lower)) {
    const sunX = 640 + ((seed % 3) - 1) * 75;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
      <defs>
        <radialGradient id="sun_${uid}" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#ffffff"/>
          <stop offset="28%" stop-color="${highlight}" stop-opacity="0.95"/>
          <stop offset="68%" stop-color="${primaryAccent}" stop-opacity="0.45"/>
          <stop offset="100%" stop-color="${skyBottom}" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="water_${uid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${highlight}" stop-opacity="0.48"/>
          <stop offset="22%" stop-color="${primaryAccent}" stop-opacity="0.52"/>
          <stop offset="64%" stop-color="${skyBottom}" stop-opacity="0.9"/>
          <stop offset="100%" stop-color="#020617" stop-opacity="0.98"/>
        </linearGradient>
        <filter id="cloud_${uid}" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="16"/>
        </filter>
      </defs>
      <circle cx="${sunX}" cy="350" r="270" fill="url(#sun_${uid})"/>
      <circle cx="${sunX}" cy="350" r="68" fill="#fffbeb" opacity="0.98"/>
      <g filter="url(#cloud_${uid})">
        <ellipse cx="290" cy="215" rx="220" ry="38" fill="${highlight}" opacity="0.28"/>
        <ellipse cx="960" cy="190" rx="250" ry="42" fill="${primaryAccent}" opacity="0.25"/>
        <ellipse cx="520" cy="275" rx="190" ry="24" fill="${skyTop}" opacity="0.45"/>
      </g>
      <path d="M0 398 L190 342 L380 375 L510 398 L0 410 Z" fill="#090d1a" opacity="0.72"/>
      <path d="M1280 398 L1080 335 L890 372 L780 398 L1280 410 Z" fill="#090d1a" opacity="0.65"/>
      <rect x="0" y="398" width="1280" height="322" fill="url(#water_${uid})"/>
      <path d="M${sunX - 75} 402 L${sunX + 75} 402 L${sunX + 210} 720 L${sunX - 210} 720 Z" fill="${highlight}" opacity="0.26"/>
      <g stroke="#fffbeb" stroke-opacity="0.5" stroke-width="2" fill="none">
        <line x1="${sunX - 48}" y1="422" x2="${sunX + 48}" y2="422"/>
        <line x1="${sunX - 72}" y1="446" x2="${sunX + 72}" y2="446"/>
        <line x1="${sunX - 96}" y1="482" x2="${sunX + 96}" y2="482"/>
        <line x1="${sunX - 130}" y1="532" x2="${sunX + 130}" y2="532"/>
        <line x1="${sunX - 165}" y1="595" x2="${sunX + 165}" y2="595"/>
        <line x1="${sunX - 195}" y1="665" x2="${sunX + 195}" y2="665"/>
      </g>
      <path d="M0 492 Q320 468 640 496 T1280 486 L1280 506 Q960 520 640 502 T0 508 Z" fill="${highlight}" opacity="0.16"/>
      <path d="M415 245 Q428 232 440 245 Q452 232 465 245" fill="none" stroke="#090d16" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M495 218 Q505 208 515 218 Q525 208 535 218" fill="none" stroke="#090d16" stroke-width="2.1" stroke-linecap="round"/>
    </svg>`;
  }

  if (theme === 'city' || theme === 'architecture' || /\b(city|car|building|street|skyline|tower|cyberpunk|night)\b/.test(lower)) {
    const towers = [
      { x: 40, w: 96, h: 315 },
      { x: 152, w: 120, h: 435 },
      { x: 292, w: 92, h: 280 },
      { x: 408, w: 146, h: 485 },
      { x: 575, w: 112, h: 375 },
      { x: 708, w: 142, h: 465 },
      { x: 870, w: 105, h: 335 },
      { x: 995, w: 132, h: 410 },
      { x: 1148, w: 96, h: 295 },
    ];
    const buildingsSvg = towers
      .map((b, i) => {
        const y = 510 - b.h;
        const windows = Array.from({ length: 8 })
          .map((_, r) =>
            `<rect x="${b.x + 12}" y="${y + 20 + r * 30}" width="${b.w - 24}" height="7" rx="1.5" fill="${i % 2 === 0 ? primaryAccent : highlight}" opacity="${r % 2 === 0 ? 0.52 : 0.24}"/>`
          )
          .join('');
        return `<rect x="${b.x}" y="${y}" width="${b.w}" height="${b.h}" rx="3" fill="#070b17" stroke="${primaryAccent}" stroke-opacity="0.34" stroke-width="1.5"/><rect x="${b.x + b.w * 0.5 - 1.5}" y="${y - 26}" width="3" height="26" fill="${highlight}" opacity="0.6"/>${windows}`;
      })
      .join('');

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
      <defs>
        <linearGradient id="road_${uid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#0f172a"/><stop offset="100%" stop-color="#020617"/>
        </linearGradient>
        <filter id="cityfog_${uid}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="18"/></filter>
      </defs>
      <circle cx="${640 - shift}" cy="200" r="220" fill="${highlight}" opacity="0.18" filter="url(#cityfog_${uid})"/>
      ${buildingsSvg}
      <rect x="0" y="510" width="1280" height="210" fill="url(#road_${uid})"/>
      <rect x="0" y="510" width="1280" height="3.5" fill="${primaryAccent}" opacity="0.72"/>
      <path d="M515 513 L180 720 M765 513 L1100 720" stroke="${highlight}" stroke-opacity="0.42" stroke-width="3.5"/>
      <ellipse cx="640" cy="596" rx="310" ry="30" fill="${primaryAccent}" opacity="0.18" filter="url(#cityfog_${uid})"/>
      <ellipse cx="470" cy="645" rx="120" ry="12" fill="${highlight}" opacity="0.22"/>
    </svg>`;
  }

  if (theme === 'product' || /\b(earbud|watch|phone|laptop|product|gadget|headphones|device)\b/.test(lower)) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
      <defs>
        <linearGradient id="metal_${uid}" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#ffffff"/>
          <stop offset="32%" stop-color="#94a3b8"/>
          <stop offset="68%" stop-color="#0f172a"/>
          <stop offset="100%" stop-color="${primaryAccent}"/>
        </linearGradient>
        <radialGradient id="ped_${uid}" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="${primaryAccent}" stop-opacity="0.54"/>
          <stop offset="100%" stop-color="#020617" stop-opacity="0"/>
        </radialGradient>
        <filter id="stsoft_${uid}" x="-25%" y="-25%" width="150%" height="150%"><feGaussianBlur stdDeviation="16"/></filter>
      </defs>
      <polygon points="390,0 890,0 780,520 500,520" fill="${highlight}" opacity="0.06" filter="url(#stsoft_${uid})"/>
      <ellipse cx="640" cy="545" rx="355" ry="74" fill="url(#ped_${uid})"/>
      <ellipse cx="640" cy="532" rx="232" ry="28" fill="#09090b" stroke="${primaryAccent}" stroke-opacity="0.55" stroke-width="2"/>
      <ellipse cx="640" cy="518" rx="146" ry="16" fill="#000000" opacity="0.72"/>
      <g transform="translate(640, 315)">
        <rect x="-126" y="-156" width="252" height="312" rx="56" fill="url(#metal_${uid})" stroke="${highlight}" stroke-opacity="0.72" stroke-width="2.5"/>
        <rect x="-102" y="-128" width="204" height="256" rx="40" fill="#020617" stroke="${primaryAccent}" stroke-opacity="0.55" stroke-width="1.5"/>
        <circle cx="0" cy="-16" r="66" fill="none" stroke="${primaryAccent}" stroke-width="4" stroke-opacity="0.9"/>
        <circle cx="0" cy="-16" r="46" fill="${primaryAccent}" fill-opacity="0.18"/>
        <path d="M-92 -118 Q0 -132 92 -118" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="2.5"/>
        <rect x="-52" y="76" width="104" height="14" rx="7" fill="${highlight}" opacity="0.78"/>
      </g>
    </svg>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
    <defs>
      <radialGradient id="glory_${uid}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.98"/>
        <stop offset="30%" stop-color="${highlight}" stop-opacity="0.8"/>
        <stop offset="72%" stop-color="${primaryAccent}" stop-opacity="0.24"/>
        <stop offset="100%" stop-color="${skyBottom}" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="mtn1_${uid}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${primaryAccent}" stop-opacity="0.46"/>
        <stop offset="100%" stop-color="#0f172a" stop-opacity="0.94"/>
      </linearGradient>
      <linearGradient id="mtn2_${uid}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#1e293b"/>
        <stop offset="100%" stop-color="#020617"/>
      </linearGradient>
      <filter id="mist_${uid}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="16"/></filter>
    </defs>
    <circle cx="${760 - shift}" cy="228" r="265" fill="url(#glory_${uid})"/>
    <circle cx="${760 - shift}" cy="228" r="54" fill="#fffbeb" opacity="0.98"/>
    <ellipse cx="410" cy="180" rx="220" ry="30" fill="${highlight}" opacity="0.22" filter="url(#mist_${uid})"/>
    <path d="M0 430 L190 282 L380 388 L610 232 L840 368 L1050 260 L1280 408 L1280 545 L0 545 Z" fill="url(#mtn1_${uid})"/>
    <ellipse cx="640" cy="495" rx="590" ry="34" fill="${highlight}" opacity="0.16" filter="url(#mist_${uid})"/>
    <path d="M0 495 L230 352 L465 458 L710 308 L960 442 L1170 335 L1280 435 L1280 580 L0 580 Z" fill="url(#mtn2_${uid})"/>
    <path d="M610 232 L660 288 L584 280 Z" fill="${highlight}" opacity="0.48"/>
    <path d="M710 308 L760 366 L682 356 Z" fill="${highlight}" opacity="0.38"/>
    <rect x="0" y="545" width="1280" height="175" fill="#04121f"/>
    <path d="M635 545 L885 545 L990 720 L530 720 Z" fill="${highlight}" opacity="0.18"/>
    <line x1="650" y1="578" x2="865" y2="578" stroke="${highlight}" stroke-opacity="0.34" stroke-width="2"/>
    <line x1="620" y1="622" x2="900" y2="622" stroke="${highlight}" stroke-opacity="0.26" stroke-width="2"/>
    <line x1="590" y1="670" x2="935" y2="670" stroke="${highlight}" stroke-opacity="0.2" stroke-width="2"/>
  </svg>`;
}

export function buildOfflinePhotoProject(prompt: string, sourceImage?: string): BuiltPhotoProject {
  const clean = prompt.trim() || 'Scenic Landscape Photography';
  const aspectRatio: PhotoAspect = /\b(9:16|vertical|phone|story|portrait)\b/i.test(clean)
    ? '9:16'
    : /\b(1:1|square|avatar|icon|logo)\b/i.test(clean)
    ? '1:1'
    : /\b(4:3|classic)\b/i.test(clean)
    ? '4:3'
    : '16:9';

  const theme = detectPhotoTheme(clean);
  const lighting = detectPhotoLighting(clean, theme);
  const paletteColors = getLightingPalette(lighting, theme);

  const shortTopic =
    clean
      .replace(
        /^(make|create|build|generate|draw|render|design|produce|paint|shoot|craft|give)\s+(me\s+)?(an?\s+)?(realistic\s+)?(4k\s+)?(hd\s+)?(ai\s+)?(photo|photograph|picture|image|wallpaper|portrait|landscape|snapshot|shot)\s*(of|for|about|on|with)?\s*/i,
        ''
      )
      .trim()
      .slice(0, 52) || 'Scenic AI Photograph';

  const title = shortTopic.charAt(0).toUpperCase() + shortTopic.slice(1);
  const lensMap: Record<PhotoTheme, string> = {
    portrait: '85mm f/1.2 Prime',
    product: '100mm f/2.8 Macro',
    space: '14mm Deep-Field f/2.8',
    city: '35mm Anamorphic f/1.4',
    ocean: '24mm Wide Polarized',
    sunset: '50mm f/1.4 Golden',
    nature: '24mm f/4.0 Landscape',
    architecture: '16mm Tilt-Shift',
    cyber: '35mm Neon f/1.4',
    custom: '35mm f/1.8 Prime',
  };

  return {
    title,
    caption: `${lighting.replace('-', ' ')} · ${lensMap[theme]} photorealistic render`,
    aspectRatio,
    lighting,
    theme,
    cameraLens: lensMap[theme],
    paletteColors,
    ...(sourceImage ? { sourceImage } : { sceneArtworkSvg: buildRealisticSceneSvg(clean, theme, lighting, paletteColors, 1) }),
  };
}

// Reusable cached subtle noise canvas for optical film grain texture (computed once, blazing fast)
let cachedNoiseCanvas: HTMLCanvasElement | null = null;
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
    d[i + 3] = 18; // ultra-subtle organic optical sensor grain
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
      ? { '16:9': [1920, 1080], '4:3': [1600, 1200], '1:1': [1440, 1440], '9:16': [1080, 1920] }
      : { '16:9': [1280, 720], '4:3': [1024, 768], '1:1': [1024, 1024], '9:16': [720, 1280] };
  const [w, h] = dims[photo.aspectRatio] || dims['16:9'];
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const [skyTop, skyBottom, accent, highlight] = photo.paletteColors || getLightingPalette(photo.lighting, photo.theme);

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
  const bloomX = photo.lighting === 'golden-hour' ? w * 0.68 : photo.lighting === 'studio-rim' ? w * 0.5 : w * 0.62;
  const bloomY = photo.lighting === 'studio-rim' ? h * 0.35 : h * 0.34;
  const bloomGrad = ctx.createRadialGradient(bloomX, bloomY, w * 0.02, bloomX, bloomY, w * 0.65);
  bloomGrad.addColorStop(0, highlight);
  bloomGrad.addColorStop(0.32, accent);
  bloomGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.42;
  ctx.fillStyle = bloomGrad;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // Layer 3: Rasterize bespoke photographic scene SVG OR enhanced sourceImage
  const svgToDraw =
    photo.sceneArtworkSvg && photo.sceneArtworkSvg.includes('<svg')
      ? photo.sceneArtworkSvg
      : !photo.sourceImage
      ? buildRealisticSceneSvg(photo.title, photo.theme, photo.lighting, [skyTop, skyBottom, accent, highlight], 1)
      : undefined;

  const mediaUrl = photo.sourceImage
    ? photo.sourceImage
    : svgToDraw
    ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgToDraw)}`
    : null;

  if (mediaUrl) {
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image load failed'));
        el.src = mediaUrl;
      });
      ctx.save();
      if (photo.sourceImage) {
        ctx.filter = 'contrast(1.06) saturate(1.12)';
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

  // Layer 4: Shallow Depth-of-Field out-of-focus bokeh highlights
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const bokehCount = photo.lighting === 'neon-night' ? 16 : 9;
  for (let i = 0; i < bokehCount; i++) {
    const bx = ((i * 193 + 77) % 100) * (w / 100);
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

  // Layer 5: Anamorphic horizon lens streak for cinematic realism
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

  // Layer 6: Subtle optical sensor grain for photographic texture
  const noiseCanvas = getFilmGrainPatternCanvas();
  if (noiseCanvas) {
    const pat = ctx.createPattern(noiseCanvas, 'repeat');
    if (pat) {
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  // Layer 7: Natural optical lens vignette
  const vig = ctx.createRadialGradient(w / 2, h / 2, w * 0.28, w / 2, h / 2, w * 0.78);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(2,6,23,0.46)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
}
