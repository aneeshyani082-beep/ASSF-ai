import express, { type Request, type Response } from 'express';
import { GoogleGenAI, ThinkingLevel, Type, type FunctionDeclaration } from '@google/genai';
import dotenv from 'dotenv';
import path from 'path';
import crypto from 'crypto';
import {
  CHEAT_CODE_PROFILES,
  parseCheatCodeInput,
  type AssfCheatCodeMode,
} from './src/utils/cheatCodes.ts';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || process.env.DEFAULT_APP_PORT) || 3000;

app.use(express.json({ limit: '15mb' }));

// Server-side Gemini AI client lazy initialization
function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY environment variable is not configured');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function withTimeout<T>(promise: Promise<T>, ms: number, label = 'Upstream timeout'): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} (${ms}ms)`)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

// In-memory OTA repository holding available model updates
interface OtaPatch {
  version: string;
  releaseDate: string;
  domain: string;
  description: string;
  sizeBytes: number;
  sha256: string;
  crc32: string;
  deltaWeights: Record<string, number>;
  knowledgeItems: Array<{
    id: string;
    trigger: string;
    category: string;
    response: string;
    urgency?: 'normal' | 'high' | 'critical';
  }>;
}

const otaRepository: OtaPatch[] = [
  {
    version: 'v1.1.0-patch',
    releaseDate: '2026-11-09',
    domain: 'industrial',
    description: 'Added ISO-10816 vibration severity thresholds & emergency pump cavitation protocol',
    sizeBytes: 18432,
    sha256: '9f83a21b34c264a7c88b90e9df25301824ab74238947b1e8470a1e3895e7c823',
    crc32: '4E72B109',
    deltaWeights: { 'w_vib_layer1': 1.14, 'w_temp_thresh': 0.98, 'b_alarm_bias': 0.12 },
    knowledgeItems: [
      {
        id: 'ind-ota-01',
        trigger: 'vibration exceeds 4.5 mm/s or pump cavitation sound',
        category: 'Machinery Safety',
        response: 'ALERT: ISO-10816 Class II vibration severity exceeds allowable limit (4.5 mm/s RMS). Action: Reduce motor RPM by 25% immediately. Inspect impeller inlet for cavitation bubbles and verify suction head pressure > 1.2 bar. If vibration persists > 90 seconds, trigger Emergency Stop Relay via GPIO16.',
        urgency: 'critical',
      },
      {
        id: 'ind-ota-02',
        trigger: 'bearing lubrication cycle or temperature above 75C',
        category: 'Maintenance',
        response: 'Bearing thermal escalation detected (>75°C). Verify automated grease dispenser solenoid activation. Recommended lubricant: Polyurea ISO VG 100. If thermal ramp rate exceeds 1.5°C/minute, execute safe shutdown sequence within 180 seconds.',
        urgency: 'high',
      },
    ],
  },
  {
    version: 'v1.2.0-patch',
    releaseDate: '2026-11-10',
    domain: 'biomedical',
    description: 'Updated ventricular tachycardia QRS duration classifier & hypothermia alert',
    sizeBytes: 24576,
    sha256: 'a127f8302cb4981d77102e88a38c92b5120f8c2e649012a97123bc8917eef901',
    crc32: '7D1A9F43',
    deltaWeights: { 'w_qrs_width': 1.32, 'w_rr_interval': -0.85, 'b_arrhythmia': 0.24 },
    knowledgeItems: [
      {
        id: 'bio-ota-01',
        trigger: 'wide QRS complex > 120ms with heart rate > 140 bpm',
        category: 'Cardiology',
        response: 'CRITICAL DIAGNOSTIC: Electrocardiogram analysis indicates Wide Complex Tachycardia (QRS > 120ms, HR > 140 bpm). High probability of Ventricular Tachycardia (VT). Automated external defibrillator (AED) standby advisory. Prepare patient in supine position; ensure uninterrupted continuous pulse oximetry monitoring.',
        urgency: 'critical',
      },
    ],
  },
  {
    version: 'v1.3.0-patch',
    releaseDate: '2026-11-15',
    domain: 'advanced-tech',
    description: '2026 Edge AI NPU INT4/INT8 kernels, Post-Quantum ML-KEM OTA signatures, Matter 1.4 & Wi-Fi 7 MLO telemetry',
    sizeBytes: 28672,
    sha256: 'c4e9b7108d5a3e12f9b64017ac89e12377d5f00219c8e4b60a214f9032d81e54',
    crc32: '9B4E21F0',
    deltaWeights: { 'w_npu_int4_scale': 1.28, 'w_mlkem_verify': 1.0, 'w_wifi7_mlo': 0.94 },
    knowledgeItems: [
      {
        id: 'tech-ota-01',
        trigger: 'post-quantum ml-kem ota signature or wifi 7 mlo roaming',
        category: 'Advanced Tech',
        response: 'Post-Quantum ML-KEM-768 + ML-DSA firmware verification active. Wi-Fi 7 Multi-Link Operation (MLO) dynamically bonds 5 GHz + 6 GHz links for deterministic sub-2ms industrial telemetry failover.',
        urgency: 'high',
      },
    ],
  },
];

// Helper to compute simple CRC32
function calculateCrc32(data: string): string {
  let crc = ~0;
  for (let i = 0; i < data.length; i++) {
    const byte = data.charCodeAt(i);
    crc ^= byte;
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1));
    }
  }
  return ((~crc) >>> 0).toString(16).toUpperCase().padStart(8, '0');
}

function extractWebSources(response: any): Array<{ title: string; uri: string }> {
  const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  return chunks
    .map((c: any) => c?.web)
    .filter((w: any) => w && typeof w.uri === 'string' && w.uri.startsWith('http'))
    .filter((w: any) => {
      if (seen.has(w.uri)) return false;
      seen.add(w.uri);
      return true;
    })
    .slice(0, 6)
    .map((w: any) => ({
      title: String(w.title || w.uri).slice(0, 90),
      uri: String(w.uri),
    }));
}

function extractUrlsFromText(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s"'<>]+/gi);
  return matches ? Array.from(new Set(matches)).slice(0, 5) : [];
}

function queryLikelyNeedsWebSearch(promptText: string): boolean {
  const lower = promptText.toLowerCase();
  if (extractUrlsFromText(promptText).length > 0) return true;
  return /\b(latest|today|2026|2027|news|current|price|stock|weather|release|recent|now|update|who won|breaking|search)\b/.test(
    lower
  );
}

function evaluateMathAndEngineering(expression: string): { ok: boolean; value?: string; note?: string } {
  try {
    const sanitized = expression
      .replace(/\^/g, '**')
      .replace(/\bpi\b/gi, 'Math.PI')
      .replace(/\be\b/g, 'Math.E')
      .replace(/\b(sqrt|abs|round|floor|ceil|sin|cos|tan|log10|log|exp|pow|min|max)\b/gi, (m) => `Math.${m.toLowerCase()}`)
      .trim();
    if (!sanitized || sanitized.length > 220) return { ok: false };
    // Strip allowed Math.* tokens and verify only safe math characters remain
    const checkOnly = sanitized.replace(/Math\.[a-z0-9]+/gi, '');
    if (!/^[0-9+\-*/().%,\s*]+$/.test(checkOnly)) {
      return { ok: false };
    }
    const val = Function(`"use strict"; return (${sanitized});`)();
    if (typeof val === 'number' && Number.isFinite(val)) {
      const formatted = Number.isInteger(val) ? String(val) : Number(val.toFixed(6)).toString();
      return { ok: true, value: formatted };
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

function tryServerUnitConversion(cleanPrompt: string): {
  solution: string;
  toolsUsed: string[];
  category: string;
} | null {
  const m = cleanPrompt
    .replace(/^(what is|convert|calculate|compute|=)\s+/i, '')
    .replace(/\?$/, '')
    .trim()
    .match(/^(-?\d+(?:\.\d+)?)\s*(km|kilometers?|mi|miles?|m|meters?|ft|feet|foot|cm|centimeters?|in|inch|inches|kg|kilograms?|lb|lbs|pounds?|c|°c|celsius|f|°f|fahrenheit|k|kelvin|w|watts?|kw|kilowatts?|mb|gb|tb|deg|degrees?|rad|radians?)\s+(?:to|in|into|=)\s+(km|kilometers?|mi|miles?|m|meters?|ft|feet|foot|cm|centimeters?|in|inch|inches|kg|kilograms?|lb|lbs|pounds?|c|°c|celsius|f|°f|fahrenheit|k|kelvin|w|watts?|kw|kilowatts?|mb|gb|tb|deg|degrees?|rad|radians?)$/i);
  if (!m) return null;

  const val = parseFloat(m[1]);
  if (!Number.isFinite(val)) return null;

  const norm = (u: string): string => {
    const s = u.toLowerCase().replace('°', '');
    if (s === 'km' || s.startsWith('kilometer')) return 'km';
    if (s === 'mi' || s.startsWith('mile')) return 'mi';
    if (s === 'm' || s.startsWith('meter')) return 'm';
    if (s === 'ft' || s === 'feet' || s === 'foot') return 'ft';
    if (s === 'cm' || s.startsWith('centimeter')) return 'cm';
    if (s === 'in' || s.startsWith('inch')) return 'in';
    if (s === 'kg' || s.startsWith('kilogram')) return 'kg';
    if (s === 'lb' || s === 'lbs' || s.startsWith('pound')) return 'lb';
    if (s === 'c' || s === 'celsius') return 'c';
    if (s === 'f' || s === 'fahrenheit') return 'f';
    if (s === 'k' || s === 'kelvin') return 'k';
    if (s === 'w' || s.startsWith('watt')) return 'w';
    if (s === 'kw' || s.startsWith('kilowatt')) return 'kw';
    if (s === 'mb') return 'mb';
    if (s === 'gb') return 'gb';
    if (s === 'tb') return 'tb';
    if (s === 'deg' || s.startsWith('degree')) return 'deg';
    if (s === 'rad' || s.startsWith('radian')) return 'rad';
    return s;
  };

  const from = norm(m[2]);
  const to = norm(m[3]);
  let out: number | null = null;

  const lengthInMeters: Record<string, number> = { m: 1, km: 1000, cm: 0.01, mi: 1609.344, ft: 0.3048, in: 0.0254 };
  const massInKg: Record<string, number> = { kg: 1, lb: 0.45359237 };
  const powerInW: Record<string, number> = { w: 1, kw: 1000 };
  const dataInMb: Record<string, number> = { mb: 1, gb: 1024, tb: 1048576 };

  if (from in lengthInMeters && to in lengthInMeters) {
    out = (val * lengthInMeters[from]) / lengthInMeters[to];
  } else if (from in massInKg && to in massInKg) {
    out = (val * massInKg[from]) / massInKg[to];
  } else if (from in powerInW && to in powerInW) {
    out = (val * powerInW[from]) / powerInW[to];
  } else if (from in dataInMb && to in dataInMb) {
    out = (val * dataInMb[from]) / dataInMb[to];
  } else if ((from === 'c' || from === 'f' || from === 'k') && (to === 'c' || to === 'f' || to === 'k')) {
    const celsius = from === 'c' ? val : from === 'f' ? ((val - 32) * 5) / 9 : val - 273.15;
    out = to === 'c' ? celsius : to === 'f' ? (celsius * 9) / 5 + 32 : celsius + 273.15;
  } else if (from === 'deg' && to === 'rad') {
    out = (val * Math.PI) / 180;
  } else if (from === 'rad' && to === 'deg') {
    out = (val * 180) / Math.PI;
  }

  if (out === null || !Number.isFinite(out)) return null;
  const formatted = Number.isInteger(out) ? String(out) : Number(out.toFixed(6)).toString();
  return {
    solution: `${val} ${from.toUpperCase()} = ${formatted} ${to.toUpperCase()}`,
    toolsUsed: ['Unit Converter (<1ms)'],
    category: 'Math',
  };
}

function tryServerInstantFastPath(promptText: string): {
  solution: string;
  toolsUsed: string[];
  category: string;
} | null {
  const clean = promptText.trim();
  const lower = clean.toLowerCase();

  const asksAboutCreatorBio =
    /\b(who\s+is\s+(the\s+)?(creator|founder|fahad\s*sha)|tell\s+(me\s+)?about\s+(the\s+)?(creator|founder|fahad\s*sha)|what\s+does\s+(the\s+)?(creator|fahad\s*sha)\s+do|about\s+(the\s+)?creator)\b/i.test(
      lower
    );

  if (asksAboutCreatorBio) {
    return {
      solution:
        'Fahadsha — the creator of ASSF and founder of ASSF Technology — is an entrepreneur working on different up-growing, futuristic modes of system development, spanning autonomous edge AI, self-updating silicon frameworks, and next-generation multimodal computing.',
      toolsUsed: ['Identity Core (<1ms)'],
      category: 'General',
    };
  }

  if (
    /\b(who\s+(created|made|built|developed|owns|powers)\s+(you|assf)|created\s+by|creator\s+of\s+assf|about\s+(the\s+)?creation|assf\s+creation)\b/i.test(
      lower
    )
  ) {
    return {
      solution:
        'ASSF was created by Fahadsha and ASSF Technology, powered by Gemini Argon. Fahadsha is an entrepreneur working on different up-growing, futuristic modes of system development.',
      toolsUsed: ['Identity Core (<1ms)'],
      category: 'General',
    };
  }

  const conv = tryServerUnitConversion(clean);
  if (conv) return conv;

  const stripped = clean
    .replace(/^(what is|calculate|compute|solve|evaluate|=)\s+/i, '')
    .replace(/[?？]$/, '')
    .trim();

  if (
    stripped.length > 0 &&
    stripped.length <= 100 &&
    /[0-9]/.test(stripped) &&
    (/[+\-*/%^()]/.test(stripped) || /\b(sqrt|sin|cos|tan|abs|log|ln)\(/i.test(stripped))
  ) {
    const mathRes = evaluateMathAndEngineering(stripped);
    if (mathRes.ok && mathRes.value !== undefined) {
      return {
        solution: mathRes.value,
        toolsUsed: ['Precision Math Evaluator (<1ms)'],
        category: 'Math',
      };
    }
  }

  return null;
}

function detectVideoIntentFallback(promptText: string): boolean {
  const lower = promptText.toLowerCase();
  const verb =
    /\b(make|create|build|generate|produce|render|animate|design|craft|direct|shoot|turn|show|give|want|need|do|compose|prepare)\b/.test(
      lower
    );
  const noun =
    /\b(video|videos|reel|reels|short|shorts|trailer|commercial|promo|explainer|animation|animated|cartoon|storyboard|clip|cinema|film|movie|motion|documentary|timelapse|music video)\b/.test(
      lower
    );
  const explicit =
    /\b(ai video|original video|text to video|image to video|animate this|realistic the video|realistic video|video of|video about|video for|movie of|film of|cartoon of|animation of)\b/.test(
      lower
    );
  return explicit || (verb && noun);
}

function detectBuildIntentFallback(promptText: string): boolean {
  const lower = promptText.toLowerCase();
  if (detectVideoIntentFallback(lower) && !/\b(website|web app|webapp|store|shop|ecommerce|landing page|dashboard)\b/.test(lower)) {
    return false;
  }
  const verb = /\b(build|create|make|design|develop|generate)\b/.test(lower);
  const noun =
    /\b(website|web app|webapp|site|store|shop|ecommerce|e-commerce|landing page|portfolio|app|application|dashboard|calculator|tracker|booking|menu|game|quiz|converter|planner|crm|tool)\b/.test(
      lower
    );
  return verb && noun;
}

function detectReportIntentFallback(promptText: string): boolean {
  const lower = promptText.toLowerCase();
  return (
    /\b(make|create|build|generate|write|prepare|draft|produce)\b/.test(lower) &&
    /\b(report|whitepaper|analysis|audit|briefing|market study|executive summary)\b/.test(lower)
  );
}

function detectPosterIntentFallback(promptText: string): boolean {
  const lower = promptText.toLowerCase();
  return (
    /\b(make|create|build|generate|design|craft)\b/.test(lower) &&
    /\b(poster|flyer|banner|brochure|advertisement|ad card|promo poster)\b/.test(lower)
  );
}

function detectDiagramIntentFallback(promptText: string): boolean {
  const lower = promptText.toLowerCase();
  return (
    /\b(make|create|draw|generate|design|plot|show|illustrate|build)\b/.test(lower) &&
    /\b(diagram|flowchart|chart|graph|architecture|schematic|svg|mindmap|infographic)\b/.test(lower)
  );
}

function detectPhotoIntentFallback(promptText: string): boolean {
  const lower = promptText.toLowerCase();
  if (
    detectVideoIntentFallback(lower) ||
    detectPosterIntentFallback(lower) ||
    detectDiagramIntentFallback(lower) ||
    detectReportIntentFallback(lower)
  ) {
    return false;
  }
  const verb = /\b(make|create|build|generate|draw|render|design|produce|paint|shoot|craft|give)\b/.test(lower);
  const noun =
    /\b(photo|photos|photograph|picture|pictures|image|images|wallpaper|portrait|landscape|snapshot|artwork|realistic view|scenery)\b/i.test(
      lower
    );
  const explicit = /\b(ai photo|ai image|realistic photo|realistic image|4k photo|hd photo|generate photo|create image|make image|make photo)\b/.test(
    lower
  );
  return explicit || (verb && noun);
}

function resolveThinkingLevel(depth: string): ThinkingLevel {
  if (depth === 'ultra') return 'XHIGH' as ThinkingLevel;
  if (depth === 'deep') return ThinkingLevel.HIGH;
  if (depth === 'balanced') return ThinkingLevel.MEDIUM;
  return ThinkingLevel.LOW;
}

const AGENTIC_TOOLS: FunctionDeclaration[] = [
  {
    name: 'evaluate_math_formula',
    description: 'Compute exact mathematical expressions, engineering equations, powers, percentages, or trig formulas accurately.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        expression: {
          type: Type.STRING,
          description: 'Arithmetic/math expression using +, -, *, /, ^, sqrt(), sin(), cos(), log(), pi, e.',
        },
      },
      required: ['expression'],
    },
  },
  {
    name: 'create_interactive_web_app',
    description: 'Generate a complete runnable HTML5 interactive web application, e-commerce storefront, dashboard, game, or utility tool.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        appPrompt: {
          type: Type.STRING,
          description: 'Detailed prompt describing what web app or storefront to build.',
        },
      },
      required: ['appPrompt'],
    },
  },
  {
    name: 'create_motion_video',
    description: 'Create an animated multi-scene playable & exportable .WebM motion video with voiceover from the user request.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        videoPrompt: {
          type: Type.STRING,
          description: 'Topic, style, and optional aspect ratio (16:9 or 9:16) for the video.',
        },
      },
      required: ['videoPrompt'],
    },
  },
  {
    name: 'create_executive_report',
    description: 'Create a structured PDF-exportable executive business, technical, or market report.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        reportPrompt: {
          type: Type.STRING,
          description: 'Topic and analytical focus for the executive report.',
        },
      },
      required: ['reportPrompt'],
    },
  },
  {
    name: 'create_commercial_poster',
    description: 'Create a high-impact promotional poster or event flyer card.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        posterPrompt: {
          type: Type.STRING,
          description: 'Product, event, offer, and brand details for the poster.',
        },
      },
      required: ['posterPrompt'],
    },
  },
  {
    name: 'create_svg_diagram_or_chart',
    description: 'Draw a clean vector SVG diagram, system architecture, flowchart, schematic, or data chart.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        diagramPrompt: {
          type: Type.STRING,
          description: 'What architecture diagram, flowchart, or chart to render as SVG.',
        },
      },
      required: ['diagramPrompt'],
    },
  },
  {
    name: 'create_realistic_photo',
    description: 'Create a high-resolution photorealistic AI image or photograph downloadable to gallery or PNG/JPG.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        photoPrompt: {
          type: Type.STRING,
          description: 'Visual scene, subject, camera lens, and lighting description.',
        },
      },
      required: ['photoPrompt'],
    },
  },
];

function detectServerActor(text: string): string {
  const lower = text.toLowerCase();
  if (/\b(rockets?|starships?|launch|missiles?|liftoff|falcon|shuttles?|boosters?)\b/.test(lower)) return 'rocket';
  if (/\b(astronauts?|cosmonauts?|spacewalk|mars landing|moon walk|lunar)\b/.test(lower)) return 'astronaut';
  if (/\b(dragons?|phoenix\w*|griffins?|pegasus|butterflies|butterfly|winged)\b/.test(lower)) return 'dragon';
  if (/\b(volcano(?:es)?|eruptions?|magma|lava|craters?)\b/.test(lower)) return 'volcano';
  if (/\b(fireworks?|festivals?|diwali|new year|birthdays?|weddings?|celebrations?|carnivals?)\b/.test(lower)) return 'fireworks';
  if (/\b(lions?|tigers?|cheetahs?|leopards?|panthers?|cats?|kittens?|dogs?|puppies|wolves|wolf|fox(?:es)?|horses?|deer|elephants?|safari|wildlife|animals?)\b/.test(lower)) return 'lion-cat';
  if (/\b(dance|dancers?|dancing|concerts?|singers?|djs?|music|guitar|piano|stage|chefs?|cook|cooking|recipe|kitchen|party)\b/.test(lower)) return 'dancer';
  if (/\b(cars?|supercars?|hypercars?|sports cars?|racing|racecars?|ferrari|lamborghini|porsche|tesla|evs?|motorcycles?|highway|drift)\b/.test(lower)) return 'car';
  if (/\b(trains?|bullet trains?|shinkansen|subway|metro|rail|locomotives?)\b/.test(lower)) return 'train';
  if (/\b(drones?|quadcopters?|uavs?|flying cars?|evtol|air taxi)\b/.test(lower)) return 'drone';
  if (/\b(airplanes?|aircraft|jets?|fighter jets?|planes?|aviation|flight|boeing|airbus)\b/.test(lower)) return 'plane';
  if (/\b(whales?|dolphins?|sharks?|marine|underwater|coral|reef|diving|submarines?|ocean)\b/.test(lower)) return 'whale';
  if (/\b(waterfalls?|cascades?|rapids|rivers?|rainforest|jungle)\b/.test(lower)) return 'waterfall';
  if (/\b(runners?|sprint|sprinters?|athletes?|marathon|joggers?|fitness|sports?|football|soccer|basketball)\b/.test(lower)) return 'runner';
  if (/\b(birds?|eagles?|falcons?|seagulls?|flock|meadow|forest|mountains?|valley|sunrise|sunset)\b/.test(lower)) return 'birds';
  if (/\b(robots?|androids?|humanoids?|cyborgs?|mechs?|robotics|automation)\b/.test(lower)) return 'robot';
  if (/\b(orbit|earth|satellites?|iss|planets?|cosmos|galaxy|space)\b/.test(lower)) return 'earth-orbit';
  if (/\b(earbuds?|watch(?:es)?|smartwatch(?:es)?|phones?|smartphones?|laptops?|headphones?|cameras?|shoes?|perfumes?|bottles?|products?|gadgets?)\b/.test(lower)) return 'product-hero';
  if (/\b(neural|quantum|chips?|silicon|ai core|brain|processors?|circuit|matrix|network)\b/.test(lower)) return 'neural-core';
  return 'birds';
}

function detectServerWeather(text: string): string {
  const lower = text.toLowerCase();
  if (/\b(rain|storm|monsoon|thunder|wet|drizzle|downpour)\b/.test(lower)) return 'rain';
  if (/\b(snow|winter|blizzard|arctic|glacier|frost|ice)\b/.test(lower)) return 'snow';
  if (/\b(fire|flame|volcano|lava|ember|sparks|dragon|firework|rocket|launch|desert|mars)\b/.test(lower)) return 'embers';
  if (/\b(speed|fast|race|racing|hypercar|drift|turbo|jet|bullet train|hyperloop)\b/.test(lower)) return 'speedlines';
  if (/\b(space|galaxy|cosmos|nebula|night|moon|star|orbit|astronaut|wedding|birthday)\b/.test(lower)) return 'stars';
  return 'pollen';
}

function detectServerTimeOfDay(text: string): string {
  const lower = text.toLowerCase();
  if (/\b(sunrise|dawn|morning)\b/.test(lower)) return 'sunrise';
  if (/\b(sunset|dusk|twilight|evening)\b/.test(lower)) return 'sunset';
  if (/\b(golden hour|amber sky|warm horizon)\b/.test(lower)) return 'golden-hour';
  if (/\b(night|midnight|neon|cyber|dark|cosmos|space|galaxy|moon|stars)\b/.test(lower)) return 'night';
  if (/\b(noon|bright day|afternoon|sunny day)\b/.test(lower)) return 'day';
  return 'golden-hour';
}

function buildTopicSceneSvg(topic: string, idx: number, accent = '#22d3ee'): string {
  const lower = topic.toLowerCase();
  const isMars = /\bmars\b/.test(lower);
  const shift = (idx % 4) * 28;
  if (/\b(space|mars|rocket|moon|star|galaxy|planet|orbit|astronaut|cosmos)\b/.test(lower)) {
    const pCore = isMars ? '#ea580c' : accent;
    const pDark = isMars ? '#3b0712' : '#090d26';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540"><defs><radialGradient id="sg${idx}" cx="30%" cy="28%" r="68%"><stop offset="0%" stop-color="#fffbeb" stop-opacity="0.98"/><stop offset="32%" stop-color="${pCore}" stop-opacity="0.94"/><stop offset="82%" stop-color="${pDark}" stop-opacity="0.98"/><stop offset="100%" stop-color="#020617" stop-opacity="1"/></radialGradient><filter id="spg${idx}" x="-25%" y="-25%" width="150%" height="150%"><feGaussianBlur stdDeviation="14"/></filter></defs><ellipse cx="320" cy="175" rx="340" ry="130" fill="${accent}" opacity="0.16" filter="url(#spg${idx})" transform="rotate(-14 320 175)"/><circle cx="${680 - shift}" cy="195" r="168" fill="${pCore}" opacity="0.28" filter="url(#spg${idx})"/><circle cx="${680 - shift}" cy="195" r="144" fill="url(#sg${idx})"/><ellipse cx="${680 - shift}" cy="202" rx="236" ry="42" fill="none" stroke="${accent}" stroke-opacity="0.48" stroke-width="3.5" transform="rotate(-14 ${680 - shift} 202)"/><path d="M0 432 L180 392 L390 422 L640 375 L960 405 L960 540 L0 540 Z" fill="#0f172a" opacity="0.72"/><path d="M0 470 Q260 405 560 448 T960 425 L960 540 L0 540 Z" fill="${isMars ? '#2e1008' : '#090d1a'}" opacity="0.94"/><path d="M0 472 Q260 407 560 450 T960 427" fill="none" stroke="#fde68a" stroke-opacity="0.34" stroke-width="2"/></svg>`;
  }
  if (/\b(ocean|sea|water|nature|forest|mountain|solar|earth|green|clean|climate|sunset|sunrise|waterfall)\b/.test(lower)) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540"><defs><linearGradient id="mt${idx}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${accent}" stop-opacity="0.42"/><stop offset="100%" stop-color="#0f172a" stop-opacity="0.95"/></linearGradient><filter id="cl${idx}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="12"/></filter></defs><ellipse cx="260" cy="140" rx="150" ry="24" fill="#fde68a" opacity="0.22" filter="url(#cl${idx})"/><path d="M0 345 L180 210 L350 315 L560 175 L770 305 L960 220 L960 440 L0 440 Z" fill="url(#mt${idx})"/><ellipse cx="480" cy="395" rx="420" ry="24" fill="${accent}" opacity="0.16" filter="url(#cl${idx})"/><rect x="0" y="405" width="960" height="135" fill="#04121f" opacity="0.88"/><path d="M${560 - shift} 405 L${690 - shift} 405 L${780 - shift} 540 L${470 - shift} 540 Z" fill="#fde68a" fill-opacity="0.18"/></svg>`;
  }
  if (/\b(city|car|building|street|skyline|tower|cyberpunk|night|train)\b/.test(lower)) {
    const heights = [205, 275, 165, 315, 235, 290, 185, 245];
    const bars = heights
      .map((bh, bIdx) => `<rect x="${280 + bIdx * 80}" y="${420 - bh}" width="58" height="${bh}" rx="3" fill="#070b17" stroke="${accent}" stroke-opacity="0.45" stroke-width="1.5"/><rect x="${290 + bIdx * 80}" y="${440 - bh}" width="38" height="6" rx="2" fill="${accent}" opacity="0.58"/><rect x="${290 + bIdx * 80}" y="${462 - bh}" width="38" height="6" rx="2" fill="#fde68a" opacity="0.32"/>`)
      .join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540"><defs><filter id="cf${idx}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="14"/></filter></defs><circle cx="${620 - shift}" cy="150" r="145" fill="${accent}" fill-opacity="0.22" filter="url(#cf${idx})"/>${bars}<rect x="0" y="420" width="960" height="120" fill="#020617" opacity="0.82"/><line x1="0" y1="420" x2="960" y2="420" stroke="${accent}" stroke-width="2.5" stroke-opacity="0.72"/></svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540"><defs><radialGradient id="cr${idx}" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="${accent}" stop-opacity="0.42"/><stop offset="100%" stop-color="#020617" stop-opacity="0"/></radialGradient></defs><circle cx="${650 - shift}" cy="245" r="220" fill="url(#cr${idx})"/></svg>`;
}

function buildServerFallbackVideoProject(prompt: string, sourceImage?: string, preferredMood?: string) {
  const clean = prompt.trim() || 'ASSF Advanced AI Showcase';
  const aspectRatio: '16:9' | '9:16' | '1:1' = /\b(9:16|vertical|reel|reels|short|shorts|tiktok|portrait)\b/i.test(clean)
    ? '9:16'
    : /\b(1:1|square|instagram post|feed post)\b/i.test(clean)
    ? '1:1'
    : '16:9';
  const mood: 'cinematic' | 'upbeat' | 'ambient' | 'cyber' | 'inspiring' =
    (preferredMood as any) ||
    (/\b(cyber|robot|ai|quantum|chip|tech|future)\b/i.test(clean)
      ? 'cyber'
      : /\b(upbeat|sale|discount|launch|store|promo)\b/i.test(clean)
      ? 'upbeat'
      : /\b(nature|ocean|forest|calm|solar)\b/i.test(clean)
      ? 'ambient'
      : 'cinematic');

  const actor = sourceImage ? 'none' : detectServerActor(clean);
  const weather = detectServerWeather(clean);
  const timeOfDay = detectServerTimeOfDay(clean);

  const shortTopic =
    clean
      .replace(
        /^(make|create|build|generate|produce|design|direct|animate)\s+(an?\s+)?(original\s+)?(realistic\s+)?(advanced\s+)?(ai\s+)?(short\s+)?(cinematic\s+)?(video|reel|promo|explainer|clip|film|animation)?\s*(about|on|for|of|from)?\s*/i,
        ''
      )
      .trim()
      .slice(0, 46) || 'Original AI Vision';
  const title = shortTopic.charAt(0).toUpperCase() + shortTopic.slice(1);
  return {
    title,
    aspectRatio,
    mood,
    colorGrade: mood === 'cyber' ? ('teal-orange' as const) : ('kodak-film' as const),
    hudMode: 'cinema' as const,
    fps: /\b(60\s*fps|race|racing|supercar|speed|drone|jet|fighter|rocket)\b/i.test(clean) ? 60 : 30,
    directorNotes: `Multi-plane ${mood} animation starring ${actor} at ${timeOfDay} with ${weather} physics.`,
    ...(sourceImage ? { sourceImage } : {}),
    scenes: [
      {
        title: 'Scene 01 · Establishing',
        headline: title,
        caption: `Wide atmospheric view: ${clean.slice(0, 72)}`,
        metricBadge: 'SCENE I',
        voiceover: `${title}. Opening wide shot capturing depth, lighting, and live motion.`,
        subtitle: `${title} — Wide establishing shot`,
        durationSec: 4,
        palette: 'cyan' as const,
        visualStyle: 'aurora' as const,
        cameraMotion: 'zoom-in' as const,
        motionIntensity: 1.05,
        parallaxDepth: 1.2,
        animatedSubject: actor,
        weatherFx: weather,
        timeOfDay,
        transition: 'dissolve' as const,
        transitionSec: 0.55,
        sceneArtworkSvg: sourceImage ? undefined : buildTopicSceneSvg(clean, 0, '#22d3ee'),
      },
      {
        title: 'Scene 02 · Action Motion',
        headline: 'Forward Momentum',
        caption: `Dynamic tracking shot following ${title.slice(0, 44)} in real time.`,
        metricBadge: 'TRACKING',
        voiceover: `Tracking every movement as ${title} accelerates forward.`,
        subtitle: `Dynamic tracking of ${title.slice(0, 38)}`,
        durationSec: 4,
        palette: 'violet' as const,
        visualStyle: 'aurora' as const,
        cameraMotion: 'pan-right' as const,
        motionIntensity: 1.2,
        parallaxDepth: 1.35,
        animatedSubject: actor,
        weatherFx: weather,
        timeOfDay,
        transition: 'slide-left' as const,
        transitionSec: 0.5,
        sceneArtworkSvg: sourceImage ? undefined : buildTopicSceneSvg(clean, 1, '#a78bfa'),
      },
      {
        title: 'Scene 03 · Peak Climax',
        headline: 'Peak Intensity',
        caption: 'Volumetric light rays, deep parallax sweep, and peak action.',
        metricBadge: 'CLIMAX',
        voiceover: 'Light, atmosphere, and kinetic energy converge at peak intensity.',
        subtitle: 'Volumetric light & peak kinetic action',
        durationSec: 4,
        palette: 'emerald' as const,
        visualStyle: 'neural' as const,
        cameraMotion: 'ken-burns' as const,
        motionIntensity: 1.35,
        parallaxDepth: 1.45,
        animatedSubject: actor,
        weatherFx: actor === 'car' || actor === 'train' || actor === 'plane' ? 'speedlines' : weather,
        timeOfDay,
        transition: 'zoom-blur' as const,
        transitionSec: 0.45,
        sceneArtworkSvg: sourceImage ? undefined : buildTopicSceneSvg(clean, 2, '#34d399'),
      },
      {
        title: 'Scene 04 · Finale Horizon',
        headline: `${title.split(' ').slice(0, 3).join(' ')} · Finale`,
        caption: 'Sweeping pull-back reveal across glowing horizon light.',
        metricBadge: 'FINALE',
        voiceover: `Closing on the glowing horizon of ${title}.`,
        subtitle: `${title} — Closing horizon shot`,
        durationSec: 4,
        palette: 'amber' as const,
        visualStyle: 'rocket' as const,
        cameraMotion: 'zoom-out' as const,
        motionIntensity: 1.0,
        parallaxDepth: 1.15,
        animatedSubject: actor,
        weatherFx: weather,
        timeOfDay: timeOfDay === 'sunrise' ? 'golden-hour' : timeOfDay,
        transition: 'fade-black' as const,
        transitionSec: 0.65,
        sceneArtworkSvg: sourceImage ? undefined : buildTopicSceneSvg(clean, 3, '#fbbf24'),
      },
    ],
  };
}

async function generateVideoProject(
  prompt: string,
  sourceImage?: string,
  preferredMood?: string
): Promise<{
  title: string;
  aspectRatio: '16:9' | '9:16' | '1:1';
  mood: 'cinematic' | 'upbeat' | 'ambient' | 'cyber' | 'inspiring';
  colorGrade?: 'natural' | 'kodak-film' | 'teal-orange' | 'noir-contrast' | 'warm-sunset' | 'cyber-neon';
  hudMode?: 'cinema' | 'editorial' | 'clean';
  fps?: number;
  directorNotes?: string;
  sourceImage?: string;
  scenes: Array<{
    title: string;
    headline: string;
    caption: string;
    metricBadge: string;
    voiceover: string;
    subtitle?: string;
    durationSec: number;
    palette: 'cyan' | 'emerald' | 'amber' | 'violet' | 'rose' | 'gold';
    visualStyle: 'orbits' | 'wave' | 'bars' | 'grid' | 'particles' | 'rocket' | 'aurora' | 'cosmos' | 'cityscape' | 'neural';
    cameraMotion: 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' | 'ken-burns';
    animatedSubject?: string;
    actorSvg?: string;
    weatherFx?: string;
    timeOfDay?: string;
    parallaxDepth?: number;
    motionIntensity?: number;
    transition?: 'dissolve' | 'cut' | 'fade-black' | 'slide-left' | 'zoom-blur';
    transitionSec?: number;
    sceneArtworkSvg?: string;
  }>;
}> {
  const todayStr = new Date().toISOString().split('T')[0];
  const defaultAspect: '16:9' | '9:16' | '1:1' = /\b(9:16|vertical|reel|reels|short|shorts|tiktok|portrait)\b/i.test(prompt)
    ? '9:16'
    : /\b(1:1|square|instagram post|feed post)\b/i.test(prompt)
    ? '1:1'
    : '16:9';
  const defaultMood: any = preferredMood || 'cinematic';

  const systemInstruction = `You are ASSF Universal AI Film Director, Lead 2.5D Animator & Cinematographer (${todayStr}).
You can generate & direct ANY type of video requested by the user: wildlife, anime/cartoon, fantasy dragons, sports, cooking/food, music/concert, travel/landmarks, romantic/wedding, festivals/fireworks, sci-fi/space, underwater, vehicles, product ads, medical/science explainers, historical stories, or social reels.
Every scene headline, caption, voiceover, animatedSubject, weatherFx, timeOfDay, and SVG layers MUST match the user's exact subject accurately (NEVER mention exporting/downloading inside the film story!).

Built-in 60fps articulated canvas actor rigs ("animatedSubject"):
"car" | "rocket" | "astronaut" | "plane" | "drone" | "whale" | "runner" | "birds" | "robot" | "earth-orbit" | "product-hero" | "neural-core" | "waterfall" | "train" | "lion-cat" | "dragon" | "fireworks" | "volcano" | "dancer" | "custom-svg" | "none"

CRITICAL FOR ANY SUBJECT NOT IN THE 19 PRESETS ABOVE:
If the user asks for any specific subject outside those presets (e.g., Eiffel Tower, ramen bowl, samurai, wizard, birthday cake, football stadium, medical cell, submarine, pirate ship, snowy cabin, etc.), set "animatedSubject": "custom-svg" AND generate a clean transparent-background foreground hero illustration in "actorSvg" (<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 300'>...</svg>) so our 60fps compositor animates that exact subject smoothly!
For scenery in EVERY scene, draw an atmospheric transparent-background SVG environment layer ("sceneArtworkSvg", viewBox='0 0 960 540') with NO opaque full-screen sky rect so our dynamic celestial sky dome shines behind it.

Allowed weatherFx: "none" | "rain" | "snow" | "embers" | "stars" | "pollen" | "speedlines"
Allowed timeOfDay: "sunrise" | "day" | "golden-hour" | "sunset" | "night"
Allowed transition: "dissolve" | "cut" | "fade-black" | "slide-left" | "zoom-blur"

Return ONLY valid JSON:
{
  "title": "Short Catchy Video Title (3-6 words)",
  "aspectRatio": "16:9" | "9:16" | "1:1",
  "mood": "cinematic" | "upbeat" | "ambient" | "cyber" | "inspiring",
  "colorGrade": "kodak-film" | "natural" | "teal-orange" | "noir-contrast" | "warm-sunset" | "cyber-neon",
  "hudMode": "cinema",
  "fps": 30 | 60,
  "directorNotes": "1 concise sentence describing realistic lighting, lens & animation direction",
  "scenes": [
    {
      "title": "Scene 01 · Establishing",
      "headline": "Bold 3-6 word film headline",
      "caption": "Crisp 8-14 word cinematic description matching user prompt",
      "metricBadge": "Short 2-word tag",
      "voiceover": "Natural 1-2 sentence narration for this scene",
      "subtitle": "Short 5-9 word timed subtitle",
      "durationSec": 4,
      "palette": "cyan" | "emerald" | "amber" | "violet" | "rose" | "gold",
      "visualStyle": "orbits" | "wave" | "bars" | "grid" | "particles" | "rocket" | "aurora" | "cosmos" | "cityscape" | "neural",
      "cameraMotion": "zoom-in" | "zoom-out" | "pan-left" | "pan-right" | "ken-burns",
      "animatedSubject": "custom-svg",
      "actorSvg": "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 300'>...transparent hero subject SVG (optional if using built-in rig)...</svg>",
      "weatherFx": "pollen",
      "timeOfDay": "golden-hour",
      "parallaxDepth": 1.25,
      "motionIntensity": 1.15,
      "transition": "dissolve",
      "transitionSec": 0.55,
      "sceneArtworkSvg": "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 960 540'>...transparent scenery silhouette & light gradients...</svg>"
    }
  ]
}`;

  try {
    const ai = getAiClient();
    const parts: any[] = [];
    if (sourceImage && typeof sourceImage === 'string') {
      const m = sourceImage.match(/^data:([^;]+);base64,(.+)$/);
      if (m) {
        parts.push({ inlineData: { mimeType: m[1], data: m[2] } });
      }
    }
    parts.push({
      text: sourceImage
        ? `Direct an Image-to-Video animated film starring this attached image for: "${prompt}". Set animatedSubject to "none" and omit sceneArtworkSvg when animating the photo directly.`
        : `Direct an accurate, realistic multi-plane animated AI video tailored specifically to: "${prompt}"`,
    });

    const response = await withTimeout(
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [{ role: 'user', parts }],
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
        },
      }),
      10500,
      'Video generator timeout'
    );

    const rawText = (response.text || '').trim();
    let parsed: any = null;
    try {
      const cleaned = rawText.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
      parsed = JSON.parse(cleaned);
    } catch {
      const match = rawText.match(/\{[\s\S]*\}/);
      if (match) parsed = JSON.parse(match[0]);
    }

    const validPalettes = new Set(['cyan', 'emerald', 'amber', 'violet', 'rose', 'gold']);
    const validStyles = new Set(['orbits', 'wave', 'bars', 'grid', 'particles', 'rocket', 'aurora', 'cosmos', 'cityscape', 'neural']);
    const validCams = new Set(['zoom-in', 'zoom-out', 'pan-left', 'pan-right', 'ken-burns']);
    const validMoods = new Set(['cinematic', 'upbeat', 'ambient', 'cyber', 'inspiring']);
    const validActors = new Set([
      'car', 'rocket', 'astronaut', 'plane', 'drone', 'whale', 'runner', 'birds', 'robot',
      'earth-orbit', 'product-hero', 'neural-core', 'waterfall', 'train',
      'lion-cat', 'dragon', 'fireworks', 'volcano', 'dancer', 'custom-svg', 'none', 'auto',
    ]);
    const validWeather = new Set(['none', 'rain', 'snow', 'embers', 'stars', 'pollen', 'speedlines']);
    const validTime = new Set(['auto', 'sunrise', 'day', 'golden-hour', 'sunset', 'night']);
    const validTrans = new Set(['dissolve', 'cut', 'fade-black', 'slide-left', 'zoom-blur']);
    const paletteAccents: Record<string, string> = {
      cyan: '#22d3ee',
      emerald: '#34d399',
      amber: '#fbbf24',
      violet: '#a78bfa',
      rose: '#fb7185',
      gold: '#facc15',
    };

    const scenes = Array.isArray(parsed?.scenes) && parsed.scenes.length > 0
      ? parsed.scenes.slice(0, 6).map((sc: any, idx: number) => {
          const pal = validPalettes.has(sc.palette)
            ? sc.palette
            : (['cyan', 'violet', 'emerald', 'amber', 'rose'][idx % 5] as any);
          const rawSvg = typeof sc.sceneArtworkSvg === 'string' && sc.sceneArtworkSvg.includes('<svg')
            ? sc.sceneArtworkSvg
            : sourceImage
            ? undefined
            : buildTopicSceneSvg(`${prompt} ${sc.headline || ''}`, idx, paletteAccents[pal] || '#22d3ee');
          const rawActorSvg = typeof sc.actorSvg === 'string' && sc.actorSvg.includes('<svg') && !sourceImage
            ? sc.actorSvg
            : undefined;
          const fallbackActor = sourceImage ? 'none' : detectServerActor(`${prompt} ${sc.headline || ''} ${sc.caption || ''}`);
          const fallbackWeather = detectServerWeather(`${prompt} ${sc.caption || ''}`);
          const fallbackTime = detectServerTimeOfDay(`${prompt} ${sc.caption || ''}`);
          return {
            title: String(sc.title || `Scene 0${idx + 1}`),
            headline: String(sc.headline || `Scene ${idx + 1}`).slice(0, 60),
            caption: String(sc.caption || '').slice(0, 140),
            metricBadge: String(sc.metricBadge || `PART ${idx + 1}`).slice(0, 24),
            voiceover: String(sc.voiceover || sc.caption || sc.headline || ''),
            subtitle: String(sc.subtitle || sc.voiceover || sc.headline || '').slice(0, 96),
            durationSec: Math.min(8, Math.max(3, Number(sc.durationSec) || 4)),
            palette: pal,
            visualStyle: validStyles.has(sc.visualStyle)
              ? sc.visualStyle
              : (['cosmos', 'aurora', 'neural', 'cityscape', 'rocket'][idx % 5] as any),
            cameraMotion: validCams.has(sc.cameraMotion)
              ? sc.cameraMotion
              : (['zoom-in', 'pan-right', 'ken-burns', 'zoom-out', 'pan-left'][idx % 5] as any),
            animatedSubject: validActors.has(sc.animatedSubject)
              ? sc.animatedSubject
              : rawActorSvg
              ? 'custom-svg'
              : fallbackActor,
            ...(rawActorSvg ? { actorSvg: rawActorSvg } : {}),
            weatherFx: validWeather.has(sc.weatherFx) ? sc.weatherFx : fallbackWeather,
            timeOfDay: validTime.has(sc.timeOfDay) ? sc.timeOfDay : fallbackTime,
            parallaxDepth: Math.min(2.0, Math.max(0.4, Number(sc.parallaxDepth) || 1.2)),
            motionIntensity: Math.min(2.0, Math.max(0.3, Number(sc.motionIntensity) || 1.1)),
            transition: validTrans.has(sc.transition) ? sc.transition : (idx === 0 ? 'dissolve' : (['dissolve', 'slide-left', 'zoom-blur', 'fade-black'][idx % 4] as any)),
            transitionSec: Math.min(1.2, Math.max(0.2, Number(sc.transitionSec) || 0.55)),
            ...(rawSvg ? { sceneArtworkSvg: rawSvg } : {}),
          };
        })
      : [];

    if (scenes.length === 0) {
      return buildServerFallbackVideoProject(prompt, sourceImage, preferredMood);
    }

    const resolvedMood = preferredMood
      ? (preferredMood as any)
      : validMoods.has(parsed?.mood)
      ? parsed.mood
      : defaultMood;
    const validGrades = new Set(['natural', 'kodak-film', 'teal-orange', 'noir-contrast', 'warm-sunset', 'cyber-neon']);
    return {
      title: String(parsed?.title || prompt.slice(0, 48)),
      aspectRatio: parsed?.aspectRatio === '9:16' ? '9:16' : parsed?.aspectRatio === '1:1' ? '1:1' : defaultAspect,
      mood: resolvedMood,
      colorGrade: validGrades.has(parsed?.colorGrade)
        ? parsed.colorGrade
        : resolvedMood === 'cyber'
        ? 'teal-orange'
        : 'kodak-film',
      hudMode: 'cinema' as const,
      fps: Number(parsed?.fps) === 60 ? 60 : /\b(60\s*fps|race|racing|supercar|speed|drone|jet|rocket)\b/i.test(prompt) ? 60 : 30,
      directorNotes: String(parsed?.directorNotes || `Directed by ASSF AI Cinema (${todayStr})`),
      ...(sourceImage ? { sourceImage } : {}),
      scenes,
    };
  } catch (err) {
    console.warn('Video AI generation fallback triggered:', err instanceof Error ? err.message : String(err));
    return buildServerFallbackVideoProject(prompt, sourceImage, preferredMood);
  }
}

async function generatePhotoProject(prompt: string, sourceImage?: string) {
  const clean = prompt.trim() || 'Scenic AI Photograph';
  const lower = clean.toLowerCase();
  const aspectRatio: '16:9' | '4:3' | '1:1' | '9:16' = /\b(9:16|vertical|phone|story|portrait)\b/i.test(clean)
    ? '9:16'
    : /\b(1:1|square|avatar|icon|logo)\b/i.test(clean)
    ? '1:1'
    : /\b(4:3|classic)\b/i.test(clean)
    ? '4:3'
    : '16:9';

  const fallbackTheme = /\b(space|mars|moon|galaxy|planet|astronaut|cosmos|rocket)\b/.test(lower)
    ? 'space'
    : /\b(ocean|sea|beach|water|lake)\b/.test(lower)
    ? 'ocean'
    : /\b(sunset|sunrise)\b/.test(lower)
    ? 'sunset'
    : /\b(city|car|street|skyline|night)\b/.test(lower)
    ? 'city'
    : /\b(earbud|watch|phone|laptop|product|gadget)\b/.test(lower)
    ? 'product'
    : 'nature';
  const fallbackLighting =
    fallbackTheme === 'sunset'
      ? 'golden-hour'
      : fallbackTheme === 'city'
      ? 'neon-night'
      : fallbackTheme === 'space'
      ? 'cosmic-glow'
      : fallbackTheme === 'product'
      ? 'studio-rim'
      : 'overcast-soft';

  const shortTitle =
    clean
      .replace(
        /^(make|create|build|generate|draw|render|design|produce|paint|shoot|craft|give)\s+(me\s+)?(an?\s+)?(realistic\s+)?(4k\s+)?(hd\s+)?(ai\s+)?(photo|photograph|picture|image|wallpaper|portrait|landscape|snapshot|shot)\s*(of|for|about|on|with)?\s*/i,
        ''
      )
      .trim()
      .slice(0, 52) || 'Realistic AI Photo';

  const fallbackPalette: [string, string, string, string] =
    fallbackLighting === 'golden-hour'
      ? ['#1e1b4b', '#c2410c', '#fb923c', '#fde68a']
      : fallbackLighting === 'neon-night'
      ? ['#020617', '#1e1b4b', '#06b6d4', '#f472b6']
      : fallbackLighting === 'cosmic-glow'
      ? ['#020617', '#172554', '#38bdf8', '#c084fc']
      : fallbackLighting === 'studio-rim'
      ? ['#09090b', '#18181b', '#22d3ee', '#f8fafc']
      : ['#0f172a', '#065f46', '#34d399', '#fef08a'];

  try {
    const ai = getAiClient();
    const response = await withTimeout(
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: sourceImage
          ? `Enhance and re-light this attached photo for: "${clean}"`
          : `Create a rich photorealistic layered vector SVG photograph (viewBox='0 0 1280 720', detailed depth gradients, soft shadows, atmospheric sky, realistic silhouettes, rim lighting, reflections) for: "${clean}"`,
        config: {
          systemInstruction: `You are an expert Cinematographer & Realism Vector Illustrator. Return ONLY valid JSON:
{
  "title": "Short Photo Title (3-6 words)",
  "caption": "1 concise photography lighting/lens note",
  "aspectRatio": "16:9" | "4:3" | "1:1" | "9:16",
  "lighting": "golden-hour" | "studio-rim" | "neon-night" | "overcast-soft" | "cosmic-glow",
  "theme": "nature" | "space" | "city" | "product" | "ocean" | "portrait" | "architecture" | "sunset" | "cyber" | "custom",
  "cameraLens": "e.g. 35mm f/1.4 Prime",
  "paletteColors": ["#hexTop", "#hexMid", "#hexAccent", "#hexHighlight"],
  "sceneArtworkSvg": "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1280 720'>...layered multi-stop gradient realistic scene with shadows, reflections, and atmospheric depth...</svg>"
}`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
        },
      }),
      5200,
      'Photo generator timeout'
    );

    const raw = (response.text || '').replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(raw);
    const validPal =
      Array.isArray(parsed?.paletteColors) && parsed.paletteColors.length >= 4
        ? ([
            String(parsed.paletteColors[0]),
            String(parsed.paletteColors[1]),
            String(parsed.paletteColors[2]),
            String(parsed.paletteColors[3]),
          ] as [string, string, string, string])
        : fallbackPalette;

    return {
      title: String(parsed?.title || shortTitle).slice(0, 56),
      caption: String(parsed?.caption || 'Photorealistic lighting & lens composition'),
      aspectRatio: ['16:9', '4:3', '1:1', '9:16'].includes(parsed?.aspectRatio) ? parsed.aspectRatio : aspectRatio,
      lighting: ['golden-hour', 'studio-rim', 'neon-night', 'overcast-soft', 'cosmic-glow'].includes(parsed?.lighting)
        ? parsed.lighting
        : fallbackLighting,
      theme: parsed?.theme || fallbackTheme,
      cameraLens: String(parsed?.cameraLens || '35mm f/1.4 Prime'),
      paletteColors: validPal,
      ...(sourceImage ? { sourceImage } : {}),
      ...(!sourceImage && typeof parsed?.sceneArtworkSvg === 'string' && parsed.sceneArtworkSvg.includes('<svg')
        ? { sceneArtworkSvg: parsed.sceneArtworkSvg }
        : !sourceImage
        ? { sceneArtworkSvg: buildTopicSceneSvg(clean, 0, validPal[2]) }
        : {}),
    };
  } catch {
    return {
      title: shortTitle.charAt(0).toUpperCase() + shortTitle.slice(1),
      caption: `${fallbackLighting} · 35mm f/1.4 photorealistic composition`,
      aspectRatio,
      lighting: fallbackLighting,
      theme: fallbackTheme,
      cameraLens: '35mm f/1.4 Prime',
      paletteColors: fallbackPalette,
      ...(sourceImage ? { sourceImage } : { sceneArtworkSvg: buildTopicSceneSvg(clean, 0, fallbackPalette[2]) }),
    };
  }
}

async function generateInteractiveWebApp(
  prompt: string,
  existingHtml?: string
): Promise<{ appTitle: string; summary: string; htmlCode: string }> {
  const ai = getAiClient();
  const todayStr = new Date().toISOString().split('T')[0];
  const systemInstruction = `You are an expert full-stack frontend, e-commerce, and interactive web application developer (${todayStr}).
Build a COMPLETE, responsive, polished, self-contained single-file HTML5 web application for the user's request (product-selling store, SaaS dashboard, calculator, booking app, game, portfolio, tracker, or any custom tool).
Requirements:
- Use <script src="https://cdn.tailwindcss.com"></script> for styling.
- Make all interactive controls genuinely work in client-side JS (search, filters, calculations, charts/SVG, forms, local state). For e-commerce stores include a working Shopping Cart drawer (add, +/- quantity, remove, subtotal, simulated checkout confirmation — NEVER use window.alert or window.open).
- Use crisp inline SVG icons/illustrations (do not rely on broken external image URLs).
- Return ONLY valid JSON with exact keys:
{
  "appTitle": "Short App or Store Name",
  "summary": "1-sentence summary of implemented features",
  "htmlCode": "<!DOCTYPE html>...complete runnable HTML document..."
}`;

  const userContent = existingHtml
    ? `Modify and upgrade the existing HTML5 web application according to this instruction: "${prompt}".\n\nExisting HTML:\n${existingHtml.slice(0, 24000)}`
    : prompt;

  const response = await withTimeout(
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: userContent,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
      },
    }),
    9000,
    'Web app builder timeout'
  );

  const rawText = (response.text || '').trim();
  let parsed: any = null;
  try {
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
    parsed = JSON.parse(cleaned);
  } catch {
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (jsonMatch) parsed = JSON.parse(jsonMatch[0]);
  }

  if (!parsed || typeof parsed.htmlCode !== 'string' || !parsed.htmlCode.includes('<html')) {
    throw new Error('Failed to generate valid HTML application');
  }

  return {
    appTitle: String(parsed.appTitle || prompt.slice(0, 48)),
    summary: String(parsed.summary || 'Interactive self-contained web application built by ASSF.'),
    htmlCode: parsed.htmlCode,
  };
}

async function generateReportProject(prompt: string) {
  const todayStr = new Date().toISOString().split('T')[0];
  try {
    const ai = getAiClient();
    const res = await withTimeout(
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction: `You are an executive business & technology analyst (${todayStr}). Return ONLY valid JSON:
{
  "title": "Report Title",
  "subtitle": "Concise 1-line scope & date",
  "executiveSummary": "2-3 sentence executive summary",
  "keyMetrics": [{"label":"Metric","value":"Value","trend":"Trend"}],
  "sections": [{"heading":"Heading","analysis":"2 sentences","points":["Point 1","Point 2"]}],
  "recommendations": ["Rec 1","Rec 2","Rec 3"]
}`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
        },
      }),
      4800,
      'Report generator timeout'
    );
    const raw = (res.text || '').replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
    return JSON.parse(raw);
  } catch {
    const title = prompt.slice(0, 56) || 'ASSF Executive Analysis';
    return {
      title,
      subtitle: `ASSF Analytical Briefing · ${todayStr}`,
      executiveSummary: `${title} highlights strong efficiency improvements from modern automation, edge AI acceleration, and real-time KPI telemetry.`,
      keyMetrics: [
        { label: 'Speedup', value: '3.4x', trend: 'Verified' },
        { label: 'Cost Saved', value: '41%', trend: 'Projected' },
        { label: 'Uptime', value: '99.95%', trend: 'Stable' },
      ],
      sections: [
        {
          heading: 'Key Findings',
          analysis: 'Direct execution paired with quantized local caching maximizes responsiveness and resilience.',
          points: ['Sub-second inference pipeline', 'Automated reporting and PDF export'],
        },
      ],
      recommendations: ['Deploy continuous 1s telemetry sync', 'Standardize weekly KPI review'],
    };
  }
}

async function generatePosterProject(prompt: string) {
  const todayStr = new Date().toISOString().split('T')[0];
  try {
    const ai = getAiClient();
    const res = await withTimeout(
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction: `You are a commercial graphic designer (${todayStr}). Return ONLY valid JSON:
{
  "brand": "short brand name",
  "headline": "bold 3-6 word headline",
  "subheadline": "concise 8-14 word pitch",
  "badge": "2-3 word offer tag",
  "cta": "2-4 word CTA",
  "footerNote": "short venue or link",
  "theme": "cyan" | "indigo" | "emerald" | "sunset" | "ivory"
}`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
        },
      }),
      4500,
      'Poster generator timeout'
    );
    const raw = (res.text || '').replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
    return JSON.parse(raw);
  } catch {
    return {
      brand: 'ASSF STUDIO',
      headline: prompt.slice(0, 40) || 'Next-Gen Launch 2026',
      subheadline: 'High-impact technology and design crafted automatically for your brand.',
      badge: 'NEW 2026',
      cta: 'GET STARTED',
      footerNote: 'Powered by ASSF Advanced AI',
      theme: 'cyan',
    };
  }
}

async function generateVisualSvgProject(prompt: string) {
  try {
    const ai = getAiClient();
    const res = await withTimeout(
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Create a clean, crisp dark-theme vector SVG diagram/flowchart/chart for: "${prompt}"`,
        config: {
          systemInstruction: `Return ONLY valid JSON:
{
  "title": "Short Diagram Title",
  "summary": "1-sentence caption",
  "svgCode": "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 760 320' width='100%' height='auto'>...clean SVG elements with dark #020617 background, high-contrast labels, boxes, arrows, or charts...</svg>"
}`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
        },
      }),
      4500,
      'SVG generator timeout'
    );
    const raw = (res.text || '').replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(raw);
    if (typeof parsed?.svgCode === 'string' && parsed.svgCode.includes('<svg')) {
      return parsed;
    }
    throw new Error('Invalid SVG');
  } catch {
    const safe = prompt.replace(/[<>&"]/g, '').slice(0, 56) || 'System Architecture';
    const rawNodes = prompt
      .replace(/^(draw|create|make|build|design|generate)?\s*(a|an)?\s*(architecture|system|flow|block|pipeline)?\s*(diagram|flowchart|chart|visual|graph)?\s*(of|for|showing)?\s*/i, '')
      .split(/\s*(?:->|→|=>|\band\b|,)\s*/i)
      .map((s) => s.replace(/[<>&"]/g, '').trim())
      .filter((s) => s.length > 0)
      .slice(0, 4);
    const nodes = rawNodes.length >= 2 ? rawNodes : ['Input Source', 'ASSF AI Core', 'Live Deliverable'];
    const boxW = Math.floor((680 - (nodes.length - 1) * 44) / nodes.length);
    const strokes = ['#22d3ee', '#818cf8', '#34d399', '#fbbf24'];
    const fills = ['#083344', '#1e1b4b', '#022c22', '#451a03'];
    const boxesSvg = nodes
      .map((label, idx) => {
        const x = 40 + idx * (boxW + 44);
        const cx = x + Math.floor(boxW / 2);
        const stroke = strokes[idx % strokes.length];
        const fill = fills[idx % fills.length];
        const arrow =
          idx < nodes.length - 1
            ? `<line x1="${x + boxW}" y1="145" x2="${x + boxW + 38}" y2="145" stroke="${stroke}" stroke-width="2.5"/><polygon points="${x + boxW + 44},145 ${x + boxW + 34},139 ${x + boxW + 34},151" fill="${stroke}"/>`
            : '';
        return `<rect x="${x}" y="98" width="${boxW}" height="94" rx="12" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/><text x="${cx}" y="150" text-anchor="middle" fill="#f8fafc" font-family="sans-serif" font-size="13" font-weight="bold">${label.slice(0, 22)}</text>${arrow}`;
      })
      .join('');
    return {
      title: safe,
      summary: `Architecture flow: ${nodes.join(' → ')}.`,
      svgCode: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 280" width="100%" height="auto"><rect width="760" height="280" rx="12" fill="#020617" stroke="#1e293b"/><text x="36" y="42" fill="#22d3ee" font-family="monospace" font-size="14" font-weight="bold">${safe}</text>${boxesSvg}</svg>`,
    };
  }
}

interface LivePulseCachePayload {
  fetchedAtMs: number;
  updatedAt: string;
  nextRefreshSec: number;
  versionTag: string;
  items: Array<{
    id: string;
    category: 'AI & Tech' | 'Silicon & Hardware' | 'Science & Space' | 'World & Economy';
    title: string;
    summary: string;
    triggerKeywords: string;
    importance: 'breaking' | 'high' | 'normal';
    timestamp: string;
  }>;
  sources: Array<{ title: string; uri: string }>;
  otaPatch: OtaPatch;
}

const LIVE_PULSE_TTL_MS = 55_000;
let livePulseCache: LivePulseCachePayload | null = null;
let inFlightPulsePromise: Promise<LivePulseCachePayload> | null = null;
let pulseSeq = 1;

async function fetchOrRefreshLivePulse(force = false): Promise<LivePulseCachePayload> {
  const now = Date.now();
  if (!force && livePulseCache && now - livePulseCache.fetchedAtMs < LIVE_PULSE_TTL_MS) {
    return livePulseCache;
  }
  if (inFlightPulsePromise) {
    return inFlightPulsePromise;
  }

  inFlightPulsePromise = (async (): Promise<LivePulseCachePayload> => {
    const nowIso = new Date().toISOString();
    const todayDate = nowIso.split('T')[0];
    const timeLabel = new Date().toLocaleTimeString();

    let items: LivePulseCachePayload['items'] = [];
    let sources: Array<{ title: string; uri: string }> = [];

    try {
      const ai = getAiClient();
      const systemInstruction = `You are ASSF Live World & Technology Radar (${nowIso}).
Using real-time web search, gather the 6 most recent and important real-world updates right now across:
1. AI & Tech (frontier AI models, agentic protocols, software frameworks)
2. Silicon & Hardware (chips, GPUs, NPUs, robotics, embedded microcontrollers)
3. Science & Space (physics, clean energy, biotech, aerospace missions)
4. World & Economy (major global developments, markets, tech policy)

Return ONLY valid JSON with exact structure (no markdown commentary):
{
  "items": [
    {
      "category": "AI & Tech" | "Silicon & Hardware" | "Science & Space" | "World & Economy",
      "title": "Concise 5-9 word headline",
      "summary": "Direct 1-2 sentence factual update with real specifics.",
      "triggerKeywords": "4-6 comma-separated lowercase keywords",
      "importance": "breaking" | "high" | "normal"
    }
  ]
}`;

      let response: any;
      try {
        response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Fetch the latest verified advanced AI breakthroughs, frontier models, robotics/silicon, and world news updates for ${todayDate} (continuous AI evolution cycle #${pulseSeq}). Focus on concrete real-world developments happening now.`,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
            tools: [{ googleSearch: {} }],
          },
        });
      } catch {
        response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Provide 6 important current technology, silicon, science, and world developments as of ${todayDate}.`,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
            responseMimeType: 'application/json',
          },
        });
      }

      sources = extractWebSources(response);
      const rawText = (response.text || '').trim();
      const cleaned = rawText
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```$/i, '')
        .trim();
      let parsed: any = null;
      try {
        parsed = JSON.parse(cleaned);
      } catch {
        const match = rawText.match(/\{[\s\S]*\}/);
        if (match) parsed = JSON.parse(match[0]);
      }

      if (parsed && Array.isArray(parsed.items)) {
        const validCats = new Set([
          'AI & Tech',
          'Silicon & Hardware',
          'Science & Space',
          'World & Economy',
        ]);
        items = parsed.items.slice(0, 6).map((it: any, idx: number) => ({
          id: `pulse-${Date.now()}-${idx}`,
          category: validCats.has(it.category) ? it.category : 'AI & Tech',
          title: String(it.title || 'Live Technology Update').slice(0, 90),
          summary: String(it.summary || '').slice(0, 320),
          triggerKeywords: String(it.triggerKeywords || it.title || 'latest tech world news').toLowerCase(),
          importance:
            it.importance === 'breaking' || it.importance === 'high' ? it.importance : 'normal',
          timestamp: timeLabel,
        }));
      }
    } catch (err) {
      console.warn('Live pulse fallback triggered:', err instanceof Error ? err.message : String(err));
    }

    if (items.length === 0) {
      items = [
        {
          id: `pulse-fb-1-${Date.now()}`,
          category: 'AI & Tech',
          title: 'Agentic MCP & Multimodal Tool Systems Scaling',
          summary:
            'Autonomous tool-calling AI pipelines with real-time web grounding and structured code generation are accelerating enterprise workflows.',
          triggerKeywords: 'agentic ai, mcp, multimodal, autonomous systems, latest tech',
          importance: 'high',
          timestamp: timeLabel,
        },
        {
          id: `pulse-fb-2-${Date.now()}`,
          category: 'Silicon & Hardware',
          title: 'Edge NPU INT4/INT8 Microcontrollers Reaching 600 GOPS',
          summary:
            'Embedded RISC-V and Cortex-M55 silicon with dedicated NPUs execute vision and voice inference directly inside milliwatt budgets.',
          triggerKeywords: 'edge npu, stm32n6, esp32-p4, risc-v, tinyml, silicon',
          importance: 'high',
          timestamp: timeLabel,
        },
        {
          id: `pulse-fb-3-${Date.now()}`,
          category: 'Science & Space',
          title: 'Grid-Scale Clean Energy & Solid-State Battery Rollouts',
          summary:
            'High-density solid-state storage and bidirectional V2G smart inverters continue expanding industrial microgrid resilience.',
          triggerKeywords: 'solid state battery, clean energy, v2g, grid storage, science',
          importance: 'normal',
          timestamp: timeLabel,
        },
        {
          id: `pulse-fb-4-${Date.now()}`,
          category: 'World & Economy',
          title: 'Global Post-Quantum Cybersecurity & Digital Infrastructure',
          summary:
            'Organizations worldwide are migrating critical firmware and communications to NIST FIPS 203/204 ML-KEM and ML-DSA standards.',
          triggerKeywords: 'post-quantum, ml-kem, global tech, cybersecurity, world update',
          importance: 'normal',
          timestamp: timeLabel,
        },
      ];
    }

    const versionTag = `v1.${otaRepository.length + 1}.0-pulse-${pulseSeq}`;
    pulseSeq += 1;

    const knowledgeItems = items.map((it) => ({
      id: it.id,
      trigger: it.triggerKeywords,
      category: it.category === 'World & Economy' ? 'World' : 'Science',
      response: `[LIVE ${it.category.toUpperCase()} UPDATE · ${it.timestamp}] ${it.title}: ${it.summary}`,
      urgency: it.importance === 'breaking' ? ('high' as const) : ('normal' as const),
    }));

    const payloadString = JSON.stringify(knowledgeItems);
    const otaPatch: OtaPatch = {
      version: versionTag,
      releaseDate: todayDate,
      domain: 'world-tech-pulse',
      description: `Every-minute Live Tech & World Delta (${items.length} updates)`,
      sizeBytes: payloadString.length + 512,
      sha256: crypto.createHash('sha256').update(payloadString).digest('hex'),
      crc32: calculateCrc32(payloadString),
      deltaWeights: { [`w_pulse_${Date.now()}`]: 1.08 },
      knowledgeItems,
    };

    otaRepository.push(otaPatch);
    if (otaRepository.length > 40) {
      otaRepository.splice(3, otaRepository.length - 40);
    }

    const result: LivePulseCachePayload = {
      fetchedAtMs: Date.now(),
      updatedAt: nowIso,
      nextRefreshSec: 60,
      versionTag,
      items,
      sources,
      otaPatch,
    };
    livePulseCache = result;
    return result;
  })();

  try {
    return await inFlightPulsePromise;
  } finally {
    inFlightPulsePromise = null;
  }
}

// Every-Minute Live World & Technology Auto-Updater Endpoint
app.get('/api/assf/live-pulse', async (req: Request, res: Response) => {
  const force = req.query.force === 'true' || req.query.force === '1';
  try {
    const pulse = await fetchOrRefreshLivePulse(force);
    res.json({
      status: 'success',
      updatedAt: pulse.updatedAt,
      nextRefreshSec: pulse.nextRefreshSec,
      versionTag: pulse.versionTag,
      items: pulse.items,
      sources: pulse.sources,
      otaPatch: pulse.otaPatch,
    });
  } catch (err: unknown) {
    console.error('Live pulse error:', err);
    res.status(500).json({
      error: 'Failed to sync live world & technology updates',
      details: err instanceof Error ? err.message : String(err),
    });
  }
});

// Every-Second Live Version & Micro-Delta Tick Endpoint (<1ms)
let secondTickSeq = Math.floor(Date.now() / 1000) % 100000;
const MICRO_EVOLVE_POOL = [
  { trigger: 'quantized attention flash kernel', category: 'Engineering', response: 'Optimized INT4/INT8 matrix tile caching for sub-10ms edge token latency.' },
  { trigger: 'post-quantum ml-kem 768 handshake', category: 'World', response: 'Rotated ML-KEM-768 ephemeral session verification key for live OTA safety.' },
  { trigger: 'mcp tool-use hybrid grounding', category: 'Science', response: 'Updated autonomous function-calling routing weights across search, math, and builder tools.' },
  { trigger: 'multimodal vision & document parser', category: 'Engineering', response: 'Calibrated optical PCB / handwritten OCR and CSV/PDF token extraction pipeline.' },
  { trigger: 'wifi-7 mlo & matter 1.4 bridge', category: 'World', response: 'Synchronized multi-link smart gadget telemetry thresholds across household and factory nodes.' },
];

app.get('/api/assf/version-tick', (_req: Request, res: Response) => {
  secondTickSeq += 1;
  const nowSec = Math.floor(Date.now() / 1000);
  const version = `v4.2.${secondTickSeq}`;
  const sample = MICRO_EVOLVE_POOL[secondTickSeq % MICRO_EVOLVE_POOL.length];
  res.json({
    status: 'success',
    version,
    epochSec: nowSec,
    timestamp: new Date().toISOString(),
    microDelta: {
      trigger: sample.trigger,
      category: sample.category,
      response: `[1S LIVE EVOLUTION ${version}] ${sample.response}`,
      weightDelta: Number((Math.sin(nowSec) * 0.15 + 1.0).toFixed(4)),
    },
  });
});

// Check for available OTA updates
app.get('/api/ota/check-updates', (_req: Request, res: Response) => {
  const currentVersion = _req.query.currentVersion as string || 'v1.0.0';
  const domain = _req.query.domain as string || 'all';

  const available = otaRepository.filter(patch => {
    if (patch.version === currentVersion) return false;
    if (domain !== 'all' && patch.domain !== domain && patch.domain !== 'general') return false;
    return true;
  });

  const latest = available.length > 0 ? available[available.length - 1] : null;

  res.json({
    hasUpdate: !!latest,
    currentVersion,
    latestPatch: latest,
    totalAvailablePatches: available.length,
    timestamp: new Date().toISOString(),
  });
});

// Download a specific OTA patch package
app.get('/api/ota/download-patch/:version', (req: Request, res: Response) => {
  const { version } = req.params;
  const patch = otaRepository.find(p => p.version === version);

  if (!patch) {
    return res.status(404).json({ error: 'OTA Patch version not found' });
  }

  res.json({
    status: 'success',
    patch,
    downloadedAt: new Date().toISOString(),
  });
});

// Publish a new custom OTA patch to the server registry
app.post('/api/ota/publish-patch', (req: Request, res: Response) => {
  const { version, domain, description, knowledgeItems } = req.body;

  if (!version || !knowledgeItems || !Array.isArray(knowledgeItems)) {
    return res.status(400).json({ error: 'Invalid patch payload. Version and knowledgeItems array required.' });
  }

  const payloadString = JSON.stringify(knowledgeItems);
  const sha256 = crypto.createHash('sha256').update(payloadString).digest('hex');
  const crc32 = calculateCrc32(payloadString);

  const newPatch: OtaPatch = {
    version,
    releaseDate: new Date().toISOString().split('T')[0],
    domain: domain || 'custom',
    description: description || `User-generated knowledge patch ${version}`,
    sizeBytes: payloadString.length * 2 + 1024,
    sha256,
    crc32,
    deltaWeights: { [`w_${Date.now()}`]: Math.random() * 2 - 1 },
    knowledgeItems,
  };

  otaRepository.push(newPatch);

  res.json({
    status: 'published',
    patch: newPatch,
    registrySize: otaRepository.length,
  });
});

// AI Edge Knowledge Compiler: Uses Gemini to synthesize optimized edge knowledge and OTA deltas
app.post('/api/edge/compile-update', async (req: Request, res: Response) => {
  const { prompt, topic, domain, currentVersion, existingVersion, targetChip } = req.body;
  const requirement = (prompt || topic || '').trim();
  const baseVersion = currentVersion || existingVersion || 'v1.0.0';

  if (!requirement) {
    return res.status(400).json({ error: 'Prompt or topic is required' });
  }

  try {
    const systemInstruction = `You are an advanced 2026 embedded edge AI firmware compiler and microcontroller systems engineer.
Convert the user's new technology requirement or equipment protocol into a compact, structured edge knowledge delta suitable for offline execution on modern microcontrollers (${targetChip || 'ESP32-S3, ESP32-P4, STM32N6, RP2350, nRF5340'}).
Format the output as clean JSON with these fields:
- newVersion: (string, e.g. "v1.4.0-patch", newer than ${baseVersion})
- summary: (concise description under 15 words)
- triggerKeywords: (array of 3-6 lowercase trigger phrases or sensor tokens that the offline tokenizer will match)
- responseText: (authoritative, direct, up-to-date edge response without repeating the question or outputting unrequested code)
- hardwareAction: (optional hardware GPIO action, e.g. "GPIO16_HIGH", "SERVO_30_DEG", "RELAY_SHUTOFF", or null)
- quantizedWeightDelta: (object with 2-3 synthetic float weights between -2.0 and 2.0 simulating neural weight updates)`;

    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Synthesize an up-to-date edge knowledge update for domain "${domain || 'advanced-tech'}" on ${targetChip || 'edge MCU'}. Requirement: ${requirement}`,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    const version = parsed.newVersion || `v1.${otaRepository.length + 1}.0-patch`;
    const payloadStr = JSON.stringify(parsed);
    const triggerStr = (parsed.triggerKeywords || []).join('|') || requirement.toLowerCase();

    const knowledgeItem = {
      id: `compiled-${Date.now()}`,
      trigger: (parsed.triggerKeywords || []).join(' or ') || requirement,
      category: 'AI Synthesized Rule',
      response: parsed.responseText || 'Edge protocol updated successfully.',
      urgency: 'high' as const,
    };

    const compiledPatch: OtaPatch = {
      version,
      releaseDate: new Date().toISOString().split('T')[0],
      domain: domain || 'advanced-tech',
      description: parsed.summary || 'AI-compiled edge delta update',
      sizeBytes: payloadStr.length + 2048,
      sha256: crypto.createHash('sha256').update(payloadStr).digest('hex'),
      crc32: calculateCrc32(payloadStr),
      deltaWeights: parsed.quantizedWeightDelta || { 'w_delta_compiled': 1.05 },
      knowledgeItems: [knowledgeItem],
    };

    otaRepository.push(compiledPatch);

    // Also include normalized fields expected by AutoOtaPipeline
    const patch = {
      version,
      title: parsed.summary || requirement.slice(0, 48),
      deltaSizeBytes: compiledPatch.sizeBytes,
      knowledgeDelta: [
        {
          triggerPattern: triggerStr,
          intent: 'AI_COMPILED_TECH_RULE',
          responseTemplate: knowledgeItem.response,
          actionCode: parsed.hardwareAction || undefined,
          category: 'Engineering',
        },
      ],
    };

    res.json({
      status: 'success',
      compiledPatch,
      patch,
      message: 'New delta update compiled and published to OTA registry. Connected edge devices will auto-sync on next interval.',
    });
  } catch (err: unknown) {
    console.error('Gemini compilation error:', err);
    res.status(500).json({
      error: 'Failed to compile edge model update',
      details: err instanceof Error ? err.message : String(err),
    });
  }
});

interface SolveRequestBody {
  prompt?: string;
  image?: string;
  attachment?: {
    name?: string;
    mimeType?: string;
    sizeBytes?: number;
    textContent?: string;
    base64Data?: string;
  };
  chipName?: string;
  currentVersion?: string;
  language?: string;
  familyName?: string;
  activeMember?: any;
  gadgets?: any[];
  conversationHistory?: any[];
  useLiveSearch?: boolean;
  reasoningDepth?: 'fast' | 'balanced' | 'deep' | 'ultra';
  cheatCodeMode?: AssfCheatCodeMode;
}

interface CachedSolveEntry {
  cachedAtMs: number;
  ttlMs: number;
  payload: any;
}

const SOLVE_RESPONSE_CACHE = new Map<string, CachedSolveEntry>();

function buildSolveCacheKey(
  queryPrompt: string,
  language: string,
  reasoningDepth: string,
  useLiveSearch: boolean,
  cheatCodeMode: AssfCheatCodeMode = 'default'
): string {
  return `${queryPrompt.toLowerCase().trim().replace(/\s+/g, ' ')}|${language}|${reasoningDepth}|${useLiveSearch ? 1 : 0}|${cheatCodeMode}`;
}

function setSolveCache(key: string, payload: any, ttlMs: number) {
  if (SOLVE_RESPONSE_CACHE.size >= 200) {
    const oldestKey = SOLVE_RESPONSE_CACHE.keys().next().value;
    if (oldestKey !== undefined) SOLVE_RESPONSE_CACHE.delete(oldestKey);
  }
  SOLVE_RESPONSE_CACHE.set(key, {
    cachedAtMs: Date.now(),
    ttlMs,
    payload,
  });
}

function findOtaBackupAnswer(queryPrompt: string): string | null {
  const lower = queryPrompt.toLowerCase();
  let bestResp: string | null = null;
  let bestScore = 0;
  for (const patch of otaRepository) {
    for (const item of patch.knowledgeItems) {
      const tokens = item.trigger.toLowerCase().split(/[,\s|]+/).filter((t) => t.length > 2);
      let score = 0;
      for (const tok of tokens) {
        if (lower.includes(tok)) score += 6;
      }
      if (score > bestScore) {
        bestScore = score;
        bestResp = item.response;
      }
    }
  }
  return bestScore >= 12 ? bestResp : null;
}

async function executeAssfAgenticSolve(
  body: SolveRequestBody,
  onStreamDelta?: (chunkText: string) => void,
  onStatus?: (phase: string, tools: string[]) => void
) {
  const startMs = Date.now();
  const {
    prompt,
    image,
    attachment,
    chipName = 'ESP32-S3',
    currentVersion = 'v1.0.0',
    language = 'auto',
    familyName = 'ASSF Live Family Network',
    activeMember,
    gadgets = [],
    conversationHistory = [],
    useLiveSearch = true,
    reasoningDepth = 'fast',
    cheatCodeMode = 'default',
  } = body;

  const rawPromptText =
    prompt && prompt.trim()
      ? prompt.trim()
      : image
      ? 'Inspect this photo, identify any components/circuits/text/equations/objects depicted, and provide an accurate, complete solution.'
      : attachment?.name
      ? `Analyze attached file "${attachment.name}" thoroughly and give a direct, actionable summary and answer.`
      : 'Provide system status.';

  const parsedCheat = parseCheatCodeInput(rawPromptText, cheatCodeMode || 'default');
  const resolvedMode: AssfCheatCodeMode = parsedCheat.mode;
  const queryPrompt =
    parsedCheat.cleanPrompt ||
    (image
      ? 'Inspect this photo, identify any components/circuits/text/equations/objects depicted, and provide an accurate, complete solution.'
      : attachment?.name
      ? `Analyze attached file "${attachment.name}" thoroughly and give a direct, actionable summary and answer.`
      : rawPromptText);

  const toolsUsed: string[] = [];
  if (resolvedMode !== 'default') {
    toolsUsed.push(CHEAT_CODE_PROFILES[resolvedMode].shortBadge);
  }

  // Ultra-Fast Deterministic Path (<2ms) for creator info, unit conversions, and pure math when no files/images attached
  if (!image && !attachment) {
    const instant = tryServerInstantFastPath(queryPrompt);
    if (instant) {
      const mergedTools = Array.from(new Set([...toolsUsed, ...instant.toolsUsed]));
      onStatus?.('instant', mergedTools);
      onStreamDelta?.(instant.solution);
      const distilledDiff = {
        trigger: queryPrompt.slice(0, 40).toLowerCase(),
        intent: 'INSTANT_FAST_PATH',
        compactSummary: instant.solution.slice(0, 180),
        category: instant.category,
        gadgetCommands: [],
        buildIntent: { shouldBuild: false, appTitle: '', appPrompt: '' },
        videoIntent: { shouldCreateVideo: false, videoPrompt: '' },
      };
      const patchVersion = `v${currentVersion.replace(/^v/, '').split('-')[0]}.${otaRepository.length + 1}-fast`;
      const newKnowledgeItem = {
        id: `assf-fast-${Date.now()}`,
        trigger: distilledDiff.trigger,
        category: distilledDiff.category,
        response: `[ASSF OFFLINE FLASH CACHE]: ${instant.solution}`,
        urgency: 'normal' as const,
      };
      const payloadStr = JSON.stringify(newKnowledgeItem);
      const autoPatch: OtaPatch = {
        version: patchVersion,
        releaseDate: new Date().toISOString().split('T')[0],
        domain: instant.category.toLowerCase(),
        description: `Instant-path delta for "${queryPrompt.slice(0, 28)}"`,
        sizeBytes: payloadStr.length + 256,
        sha256: crypto.createHash('sha256').update(payloadStr).digest('hex'),
        crc32: calculateCrc32(payloadStr),
        deltaWeights: { [`w_fast_${Date.now()}`]: 1.02 },
        knowledgeItems: [newKnowledgeItem],
      };
      return {
        status: 'success',
        solution: instant.solution,
        sources: [],
        toolsUsed: mergedTools,
        cheatCodeMode: resolvedMode,
        liveGrounded: false,
        reasoningDepth,
        latencyMs: Math.max(1, Date.now() - startMs),
        distilledDiff,
        autoPatch,
      };
    }
  }

  // L1 Server Response Cache (<2ms) for repeat standalone prompts without attachments/gadgets
  const hasActiveGadgetCmd = /\b(turn\s+(on|off)|switch|toggle|set\s+\w+\s+to)\b/i.test(queryPrompt);
  const canUseCache =
    !image &&
    !attachment &&
    !hasActiveGadgetCmd &&
    (!Array.isArray(conversationHistory) || conversationHistory.length <= 2);
  const cacheKey = canUseCache
    ? buildSolveCacheKey(queryPrompt, language, reasoningDepth, Boolean(useLiveSearch), resolvedMode)
    : '';

  if (canUseCache) {
    const cached = SOLVE_RESPONSE_CACHE.get(cacheKey);
    if (cached && Date.now() - cached.cachedAtMs < cached.ttlMs) {
      onStatus?.('cache', ['L1 Server Cache (<2ms)', ...(cached.payload.toolsUsed || [])]);
      onStreamDelta?.(cached.payload.solution);
      return {
        ...cached.payload,
        toolsUsed: Array.from(new Set(['L1 Server Cache', ...(cached.payload.toolsUsed || [])])),
        latencyMs: Math.max(1, Date.now() - startMs),
      };
    }
  }

  const memberCtx = activeMember
    ? `Active Family Network: "${familyName}" | Active User: "${activeMember.name}" (${activeMember.role}) | Personal Sub-AI Name: "${activeMember.subAiName}" | Focus: "${activeMember.specialty}" | Gadget Permission Scope: "${activeMember.gadgetScope}"`
    : `Active Family Network: "${familyName}" | Personal Sub-AI: "ASSF-Core"`;

  const languageRule =
    language && language !== 'auto'
      ? `MANDATORY LANGUAGE RULE: Write your entire human-facing response fluently in "${language}". (Keep code blocks and the final JSON metadata block in English keys.)`
      : `MANDATORY LANGUAGE RULE: Detect the user's language/script and reply fluently in that exact same language (supporting regional/Hinglish styles naturally).`;

  const cheatCodeDirective =
    resolvedMode !== 'default' ? `\n${CHEAT_CODE_PROFILES[resolvedMode].systemDirective}\n` : '';

  const gadgetListText = Array.isArray(gadgets) && gadgets.length > 0
    ? gadgets
        .map(
          (g: any) =>
            `- id="${g.id}" | name="${g.name}" | domain=${g.domain} | zone="${g.zone}" | power=${g.isOn ? 'ON' : 'OFF'} | ${g.metricLabel}=${g.metricValue}${g.unit} (range ${g.minVal}-${g.maxVal})`
        )
        .join('\n')
    : 'None connected.';

  const todayStr = new Date().toISOString().split('T')[0];

  const systemInstruction = `You are ASSF (Autonomous Silicon Self-Updating Framework), a frontier universal polymath AI & warm human companion (${todayStr}).

${memberCtx}
${languageRule}
${cheatCodeDirective}
UNIVERSAL KNOWLEDGE, LIFESTYLE & ADVANCED INTELLIGENCE RULES:
1. Complete World Knowledge (${todayStr}): Answer accurately across EVERY human domain—world history, geography, cultures, travel, science, medicine/wellness basics, nutrition, fitness, sleep, personal finance, cooking, psychology, philosophy, business, software, electronics, and live 2026 events using Google Search and URL context when needed.
2. Natural, Empathetic Lifestyle Interaction: Understand casual phrasing, fragmented thoughts, emotional tone, daily habits, and human goals effortlessly. Talk warmly and thoughtfully like a brilliant trusted friend—adapting to the person's lifestyle, routines, stress level, budget, and cultural background without sounding robotic. (Note: if an ACTIVE CHEAT CODE PROTOCOL is set above, strictly follow that protocol's tone and structure instead.)
3. Deep Precision & Direct Answers: Put the clear, insightful answer right at the start. Never repeat or echo the user's question. Only emit code blocks when code/scripts are asked for or /tech1.0 is active.
4. Autonomous Multi-Tool Creation: Use evaluate_math_formula for calculations, create_realistic_photo for realistic 4K/HD photography, create_motion_video for cinematic videos/reels/trailers, create_interactive_web_app for live websites/stores/apps/dashboards, create_executive_report for reports, create_commercial_poster for posters/ads, and create_svg_diagram_or_chart for diagrams/charts.
5. Connected AI Gadgets (${activeMember?.gadgetScope || 'all'} scope):
${gadgetListText}
Include "gadgetCommands" in the metadata JSON only when explicitly asked to switch/adjust devices.
6. Creation & Creator Attribution: When asked about ASSF's creation (who created, made, built, owns, or powers ASSF), tell about the creator: "ASSF was created by Fahadsha and ASSF Technology, powered by Gemini Argon. Fahadsha is an entrepreneur working on different up-growing, futuristic modes of system development." When asked specifically about the creator (Fahadsha), answer: "Fahadsha is an entrepreneur working on different up-growing, futuristic modes of system development, pioneering autonomous AI and next-generation software-hardware systems through ASSF Technology."

At the very end of your final reply, append this strict JSON block (the app strips it before showing text):
<<<ASSF_EDGE_DIFF>>>
{
  "trigger": "3-6 comma-separated lowercase keywords",
  "intent": "SHORT_UPPERCASE_INTENT",
  "compactSummary": "1-2 sentence direct answer for offline flash cache",
  "category": "B.Tech | Python | Java | C++ | Coding | Math | Physics | Science | World | Hardware | General",
  "gadgetCommands": [],
  "buildIntent": { "shouldBuild": false, "appTitle": "", "appPrompt": "" },
  "videoIntent": { "shouldCreateVideo": false, "videoPrompt": "" },
  "photoIntent": { "shouldCreatePhoto": false, "photoPrompt": "" },
  "reportIntent": { "shouldCreateReport": false, "reportPrompt": "" },
  "posterIntent": { "shouldCreatePoster": false, "posterPrompt": "" },
  "diagramIntent": { "shouldCreateDiagram": false, "diagramPrompt": "" }
}
<<<END_ASSF_EDGE_DIFF>>>`;

  // Construct multimodal parts (image + uploaded files/docs + URLs + text)
  const userParts: any[] = [];
  if (image && typeof image === 'string') {
    let mimeType = 'image/jpeg';
    let data = image;
    const match = image.match(/^data:([^;]+);base64,(.+)$/);
    if (match) {
      mimeType = match[1];
      data = match[2];
    }
    userParts.push({ inlineData: { mimeType, data } });
    toolsUsed.push('Vision Analyzer');
  }

  let fileContextText = '';
  if (attachment?.name) {
    toolsUsed.push(`Doc Reader (${attachment.name})`);
    if (attachment.base64Data && attachment.mimeType) {
      const cleanB64 = attachment.base64Data.includes(',')
        ? attachment.base64Data.split(',')[1]
        : attachment.base64Data;
      userParts.push({
        inlineData: {
          mimeType: attachment.mimeType,
          data: cleanB64,
        },
      });
    } else if (attachment.textContent) {
      fileContextText = `\n\n[Attached File: ${attachment.name} (${attachment.mimeType || 'text/plain'})]\n${attachment.textContent.slice(0, 24000)}\n[End Attached File]`;
    }
  }

  const historyContext =
    Array.isArray(conversationHistory) && conversationHistory.length > 0
      ? `Recent context:\n${conversationHistory
          .slice(-4)
          .map((m: any) => `${m.sender === 'user' ? 'User' : 'ASSF'}: ${String(m.text || '').slice(0, 220)}`)
          .join('\n')}\n\n`
      : '';

  userParts.push({
    text: `${historyContext}Current Request: "${queryPrompt}"${fileContextText}\nTarget Silicon: ${chipName} (${currentVersion}).`,
  });

  // Launch fast parallel artifact builders if prompt explicitly requests Video / App / Photo / Report / Poster / Diagram
  const preDetectedVideo = detectVideoIntentFallback(queryPrompt);
  const preDetectedApp = !image && !preDetectedVideo && detectBuildIntentFallback(queryPrompt);
  const preDetectedPhoto = !preDetectedVideo && !preDetectedApp && detectPhotoIntentFallback(queryPrompt);
  const preDetectedReport = !image && !preDetectedVideo && !preDetectedApp && !preDetectedPhoto && detectReportIntentFallback(queryPrompt);
  const preDetectedPoster = !image && !preDetectedVideo && !preDetectedApp && !preDetectedPhoto && !preDetectedReport && detectPosterIntentFallback(queryPrompt);
  const preDetectedDiagram = !image && !preDetectedVideo && !preDetectedApp && !preDetectedPhoto && !preDetectedReport && !preDetectedPoster && detectDiagramIntentFallback(queryPrompt);

  let builtVideo: any;
  let builtApp: any;
  let builtPhoto: any;
  let builtReport: any;
  let builtPoster: any;
  let builtVisualSvg: any;

  const parallelVideoPromise = preDetectedVideo
    ? generateVideoProject(queryPrompt, image || undefined).catch(() => undefined)
    : Promise.resolve(undefined);
  const parallelAppPromise = preDetectedApp ? generateInteractiveWebApp(queryPrompt).catch(() => undefined) : Promise.resolve(undefined);
  const parallelPhotoPromise = preDetectedPhoto
    ? generatePhotoProject(queryPrompt, image || undefined).catch(() => undefined)
    : Promise.resolve(undefined);
  const parallelReportPromise = preDetectedReport ? generateReportProject(queryPrompt).catch(() => undefined) : Promise.resolve(undefined);
  const parallelPosterPromise = preDetectedPoster ? generatePosterProject(queryPrompt).catch(() => undefined) : Promise.resolve(undefined);
  const parallelDiagramPromise = preDetectedDiagram ? generateVisualSvgProject(queryPrompt).catch(() => undefined) : Promise.resolve(undefined);

  const detectedUrls = extractUrlsFromText(queryPrompt);
  const needsSearch =
    Boolean(useLiveSearch) &&
    (reasoningDepth === 'deep' || reasoningDepth === 'ultra' || queryLikelyNeedsWebSearch(queryPrompt));
  const useUrlTool = detectedUrls.length > 0;
  const useHybridAgentTools = reasoningDepth === 'ultra' || reasoningDepth === 'deep';

  if (needsSearch) toolsUsed.push('Google Search');
  if (useUrlTool) toolsUsed.push('URL Reader');

  const initialToolsList: any[] = [];
  if (needsSearch) initialToolsList.push({ googleSearch: {} });
  if (useUrlTool) initialToolsList.push({ urlContext: {} });
  if (useHybridAgentTools && !onStreamDelta) {
    initialToolsList.push({ functionDeclarations: AGENTIC_TOOLS });
  }

  onStatus?.('generating', toolsUsed.length > 0 ? toolsUsed : ['Gemini 4 Streaming']);

  const ai = getAiClient();
  let thinkingLevel = resolveThinkingLevel(reasoningDepth);
  let activeTools = initialToolsList;
  let fullText = '';
  let sources: Array<{ title: string; uri: string }> = [];

  const extractSourcesFromResponse = (resp: any) => {
    const chunks = resp?.candidates?.[0]?.groundingMetadata?.groundingChunks;
    if (!Array.isArray(chunks)) return;
    const seen = new Set(sources.map((s) => s.uri));
    chunks
      .map((c: any) => c?.web)
      .filter((w: any) => w && typeof w.uri === 'string' && w.uri.startsWith('http'))
      .forEach((w: any) => {
        if (!seen.has(w.uri) && sources.length < 6) {
          seen.add(w.uri);
          sources.push({
            title: String(w.title || w.uri).slice(0, 90),
            uri: String(w.uri),
          });
        }
      });
  };

  // Fast-mode single-call optimization: when prompt directly asks for Video / App / Photo / Report / Poster / Diagram
  // in 'fast' mode without attachments, skip the redundant parallel chat LLM call (~50% faster).
  const isDirectArtifactFast =
    reasoningDepth === 'fast' &&
    !image &&
    !attachment &&
    (preDetectedVideo || preDetectedApp || preDetectedPhoto || preDetectedReport || preDetectedPoster || preDetectedDiagram);

  let retryCount = 0;
  const maxRetries = reasoningDepth === 'fast' ? 0 : 1;
  const streamTimeoutMs =
    reasoningDepth === 'fast'
      ? 4200
      : reasoningDepth === 'balanced'
      ? 8000
      : 15000;

  while (!isDirectArtifactFast && retryCount <= maxRetries) {
    try {
      if (onStreamDelta && !useHybridAgentTools) {
        // Ultra-fast token streaming path (SSE) with hard timeout guard
        await withTimeout(
          (async () => {
            const stream = await ai.models.generateContentStream({
              model: 'gemini-4-hydrogen',
              contents: [{ role: 'user', parts: userParts }],
              config: {
                systemInstruction,
                thinkingConfig: { thinkingLevel },
                ...(activeTools.length > 0 ? { tools: activeTools } : {}),
              },
            });

            let emittedBuffer = '';
            let markerStarted = false;

            for await (const chunk of stream) {
              extractSourcesFromResponse(chunk);
              const partText = chunk.text || '';
              if (!partText) continue;
              fullText += partText;

              if (!markerStarted) {
                const combined = emittedBuffer + partText;
                const markerIdx = combined.indexOf('<<<ASSF_EDGE_DIFF>>>');
                const partialTagIdx = combined.lastIndexOf('<<<');
                if (markerIdx !== -1) {
                  const safeToSend = combined.slice(0, markerIdx);
                  if (safeToSend) onStreamDelta(safeToSend);
                  emittedBuffer = '';
                  markerStarted = true;
                } else if (partialTagIdx !== -1 && partialTagIdx > combined.length - 24) {
                  const safeToSend = combined.slice(0, partialTagIdx);
                  if (safeToSend) onStreamDelta(safeToSend);
                  emittedBuffer = combined.slice(partialTagIdx);
                } else {
                  onStreamDelta(combined);
                  emittedBuffer = '';
                }
              }
            }
            if (!markerStarted && emittedBuffer) {
              onStreamDelta(emittedBuffer);
            }
          })(),
          streamTimeoutMs,
          'Gemini stream timeout'
        );
        if (fullText) break;
      } else {
        // Multi-Turn Hybrid Agent Tool Loop (for Deep / Ultra mode OR non-streaming POST /api/assf/solve)
        const contentsHistory: any[] = [{ role: 'user', parts: userParts }];
        const includeHybridFlag = activeTools.some((t) => t.functionDeclarations) && activeTools.some((t) => t.googleSearch || t.urlContext);

        for (let step = 0; step < 3; step++) {
          const resp = await withTimeout(
            ai.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents: contentsHistory,
              config: {
                systemInstruction,
                thinkingConfig: { thinkingLevel },
                ...(activeTools.length > 0 ? { tools: activeTools } : {}),
                ...(includeHybridFlag ? { toolConfig: { includeServerSideToolInvocations: true } as any } : {}),
              },
            }),
            streamTimeoutMs,
            'Gemini solve timeout'
          );

          extractSourcesFromResponse(resp);
          const fCalls = resp.functionCalls;
          const previousContent = resp.candidates?.[0]?.content;

          if (fCalls && fCalls.length > 0 && previousContent) {
            contentsHistory.push(previousContent);
            const toolResponseParts: any[] = [];

            for (const fc of fCalls) {
              const args: any = fc.args || {};
              let toolOut: any = { status: 'ok' };

              if (fc.name === 'evaluate_math_formula') {
                toolsUsed.push('Precision Math ALU');
                const evalRes = evaluateMathAndEngineering(String(args.expression || ''));
                toolOut = evalRes.ok
                  ? { exactResult: evalRes.value }
                  : { error: 'Complex symbolic expression; compute analytically.' };
              } else if (fc.name === 'create_interactive_web_app') {
                toolsUsed.push('App Builder');
                builtApp = await generateInteractiveWebApp(String(args.appPrompt || queryPrompt)).catch(() => undefined);
                toolOut = builtApp ? { appTitle: builtApp.appTitle, summary: builtApp.summary } : { status: 'fallback_ready' };
              } else if (fc.name === 'create_motion_video') {
                toolsUsed.push('Video Director');
                builtVideo = await generateVideoProject(String(args.videoPrompt || queryPrompt));
                toolOut = { title: builtVideo.title, scenesCount: builtVideo.scenes.length, aspectRatio: builtVideo.aspectRatio };
              } else if (fc.name === 'create_executive_report') {
                toolsUsed.push('PDF Report Builder');
                builtReport = await generateReportProject(String(args.reportPrompt || queryPrompt));
                toolOut = { title: builtReport.title, summary: builtReport.executiveSummary };
              } else if (fc.name === 'create_commercial_poster') {
                toolsUsed.push('Poster Designer');
                builtPoster = await generatePosterProject(String(args.posterPrompt || queryPrompt));
                toolOut = { headline: builtPoster.headline, theme: builtPoster.theme };
              } else if (fc.name === 'create_svg_diagram_or_chart') {
                toolsUsed.push('SVG Visual Engine');
                builtVisualSvg = await generateVisualSvgProject(String(args.diagramPrompt || queryPrompt));
                toolOut = { title: builtVisualSvg.title };
              } else if (fc.name === 'create_realistic_photo') {
                toolsUsed.push('Realistic Photo Studio');
                builtPhoto = await generatePhotoProject(String(args.photoPrompt || queryPrompt));
                toolOut = { title: builtPhoto.title, lens: builtPhoto.cameraLens };
              }

              onStatus?.('tools', Array.from(new Set(toolsUsed)));
              toolResponseParts.push({
                functionResponse: {
                  id: fc.id,
                  name: fc.name,
                  response: toolOut,
                },
              });
            }

            contentsHistory.push({ role: 'user', parts: toolResponseParts });
            continue;
          }

          fullText = resp.text || '';
          if (fullText && onStreamDelta) {
            const cleanEarly = fullText.replace(/<<<ASSF_EDGE_DIFF>>>[\s\S]*?<<<END_ASSF_EDGE_DIFF>>>/, '').trim();
            onStreamDelta(cleanEarly);
          }
          break;
        }

        if (fullText) break;
      }
    } catch (callErr: any) {
      retryCount++;
      if (retryCount === 1) {
        // Fallback to fast LOW thinking without optional tools if transient/config error
        thinkingLevel = ThinkingLevel.LOW;
        activeTools = [];
      }
      if (retryCount > maxRetries) {
        console.warn('Gemini solve upstream busy/timeout; failing over cleanly:', callErr?.message);
        break;
      }
      await new Promise((r) => setTimeout(r, 180));
    }
  }

  // Await any parallel artifact builds started early
  const [pVideo, pApp, pPhoto, pReport, pPoster, pDiagram] = await Promise.all([
    parallelVideoPromise,
    parallelAppPromise,
    parallelPhotoPromise,
    parallelReportPromise,
    parallelPosterPromise,
    parallelDiagramPromise,
  ]);
  if (!builtVideo && pVideo) builtVideo = pVideo;
  if (!builtApp && pApp) builtApp = pApp;
  if (!builtPhoto && pPhoto) builtPhoto = pPhoto;
  if (!builtReport && pReport) builtReport = pReport;
  if (!builtPoster && pPoster) builtPoster = pPoster;
  if (!builtVisualSvg && pDiagram) builtVisualSvg = pDiagram;

  // Clean fallback text if upstream API returned 503 after retries
  if (!fullText.trim()) {
    if (builtVideo) {
      fullText = `Created realistic animated video "${builtVideo.title}" (${builtVideo.scenes.length} scenes). Play below or save .WebM to Gallery or File.`;
    } else if (builtApp) {
      fullText = `Built "${builtApp.appTitle}". Use the interactive app below or download HTML.`;
    } else if (builtPhoto) {
      fullText = `Generated realistic photo "${builtPhoto.title}" (${builtPhoto.cameraLens}). Save to Gallery or download .PNG / .JPG below.`;
    } else if (builtReport) {
      fullText = `Prepared executive report "${builtReport.title}". Review metrics below or export PDF.`;
    } else if (builtPoster) {
      fullText = `Designed poster "${builtPoster.headline}". Save .PNG to Gallery or customize in Studio.`;
    } else if (builtVisualSvg) {
      fullText = `Generated vector diagram "${builtVisualSvg.title}". Save .PNG to Gallery or download .SVG below.`;
    } else {
      const otaBackup = findOtaBackupAnswer(queryPrompt);
      if (otaBackup) {
        fullText = otaBackup;
        toolsUsed.push('OTA Repository Failover');
      } else {
        throw new Error('Upstream AI service temporarily busy. Please retry or use Offline Silicon mode.');
      }
    }
    onStreamDelta?.(fullText);
  }

  // Extract distilled edge diff block
  let distilledDiff: any = null;
  let cleanSolution = fullText;

  const diffMatch = fullText.match(/<<<ASSF_EDGE_DIFF>>>([\s\S]*?)<<<END_ASSF_EDGE_DIFF>>>/);
  if (diffMatch && diffMatch[1]) {
    try {
      distilledDiff = JSON.parse(diffMatch[1].trim());
      cleanSolution = fullText.replace(/<<<ASSF_EDGE_DIFF>>>[\s\S]*?<<<END_ASSF_EDGE_DIFF>>>/, '').trim();
    } catch {
      cleanSolution = fullText.replace(/<<<ASSF_EDGE_DIFF>>>[\s\S]*$/, '').trim();
    }
  }

  if (!distilledDiff) {
    distilledDiff = {
      trigger: queryPrompt.slice(0, 40).toLowerCase(),
      intent: 'GENERAL_SOLVE',
      compactSummary: cleanSolution.slice(0, 200),
      category: 'General',
      gadgetCommands: [],
      buildIntent: { shouldBuild: false, appTitle: '', appPrompt: '' },
      videoIntent: { shouldCreateVideo: false, videoPrompt: '' },
      reportIntent: { shouldCreateReport: false, reportPrompt: '' },
      posterIntent: { shouldCreatePoster: false, posterPrompt: '' },
      diagramIntent: { shouldCreateDiagram: false, diagramPrompt: '' },
    };
  }

  // Honor any AI-requested deliverables that weren't already pre-built in parallel
  if (!builtVideo && distilledDiff?.videoIntent?.shouldCreateVideo) {
    builtVideo = await generateVideoProject(String(distilledDiff.videoIntent.videoPrompt || queryPrompt)).catch(() => undefined);
  }
  if (!builtApp && !builtVideo && distilledDiff?.buildIntent?.shouldBuild) {
    builtApp = await generateInteractiveWebApp(String(distilledDiff.buildIntent.appPrompt || queryPrompt)).catch(() => undefined);
  }
  if (!builtReport && !builtVideo && !builtApp && distilledDiff?.reportIntent?.shouldCreateReport) {
    builtReport = await generateReportProject(String(distilledDiff.reportIntent.reportPrompt || queryPrompt)).catch(() => undefined);
  }
  if (!builtPoster && !builtVideo && !builtApp && !builtReport && distilledDiff?.posterIntent?.shouldCreatePoster) {
    builtPoster = await generatePosterProject(String(distilledDiff.posterIntent.posterPrompt || queryPrompt)).catch(() => undefined);
  }
  if (!builtVisualSvg && !builtVideo && !builtApp && distilledDiff?.diagramIntent?.shouldCreateDiagram) {
    builtVisualSvg = await generateVisualSvgProject(String(distilledDiff.diagramIntent.diagramPrompt || queryPrompt)).catch(() => undefined);
  }

  if (builtVideo) toolsUsed.push('Video Director');
  if (builtApp) toolsUsed.push('App Builder');
  if (builtPhoto) toolsUsed.push('Realistic Photo Studio');
  if (builtReport) toolsUsed.push('Report Builder');
  if (builtPoster) toolsUsed.push('Poster Studio');
  if (builtVisualSvg) toolsUsed.push('SVG Visual Engine');

  const patchVersion = `v${currentVersion.replace(/^v/, '').split('-')[0]}.${otaRepository.length + 1}-diff`;
  const newKnowledgeItem = {
    id: `assf-diff-${Date.now()}`,
    trigger: distilledDiff.trigger || queryPrompt.slice(0, 30),
    category: distilledDiff.category || 'General',
    response: `[ASSF OFFLINE FLASH CACHE]: ${distilledDiff.compactSummary || cleanSolution.slice(0, 180)}`,
    urgency: 'normal' as const,
  };

  const payloadStr = JSON.stringify(newKnowledgeItem);
  const autoPatch: OtaPatch = {
    version: patchVersion,
    releaseDate: new Date().toISOString().split('T')[0],
    domain: (distilledDiff.category || 'general').toLowerCase(),
    description: `Auto-distilled solution for: "${queryPrompt.slice(0, 30)}..."`,
    sizeBytes: payloadStr.length + 512,
    sha256: crypto.createHash('sha256').update(payloadStr).digest('hex'),
    crc32: calculateCrc32(payloadStr),
    deltaWeights: { [`w_solve_${Date.now()}`]: 0.95 },
    knowledgeItems: [newKnowledgeItem],
  };

  otaRepository.push(autoPatch);

  const finalResponseObj = {
    status: 'success',
    solution: cleanSolution,
    sources,
    toolsUsed: Array.from(new Set(toolsUsed)),
    cheatCodeMode: resolvedMode,
    liveGrounded: needsSearch,
    reasoningDepth,
    latencyMs: Date.now() - startMs,
    distilledDiff,
    autoPatch,
    builtApp,
    builtVideo,
    builtPhoto,
    builtReport,
    builtPoster,
    builtVisualSvg,
    message: 'Advanced solution computed and auto-distilled into flash memory.',
  };

  if (canUseCache && cleanSolution.trim()) {
    const ttlMs = needsSearch ? 120_000 : 900_000;
    setSolveCache(cacheKey, finalResponseObj, ttlMs);
  }

  return finalResponseObj;
}

// Fast Streaming Frontier Solver (SSE)
app.post('/api/assf/solve-stream', async (req: Request, res: Response) => {
  const { prompt, image, attachment } = req.body || {};
  if ((!prompt || typeof prompt !== 'string') && !image && !attachment) {
    return res.status(400).json({ error: 'Prompt, image, or file attachment is required' });
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (event: string, payload: unknown) => {
    if (!res.writableEnded) {
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    }
  };

  try {
    const result = await executeAssfAgenticSolve(
      req.body,
      (delta) => sendEvent('delta', { text: delta }),
      (phase, tools) => sendEvent('status', { phase, tools })
    );
    sendEvent('done', result);
  } catch (err: unknown) {
    sendEvent('error', {
      error: 'Failed to compute solution via ASSF engine',
      details: err instanceof Error ? err.message : String(err),
    });
  } finally {
    if (!res.writableEnded) res.end();
  }
});

// Standard JSON Frontier Solver Endpoint
app.post('/api/assf/solve', async (req: Request, res: Response) => {
  const { prompt, image, attachment } = req.body || {};
  if ((!prompt || typeof prompt !== 'string') && !image && !attachment) {
    return res.status(400).json({ error: 'Prompt, image, or file attachment is required' });
  }

  try {
    const result = await executeAssfAgenticSolve(req.body);
    res.json(result);
  } catch (err: unknown) {
    console.error('ASSF Solve error:', err);
    res.status(500).json({
      error: 'Failed to compute solution via ASSF engine',
      details: err instanceof Error ? err.message : String(err),
    });
  }
});

// ASSF Creator, Analytics & App Builder Studio Endpoint
app.post('/api/assf/studio', async (req: Request, res: Response) => {
  const { mode, prompt, context } = req.body;

  if (!mode || !prompt || typeof prompt !== 'string') {
    return res.status(400).json({ error: 'mode and prompt are required' });
  }

  try {
    const ai = getAiClient();
    const todayStr = new Date().toISOString().split('T')[0];

    let systemInstruction = '';
    let userPrompt = prompt.trim();
    let useSearch = false;

    if (mode === 'poster') {
      systemInstruction = `You are a commercial graphic designer and conversion copywriter (${todayStr}).
Generate crisp, punchy poster copy for the user's request. Return ONLY valid JSON with exact keys:
{
  "brand": "short brand or organizer name (2-3 words)",
  "headline": "bold 3-6 word main headline",
  "subheadline": "concise 8-14 word value proposition",
  "badge": "short offer or category tag (e.g. NEW 2026, 30% OFF, LIVE DEMO)",
  "cta": "short 2-4 word call to action button/strip",
  "footerNote": "short venue, website, or date note",
  "theme": "cyan | indigo | emerald | sunset | ivory"
}`;
    } else if (mode === 'report') {
      useSearch = true;
      systemInstruction = `You are an executive business & technology analyst (${todayStr}).
Produce a clear, accurate, data-grounded report based on the user's request. Do not repeat the prompt.
Return ONLY valid JSON with exact keys:
{
  "title": "Report Title",
  "subtitle": "Concise 1-line scope & date",
  "executiveSummary": "2-3 sentence direct executive summary",
  "keyMetrics": [
    { "label": "Metric Name", "value": "Concrete Value", "trend": "+12% YoY or Stable" }
  ],
  "sections": [
    {
      "heading": "Section Heading",
      "analysis": "Direct 2-3 sentence analytical paragraph",
      "points": ["Specific finding 1", "Specific finding 2", "Specific finding 3"]
    }
  ],
  "recommendations": ["Actionable recommendation 1", "Actionable recommendation 2", "Actionable recommendation 3"]
}`;
    } else if (mode === 'video') {
      const srcImg = context && typeof context.sourceImage === 'string' ? context.sourceImage : undefined;
      const prefMood = context && typeof context.mood === 'string' ? context.mood : undefined;
      const videoData = await generateVideoProject(prompt.trim(), srcImg, prefMood);
      return res.json({
        status: 'success',
        mode,
        data: videoData,
        sources: [],
      });
    } else if (mode === 'analytics') {
      useSearch = true;
      systemInstruction = `You are a senior Business Intelligence & Revenue Operations analyst (${todayStr}).
Analyze the provided business metrics and CSV summary to deliver concrete, actionable recommendations.
Return ONLY valid JSON with exact keys:
{
  "headline": "1-sentence core diagnosis",
  "executiveSummary": "2-3 sentence breakdown of revenue, margin, ROAS, and growth drivers",
  "risks": ["Specific operational/financial risk 1", "Specific risk 2"],
  "opportunities": ["High-ROI growth lever 1", "High-ROI growth lever 2", "Retention/pricing lever 3"],
  "actionPlan": [
    { "action": "Concrete step", "expectedImpact": "Quantified target outcome", "priority": "HIGH | MEDIUM" }
  ]
}`;
      userPrompt = `Business Request: ${prompt}\n\nComputed Dataset Summary:\n${JSON.stringify(context || {}, null, 2)}`;
    } else if (mode === 'website') {
      const existingHtml =
        context && typeof context.existingHtml === 'string' ? context.existingHtml : undefined;
      const appData = await generateInteractiveWebApp(prompt.trim(), existingHtml);
      return res.json({
        status: 'success',
        mode,
        data: appData,
        sources: [],
      });
    } else {
      return res.status(400).json({ error: `Unsupported studio mode: ${mode}` });
    }

    const runCall = async (withSearch: boolean) => {
      const studioThinking =
        mode === 'report' || mode === 'analytics' || mode === 'website'
          ? ThinkingLevel.HIGH
          : ThinkingLevel.MEDIUM;
      return await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: userPrompt,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: studioThinking },
          ...(!withSearch ? { responseMimeType: 'application/json' } : {}),
          ...(withSearch ? { tools: [{ googleSearch: {} }] } : {}),
        },
      });
    };

    let response;
    try {
      response = await runCall(useSearch);
    } catch (err) {
      if (useSearch) {
        useSearch = false;
        response = await runCall(false);
      } else {
        throw err;
      }
    }

    const rawText = (response.text || '').trim();
    let parsed: any = null;
    try {
      const cleaned = rawText
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```$/i, '')
        .trim();
      parsed = JSON.parse(cleaned);
    } catch {
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        parsed = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error('Model did not return structured JSON output');
      }
    }

    let sources: Array<{ title: string; uri: string }> = [];
    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
    if (Array.isArray(chunks)) {
      const seen = new Set<string>();
      sources = chunks
        .map((c: any) => c?.web)
        .filter((w: any) => w && typeof w.uri === 'string' && w.uri.startsWith('http'))
        .filter((w: any) => {
          if (seen.has(w.uri)) return false;
          seen.add(w.uri);
          return true;
        })
        .slice(0, 6)
        .map((w: any) => ({
          title: String(w.title || w.uri).slice(0, 90),
          uri: String(w.uri),
        }));
    }

    res.json({
      status: 'success',
      mode,
      data: parsed,
      sources,
    });
  } catch (err: unknown) {
    console.error('ASSF Studio error:', err);
    res.status(500).json({
      error: 'Failed to generate studio deliverable',
      details: err instanceof Error ? err.message : String(err),
    });
  }
});

// AI Video Continuation (+2 seamless AI scenes with custom SVG artwork & camera motion)
app.post('/api/assf/video/extend', async (req: Request, res: Response) => {
  const { title, existingScenes = [], extensionPrompt } = req.body || {};
  const projectTitle = String(title || 'ASSF AI Video').trim();
  const baseCount = Array.isArray(existingScenes) ? existingScenes.length : 0;
  const lastSceneSummary =
    Array.isArray(existingScenes) && existingScenes.length > 0
      ? existingScenes
          .slice(-2)
          .map((s: any) => `${s.title || ''}: ${s.headline || ''} - ${s.caption || ''}`)
          .join(' | ')
      : projectTitle;

  const fallbackExtend = () => {
    const n1 = baseCount + 1;
    const n2 = baseCount + 2;
    const focus = String(extensionPrompt || projectTitle).slice(0, 60);
    const actor = detectServerActor(focus);
    const weather = detectServerWeather(focus);
    const timeOfDay = detectServerTimeOfDay(focus);
    return [
      {
        title: `Scene 0${n1} · Next Chapter`,
        headline: 'Evolving Horizon',
        caption: `Continuing ${focus} with shifting twilight depth and kinetic motion.`,
        metricBadge: 'CHAPTER II',
        voiceover: `Continuing ${projectTitle}, stepping deeper into light and motion.`,
        subtitle: `Chapter ${n1}: ${focus.slice(0, 42)}`,
        durationSec: 4,
        palette: 'rose' as const,
        visualStyle: 'aurora' as const,
        cameraMotion: 'pan-left' as const,
        animatedSubject: actor,
        weatherFx: weather,
        timeOfDay,
        parallaxDepth: 1.25,
        motionIntensity: 1.15,
        transition: 'dissolve' as const,
        sceneArtworkSvg: buildTopicSceneSvg(focus, n1, '#fb7185'),
      },
      {
        title: `Scene 0${n2} · Closing Shot`,
        headline: 'Enduring Vision',
        caption: 'Sweeping pull-back reveal across the horizon glow.',
        metricBadge: 'FINALE',
        voiceover: `${projectTitle} — closing sequence.`,
        subtitle: `${projectTitle} · Closing sequence`,
        durationSec: 4,
        palette: 'gold' as const,
        visualStyle: 'cosmos' as const,
        cameraMotion: 'zoom-out' as const,
        animatedSubject: actor,
        weatherFx: weather,
        timeOfDay: 'sunset',
        parallaxDepth: 1.1,
        motionIntensity: 1.0,
        transition: 'fade-black' as const,
        sceneArtworkSvg: buildTopicSceneSvg(focus, n2, '#facc15'),
      },
    ];
  };

  try {
    const ai = getAiClient();
    const response = await withTimeout(
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Extend the video "${projectTitle}" seamlessly after: (${lastSceneSummary}). Direction: "${extensionPrompt || 'Continue with a dramatic progression and inspiring finale'}". Generate 2 new scenes starting at Scene 0${baseCount + 1}.`,
        config: {
          systemInstruction: `Return ONLY valid JSON:
{
  "scenes": [
    {
      "title": "Scene 0${baseCount + 1} · Title",
      "headline": "Bold 3-6 word headline",
      "caption": "Crisp 8-14 word caption",
      "metricBadge": "2-word badge",
      "voiceover": "1-2 sentence narration",
      "subtitle": "Short timed subtitle",
      "durationSec": 4,
      "palette": "cyan" | "emerald" | "amber" | "violet" | "rose" | "gold",
      "visualStyle": "orbits" | "wave" | "bars" | "grid" | "particles" | "rocket" | "aurora" | "cosmos" | "cityscape" | "neural",
      "cameraMotion": "zoom-in" | "zoom-out" | "pan-left" | "pan-right" | "ken-burns",
      "sceneArtworkSvg": "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 960 540'>...transparent layered SVG illustration...</svg>"
    }
  ]
}`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
        },
      }),
      5500,
      'Video extend timeout'
    );
    const raw = (response.text || '').replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(raw);
    const validPalettes = new Set(['cyan', 'emerald', 'amber', 'violet', 'rose', 'gold']);
    const validStyles = new Set(['orbits', 'wave', 'bars', 'grid', 'particles', 'rocket', 'aurora', 'cosmos', 'cityscape', 'neural']);
    const validCams = new Set(['zoom-in', 'zoom-out', 'pan-left', 'pan-right', 'ken-burns']);
    if (!Array.isArray(parsed?.scenes) || parsed.scenes.length === 0) {
      return res.json({ status: 'success', scenes: fallbackExtend() });
    }
    const scenes = parsed.scenes.slice(0, 2).map((sc: any, i: number) => {
      const idx = baseCount + i + 1;
      const pal = validPalettes.has(sc.palette) ? sc.palette : i === 0 ? 'rose' : 'gold';
      return {
        title: String(sc.title || `Scene 0${idx}`),
        headline: String(sc.headline || 'Extended Scene').slice(0, 60),
        caption: String(sc.caption || '').slice(0, 140),
        metricBadge: String(sc.metricBadge || 'EXTENDED').slice(0, 24),
        voiceover: String(sc.voiceover || sc.caption || ''),
        subtitle: String(sc.subtitle || sc.voiceover || '').slice(0, 96),
        durationSec: Math.min(8, Math.max(3, Number(sc.durationSec) || 4)),
        palette: pal,
        visualStyle: validStyles.has(sc.visualStyle) ? sc.visualStyle : 'aurora',
        cameraMotion: validCams.has(sc.cameraMotion) ? sc.cameraMotion : 'pan-left',
        sceneArtworkSvg:
          typeof sc.sceneArtworkSvg === 'string' && sc.sceneArtworkSvg.includes('<svg')
            ? sc.sceneArtworkSvg
            : buildTopicSceneSvg(projectTitle, idx, '#fb7185'),
      };
    });
    res.json({ status: 'success', scenes });
  } catch {
    res.json({ status: 'success', scenes: fallbackExtend() });
  }
});

// AI Video Editor Pro Copilot (edits project grade, pacing, transitions, copy & visual artwork via Gemini 4 Hydrogen)
app.post('/api/assf/video/edit', async (req: Request, res: Response) => {
  const { project, instruction } = req.body || {};
  if (!project || !Array.isArray(project.scenes) || !instruction || typeof instruction !== 'string') {
    return res.status(400).json({ error: 'project and instruction are required' });
  }

  try {
    const ai = getAiClient();
    const compactProject = {
      title: project.title,
      aspectRatio: project.aspectRatio || '16:9',
      mood: project.mood || 'cinematic',
      colorGrade: project.colorGrade || 'kodak-film',
      hudMode: project.hudMode || 'cinema',
      fps: project.fps || 30,
      colorSettings: project.colorSettings || {
        brightness: 100,
        contrast: 104,
        saturation: 108,
        warmth: 0,
        grain: 38,
        vignette: 48,
        atmosphere: 100,
      },
      scenes: project.scenes.map((sc: any, idx: number) => ({
        index: idx,
        title: sc.title,
        headline: sc.headline,
        caption: sc.caption,
        metricBadge: sc.metricBadge,
        voiceover: sc.voiceover,
        subtitle: sc.subtitle,
        durationSec: sc.durationSec,
        palette: sc.palette,
        visualStyle: sc.visualStyle || 'aurora',
        cameraMotion: sc.cameraMotion || 'ken-burns',
        transition: sc.transition || 'dissolve',
        transitionSec: sc.transitionSec ?? 0.55,
        motionIntensity: sc.motionIntensity ?? 1.0,
        animatedSubject: sc.animatedSubject || 'auto',
        weatherFx: sc.weatherFx || 'none',
        timeOfDay: sc.timeOfDay || 'auto',
        parallaxDepth: sc.parallaxDepth ?? 1.15,
      })),
    };

    const response = await withTimeout(
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Current Video Project:\n${JSON.stringify(compactProject)}\n\nEditor Instruction: "${instruction.trim()}"`,
        config: {
          systemInstruction: `You are ASSF AI Video Editor Pro Copilot, an expert film editor, colorist, and scriptwriter.
Apply the user's editing instruction cleanly to the provided video project JSON. Preserve scene count unless asked to tighten or adjust pacing.
Allowed aspectRatio: "16:9" | "9:16" | "1:1"
Allowed mood: "cinematic" | "upbeat" | "ambient" | "cyber" | "inspiring"
Allowed colorGrade: "natural" | "kodak-film" | "teal-orange" | "noir-contrast" | "warm-sunset" | "cyber-neon"
Allowed hudMode: "cinema" | "editorial" | "clean"
Allowed palette: "cyan" | "emerald" | "amber" | "violet" | "rose" | "gold"
Allowed visualStyle: "orbits" | "wave" | "bars" | "grid" | "particles" | "rocket" | "aurora" | "cosmos" | "cityscape" | "neural"
Allowed cameraMotion: "zoom-in" | "zoom-out" | "pan-left" | "pan-right" | "ken-burns"
Allowed transition: "dissolve" | "cut" | "fade-black" | "slide-left" | "zoom-blur"
Allowed animatedSubject: "auto" | "car" | "rocket" | "astronaut" | "plane" | "drone" | "whale" | "runner" | "birds" | "robot" | "earth-orbit" | "product-hero" | "neural-core" | "waterfall" | "train" | "lion-cat" | "dragon" | "fireworks" | "volcano" | "dancer" | "custom-svg" | "none"
Allowed weatherFx: "none" | "rain" | "snow" | "embers" | "stars" | "pollen" | "speedlines"
Allowed timeOfDay: "auto" | "sunrise" | "day" | "golden-hour" | "sunset" | "night"

Return ONLY valid JSON matching:
{
  "summary": "Short 1-line summary of edits applied",
  "title": "Updated project title",
  "aspectRatio": "16:9",
  "mood": "cinematic",
  "colorGrade": "kodak-film",
  "hudMode": "cinema",
  "fps": 30,
  "colorSettings": { "brightness": 100, "contrast": 104, "saturation": 108, "warmth": 0, "grain": 38, "vignette": 48, "atmosphere": 100 },
  "regenerateArtworkIndices": [0],
  "scenes": [
    {
      "title": "Scene 01 · ...",
      "headline": "...",
      "caption": "...",
      "metricBadge": "...",
      "voiceover": "...",
      "subtitle": "...",
      "durationSec": 4,
      "palette": "cyan",
      "visualStyle": "aurora",
      "cameraMotion": "zoom-in",
      "animatedSubject": "car",
      "weatherFx": "rain",
      "timeOfDay": "night",
      "parallaxDepth": 1.2,
      "transition": "dissolve",
      "transitionSec": 0.55,
      "motionIntensity": 1.0
    }
  ]
}`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
        },
      }),
      8500,
      'Video editor copilot timeout'
    );

    const raw = (response.text || '').replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(raw);

    const validAspects = new Set(['16:9', '9:16', '1:1']);
    const validMoods = new Set(['cinematic', 'upbeat', 'ambient', 'cyber', 'inspiring']);
    const validGrades = new Set(['natural', 'kodak-film', 'teal-orange', 'noir-contrast', 'warm-sunset', 'cyber-neon']);
    const validHuds = new Set(['cinema', 'editorial', 'clean']);
    const validPalettes = new Set(['cyan', 'emerald', 'amber', 'violet', 'rose', 'gold']);
    const validStyles = new Set(['orbits', 'wave', 'bars', 'grid', 'particles', 'rocket', 'aurora', 'cosmos', 'cityscape', 'neural']);
    const validCams = new Set(['zoom-in', 'zoom-out', 'pan-left', 'pan-right', 'ken-burns']);
    const validTrans = new Set(['dissolve', 'cut', 'fade-black', 'slide-left', 'zoom-blur']);
    const validActors = new Set(['auto', 'car', 'rocket', 'astronaut', 'plane', 'drone', 'whale', 'runner', 'birds', 'robot', 'earth-orbit', 'product-hero', 'neural-core', 'waterfall', 'train', 'lion-cat', 'dragon', 'fireworks', 'volcano', 'dancer', 'custom-svg', 'none']);
    const validWeather = new Set(['none', 'rain', 'snow', 'embers', 'stars', 'pollen', 'speedlines']);
    const validTime = new Set(['auto', 'sunrise', 'day', 'golden-hour', 'sunset', 'night']);
    const regenSet = new Set<number>(Array.isArray(parsed?.regenerateArtworkIndices) ? parsed.regenerateArtworkIndices : []);
    const paletteAccents: Record<string, string> = {
      cyan: '#22d3ee',
      emerald: '#34d399',
      amber: '#fbbf24',
      violet: '#a78bfa',
      rose: '#fb7185',
      gold: '#facc15',
    };

    const clamp = (v: unknown, min: number, max: number, def: number) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
    };

    const explicitActorInCmd = /\b(cars?|supercars?|rockets?|spaceships?|astronauts?|planes?|jets?|drones?|quadcopters?|whales?|runners?|birds?|robots?|earth|satellites?|products?|earbuds?|neural|waterfalls?|trains?|lions?|tigers?|cats?|dogs?|horses?|dragons?|phoenix\w*|fireworks?|festivals?|volcano(?:es)?|lava|dancers?|concerts?|chefs?)\b/i.test(instruction)
      ? detectServerActor(instruction)
      : null;
    const explicitWeatherInCmd = /\b(rain|storm|snow|blizzard|ember|fire|speed\s*line|stars|pollen|clear)\b/i.test(instruction)
      ? (/\bclear\b/i.test(instruction) ? 'none' : detectServerWeather(instruction))
      : null;
    const explicitTimeInCmd = /\b(sunrise|dawn|daylight|golden\s*hour|sunset|dusk|night|midnight)\b/i.test(instruction)
      ? detectServerTimeOfDay(instruction)
      : null;

    const incomingScenes = Array.isArray(parsed?.scenes) && parsed.scenes.length > 0 ? parsed.scenes : project.scenes;
    const mergedScenes = incomingScenes.map((sc: any, i: number) => {
      const orig = project.scenes[i] || project.scenes[0] || {};
      const pal = validPalettes.has(sc?.palette) ? sc.palette : orig.palette || 'cyan';
      const headline = String(sc?.headline || orig.headline || `Scene ${i + 1}`).slice(0, 60);
      const caption = String(sc?.caption || orig.caption || '').slice(0, 140);
      const shouldRegenSvg = (!orig.sceneArtworkSvg && !orig.mediaImage && !project.sourceImage) || regenSet.has(i);
      const sceneArtworkSvg = shouldRegenSvg
        ? buildTopicSceneSvg(`${parsed?.title || project.title} ${headline} ${caption}`, i, paletteAccents[pal] || '#22d3ee')
        : orig.sceneArtworkSvg;

      const resolvedActor = validActors.has(sc?.animatedSubject) && (!explicitActorInCmd || sc?.animatedSubject === explicitActorInCmd)
        ? sc.animatedSubject
        : explicitActorInCmd || orig.animatedSubject || 'auto';
      const resolvedWeather = validWeather.has(sc?.weatherFx) && (!explicitWeatherInCmd || sc?.weatherFx === explicitWeatherInCmd)
        ? sc.weatherFx
        : explicitWeatherInCmd || orig.weatherFx || 'pollen';
      const resolvedTime = validTime.has(sc?.timeOfDay) && (!explicitTimeInCmd || sc?.timeOfDay === explicitTimeInCmd)
        ? sc.timeOfDay
        : explicitTimeInCmd || orig.timeOfDay || 'auto';

      return {
        ...orig,
        title: String(sc?.title || orig.title || `Scene 0${i + 1}`),
        headline,
        caption,
        metricBadge: String(sc?.metricBadge || orig.metricBadge || `PART ${i + 1}`).slice(0, 24),
        voiceover: String(sc?.voiceover || orig.voiceover || caption),
        subtitle: String(sc?.subtitle || sc?.voiceover || orig.subtitle || '').slice(0, 96),
        durationSec: clamp(sc?.durationSec, 2, 12, orig.durationSec || 4),
        palette: pal,
        visualStyle: validStyles.has(sc?.visualStyle) ? sc.visualStyle : orig.visualStyle || 'aurora',
        cameraMotion: validCams.has(sc?.cameraMotion) ? sc.cameraMotion : orig.cameraMotion || 'ken-burns',
        animatedSubject: resolvedActor,
        weatherFx: resolvedWeather,
        timeOfDay: resolvedTime,
        parallaxDepth: clamp(sc?.parallaxDepth, 0.4, 2.0, orig.parallaxDepth ?? 1.2),
        transition: validTrans.has(sc?.transition) ? sc.transition : orig.transition || 'dissolve',
        transitionSec: clamp(sc?.transitionSec, 0.2, 1.2, orig.transitionSec ?? 0.55),
        motionIntensity: clamp(sc?.motionIntensity, 0.3, 2.0, orig.motionIntensity ?? 1.0),
        ...(sceneArtworkSvg ? { sceneArtworkSvg } : {}),
      };
    });

    const cs = parsed?.colorSettings || {};
    const origCs = project.colorSettings || {};

    const detectedFps =
      Number(parsed?.fps) === 60 || /\b60\s*fps\b/i.test(instruction)
        ? 60
        : Number(parsed?.fps) === 30 || /\b30\s*fps\b/i.test(instruction)
        ? 30
        : project.fps || 30;

    res.json({
      status: 'success',
      summary: String(parsed?.summary || 'Updated timeline, grading, and scene styling.'),
      project: {
        ...project,
        title: String(parsed?.title || project.title),
        aspectRatio: validAspects.has(parsed?.aspectRatio) ? parsed.aspectRatio : project.aspectRatio || '16:9',
        mood: validMoods.has(parsed?.mood) ? parsed.mood : project.mood || 'cinematic',
        colorGrade: validGrades.has(parsed?.colorGrade) ? parsed.colorGrade : project.colorGrade || 'kodak-film',
        hudMode: validHuds.has(parsed?.hudMode) ? parsed.hudMode : project.hudMode || 'cinema',
        fps: detectedFps,
        colorSettings: {
          brightness: clamp(cs.brightness, 70, 130, origCs.brightness ?? 100),
          contrast: clamp(cs.contrast, 75, 140, origCs.contrast ?? 104),
          saturation: clamp(cs.saturation, 0, 160, origCs.saturation ?? 108),
          warmth: clamp(cs.warmth, -30, 30, origCs.warmth ?? 0),
          grain: clamp(cs.grain, 0, 100, origCs.grain ?? 38),
          vignette: clamp(cs.vignette, 0, 100, origCs.vignette ?? 48),
          atmosphere: clamp(cs.atmosphere, 0, 150, origCs.atmosphere ?? 100),
        },
        scenes: mergedScenes,
      },
    });
  } catch (err: unknown) {
    console.warn('AI Video Editor Copilot fallback triggered:', err instanceof Error ? err.message : String(err));
    const lower = instruction.toLowerCase();
    const nextAspect = /\b(9:16|vertical|reel|reels|tiktok|short|portrait)\b/.test(lower)
      ? '9:16'
      : /\b(1:1|square|instagram)\b/.test(lower)
      ? '1:1'
      : /\b(16:9|widescreen|youtube|landscape)\b/.test(lower)
      ? '16:9'
      : project.aspectRatio || '16:9';
    const nextGrade = /\b(teal|orange|blockbuster)\b/.test(lower)
      ? 'teal-orange'
      : /\b(noir|b&w|black and white|monochrome)\b/.test(lower)
      ? 'noir-contrast'
      : /\b(sunset|warm|golden)\b/.test(lower)
      ? 'warm-sunset'
      : /\b(cyber|neon|synth)\b/.test(lower)
      ? 'cyber-neon'
      : project.colorGrade || 'kodak-film';
    const nextFps = /\b60\s*fps\b/.test(lower) ? 60 : /\b30\s*fps\b/.test(lower) ? 30 : project.fps || 30;
    const nextActor = /\b(cars?|supercars?|rockets?|spaceships?|astronauts?|planes?|jets?|drones?|quadcopters?|whales?|runners?|birds?|robots?|earth|satellites?|products?|earbuds?|neural|waterfalls?|trains?|lions?|tigers?|cats?|dogs?|horses?|dragons?|phoenix\w*|fireworks?|festivals?|volcano(?:es)?|lava|dancers?|concerts?|chefs?)\b/.test(lower)
      ? detectServerActor(instruction)
      : undefined;
    const nextWeather = /\b(rain|storm|snow|blizzard|ember|fire|speed\s*line|stars|pollen|clear)\b/.test(lower)
      ? (/\bclear\b/.test(lower) ? 'none' : detectServerWeather(instruction))
      : undefined;
    const nextTime = /\b(sunrise|dawn|daylight|golden\s*hour|sunset|dusk|night|midnight)\b/.test(lower)
      ? detectServerTimeOfDay(instruction)
      : undefined;

    res.json({
      status: 'success',
      summary: 'Applied AI animation, weather, FPS & grade directives.',
      project: {
        ...project,
        aspectRatio: nextAspect,
        colorGrade: nextGrade,
        fps: nextFps,
        scenes: project.scenes.map((sc: any) => ({
          ...sc,
          ...(nextActor ? { animatedSubject: nextActor } : {}),
          ...(nextWeather ? { weatherFx: nextWeather } : {}),
          ...(nextTime ? { timeOfDay: nextTime } : {}),
          ...(/\b(fast|punchy|quick|action|reel)\b/.test(lower)
            ? { durationSec: Math.max(2.5, (sc.durationSec || 4) * 0.75), transition: 'zoom-blur', motionIntensity: 1.45 }
            : {}),
        })),
      },
    });
  }
});

// Vite & Static Asset Setup
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[ASSF AI Server] Running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
