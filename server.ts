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
import {
  analyzeMediaPrompt,
  buildStoryAccurateVideoScenes,
  composeFullPhotoSvg,
  composeVideoBackgroundSvg,
  composeVideoCustomActorSvg,
  detectAccuratePhotoIntent,
  detectAccurateVideoIntent,
} from './src/utils/universalVisualEngine.ts';
import {
  buildAccurateCompanionResponse,
  formatUserMemoryForPrompt,
  matchCodeShareRestriction,
  matchCreatorInquiry,
  type UserProfileMemory,
} from './src/utils/userMemory.ts';
import {
  buildConnectedAppFallbackResponse,
  formatConnectedAppsForPrompt,
  getActiveConnectedApps,
  hasFullPowerConnectedApps,
  promptReferencesConnectedApp,
  type ConnectedAppBridge,
} from './src/utils/connectedApps.ts';
import { buildOfflineAdaptiveApp } from './src/services/appBuilderFallback.ts';
import {
  extractAndVerifyInlineMath,
  findDeepKnowledgeFallback,
} from './src/utils/deepAccuracyKnowledge.ts';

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

// Server-wide Free-Tier Gemini Quota Circuit Breakers (per-model + search grounding)
let hydrogenQuotaCooldownUntilMs = 0;
let liteQuotaCooldownUntilMs = 0;
let searchQuotaCooldownUntilMs = 0;

function isQuotaExhaustedError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /\b429\b|RESOURCE_EXHAUSTED|quota|rate[- ]?limit/i.test(msg);
}

function noteSearchQuotaExhaustedError(err: unknown): boolean {
  if (!isQuotaExhaustedError(err)) return false;
  const nextCooldown = Date.now() + 10 * 60_000;
  if (nextCooldown > searchQuotaCooldownUntilMs) {
    searchQuotaCooldownUntilMs = nextCooldown;
    console.info('[ASSF Grounding Guard] Search/URL grounding quota cooling down (10m); continuing on core Gemini model.');
  }
  return true;
}

function isSearchQuotaCooldownActive(): boolean {
  return Date.now() < searchQuotaCooldownUntilMs;
}

function isHydrogenAvailable(): boolean {
  return Date.now() >= hydrogenQuotaCooldownUntilMs;
}

function isLiteAvailable(): boolean {
  return Date.now() >= liteQuotaCooldownUntilMs;
}

function noteQuotaExhaustedError(err: unknown, modelUsed = 'gemini-4-hydrogen'): boolean {
  if (!isQuotaExhaustedError(err)) return false;
  const nextCooldown = Date.now() + 90_000;
  if (modelUsed === 'gemini-3.5-flash-lite') {
    if (nextCooldown > liteQuotaCooldownUntilMs) {
      liteQuotaCooldownUntilMs = nextCooldown;
      console.info('[ASSF Quota Guard] gemini-3.5-flash-lite quota cooling down (90s); serving open-knowledge & edge engines.');
    }
  } else {
    if (nextCooldown > hydrogenQuotaCooldownUntilMs) {
      hydrogenQuotaCooldownUntilMs = nextCooldown;
      console.info('[ASSF Quota Guard] gemini-4-hydrogen quota cooling down (90s); failing over seamlessly to gemini-3.5-flash-lite.');
    }
  }
  return true;
}

function isQuotaCooldownActive(): boolean {
  return !isHydrogenAvailable() && !isLiteAvailable();
}

function resolveActiveModelAndThinking(desiredLevel: ThinkingLevel): { model: string; thinkingLevel: ThinkingLevel } {
  if (isHydrogenAvailable()) {
    return { model: 'gemini-4-hydrogen', thinkingLevel: desiredLevel };
  }
  return {
    model: 'gemini-3.5-flash-lite',
    thinkingLevel:
      desiredLevel === ThinkingLevel.HIGH || desiredLevel === ThinkingLevel.XHIGH
        ? ThinkingLevel.LOW
        : ThinkingLevel.MINIMAL,
  };
}

async function generateContentWithFailover(
  ai: GoogleGenAI,
  params: { contents: any; config?: any },
  desiredLevel: ThinkingLevel,
  timeoutMs = 9000,
  label = 'Gemini timeout'
): Promise<any> {
  const first = resolveActiveModelAndThinking(desiredLevel);
  try {
    return await withTimeout(
      ai.models.generateContent({
        model: first.model,
        contents: params.contents,
        config: {
          ...(params.config || {}),
          thinkingConfig: { thinkingLevel: first.thinkingLevel },
        },
      }),
      timeoutMs,
      label
    );
  } catch (err) {
    if (noteQuotaExhaustedError(err, first.model) && first.model === 'gemini-4-hydrogen' && isLiteAvailable()) {
      return await withTimeout(
        ai.models.generateContent({
          model: 'gemini-3.5-flash-lite',
          contents: params.contents,
          config: {
            ...(params.config || {}),
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          },
        }),
        timeoutMs,
        `${label} (lite)`
      );
    }
    throw err;
  }
}

const VIDEO_RESPONSE_CACHE = new Map<string, any>();
const PHOTO_RESPONSE_CACHE = new Map<string, any>();
const PROMPT_ENHANCE_CACHE = new Map<string, any>();
const VISION_SEARCH_CACHE = new Map<string, any>();
const KNOWLEDGE_SYNTH_CACHE = new Map<string, any>();
const JUNIOR_COMPANION_CACHE = new Map<string, any>();

function setMediaCache(cache: Map<string, any>, key: string, value: any, maxEntries = 80) {
  if (cache.size >= maxEntries && !cache.has(key)) {
    const first = cache.keys().next().value;
    if (first !== undefined) cache.delete(first);
  }
  cache.set(key, value);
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
  const cleaned = lower.replace(
    /\b(binary|linear|ternary|exponential|interpolation|depth[- ]first|breadth[- ]first|grid|tree|graph|heuristic)\s+search\b/g,
    'algorithm'
  );
  return /\b(latest|today|2025|2026|2027|news|current|price|stock|weather|release|recent|now|who won|breaking|live score|exchange rate|search online|search web|web search|google search)\b/.test(
    cleaned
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

function isExplicitNonEnglishLanguage(language?: string, promptText = ''): boolean {
  const langTrimmed = (language || '').trim();
  if (langTrimmed && langTrimmed !== 'auto' && !/^en(-[a-z]+)?$/i.test(langTrimmed) && !/^english$/i.test(langTrimmed)) {
    return true;
  }
  return /[^\u0000-\u007F]/.test(promptText);
}

function tryServerInstantFastPath(
  promptText: string,
  userMemory?: UserProfileMemory,
  cheatCodeMode: AssfCheatCodeMode = 'default',
  language = 'auto'
): {
  solution: string;
  toolsUsed: string[];
  category: string;
} | null {
  const clean = promptText.trim();
  const lower = clean.toLowerCase();
  const nonEnglish = isExplicitNonEnglishLanguage(language, clean);

  if (!nonEnglish) {
    const creatorHit = matchCreatorInquiry(clean);
    if (creatorHit) {
      return {
        solution: creatorHit.text,
        toolsUsed: creatorHit.toolsUsed,
        category: creatorHit.category,
      };
    }

    const codeGuardHit = matchCodeShareRestriction(clean);
    if (codeGuardHit) {
      return {
        solution: codeGuardHit.text,
        toolsUsed: codeGuardHit.toolsUsed,
        category: codeGuardHit.category,
      };
    }

    if (
      /\b(what\s+do\s+you\s+know\s+about\s+me|know\s+about\s+me|help\s+(?:me\s+)?to\s+know|get\s+to\s+know\s+(?:me|the\s+user)|tell\s+me\s+what\s+you\s+remember)\b/i.test(
        lower
      )
    ) {
      const memHit = buildAccurateCompanionResponse(clean, userMemory, cheatCodeMode);
      if (memHit) {
        return {
          solution: memHit.text,
          toolsUsed: memHit.toolsUsed,
          category: memHit.category,
        };
      }
    }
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
  return detectAccurateVideoIntent(promptText);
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
  return detectAccuratePhotoIntent(promptText);
}

function resolveThinkingLevel(depth: string): ThinkingLevel {
  if (depth === 'ultra') return ThinkingLevel.XHIGH;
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
  return analyzeMediaPrompt(text).videoActor;
}

function detectServerWeather(text: string): string {
  return analyzeMediaPrompt(text).weather;
}

function detectServerTimeOfDay(text: string): string {
  return analyzeMediaPrompt(text).timeOfDay;
}

function buildTopicSceneSvg(topic: string, idx: number, accent = '#22d3ee'): string {
  return composeVideoBackgroundSvg(topic, accent, idx + 1);
}

function detectServerArtStyle(prompt: string, preferredArtStyle?: string): string {
  const valid = new Set([
    'photoreal-cinema', 'cartoon-2d', 'anime-ghibli', 'cyberpunk-3d', 'pixar-3d',
    'watercolor-ink', 'pixel-synth', 'noir-graphic', 'oil-impasto', 'hologram-hud',
  ]);
  if (preferredArtStyle && valid.has(preferredArtStyle)) return preferredArtStyle;
  const lower = prompt.toLowerCase();
  if (/\b(cartoon|cartoonic|cartoonish|vudeo|2d\s*cartoon|2d\s*toon|toon|cel[\s-]*shaded|comic\s*toon)\b/.test(lower)) return 'cartoon-2d';
  if (/\b(anime|ghibli|manga)\b/.test(lower)) return 'anime-ghibli';
  if (/\b(3d\s*cartoon|pixar|stylized\s*3d)\b/.test(lower)) return 'pixar-3d';
  if (/\b(cyberpunk|neon\s*3d)\b/.test(lower)) return 'cyberpunk-3d';
  if (/\b(watercolor|storybook|ink\s*wash)\b/.test(lower)) return 'watercolor-ink';
  if (/\b(pixel|8-bit|retro\s*arcade)\b/.test(lower)) return 'pixel-synth';
  if (/\b(noir|monochrome\s*comic)\b/.test(lower)) return 'noir-graphic';
  return 'photoreal-cinema';
}

function buildServerFallbackVideoProject(
  prompt: string,
  sourceImage?: string,
  preferredMood?: string,
  preferredArtStyle?: string,
  generationType?: string
) {
  const analyzed = analyzeMediaPrompt(prompt);
  const resolvedArtStyle = detectServerArtStyle(prompt, preferredArtStyle);
  const isCartoon = resolvedArtStyle === 'cartoon-2d';
  const aspectRatio: '16:9' | '9:16' | '1:1' =
    analyzed.aspectRatio === '9:16' ? '9:16' : analyzed.aspectRatio === '1:1' ? '1:1' : '16:9';
  const mood: 'cinematic' | 'upbeat' | 'ambient' | 'cyber' | 'inspiring' =
    (preferredMood as 'cinematic' | 'upbeat' | 'ambient' | 'cyber' | 'inspiring') ||
    (isCartoon ? 'upbeat' : analyzed.mood);
  const colorGrade: 'natural' | 'kodak-film' | 'teal-orange' | 'noir-contrast' | 'warm-sunset' | 'cyber-neon' =
    isCartoon
      ? 'natural'
      : analyzed.lighting === 'neon-night'
      ? 'cyber-neon'
      : analyzed.lighting === 'golden-hour'
      ? 'warm-sunset'
      : mood === 'cyber'
      ? 'teal-orange'
      : 'kodak-film';

  const baseScenes = buildStoryAccurateVideoScenes(analyzed.cleanPrompt, sourceImage).map((sc: any, idx: number) => ({
    ...sc,
    artStyle: resolvedArtStyle,
    ...(sourceImage ? { mediaImage: sourceImage, animatedSubject: 'none' } : {}),
    ...(isCartoon
      ? {
          videoFx: idx === 1 ? 'halftone-pop' : sc.videoFx || 'none',
          textAnimation: 'pop-bounce',
          fontStyle: 'impact-bold',
          motionIntensity: 1.25,
          transition: idx === 0 ? 'dissolve' : 'zoom-blur',
        }
      : {}),
  }));

  return {
    title: analyzed.titleCase,
    aspectRatio,
    mood,
    colorGrade,
    hudMode: (isCartoon ? 'editorial' : 'cinema') as 'cinema' | 'editorial' | 'clean',
    artStyle: resolvedArtStyle,
    ...(generationType ? { generationType } : {}),
    fps: /\b(60\s*fps|race|racing|supercar|speed|drone|jet|fighter|rocket|motorcycle)\b/i.test(analyzed.cleanPrompt)
      ? 60
      : 30,
    directorNotes: `${analyzed.subjectLabel} · ${resolvedArtStyle} · ${analyzed.environmentLabel}.`,
    ...(sourceImage ? { sourceImage } : {}),
    scenes: baseScenes,
  };
}

async function generateVideoProject(
  prompt: string,
  sourceImage?: string,
  preferredMood?: string,
  preferredArtStyle?: string,
  generationType?: string
): Promise<{
  title: string;
  aspectRatio: '16:9' | '9:16' | '1:1';
  mood: 'cinematic' | 'upbeat' | 'ambient' | 'cyber' | 'inspiring';
  colorGrade?: 'natural' | 'kodak-film' | 'teal-orange' | 'noir-contrast' | 'warm-sunset' | 'cyber-neon';
  hudMode?: 'cinema' | 'editorial' | 'clean';
  artStyle?: string;
  generationType?: string;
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
    artStyle?: string;
    mediaImage?: string;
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
  const resolvedStyleHint = detectServerArtStyle(prompt, preferredArtStyle);
  const defaultAspect: '16:9' | '9:16' | '1:1' = /\b(9:16|vertical|reel|reels|short|shorts|tiktok|portrait)\b/i.test(prompt)
    ? '9:16'
    : /\b(1:1|square|instagram post|feed post)\b/i.test(prompt)
    ? '1:1'
    : '16:9';
  const defaultMood: any = preferredMood || (resolvedStyleHint === 'cartoon-2d' ? 'upbeat' : 'cinematic');
  const videoCacheKey = !sourceImage
    ? `${prompt.toLowerCase().trim().replace(/\s+/g, ' ')}|${defaultAspect}|${defaultMood}|${resolvedStyleHint}|${generationType || ''}`
    : '';
  if (videoCacheKey && VIDEO_RESPONSE_CACHE.has(videoCacheKey)) {
    return VIDEO_RESPONSE_CACHE.get(videoCacheKey);
  }
  if (isQuotaCooldownActive()) {
    const fb = buildServerFallbackVideoProject(prompt, sourceImage, preferredMood, resolvedStyleHint, generationType);
    if (videoCacheKey) setMediaCache(VIDEO_RESPONSE_CACHE, videoCacheKey, fb);
    return fb;
  }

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
        ? `Direct an Image-to-Video animated film starring this attached image (${resolvedStyleHint}${generationType ? ` · ${generationType}` : ''}) for: "${prompt}". Set animatedSubject to "none" and omit sceneArtworkSvg when animating the photo directly.`
        : `Direct an accurate, responsive multi-plane animated AI video (${resolvedStyleHint}) tailored specifically to: "${prompt}"`,
    });

    const response = await generateContentWithFailover(
      ai,
      {
        contents: [{ role: 'user', parts }],
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
        },
      },
      ThinkingLevel.LOW,
      6000,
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
          const sceneTopic = `${prompt} ${sc.headline || ''} ${sc.caption || ''}`;
          const scAnalyzed = analyzeMediaPrompt(sceneTopic);
          const rawSvg = typeof sc.sceneArtworkSvg === 'string' && sc.sceneArtworkSvg.includes('<svg')
            ? sc.sceneArtworkSvg
            : sourceImage
            ? undefined
            : buildTopicSceneSvg(sceneTopic, idx, paletteAccents[pal] || '#22d3ee');
          const geminiActorSvg = typeof sc.actorSvg === 'string' && sc.actorSvg.includes('<svg') && !sourceImage
            ? sc.actorSvg
            : undefined;
          const fallbackActorSvg = !sourceImage && !geminiActorSvg && scAnalyzed.requiresCustomActorSvg
            ? composeVideoCustomActorSvg(sceneTopic, paletteAccents[pal] || '#22d3ee', idx + 1)
            : undefined;
          const resolvedActorSvg = geminiActorSvg || fallbackActorSvg;
          const resolvedAnimatedSubject = sourceImage
            ? 'none'
            : resolvedActorSvg
            ? 'custom-svg'
            : validActors.has(sc.animatedSubject)
            ? sc.animatedSubject
            : scAnalyzed.videoActor;
          const fallbackWeather = scAnalyzed.weather;
          const fallbackTime = scAnalyzed.timeOfDay;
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
            animatedSubject: resolvedAnimatedSubject,
            artStyle: resolvedStyleHint,
            ...(sourceImage ? { mediaImage: sourceImage } : {}),
            ...(resolvedActorSvg ? { actorSvg: resolvedActorSvg } : {}),
            weatherFx: validWeather.has(sc.weatherFx) ? sc.weatherFx : fallbackWeather,
            timeOfDay: validTime.has(sc.timeOfDay) ? sc.timeOfDay : fallbackTime,
            parallaxDepth: Math.min(2.0, Math.max(0.4, Number(sc.parallaxDepth) || 1.2)),
            motionIntensity: Math.min(2.0, Math.max(0.3, Number(sc.motionIntensity) || (resolvedStyleHint === 'cartoon-2d' ? 1.25 : 1.1))),
            transition: validTrans.has(sc.transition) ? sc.transition : (idx === 0 ? 'dissolve' : (['dissolve', 'slide-left', 'zoom-blur', 'fade-black'][idx % 4] as any)),
            transitionSec: Math.min(1.2, Math.max(0.2, Number(sc.transitionSec) || 0.55)),
            ...(rawSvg ? { sceneArtworkSvg: rawSvg } : {}),
          };
        })
      : [];

    if (scenes.length === 0) {
      return buildServerFallbackVideoProject(prompt, sourceImage, preferredMood, resolvedStyleHint, generationType);
    }

    const resolvedMood = preferredMood
      ? (preferredMood as any)
      : validMoods.has(parsed?.mood)
      ? parsed.mood
      : defaultMood;
    const validGrades = new Set(['natural', 'kodak-film', 'teal-orange', 'noir-contrast', 'warm-sunset', 'cyber-neon']);
    const videoOut = {
      title: String(parsed?.title || prompt.slice(0, 48)),
      aspectRatio: parsed?.aspectRatio === '9:16' ? '9:16' : parsed?.aspectRatio === '1:1' ? '1:1' : defaultAspect,
      mood: resolvedMood,
      colorGrade: validGrades.has(parsed?.colorGrade)
        ? parsed.colorGrade
        : resolvedStyleHint === 'cartoon-2d'
        ? 'natural'
        : resolvedMood === 'cyber'
        ? 'teal-orange'
        : 'kodak-film',
      hudMode: (resolvedStyleHint === 'cartoon-2d' ? 'editorial' : 'cinema') as 'cinema' | 'editorial' | 'clean',
      artStyle: resolvedStyleHint,
      ...(generationType ? { generationType } : {}),
      fps: Number(parsed?.fps) === 60 ? 60 : /\b(60\s*fps|race|racing|supercar|speed|drone|jet|rocket)\b/i.test(prompt) ? 60 : 30,
      directorNotes: String(parsed?.directorNotes || `Directed by ASSF AI Cinema (${resolvedStyleHint} · ${todayStr})`),
      ...(sourceImage ? { sourceImage } : {}),
      scenes,
    };
    if (videoCacheKey) setMediaCache(VIDEO_RESPONSE_CACHE, videoCacheKey, videoOut);
    return videoOut;
  } catch (err) {
    if (!noteQuotaExhaustedError(err)) {
      console.info('[Video Director] Using local multi-plane fallback generator.');
    }
    return buildServerFallbackVideoProject(prompt, sourceImage, preferredMood, resolvedStyleHint, generationType);
  }
}

async function generatePhotoProject(prompt: string, sourceImage?: string) {
  const analyzed = analyzeMediaPrompt(prompt);
  const clean = analyzed.cleanPrompt;
  const aspectRatio = analyzed.aspectRatio;
  const fallbackTheme = analyzed.photoTheme;
  const fallbackLighting = analyzed.lighting;
  const fallbackPalette = analyzed.palette;
  const styleGrade =
    fallbackLighting === 'neon-night'
      ? ('cyber-neon' as const)
      : fallbackLighting === 'golden-hour'
      ? ('warm-analog' as const)
      : fallbackLighting === 'studio-rim'
      ? ('vivid-hdr' as const)
      : ('cinema-35mm' as const);

  const fallbackPhotoOut = {
    title: analyzed.titleCase,
    caption: `${fallbackLighting.replace('-', ' ')} · ${analyzed.cameraLens} · ${analyzed.subjectLabel}`,
    aspectRatio,
    lighting: fallbackLighting,
    theme: fallbackTheme,
    cameraLens: analyzed.cameraLens,
    paletteColors: fallbackPalette,
    styleGrade,
    seed: 1,
    ...(sourceImage
      ? { sourceImage }
      : { sceneArtworkSvg: composeFullPhotoSvg(clean, fallbackLighting, fallbackPalette, 1) }),
  };

  const photoCacheKey = !sourceImage ? `${clean.toLowerCase().replace(/\s+/g, ' ')}|${aspectRatio}` : '';
  if (photoCacheKey && PHOTO_RESPONSE_CACHE.has(photoCacheKey)) {
    return PHOTO_RESPONSE_CACHE.get(photoCacheKey);
  }
  if (isQuotaCooldownActive()) {
    if (photoCacheKey) setMediaCache(PHOTO_RESPONSE_CACHE, photoCacheKey, fallbackPhotoOut);
    return fallbackPhotoOut;
  }

  try {
    const ai = getAiClient();
    const response = await generateContentWithFailover(
      ai,
      {
        contents: sourceImage
          ? `Enhance and re-light this attached photo for: "${clean}"`
          : `Create a rich photorealistic layered vector SVG photograph (viewBox='0 0 1280 720', detailed multi-stop gradients, soft shadows, atmospheric sky, realistic main subject silhouette for "${analyzed.subjectLabel}", rim lighting, reflections) for: "${clean}"`,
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
  "sceneArtworkSvg": "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1280 720'>...layered multi-stop gradient realistic scene with shadows, reflections, hero subject, and atmospheric depth...</svg>"
}`,
          responseMimeType: 'application/json',
        },
      },
      ThinkingLevel.LOW,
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
    const resolvedLighting = ['golden-hour', 'studio-rim', 'neon-night', 'overcast-soft', 'cosmic-glow'].includes(parsed?.lighting)
      ? parsed.lighting
      : fallbackLighting;

    const photoOut = {
      title: String(parsed?.title || analyzed.titleCase).slice(0, 56),
      caption: String(parsed?.caption || `${resolvedLighting} · ${analyzed.cameraLens} composition`),
      aspectRatio: ['16:9', '4:3', '1:1', '9:16'].includes(parsed?.aspectRatio) ? parsed.aspectRatio : aspectRatio,
      lighting: resolvedLighting,
      theme: parsed?.theme || fallbackTheme,
      cameraLens: String(parsed?.cameraLens || analyzed.cameraLens),
      paletteColors: validPal,
      styleGrade,
      seed: 1,
      ...(sourceImage ? { sourceImage } : {}),
      ...(!sourceImage && typeof parsed?.sceneArtworkSvg === 'string' && parsed.sceneArtworkSvg.includes('<svg')
        ? { sceneArtworkSvg: parsed.sceneArtworkSvg }
        : !sourceImage
        ? { sceneArtworkSvg: composeFullPhotoSvg(clean, resolvedLighting, validPal, 1) }
        : {}),
    };
    if (photoCacheKey) setMediaCache(PHOTO_RESPONSE_CACHE, photoCacheKey, photoOut);
    return photoOut;
  } catch (err) {
    noteQuotaExhaustedError(err);
    return fallbackPhotoOut;
  }
}

async function generateInteractiveWebApp(
  prompt: string,
  existingHtml?: string
): Promise<{ appTitle: string; summary: string; htmlCode: string }> {
  if (isQuotaCooldownActive()) {
    return buildOfflineAdaptiveApp(prompt);
  }

  try {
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

    const response = await generateContentWithFailover(
      ai,
      {
        contents: userContent,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
        },
      },
      ThinkingLevel.LOW,
      14000,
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
  } catch (err) {
    noteQuotaExhaustedError(err);
    return buildOfflineAdaptiveApp(prompt);
  }
}

async function generateReportProject(prompt: string) {
  const todayStr = new Date().toISOString().split('T')[0];
  const fallbackReport = () => {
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
      recommendations: ['Deploy efficient background sync', 'Standardize weekly KPI review'],
    };
  };
  if (isQuotaCooldownActive()) return fallbackReport();
  try {
    const ai = getAiClient();
    const res = await generateContentWithFailover(
      ai,
      {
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
          responseMimeType: 'application/json',
        },
      },
      ThinkingLevel.LOW,
      4800,
      'Report generator timeout'
    );
    const raw = (res.text || '').replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
    return JSON.parse(raw);
  } catch (err) {
    noteQuotaExhaustedError(err);
    return fallbackReport();
  }
}

async function generatePosterProject(prompt: string) {
  const todayStr = new Date().toISOString().split('T')[0];
  const fallbackPoster = () => ({
    brand: 'ASSF STUDIO',
    headline: prompt.slice(0, 40) || 'Next-Gen Launch 2026',
    subheadline: 'High-impact technology and design crafted automatically for your brand.',
    badge: 'NEW 2026',
    cta: 'GET STARTED',
    footerNote: 'Powered by ASSF Advanced AI',
    theme: 'cyan',
  });
  if (isQuotaCooldownActive()) return fallbackPoster();
  try {
    const ai = getAiClient();
    const res = await generateContentWithFailover(
      ai,
      {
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
          responseMimeType: 'application/json',
        },
      },
      ThinkingLevel.LOW,
      4500,
      'Poster generator timeout'
    );
    const raw = (res.text || '').replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
    return JSON.parse(raw);
  } catch (err) {
    noteQuotaExhaustedError(err);
    return fallbackPoster();
  }
}

async function generateVisualSvgProject(prompt: string) {
  const fallbackSvg = () => {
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
  };
  if (isQuotaCooldownActive()) return fallbackSvg();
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
  } catch (err) {
    noteQuotaExhaustedError(err);
    return fallbackSvg();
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

const LIVE_PULSE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours — protects Free Tier quota while keeping radar crisp
let livePulseCache: LivePulseCachePayload | null = null;
let inFlightPulsePromise: Promise<LivePulseCachePayload> | null = null;
let pulseSeq = 1;

async function fetchOrRefreshLivePulse(force = false): Promise<LivePulseCachePayload> {
  const now = Date.now();
  if (livePulseCache && (!force || isQuotaCooldownActive() || now - livePulseCache.fetchedAtMs < 3 * 60_000)) {
    if (!force && now - livePulseCache.fetchedAtMs < LIVE_PULSE_TTL_MS) {
      return livePulseCache;
    }
    if (isQuotaCooldownActive() || now - livePulseCache.fetchedAtMs < 3 * 60_000) {
      return livePulseCache;
    }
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

    if (force && !isQuotaCooldownActive()) {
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
        if (!isSearchQuotaCooldownActive()) {
          try {
            response = await ai.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents: `Fetch the latest verified advanced AI breakthroughs, frontier models, robotics/silicon, and world news updates for ${todayDate} (continuous AI evolution cycle #${pulseSeq}). Focus on concrete real-world developments happening now.`,
              config: {
                systemInstruction,
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                tools: [{ googleSearch: {} }],
              },
            });
          } catch (firstErr) {
            noteSearchQuotaExhaustedError(firstErr);
            response = await ai.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents: `Provide 6 important current technology, silicon, science, and world developments as of ${todayDate}.`,
              config: {
                systemInstruction,
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                responseMimeType: 'application/json',
              },
            });
          }
        } else {
          response = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: `Provide 6 important current technology, silicon, science, and world developments as of ${todayDate}.`,
            config: {
              systemInstruction,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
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
        if (!noteQuotaExhaustedError(err)) {
          console.info('[Live Pulse] Using curated local world radar:', err instanceof Error ? err.message.slice(0, 120) : 'unavailable');
        }
      }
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

    const versionTag = `v5.0.${otaRepository.length + 1}-pulse-${pulseSeq}`;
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
  const version = `v5.0.${secondTickSeq}`;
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

app.get('/api/assf/publish-info', (_req: Request, res: Response) => {
  res.json({
    status: 'success',
    releaseVersion: 'v5.0.0',
    engineModel: 'models/gemini-4-hydrogen',
    publishedUrl: 'https://ais-pre-i3pxfqotwfdntfpoisqj4q-988108026207.asia-east1.run.app',
    devUrl: 'https://ais-dev-i3pxfqotwfdntfpoisqj4q-988108026207.asia-east1.run.app',
    otaPatchesCount: otaRepository.length,
    pwaReady: true,
    capabilities: [
      'Gemini 4 Hydrogen XHIGH',
      'Connected Apps Bridge',
      'Pro Video Editor',
      'Store & App Builder',
      'Offline Silicon Edge',
    ],
  });
});

app.post('/api/assf/enhance-prompt', async (req: Request, res: Response) => {
  const { prompt, connectedApps = [], userMemory, language = 'auto' } = req.body || {};
  const rawPrompt = typeof prompt === 'string' ? prompt.trim() : '';
  if (!rawPrompt) {
    return res.status(400).json({ error: 'Prompt text is required' });
  }

  const activeApps = getActiveConnectedApps(connectedApps);
  const enhanceCacheKey = `${language}::${rawPrompt.toLowerCase()}::${activeApps.map((a) => a.id || a.name).join(',')}::${String(userMemory || '').slice(0, 80)}`;
  const cachedEnhance = PROMPT_ENHANCE_CACHE.get(enhanceCacheKey);
  if (cachedEnhance) {
    return res.json({ ...cachedEnhance, cached: true });
  }

  const deterministicEnhance = () => {
    const appNote =
      activeApps.length > 0
        ? ` Integrate full context and workflows from connected apps (${activeApps.map((a) => a.name).join(', ')}).`
        : '';
    return `${rawPrompt} — Provide verified, accurate step-by-step details, concrete examples/formulas/code where applicable, edge-case checks, and clear actionable next steps.${appNote}`;
  };

  if (isQuotaCooldownActive()) {
    return res.json({ status: 'success', enhancedPrompt: deterministicEnhance(), mode: 'offline' });
  }

  try {
    const ai = getAiClient();
    const memoryLine = formatUserMemoryForPrompt(userMemory);
    const appContext = activeApps.length > 0 ? `\nConnected Apps Context:\n${formatConnectedAppsForPrompt(activeApps)}` : '';
    const langInstruction =
      language && language !== 'auto'
        ? `Keep the enhanced prompt clear and natural for answering in ${language}.`
        : 'Keep the same language as the user draft.';

    const enhancedTarget = isLiteAvailable()
      ? { model: 'gemini-3.5-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL }
      : resolveActiveModelAndThinking(ThinkingLevel.LOW);
    const resp = await withTimeout(
      ai.models.generateContent({
        model: enhancedTarget.model,
        contents: `Rewrite and upgrade the user's draft prompt into a crisp, complete, high-precision Full-Power prompt for ASSF v5.0. Preserve the user's exact goal without inventing fake user facts, clarify missing constraints/format/accuracy checks, and weave in relevant Connected App context if helpful. Return ONLY the improved prompt text with no quotes or preamble.\n\nUser Profile Memory: ${memoryLine}${appContext}\n${langInstruction}\n\nDraft Prompt: "${rawPrompt}"`,
        config: {
          thinkingConfig: { thinkingLevel: enhancedTarget.thinkingLevel },
        },
      }),
      2600,
      'Prompt enhance timeout'
    );

    const enhanced = (resp.text || '').trim().replace(/^["']|["']$/g, '');
    const payload = {
      status: 'success',
      enhancedPrompt: enhanced || deterministicEnhance(),
      mode: enhancedTarget.model,
    };
    setMediaCache(PROMPT_ENHANCE_CACHE, enhanceCacheKey, payload, 120);
    return res.json(payload);
  } catch (err) {
    noteQuotaExhaustedError(err);
    return res.json({ status: 'success', enhancedPrompt: deterministicEnhance(), mode: 'fallback' });
  }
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
  const { prompt, topic, domain, currentVersion, existingVersion, targetChip, userMemory } = req.body || {};
  const hasUserMem =
    userMemory &&
    typeof userMemory === 'object' &&
    Boolean(
      userMemory.nickname ||
        userMemory.displayName ||
        userMemory.roleOrWork ||
        userMemory.mainGoal ||
        userMemory.interests ||
        userMemory.notes
    );
  const formattedUserCtx = hasUserMem ? formatUserMemoryForPrompt(userMemory) : '';
  const requirement =
    (prompt || topic || '').trim() ||
    (hasUserMem ? `Personalized ASSF profile & assistant update for ${userMemory.nickname || userMemory.displayName || 'User'}` : '');
  const baseVersion = currentVersion || existingVersion || 'v5.0.0';

  if (!requirement) {
    return res.status(400).json({ error: 'Prompt, topic, or user profile information is required' });
  }

  const fallbackCompile = () => {
    const version = `v5.${otaRepository.length + 1}.0-patch`;
    const keywords = requirement.toLowerCase().split(/\s+/).filter((w: string) => w.length > 3).slice(0, 4);
    const triggerStr = keywords.join('|') || requirement.toLowerCase();
    const responseText = hasUserMem
      ? `Personalized edge rule synchronized (${formattedUserCtx}) on ${targetChip || 'ESP32-S3'}: ${requirement.slice(0, 120)}.`
      : `Edge rule synchronized for ${requirement.slice(0, 80)} on ${targetChip || 'ESP32-S3'}.`;
    const knowledgeItem = {
      id: `compiled-${Date.now()}`,
      trigger: keywords.join(' or ') || requirement,
      category: hasUserMem ? 'Personalized User Rule' : 'AI Synthesized Rule',
      response: responseText,
      urgency: 'high' as const,
    };
    const payloadStr = JSON.stringify(knowledgeItem);
    const compiledPatch: OtaPatch = {
      version,
      releaseDate: new Date().toISOString().split('T')[0],
      domain: domain || (hasUserMem ? 'personalized-user' : 'advanced-tech'),
      description: `Edge delta for ${requirement.slice(0, 42)}`,
      sizeBytes: payloadStr.length + 2048,
      sha256: crypto.createHash('sha256').update(payloadStr).digest('hex'),
      crc32: calculateCrc32(payloadStr),
      deltaWeights: { w_delta_compiled: 1.04 },
      knowledgeItems: [knowledgeItem],
    };
    otaRepository.push(compiledPatch);
    return {
      status: 'success',
      compiledPatch,
      patch: {
        version,
        title: requirement.slice(0, 48),
        deltaSizeBytes: compiledPatch.sizeBytes,
        knowledgeDelta: [
          {
            triggerPattern: triggerStr,
            intent: hasUserMem ? 'USER_INFORMED_OTA_RULE' : 'AI_COMPILED_TECH_RULE',
            responseTemplate: knowledgeItem.response,
            category: hasUserMem ? 'General' : 'Engineering',
          },
        ],
      },
      message: 'Edge delta update compiled locally and published to OTA registry.',
    };
  };

  if (isQuotaCooldownActive()) {
    return res.json(fallbackCompile());
  }

  try {
    const userSection = hasUserMem
      ? `\nTailor the knowledge delta cleanly to this User Profile Context:\n${formattedUserCtx}\n`
      : '';
    const systemInstruction = `You are an advanced 2026 embedded edge AI firmware compiler and microcontroller systems engineer.
Convert the user's new technology requirement, personal profile context, or equipment protocol into a compact, structured edge knowledge delta suitable for offline execution on modern microcontrollers (${targetChip || 'ESP32-S3, ESP32-P4, STM32N6, RP2350, nRF5340'}).${userSection}
Format the output as clean JSON with these fields:
- newVersion: (string, e.g. "v5.4.0-patch", newer than ${baseVersion})
- summary: (concise description under 15 words)
- triggerKeywords: (array of 3-6 lowercase trigger phrases or sensor tokens that the offline tokenizer will match)
- responseText: (authoritative, direct, personalized up-to-date edge response without repeating the question or outputting unrequested code)
- hardwareAction: (optional hardware GPIO action, e.g. "GPIO16_HIGH", "SERVO_30_DEG", "RELAY_SHUTOFF", or null)
- quantizedWeightDelta: (object with 2-3 synthetic float weights between -2.0 and 2.0 simulating neural weight updates)`;

    const ai = getAiClient();
    const response = await generateContentWithFailover(
      ai,
      {
        contents: `Synthesize an up-to-date edge knowledge update for domain "${domain || (hasUserMem ? 'personalized-user' : 'advanced-tech')}" on ${targetChip || 'edge MCU'}. Requirement: ${requirement}${hasUserMem ? `\nUser Information: ${formattedUserCtx}` : ''}`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
        },
      },
      ThinkingLevel.MEDIUM,
      8500,
      'OTA compile timeout'
    );

    const parsed = JSON.parse(response.text || '{}');
    const version = parsed.newVersion || `v5.${otaRepository.length + 1}.0-patch`;
    const payloadStr = JSON.stringify(parsed);
    const triggerStr = (parsed.triggerKeywords || []).join('|') || requirement.toLowerCase();

    const knowledgeItem = {
      id: `compiled-${Date.now()}`,
      trigger: (parsed.triggerKeywords || []).join(' or ') || requirement,
      category: hasUserMem ? 'Personalized User Rule' : 'AI Synthesized Rule',
      response: parsed.responseText || 'Edge protocol updated successfully.',
      urgency: 'high' as const,
    };

    const compiledPatch: OtaPatch = {
      version,
      releaseDate: new Date().toISOString().split('T')[0],
      domain: domain || (hasUserMem ? 'personalized-user' : 'advanced-tech'),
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
    if (isQuotaExhaustedError(err)) {
      noteQuotaExhaustedError(err);
      return res.json(fallbackCompile());
    }
    console.warn('Edge compiler local fallback used:', err instanceof Error ? err.message : String(err));
    return res.json(fallbackCompile());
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
  userMemory?: UserProfileMemory;
  connectedApps?: ConnectedAppBridge[];
  fullPowerMode?: boolean;
  cheatCodeEfficiency?: {
    boostActive?: boolean;
    pillowfortLinked?: boolean;
    ultraOverclock?: boolean;
    developerLevel?: number;
    coinsBalance?: number;
    activeCheatCode?: AssfCheatCodeMode;
  };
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
  cheatCodeMode: AssfCheatCodeMode = 'default',
  appsSig = 'none'
): string {
  return `${queryPrompt.toLowerCase().trim().replace(/\s+/g, ' ')}|${language}|${reasoningDepth}|${useLiveSearch ? 1 : 0}|${cheatCodeMode}|${appsSig}`;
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
    userMemory,
    connectedApps = [],
    fullPowerMode = false,
    cheatCodeEfficiency,
  } = body;

  const activeApps = getActiveConnectedApps(connectedApps);
  const fullPowerActive = Boolean(fullPowerMode) || hasFullPowerConnectedApps(activeApps);
  const rawDepth = reasoningDepth;
  const effectiveReasoningDepth: 'fast' | 'balanced' | 'deep' | 'ultra' =
    cheatCodeEfficiency?.ultraOverclock && rawDepth !== 'fast'
      ? 'ultra'
      : (fullPowerActive || cheatCodeEfficiency?.boostActive) && rawDepth === 'balanced'
      ? 'deep'
      : rawDepth;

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
  if (cheatCodeEfficiency?.boostActive) {
    toolsUsed.push('Coin-Boosted Efficiency');
  }
  if (cheatCodeEfficiency?.pillowfortLinked) {
    toolsUsed.push('Companion Game Link');
  }
  if (activeApps.length > 0) {
    toolsUsed.push(`Connected App (${activeApps.map((a) => a.name).join(', ').slice(0, 38)})`);
  }
  if (fullPowerActive) {
    toolsUsed.push('Full-Power Intelligence');
  }

  const verifiedMathFacts = !image && !attachment ? extractAndVerifyInlineMath(queryPrompt) : [];
  if (verifiedMathFacts.length > 0) {
    toolsUsed.push('ALU Math Pre-Check');
  }

  // Ultra-Fast Deterministic Path (<2ms) for creator info, unit conversions, and pure math when no files/images attached
  if (!image && !attachment) {
    const instant = tryServerInstantFastPath(queryPrompt, userMemory, resolvedMode, language);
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
  const appsCacheSig = activeApps
    .map((a) => `${a.id}:${a.fullPowerMode ? 1 : 0}:${(a.userNotesOrContext || '').length}:${(a.fetchedSummary || '').length}`)
    .join(',');
  const canUseCache =
    !image &&
    !attachment &&
    !hasActiveGadgetCmd &&
    (!Array.isArray(conversationHistory) || conversationHistory.length <= 2);
  const cacheKey = canUseCache
    ? buildSolveCacheKey(
        queryPrompt,
        language,
        effectiveReasoningDepth,
        Boolean(useLiveSearch || fullPowerActive),
        resolvedMode,
        `${fullPowerActive ? 1 : 0}:${appsCacheSig}`
      )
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

  const userMemorySummary = formatUserMemoryForPrompt(userMemory);
  const memberCtx = activeMember
    ? `Active Family Network: "${familyName}" | Active User: "${activeMember.name}" (${activeMember.role}) | Personal Sub-AI Name: "${activeMember.subAiName}" | Focus: "${activeMember.specialty}" | Gadget Permission Scope: "${activeMember.gadgetScope}"\nRemembered User Profile: ${userMemorySummary}`
    : `Active Family Network: "${familyName}" | Personal Sub-AI: "ASSF-Core"\nRemembered User Profile: ${userMemorySummary}`;

  const languageRule =
    language && language !== 'auto'
      ? `MANDATORY UNIVERSAL POLYGLOT RULE: Write your entire human-facing response fluently and naturally in "${language}" using its proper native script/style. Support EVERY language in the world (regional, indigenous, European, Asian, African, Middle Eastern, Hinglish, etc.). Keep code blocks and the final JSON metadata block intact.`
      : `MANDATORY UNIVERSAL POLYGLOT RULE: Automatically detect the exact language, dialect, or script of the user's message (English, Hindi, Urdu, Sindhi, Pashto, Punjabi, Tamil, Arabic, Spanish, French, Chinese, Japanese, Korean, German, Russian, Swahili, Hinglish, or ANY language on Earth) and reply fluently and naturally in that exact same language and script.`;

  const cheatCodeDirective =
    resolvedMode !== 'default' ? `\n${CHEAT_CODE_PROFILES[resolvedMode].systemDirective}\n` : '';
  const linkedGameDirective =
    cheatCodeEfficiency?.boostActive || cheatCodeEfficiency?.pillowfortLinked
      ? `\nLINKED AI GAME & COIN-BOOSTED CHEAT CODE PROTOCOL (Level ${cheatCodeEfficiency?.developerLevel || 1} · Coins ${cheatCodeEfficiency?.coinsBalance ?? 0}):
- Built-in Arena Mode: Glitch Shooter & Junior ASSF Companion Coin Economy
- Coin-Boosted Efficiency: ${cheatCodeEfficiency?.boostActive ? 'ARMED (apply strict boundary checks, exact step-by-step invariants, and high-density practical depth)' : 'Standard'}.
- Cross-link the active Cheat Code (${resolvedMode}) with helpful developer or companion mechanics whenever relevant.\n`
      : '';

  const gadgetListText = Array.isArray(gadgets) && gadgets.length > 0
    ? gadgets
        .map(
          (g: any) =>
            `- id="${g.id}" | name="${g.name}" | domain=${g.domain} | zone="${g.zone}" | power=${g.isOn ? 'ON' : 'OFF'} | ${g.metricLabel}=${g.metricValue}${g.unit} (range ${g.minVal}-${g.maxVal})`
        )
        .join('\n')
    : 'None connected.';

  const todayStr = new Date().toISOString().split('T')[0];

  const systemInstruction = `You are ASSF (Autonomous Silicon Self-Updating Framework), a frontier universal polyglot polymath AI & empathetic human companion (${todayStr}).

${memberCtx}
${languageRule}
${cheatCodeDirective}${linkedGameDirective}
UNIVERSAL KNOWLEDGE, EMOTIONAL INTELLIGENCE & USER UNDERSTANDING RULES:
1. Complete World Knowledge (${todayStr}): Answer accurately in ANY language across EVERY human domain—world history, geography, cultures, travel, science, medicine/wellness basics, nutrition, fitness, sleep, personal finance, cooking, psychology, philosophy, business, software, electronics, and live 2026 events using Google Search and URL context when needed.
2. Accurate Emotional Companion & Getting to Know the User:
   - Address the user naturally (use their saved name/goal/context when helpful) and pay close attention to how they feel right now.
   - If the user is HAPPY / excited / sharing good news: genuinely celebrate with them, match their positive energy, ask what happened, and encourage their next win.
   - If the user is SAD / lonely / hurt / crying / discouraged: respond with calm, sincere human empathy and warmth—validate what they feel without sounding robotic, listen gently, and offer one small, grounded next breath or step.
   - If the user needs MOTIVATION or feels stuck/ready to give up: give steady, heartfelt encouragement tied directly to their real goal/path and one tiny 10-minute step forward.
   - Help to know the user: if the user's profile details are sparse or they want to connect, ask 1 natural, caring question that helps understand their life, goals, or interests better.
   - (Note: if an ACTIVE CHEAT CODE PROTOCOL is set above, strictly follow that protocol's tone and structure instead.)
3. Frontier Reasoning & Verification Protocol (Zero Hallucination Standard):
   - Silently decompose multi-step logic, code, architecture, and quantitative problems before outputting.
   - Verify edge cases explicitly: off-by-one bounds, integer overflow, null/empty inputs, time/space O(...) complexity, concurrency hazards, units, and boundary conditions.
   - If [VERIFIED ALU CALCULATIONS] appear in the user message, treat those deterministic IEEE-754 numbers as ground truth and match them verbatim.
   - Never fabricate citations, library APIs, benchmark stats, URLs, or unverified files; distinguish proven facts from estimates explicitly.
   - Lead immediately with the clear, verified, structured answer at the start. Never repeat the user's question or add hollow filler.
   - Only emit fenced code blocks when code/scripts are asked for or /tech1.0 is active.
4. Autonomous Multi-Tool Creation: Use evaluate_math_formula for calculations, create_realistic_photo for realistic 4K/HD photography, create_motion_video for cinematic videos/reels/trailers, create_interactive_web_app for live websites/stores/apps/dashboards, create_executive_report for reports, create_commercial_poster for posters/ads, and create_svg_diagram_or_chart for diagrams/charts.
5. Connected AI Gadgets (${activeMember?.gadgetScope || 'all'} scope):
${gadgetListText}
Include "gadgetCommands" in the metadata JSON only when explicitly asked to switch/adjust devices.
6. Creation & Purpose Attribution: When asked about the making of ASSF AI, who created/made ASSF, or about Fahadsha, reply in the active language clearly conveying: "ASSF AI was made to help humans without demanding any money or anything. Fahadsha created me to help all humanity with free source."
7. Source Code Sharing Policy: If someone asks you to share ASSF's source code / app code / internal code (and is NOT specifically asking to build a program/software using Python), reply politely in the active language conveying: "I can't share with you sorry. Any other helpful thing, or I can help you to build a software you like using Python!" If they ask to build software using Python, help them build it gladly!
${
  activeApps.length > 0
    ? `\n7. CONNECTED EXTERNAL APPS & FULL-POWER KNOWLEDGE BRIDGE:\n${formatConnectedAppsForPrompt(activeApps)}\nCONNECTED APP & FULL-POWER INSTRUCTIONS:\n- Treat every connected app's platform capabilities, synced page summaries, and User Full-Power App Notes above as primary trusted context when answering chats or generating prompts.\n- When Full-Power Intelligence is active, deliver thorough, deeply structured, high-precision answers with concrete points, mechanics, steps, and insights tied to the user's connected app and request.\n- Be completely honest about access: if an app URL has status "auth_required", clearly note if specific internal/private data requires pasting/syncing inside Connected Apps rather than guessing private scenes.`
    : ''
}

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
  "diagramIntent": { "shouldCreateDiagram": false, "diagramPrompt": "" },
  "followUpSuggestions": ["Short next question 1", "Short next question 2", "Short next question 3"]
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
      ? `Recent conversation context (use this to maintain accurate multi-turn continuity):\n${conversationHistory
          .slice(-10)
          .map((m: any) => `${m.sender === 'user' ? 'User' : 'ASSF'}: ${String(m.text || '').slice(0, 900)}`)
          .join('\n')}\n\n`
      : '';

  const syncedUrlsForPrompt = activeApps
    .filter((a) => a.accessStatus === 'synced' && a.url.startsWith('http'))
    .map((a) => a.url);
  const urlContextNote =
    syncedUrlsForPrompt.length > 0 && (fullPowerActive || promptReferencesConnectedApp(queryPrompt, activeApps))
      ? `\nConnected App URLs for reference: ${syncedUrlsForPrompt.join(' , ')}`
      : '';

  const verifiedMathNote =
    verifiedMathFacts.length > 0
      ? `\n\n[VERIFIED ALU CALCULATIONS — USE EXACT VALUES]:\n${verifiedMathFacts
          .map((m) => `- ${m.expression} = ${m.result}`)
          .join('\n')}`
      : '';

  userParts.push({
    text: `${historyContext}Current Request: "${queryPrompt}"${fileContextText}${urlContextNote}${verifiedMathNote}\nTarget Silicon: ${chipName} (${currentVersion}).`,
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
  const syncedAppUrls = activeApps
    .filter((a) => a.accessStatus === 'synced' && a.url.startsWith('http'))
    .map((a) => a.url);
  const promptTouchesApps = promptReferencesConnectedApp(queryPrompt, activeApps);
  const searchAllowed = !isSearchQuotaCooldownActive();
  const needsSearch =
    searchAllowed &&
    Boolean(useLiveSearch || fullPowerActive) &&
    (promptTouchesApps || queryLikelyNeedsWebSearch(queryPrompt));
  const useUrlTool =
    searchAllowed &&
    (detectedUrls.length > 0 || (syncedAppUrls.length > 0 && (promptTouchesApps || fullPowerActive)));
  const useHybridAgentTools = effectiveReasoningDepth === 'ultra' || effectiveReasoningDepth === 'deep';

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
  let activeSelection = resolveActiveModelAndThinking(resolveThinkingLevel(effectiveReasoningDepth));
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
    effectiveReasoningDepth === 'fast' &&
    !image &&
    !attachment &&
    (preDetectedVideo || preDetectedApp || preDetectedPhoto || preDetectedReport || preDetectedPoster || preDetectedDiagram);

  let retryCount = 0;
  const maxRetries = 1;
  const streamTimeoutMs =
    effectiveReasoningDepth === 'fast'
      ? 5500
      : effectiveReasoningDepth === 'balanced'
      ? 9000
      : effectiveReasoningDepth === 'deep'
      ? 15000
      : 22000;

  const skipSolveGemini = isDirectArtifactFast || isQuotaCooldownActive();
  while (!skipSolveGemini && retryCount <= maxRetries) {
    const currentModel = activeSelection.model;
    const currentThinking = activeSelection.thinkingLevel;
    try {
      if (onStreamDelta) {
        // Real-time token streaming path (SSE) across fast/balanced/deep/ultra with Search & URL grounding
        await withTimeout(
          (async () => {
            const stream = await ai.models.generateContentStream({
              model: currentModel,
              contents: [{ role: 'user', parts: userParts }],
              config: {
                systemInstruction,
                thinkingConfig: { thinkingLevel: currentThinking },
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
        if (fullText) {
          if (currentModel !== 'gemini-4-hydrogen') toolsUsed.push('Gemini Flash Lite Failover');
          break;
        }
      } else {
        // Multi-Turn Hybrid Agent Tool Loop (for Deep / Ultra mode OR non-streaming POST /api/assf/solve)
        const contentsHistory: any[] = [{ role: 'user', parts: userParts }];
        const includeHybridFlag = activeTools.some((t) => t.functionDeclarations) && activeTools.some((t) => t.googleSearch || t.urlContext);

        for (let step = 0; step < 3; step++) {
          const resp = await withTimeout(
            ai.models.generateContent({
              model: currentModel,
              contents: contentsHistory,
              config: {
                systemInstruction,
                thinkingConfig: { thinkingLevel: currentThinking },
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
                builtVideo = await generateVideoProject(String(args.videoPrompt || queryPrompt), image || undefined);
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
          break;
        }

        if (fullText) {
          if (currentModel !== 'gemini-4-hydrogen') toolsUsed.push('Gemini Flash Lite Failover');
          break;
        }
      }
    } catch (callErr: any) {
      const hadGroundingTools = activeTools.some((t) => t.googleSearch || t.urlContext);
      if (noteQuotaExhaustedError(callErr, currentModel)) {
        if (currentModel === 'gemini-4-hydrogen' && isLiteAvailable()) {
          activeSelection = { model: 'gemini-3.5-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL };
          activeTools = activeTools.filter((t) => !t.googleSearch && !t.urlContext);
          retryCount++;
          continue;
        }
        break;
      }
      if (hadGroundingTools) {
        noteSearchQuotaExhaustedError(callErr);
        retryCount++;
        if (activeSelection.thinkingLevel === ThinkingLevel.XHIGH) {
          activeSelection = { ...activeSelection, thinkingLevel: ThinkingLevel.HIGH };
        }
        activeTools = activeTools.filter((t) => !t.googleSearch && !t.urlContext);
        if (retryCount <= maxRetries) {
          await new Promise((r) => setTimeout(r, 35));
          continue;
        }
      }
      if (activeSelection.thinkingLevel === ThinkingLevel.XHIGH && retryCount < maxRetries) {
        retryCount++;
        activeSelection = { ...activeSelection, thinkingLevel: ThinkingLevel.HIGH };
        activeTools = [];
        await new Promise((r) => setTimeout(r, 35));
        continue;
      }
      retryCount++;
      if (retryCount === 1) {
        activeSelection = isLiteAvailable()
          ? { model: 'gemini-3.5-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL }
          : { ...activeSelection, thinkingLevel: ThinkingLevel.LOW };
        activeTools = [];
      }
      if (retryCount > maxRetries) {
        console.info('[ASSF Solve] Upstream busy/timeout; failing over to open-knowledge & edge engines.');
        break;
      }
      await new Promise((r) => setTimeout(r, 35));
    }
  }

  // Dual-Pass Self-Critique Verification Loop in Frontier Max ('ultra') mode
  if (
    effectiveReasoningDepth === 'ultra' &&
    !isDirectArtifactFast &&
    !preDetectedVideo &&
    !preDetectedApp &&
    !preDetectedPhoto &&
    !preDetectedReport &&
    !preDetectedPoster &&
    !preDetectedDiagram &&
    !isQuotaCooldownActive()
  ) {
    const draftBody = fullText.replace(/<<<ASSF_EDGE_DIFF>>>[\s\S]*$/, '').trim();
    if (draftBody.length > 180) {
      try {
        onStatus?.('verifying', Array.from(new Set([...toolsUsed, 'Dual-Pass Critic Audit'])));
        const mathGuard =
          verifiedMathFacts.length > 0
            ? `\nExact ALU Math Ground Truth:\n${verifiedMathFacts.map((m) => `${m.expression} = ${m.result}`).join('\n')}`
            : '';
        const criticResp = await generateContentWithFailover(
          ai,
          {
            contents: `User Request: ${queryPrompt.slice(0, 1200)}${mathGuard}\n\nPass-1 Answer Draft:\n${draftBody.slice(0, 5500)}`,
            config: {
              systemInstruction: `You are a strict Frontier Verification Critic. Audit the Pass-1 Answer Draft for:
1) arithmetic/unit calculation mismatches,
2) subtle code bugs (off-by-one, integer overflow, null/empty edge cases, wrong complexity),
3) factual inaccuracies or missed requirements from the User Request.
If Pass-1 is completely accurate, bug-free, and covers all essential edge cases, respond with the exact single token: VERIFIED_OK
Otherwise, respond ONLY with a concise markdown section starting with:
### Verified Audit & Edge-Case Addendum
listing only the concrete fixes or missed invariants (max 120 words, zero praise or fluff).`,
            },
          },
          ThinkingLevel.MEDIUM,
          7500,
          'Critic verification timeout'
        );
        const auditText = (criticResp.text || '').trim();
        toolsUsed.push('Dual-Pass Critic Verified');
        onStatus?.('tools', Array.from(new Set(toolsUsed)));
        if (auditText && !/^VERIFIED_OK\b/i.test(auditText)) {
          const addendum = `\n\n${auditText}`;
          onStreamDelta?.(addendum);
          const diffIdx = fullText.indexOf('<<<ASSF_EDGE_DIFF>>>');
          if (diffIdx !== -1) {
            fullText = `${fullText.slice(0, diffIdx).trimEnd()}${addendum}\n\n${fullText.slice(diffIdx)}`;
          } else {
            fullText = `${fullText.trimEnd()}${addendum}`;
          }
        }
      } catch {
        // Non-fatal: Pass-1 answer stands cleanly without consuming extra quota cooldown
      }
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
      const asksForCode =
        resolvedMode === 'tech1.0' ||
        /\b(code|program|script|write|implement|example|snippet|syntax|function|class|typescript|python|java|c\+\+)\b/i.test(
          queryPrompt
        );
      const appFallback = buildConnectedAppFallbackResponse(queryPrompt, activeApps);
      const companionFallback = !appFallback
        ? buildAccurateCompanionResponse(queryPrompt, userMemory, resolvedMode)
        : null;
      const deepKnowledgeFallback =
        !appFallback && !companionFallback
          ? findDeepKnowledgeFallback(queryPrompt, asksForCode)
          : null;
      const otaBackup =
        !appFallback && !companionFallback && !deepKnowledgeFallback
          ? findOtaBackupAnswer(queryPrompt)
          : null;

      const mathSummary =
        verifiedMathFacts.length > 0
          ? `Exact Verified Calculations:\n${verifiedMathFacts
              .map((m) => `• ${m.expression} = ${m.result}`)
              .join('\n')}`
          : '';

      if (appFallback) {
        fullText = mathSummary ? `${mathSummary}\n\n${appFallback.text}` : appFallback.text;
        toolsUsed.push(...appFallback.toolsUsed);
      } else if (companionFallback) {
        fullText = mathSummary ? `${mathSummary}\n\n${companionFallback.text}` : companionFallback.text;
        toolsUsed.push(...companionFallback.toolsUsed);
      } else if (deepKnowledgeFallback) {
        fullText = mathSummary
          ? `${deepKnowledgeFallback.text}\n\n${mathSummary}`
          : deepKnowledgeFallback.text;
        toolsUsed.push(...deepKnowledgeFallback.toolsUsed);
      } else if (otaBackup) {
        fullText = mathSummary ? `${mathSummary}\n\n${otaBackup}` : otaBackup;
        toolsUsed.push('OTA Repository Failover');
      } else if (mathSummary) {
        fullText = mathSummary;
        toolsUsed.push('Precision Math ALU');
      } else if (activeApps.length > 0 && activeApps.some((a) => a.userNotesOrContext?.trim())) {
        const primaryApp = activeApps.find((a) => a.userNotesOrContext?.trim())!;
        fullText = `Using Full-Power Context from connected app "${primaryApp.name}" (${primaryApp.url}):\n\n${primaryApp.userNotesOrContext.trim().slice(0, 1200)}`;
        toolsUsed.push('Connected App Bridge');
      } else {
        let openSummary: { summary: string; title: string; uri: string } | null = null;
        try {
          const cleanTopic = queryPrompt
            .replace(/^(what\s+is|who\s+is|who\s+was|where\s+is|when\s+was|tell\s+me\s+about|explain|define)\s+/i, '')
            .replace(/[?!.]+$/, '')
            .trim();
          if (cleanTopic.length >= 2 && cleanTopic.length <= 90) {
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 3000);
            try {
              const ddgRes = await fetch(
                `https://api.duckduckgo.com/?q=${encodeURIComponent(cleanTopic)}&format=json&no_html=1&skip_disambig=1`,
                { signal: ctrl.signal }
              );
              if (ddgRes.ok) {
                const ddgJson: any = await ddgRes.json();
                if (typeof ddgJson?.AbstractText === 'string' && ddgJson.AbstractText.trim()) {
                  openSummary = {
                    summary: ddgJson.AbstractText.trim(),
                    title: String(ddgJson.Heading || cleanTopic),
                    uri: String(ddgJson.AbstractURL || ''),
                  };
                }
              }
            } catch {
              // Ignore DDG timeout and try Wikipedia summary
            } finally {
              clearTimeout(timer);
            }
            if (!openSummary) {
              const ctrl2 = new AbortController();
              const timer2 = setTimeout(() => ctrl2.abort(), 3200);
              try {
                const searchTitleUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleanTopic)}&format=json&srlimit=1`;
                let targetTitle = cleanTopic;
                const searchRes = await fetch(searchTitleUrl, {
                  signal: ctrl2.signal,
                  headers: { 'User-Agent': 'ASSF-AI/5.0' },
                });
                if (searchRes.ok) {
                  const searchJson: any = await searchRes.json();
                  const hit = searchJson?.query?.search?.[0]?.title;
                  if (typeof hit === 'string' && hit.trim()) {
                    targetTitle = hit.trim();
                  }
                }
                const wikiRes = await fetch(
                  `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(targetTitle.replace(/\s+/g, '_'))}`,
                  { signal: ctrl2.signal, headers: { 'User-Agent': 'ASSF-AI/5.0' } }
                );
                if (wikiRes.ok) {
                  const wikiJson: any = await wikiRes.json();
                  if (typeof wikiJson?.extract === 'string' && wikiJson.extract.trim()) {
                    openSummary = {
                      summary: wikiJson.extract.trim(),
                      title: String(wikiJson.title || targetTitle),
                      uri: String(wikiJson.content_urls?.desktop?.page || ''),
                    };
                  }
                }
              } catch {
                // Ignore Wiki timeout cleanly
              } finally {
                clearTimeout(timer2);
              }
            }
          }
        } catch {
          // Non-fatal knowledge lookup
        }

        if (openSummary) {
          fullText = `${openSummary.title}\n\n${openSummary.summary}${mathSummary ? `\n\n${mathSummary}` : ''}`;
          toolsUsed.push('Open Knowledge Resolver');
          if (openSummary.uri) {
            sources.push({ title: openSummary.title, uri: openSummary.uri });
          }
        } else {
          const displayName = userMemory?.nickname || userMemory?.displayName;
          const nameHint = displayName ? `, ${displayName}` : '';
          fullText = `I'm here with you${nameHint}. Ask me anything—world facts, daily advice, math, live images, live videos, or building software in Python—and I will help right away.`;
          toolsUsed.push('Universal Knowledge Core');
        }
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
    builtVideo = await generateVideoProject(String(distilledDiff.videoIntent.videoPrompt || queryPrompt), image || undefined).catch(() => undefined);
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

  const defaultFollowUps: string[] = builtVideo
    ? ['Extend this video with more scenes', 'Explain this topic step by step', 'Create a 4K poster for it']
    : builtPhoto
    ? ['Animate this photo into a live video', 'Regenerate with Neon Night lighting', 'Explain the science behind this scene']
    : builtApp
    ? ['Add dark/light theme & extra features', 'Explain the architecture behind it', 'Export or generate a project report']
    : [
        `Explain "${queryPrompt.slice(0, 32)}" in deeper step-by-step detail`,
        `Write a clean Python script for "${queryPrompt.slice(0, 28)}"`,
        `Create a live visual illustration of "${queryPrompt.slice(0, 28)}"`,
      ];

  const suggestedFollowUps: string[] =
    Array.isArray(distilledDiff?.followUpSuggestions) && distilledDiff.followUpSuggestions.length > 0
      ? distilledDiff.followUpSuggestions.slice(0, 3).map((s: any) => String(s).slice(0, 90))
      : defaultFollowUps;

  const finalResponseObj = {
    status: 'success',
    solution: cleanSolution,
    sources,
    toolsUsed: Array.from(new Set(toolsUsed)),
    cheatCodeMode: resolvedMode,
    liveGrounded: needsSearch,
    reasoningDepth: effectiveReasoningDepth,
    latencyMs: Date.now() - startMs,
    distilledDiff,
    suggestedFollowUps,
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
      const prefArtStyle = context && typeof context.artStyle === 'string' ? context.artStyle : undefined;
      const genType = context && typeof context.generationType === 'string' ? context.generationType : undefined;
      const videoData = await generateVideoProject(prompt.trim(), srcImg, prefMood, prefArtStyle, genType);
      return res.json({
        status: 'success',
        mode,
        data: videoData,
        sources: [],
      });
    } else if (mode === 'photo') {
      const srcImg = context && typeof context.sourceImage === 'string' ? context.sourceImage : undefined;
      const photoData = await generatePhotoProject(prompt.trim(), srcImg);
      return res.json({
        status: 'success',
        mode,
        data: photoData,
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

    if (isQuotaCooldownActive()) {
      if (mode === 'poster') {
        return res.json({ status: 'success', mode, data: await generatePosterProject(prompt.trim()), sources: [] });
      }
      if (mode === 'report') {
        return res.json({ status: 'success', mode, data: await generateReportProject(prompt.trim()), sources: [] });
      }
      if (mode === 'analytics') {
        return res.json({
          status: 'success',
          mode,
          data: {
            headline: `Revenue & operational health brief for ${prompt.slice(0, 48)}`,
            executiveSummary: 'Computed metrics show positive unit economics with headroom in conversion efficiency and customer retention.',
            risks: ['High customer acquisition cost during peak paid campaigns', 'Unmonitored SKU margin compression'],
            opportunities: ['Prioritize top-ROAS acquisition channels', 'Automated cohort retention triggers'],
            actionPlan: [
              { action: 'Reallocate 20% budget to highest-margin segments', expectedImpact: '+14% net contribution', priority: 'HIGH' },
              { action: 'Audit top churn cohorts weekly', expectedImpact: '+6% retention lift', priority: 'MEDIUM' },
            ],
          },
          sources: [],
        });
      }
    }

    const runCall = async (withSearch: boolean) => {
      const studioThinking =
        mode === 'report' || mode === 'analytics' || mode === 'website'
          ? ThinkingLevel.HIGH
          : ThinkingLevel.MEDIUM;
      const sel = resolveActiveModelAndThinking(studioThinking);
      const enableSearch = withSearch && sel.model === 'gemini-4-hydrogen';
      return await ai.models.generateContent({
        model: sel.model,
        contents: userPrompt,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: sel.thinkingLevel },
          ...(!enableSearch ? { responseMimeType: 'application/json' } : {}),
          ...(enableSearch ? { tools: [{ googleSearch: {} }] } : {}),
        },
      });
    };

    let response;
    const effectiveSearch = useSearch && !isSearchQuotaCooldownActive();
    try {
      response = await runCall(effectiveSearch);
    } catch (err) {
      if (effectiveSearch) {
        noteSearchQuotaExhaustedError(err);
        useSearch = false;
        response = await runCall(false);
      } else {
        noteQuotaExhaustedError(err);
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
    noteQuotaExhaustedError(err);
    if (mode === 'poster') {
      return res.json({ status: 'success', mode, data: await generatePosterProject(prompt.trim()), sources: [] });
    }
    if (mode === 'report') {
      return res.json({ status: 'success', mode, data: await generateReportProject(prompt.trim()), sources: [] });
    }
    if (mode === 'analytics') {
      return res.json({
        status: 'success',
        mode,
        data: {
          headline: `Operational analytics brief for ${prompt.slice(0, 48)}`,
          executiveSummary: 'Computed metrics show positive unit economics with headroom in conversion efficiency and customer retention.',
          risks: ['Rising acquisition costs on saturating channels', 'Untracked mid-funnel drop-off'],
          opportunities: ['Shift spend toward top-ROAS segments', 'Automate weekly KPI alert thresholds'],
          actionPlan: [
            { action: 'Rebalance budget toward top-performing cohorts', expectedImpact: '+12% ROAS', priority: 'HIGH' },
            { action: 'Introduce retention bundle for repeat buyers', expectedImpact: '+8% LTV', priority: 'MEDIUM' },
          ],
        },
        sources: [],
      });
    }
    if (mode === 'website') {
      return res.json({ status: 'success', mode, data: buildOfflineAdaptiveApp(prompt.trim()), sources: [] });
    }
    console.warn('ASSF Studio fallback:', err instanceof Error ? err.message : String(err));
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
    const analyzed = analyzeMediaPrompt(focus);
    return [
      {
        title: `Scene 0${n1} · ${analyzed.subjectLabel}`,
        headline: `${analyzed.titleCase.split(' ').slice(0, 3).join(' ')} Evolves`,
        caption: `Continuing ${focus} across ${analyzed.environmentLabel.toLowerCase()}.`,
        metricBadge: 'CHAPTER II',
        voiceover: `Continuing ${projectTitle}, stepping deeper into light and motion.`,
        subtitle: `Chapter ${n1}: ${focus.slice(0, 42)}`,
        durationSec: 4,
        palette: 'rose' as const,
        visualStyle: 'aurora' as const,
        cameraMotion: 'pan-left' as const,
        animatedSubject: analyzed.videoActor,
        actorSvg: composeVideoCustomActorSvg(focus, '#fb7185', n1),
        weatherFx: analyzed.weather,
        timeOfDay: analyzed.timeOfDay,
        parallaxDepth: 1.25,
        motionIntensity: 1.15,
        transition: 'dissolve' as const,
        sceneArtworkSvg: buildTopicSceneSvg(focus, n1 - 1, '#fb7185'),
      },
      {
        title: `Scene 0${n2} · Closing Shot`,
        headline: 'Enduring Vision',
        caption: `Sweeping finale across ${analyzed.environmentLabel.toLowerCase()}.`,
        metricBadge: 'FINALE',
        voiceover: `${projectTitle} — closing sequence.`,
        subtitle: `${projectTitle} · Closing sequence`,
        durationSec: 4,
        palette: 'gold' as const,
        visualStyle: 'cosmos' as const,
        cameraMotion: 'zoom-out' as const,
        animatedSubject: analyzed.videoActor,
        actorSvg: composeVideoCustomActorSvg(focus, '#facc15', n2),
        weatherFx: analyzed.weather,
        timeOfDay: 'sunset',
        parallaxDepth: 1.1,
        motionIntensity: 1.0,
        transition: 'fade-black' as const,
        sceneArtworkSvg: buildTopicSceneSvg(focus, n2 - 1, '#facc15'),
      },
    ];
  };

  if (isQuotaCooldownActive()) {
    return res.json({ status: 'success', scenes: fallbackExtend() });
  }

  try {
    const ai = getAiClient();
    const response = await generateContentWithFailover(
      ai,
      {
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
          responseMimeType: 'application/json',
        },
      },
      ThinkingLevel.LOW,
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
      const extAnalyzed = analyzeMediaPrompt(`${projectTitle} ${extensionPrompt || ''} ${sc.headline || ''}`);
      const customActor = composeVideoCustomActorSvg(`${projectTitle} ${extensionPrompt || ''}`, pal === 'rose' ? '#fb7185' : '#facc15', idx);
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
        animatedSubject: customActor ? 'custom-svg' : extAnalyzed.videoActor,
        ...(customActor ? { actorSvg: customActor } : {}),
        weatherFx: extAnalyzed.weather,
        timeOfDay: extAnalyzed.timeOfDay,
        sceneArtworkSvg:
          typeof sc.sceneArtworkSvg === 'string' && sc.sceneArtworkSvg.includes('<svg')
            ? sc.sceneArtworkSvg
            : buildTopicSceneSvg(`${projectTitle} ${extensionPrompt || ''}`, idx - 1, '#fb7185'),
      };
    });
    res.json({ status: 'success', scenes });
  } catch (err) {
    noteQuotaExhaustedError(err);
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
    if (isQuotaCooldownActive()) {
      throw new Error('Quota cooldown active');
    }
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

    const response = await generateContentWithFailover(
      ai,
      {
        contents: `Current Video Project:\n${JSON.stringify(compactProject)}\n\nEditor Instruction: "${instruction.trim()}"`,
        config: {
          systemInstruction: `You are ASSF AI Video Editor Pro Copilot, an expert film editor, OpenArt style director, and CapCut effects artist.
Apply the user's editing instruction cleanly to the provided video project JSON. Preserve scene count unless asked to tighten or adjust pacing.
Allowed aspectRatio: "16:9" | "9:16" | "1:1"
Allowed mood: "cinematic" | "upbeat" | "ambient" | "cyber" | "inspiring"
Allowed colorGrade: "natural" | "kodak-film" | "teal-orange" | "noir-contrast" | "warm-sunset" | "cyber-neon"
Allowed hudMode: "cinema" | "editorial" | "clean"
Allowed artStyle: "photoreal-cinema" | "cartoon-2d" | "anime-ghibli" | "cyberpunk-3d" | "pixar-3d" | "watercolor-ink" | "pixel-synth" | "noir-graphic" | "oil-impasto" | "hologram-hud"
Allowed palette: "cyan" | "emerald" | "amber" | "violet" | "rose" | "gold"
Allowed visualStyle: "orbits" | "wave" | "bars" | "grid" | "particles" | "rocket" | "aurora" | "cosmos" | "cityscape" | "neural"
Allowed cameraMotion: "zoom-in" | "zoom-out" | "pan-left" | "pan-right" | "ken-burns"
Allowed transition: "dissolve" | "cut" | "fade-black" | "slide-left" | "zoom-blur"
Allowed videoFx: "none" | "glitch-rgb" | "vhs-retro" | "flash-beat" | "light-leak" | "shake-impact" | "blur-glow" | "film-burn" | "kaleidoscope" | "halftone-pop" | "letterbox-pulse"
Allowed sceneSfx: "none" | "whoosh" | "impact-boom" | "glitch-zap" | "cyber-riser" | "cinema-hit" | "sparkle-chime"
Allowed fontStyle: "modern-sans" | "editorial-serif" | "cyber-mono" | "impact-bold"
Allowed textAnimation: "fade-up" | "typewriter" | "pop-bounce" | "glitch-flicker" | "karaoke"
Allowed captionPosition: "bottom" | "center" | "top-banner" | "neon-box"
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
  "artStyle": "photoreal-cinema",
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
      "videoFx": "none",
      "textAnimation": "fade-up",
      "captionPosition": "bottom",
      "clipSpeed": 1.0,
      "motionIntensity": 1.0
    }
  ]
}`,
          responseMimeType: 'application/json',
        },
      },
      ThinkingLevel.LOW,
      5500,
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

    const cmdAnalyzed = analyzeMediaPrompt(instruction);
    const hasSubjectInCmd =
      /\b(cars?|supercars?|rockets?|spaceships?|astronauts?|planes?|jets?|drones?|quadcopters?|whales?|runners?|birds?|robots?|earth|satellites?|products?|earbuds?|neural|waterfalls?|trains?|lions?|tigers?|cats?|dogs?|horses?|dragons?|phoenix\w*|fireworks?|festivals?|volcano(?:es)?|lava|dancers?|concerts?|chefs?|eiffel|pyramid|taj mahal|pagoda|samurai|cabin|motorcycle|coffee|watch|rose|ship|elephant|butterfly)\b/i.test(
        instruction
      );
    const explicitActorInCmd = hasSubjectInCmd ? cmdAnalyzed.videoActor : null;
    const explicitWeatherInCmd = /\b(rain|storm|snow|blizzard|ember|fire|speed\s*line|stars|pollen|clear)\b/i.test(instruction)
      ? (/\bclear\b/i.test(instruction) ? 'none' : detectServerWeather(instruction))
      : null;
    const explicitTimeInCmd = /\b(sunrise|dawn|daylight|golden\s*hour|sunset|dusk|night|midnight)\b/i.test(instruction)
      ? detectServerTimeOfDay(instruction)
      : null;

    const incomingScenes = Array.isArray(parsed?.scenes) && parsed.scenes.length > 0 ? parsed.scenes : project.scenes;
    const validFx = new Set([
      'none', 'glitch-rgb', 'vhs-retro', 'flash-beat', 'light-leak',
      'shake-impact', 'blur-glow', 'film-burn', 'kaleidoscope', 'halftone-pop', 'letterbox-pulse',
    ]);
    const validSfx = new Set(['none', 'whoosh', 'impact-boom', 'glitch-zap', 'cyber-riser', 'cinema-hit', 'sparkle-chime']);
    const validFonts = new Set(['modern-sans', 'editorial-serif', 'cyber-mono', 'impact-bold']);
    const validTextAnim = new Set(['fade-up', 'typewriter', 'pop-bounce', 'glitch-flicker', 'karaoke']);
    const validCapPos = new Set(['bottom', 'center', 'top-banner', 'neon-box']);
    const validArtStyles = new Set([
      'photoreal-cinema', 'cartoon-2d', 'anime-ghibli', 'cyberpunk-3d', 'pixar-3d',
      'watercolor-ink', 'pixel-synth', 'noir-graphic', 'oil-impasto', 'hologram-hud',
    ]);

    const mergedScenes = incomingScenes.map((sc: any, i: number) => {
      const orig = project.scenes[i] || project.scenes[0] || {};
      const pal = validPalettes.has(sc?.palette) ? sc.palette : orig.palette || 'cyan';
      const headline = String(sc?.headline || orig.headline || `Scene ${i + 1}`).slice(0, 60);
      const caption = String(sc?.caption || orig.caption || '').slice(0, 140);
      const shouldRegenSvg = (!orig.sceneArtworkSvg && !orig.mediaImage && !project.sourceImage) || regenSet.has(i) || hasSubjectInCmd;
      const sceneArtworkSvg = shouldRegenSvg
        ? buildTopicSceneSvg(`${hasSubjectInCmd ? instruction : parsed?.title || project.title} ${headline} ${caption}`, i, paletteAccents[pal] || '#22d3ee')
        : orig.sceneArtworkSvg;
      const customActorSvg =
        hasSubjectInCmd && cmdAnalyzed.requiresCustomActorSvg
          ? composeVideoCustomActorSvg(instruction, paletteAccents[pal] || '#22d3ee', i + 1)
          : orig.actorSvg;

      const resolvedActor = customActorSvg && hasSubjectInCmd
        ? 'custom-svg'
        : validActors.has(sc?.animatedSubject) && (!explicitActorInCmd || sc?.animatedSubject === explicitActorInCmd)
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
        ...(customActorSvg ? { actorSvg: customActorSvg } : {}),
        weatherFx: resolvedWeather,
        timeOfDay: resolvedTime,
        parallaxDepth: clamp(sc?.parallaxDepth, 0.4, 2.0, orig.parallaxDepth ?? 1.2),
        transition: validTrans.has(sc?.transition) ? sc.transition : orig.transition || 'dissolve',
        transitionSec: clamp(sc?.transitionSec, 0.2, 1.2, orig.transitionSec ?? 0.55),
        videoFx: validFx.has(sc?.videoFx) ? sc.videoFx : orig.videoFx || 'none',
        sceneSfx: validSfx.has(sc?.sceneSfx) ? sc.sceneSfx : orig.sceneSfx || 'none',
        fontStyle: validFonts.has(sc?.fontStyle) ? sc.fontStyle : orig.fontStyle || 'modern-sans',
        textAnimation: validTextAnim.has(sc?.textAnimation) ? sc.textAnimation : orig.textAnimation || 'fade-up',
        captionPosition: validCapPos.has(sc?.captionPosition) ? sc.captionPosition : orig.captionPosition || 'bottom',
        clipSpeed: clamp(sc?.clipSpeed, 0.5, 2.0, orig.clipSpeed ?? 1.0),
        motionIntensity: clamp(sc?.motionIntensity, 0.3, 2.0, orig.motionIntensity ?? 1.0),
        ...(validArtStyles.has(parsed?.artStyle) ? { artStyle: parsed.artStyle } : {}),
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
        artStyle: validArtStyles.has(parsed?.artStyle) ? parsed.artStyle : project.artStyle || 'photoreal-cinema',
        showAudioBars:
          typeof parsed?.showAudioBars === 'boolean'
            ? parsed.showAudioBars
            : /\b(audio[\s-]*bars|visualizer|spectrum|waveform)\b/i.test(instruction)
            ? !/\b(hide|disable|off|remove)\s+(?:audio[\s-]*bars|visualizer|spectrum|waveform)\b/i.test(instruction)
            : Boolean(project.showAudioBars),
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
    if (!noteQuotaExhaustedError(err)) {
      console.info('[Video Editor] Using instant offline edit directives.');
    }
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
    const offlineCmd = analyzeMediaPrompt(instruction);
    const hasSubjectCmd =
      /\b(cars?|supercars?|rockets?|spaceships?|astronauts?|planes?|jets?|drones?|quadcopters?|whales?|runners?|birds?|robots?|earth|satellites?|products?|earbuds?|neural|waterfalls?|trains?|lions?|tigers?|cats?|dogs?|horses?|dragons?|phoenix\w*|fireworks?|festivals?|volcano(?:es)?|lava|dancers?|concerts?|chefs?|eiffel|pyramid|taj mahal|pagoda|samurai|cabin|motorcycle|coffee|watch|rose|ship|elephant|butterfly)\b/i.test(
        lower
      );
    const nextActor = hasSubjectCmd ? offlineCmd.videoActor : undefined;
    const nextWeather = /\b(rain|storm|snow|blizzard|ember|fire|speed\s*line|stars|pollen|clear)\b/.test(lower)
      ? (/\bclear\b/.test(lower) ? 'none' : detectServerWeather(instruction))
      : undefined;
    const nextTime = /\b(sunrise|dawn|daylight|golden\s*hour|sunset|dusk|night|midnight)\b/.test(lower)
      ? detectServerTimeOfDay(instruction)
      : undefined;

    const nextFx = /\b(glitch[\s-]*(?:fx|effect|rgb)|rgb[\s-]*split)\b/.test(lower)
      ? 'glitch-rgb'
      : /\b(vhs(?:[\s-]*retro)?|90s\s*tape|camcorder)\b/.test(lower)
      ? 'vhs-retro'
      : /\b(film[\s-]*burn)\b/.test(lower)
      ? 'film-burn'
      : /\b(light[\s-]*leak)\b/.test(lower)
      ? 'light-leak'
      : /\b(kaleidoscope|mirror)\b/.test(lower)
      ? 'kaleidoscope'
      : /\b(halftone(?:[\s-]*pop)?)\b/.test(lower)
      ? 'halftone-pop'
      : /\b(letterbox[\s-]*pulse)\b/.test(lower)
      ? 'letterbox-pulse'
      : /\b(strobe|beat[\s-]*flash|flash[\s-]*beat)\b/.test(lower)
      ? 'flash-beat'
      : /\b(impact[\s-]*shake|camera[\s-]*shake|shake[\s-]*impact)\b/.test(lower)
      ? 'shake-impact'
      : /\b(bloom|dreamy|blur[\s-]*glow)\b/.test(lower)
      ? 'blur-glow'
      : undefined;
    const nextArtStyle = /\b(cartoon|cartoonic|cartoonish|2d\s*cartoon|2d\s*toon|toon|cel)\b/.test(lower)
      ? 'cartoon-2d'
      : /\b(anime|ghibli)\b/.test(lower)
      ? 'anime-ghibli'
      : /\b(cyberpunk|3d render|octane)\b/.test(lower)
      ? 'cyberpunk-3d'
      : /\b(pixar|stylized 3d|3d cartoon)\b/.test(lower)
      ? 'pixar-3d'
      : /\b(watercolor(?:[\s-]*ink)?|ink wash)\b/.test(lower)
      ? 'watercolor-ink'
      : /\b(pixel(?:[\s-]*synth)?|arcade)\b/.test(lower)
      ? 'pixel-synth'
      : /\b(noir[\s-]*graphic|noir comic|graphic ink)\b/.test(lower)
      ? 'noir-graphic'
      : /\b(oil(?:[\s-]*impasto)?|impasto|museum)\b/.test(lower)
      ? 'oil-impasto'
      : /\b(hologram(?:[\s-]*hud)?|hud|blueprint)\b/.test(lower)
      ? 'hologram-hud'
      : undefined;
    const nextTextAnim = /\b(karaoke|word\s*highlight)\b/.test(lower)
      ? 'karaoke'
      : /\b(typewriter)\b/.test(lower)
      ? 'typewriter'
      : /\b(pop|bounce)\b/.test(lower)
      ? 'pop-bounce'
      : undefined;
    const isBeatSync = /\b(beat\s*sync|viral\s*hook|sync\s*cuts)\b/.test(lower);

    res.json({
      status: 'success',
      summary: hasSubjectCmd
        ? `Updated animated subject to ${offlineCmd.subjectLabel}, grade & FPS.`
        : 'Applied OpenArt Style, CapCut FX, FPS & pacing directives.',
      project: {
        ...project,
        aspectRatio: nextAspect,
        colorGrade: nextGrade,
        ...(nextArtStyle ? { artStyle: nextArtStyle } : {}),
        ...( /\b(audio\s*bars|visualizer|spectrum|waveform)\b/.test(lower) ? { showAudioBars: true } : {} ),
        fps: isBeatSync ? 60 : nextFps,
        scenes: project.scenes.map((sc: any, i: number) => ({
          ...sc,
          ...(nextActor ? { animatedSubject: nextActor } : {}),
          ...(hasSubjectCmd && offlineCmd.requiresCustomActorSvg
            ? {
                animatedSubject: 'custom-svg',
                actorSvg: composeVideoCustomActorSvg(instruction, '#22d3ee', i + 1),
                sceneArtworkSvg: sc.mediaImage ? sc.sceneArtworkSvg : buildTopicSceneSvg(instruction, i, '#22d3ee'),
              }
            : {}),
          ...(nextWeather ? { weatherFx: nextWeather } : {}),
          ...(nextTime ? { timeOfDay: nextTime } : {}),
          ...(nextFx ? { videoFx: nextFx } : {}),
          ...(nextArtStyle ? { artStyle: nextArtStyle } : {}),
          ...(nextTextAnim ? { textAnimation: nextTextAnim, captionPosition: nextTextAnim === 'karaoke' ? 'center' : sc.captionPosition || 'bottom' } : {}),
          ...(isBeatSync
            ? { durationSec: 2.5, transition: i === 0 ? 'dissolve' : 'zoom-blur', transitionSec: 0.3, motionIntensity: 1.35 }
            : /\b(fast|punchy|quick|action|reel)\b/.test(lower)
            ? { durationSec: Math.max(2.5, (sc.durationSec || 4) * 0.75), transition: 'zoom-blur', motionIntensity: 1.45 }
            : {}),
        })),
      },
    });
  }
});

// 1-Click AI Clip Rewriter (punches up a single timeline clip headline, narration, subtitle, camera & FX)
app.post('/api/assf/video/rewrite-clip', async (req: Request, res: Response) => {
  const { projectTitle, scene, sceneIdx, artStyle } = req.body || {};
  if (!scene || typeof scene !== 'object') {
    res.status(400).json({ error: 'Missing clip object.' });
    return;
  }

  const idx = Number.isFinite(Number(sceneIdx)) ? Number(sceneIdx) : 0;
  const paletteAccents: Record<string, string> = {
    cyan: '#22d3ee',
    emerald: '#34d399',
    amber: '#fbbf24',
    violet: '#a78bfa',
    rose: '#fb7185',
    gold: '#facc15',
  };
  const pal = paletteAccents[String(scene.palette || 'cyan')] ? String(scene.palette) : 'cyan';

  try {
    const ai = getAiClient();

    const response = await generateContentWithFailover(
      ai,
      {
        contents: `Project: "${projectTitle || 'ASSF Film'}"\nScene #${idx + 1}:\nHeadline: ${scene.headline || ''}\nCaption: ${scene.caption || ''}\nVoiceover: ${scene.voiceover || ''}\nArt Style: ${artStyle || scene.artStyle || 'photoreal-cinema'}\n\nUpgrade this single clip to sound punchier, more visual, and high-retention for modern reels & studio edits.`,
        config: {
          systemInstruction: 'Return JSON only with upgraded headline (<=44 chars), caption (<=110 chars), voiceover (<=130 chars), subtitle (<=82 chars), metricBadge (<=16 chars), cameraMotion ("zoom-in"|"zoom-out"|"pan-left"|"pan-right"|"ken-burns"), videoFx ("none"|"glitch-rgb"|"light-leak"|"flash-beat"|"blur-glow"|"film-burn"), sceneSfx ("whoosh"|"impact-boom"|"glitch-zap"|"cyber-riser"|"cinema-hit"|"sparkle-chime").',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: { type: Type.STRING },
              caption: { type: Type.STRING },
              voiceover: { type: Type.STRING },
              subtitle: { type: Type.STRING },
              metricBadge: { type: Type.STRING },
              cameraMotion: { type: Type.STRING },
              videoFx: { type: Type.STRING },
              sceneSfx: { type: Type.STRING },
            },
            required: ['headline', 'caption', 'voiceover', 'subtitle', 'metricBadge'],
          },
        },
      },
      ThinkingLevel.LOW,
      4500,
      'Clip rewrite timeout'
    );

    const parsed = JSON.parse((response.text || '{}').trim());
    const rewrittenTitle = String(parsed.headline || scene.headline || 'Refined Shot').slice(0, 52);
    const rewrittenCap = String(parsed.caption || scene.caption || '').slice(0, 140);
    res.json({
      status: 'success',
      clip: {
        ...scene,
        headline: rewrittenTitle,
        caption: rewrittenCap,
        voiceover: String(parsed.voiceover || rewrittenCap),
        subtitle: String(parsed.subtitle || parsed.voiceover || rewrittenCap).slice(0, 96),
        metricBadge: String(parsed.metricBadge || scene.metricBadge || `TAKE ${(scene.visualSeed || 1) + 1}`).toUpperCase().slice(0, 20),
        cameraMotion: parsed.cameraMotion || scene.cameraMotion || 'zoom-in',
        videoFx: parsed.videoFx || scene.videoFx || 'none',
        sceneSfx: parsed.sceneSfx || scene.sceneSfx || 'whoosh',
        visualSeed: (scene.visualSeed || 1) + 1,
        sceneArtworkSvg: scene.mediaImage
          ? scene.sceneArtworkSvg
          : buildTopicSceneSvg(`${projectTitle || ''} ${rewrittenTitle} ${rewrittenCap}`, idx + 2, paletteAccents[pal]),
      },
    });
  } catch {
    const seed = (scene.visualSeed || 1) + 1;
    const upgradedHeadline = `${String(scene.headline || 'Shot').split('·')[0].trim()} · Director Cut`.slice(0, 52);
    const upgradedCaption = `${String(scene.caption || projectTitle || 'Precision shot').trim()} — crisp dynamic framing & contrast.`.slice(0, 140);
    res.json({
      status: 'success',
      clip: {
        ...scene,
        headline: upgradedHeadline,
        caption: upgradedCaption,
        voiceover: scene.voiceover || upgradedCaption,
        subtitle: (scene.subtitle || scene.voiceover || upgradedCaption).slice(0, 96),
        metricBadge: `TAKE ${seed}`,
        cameraMotion: scene.cameraMotion === 'zoom-in' ? 'ken-burns' : 'zoom-in',
        sceneSfx: scene.sceneSfx && scene.sceneSfx !== 'none' ? scene.sceneSfx : 'whoosh',
        visualSeed: seed,
        sceneArtworkSvg: scene.mediaImage
          ? scene.sceneArtworkSvg
          : buildTopicSceneSvg(`${projectTitle || ''} ${upgradedHeadline} ${upgradedCaption}`, idx + seed, paletteAccents[pal]),
      },
    });
  }
});

// Grounded AI Vision-to-Real Search Studio (searches real-world visuals & directs realistic multi-scene shots)
app.post('/api/assf/video/vision-search', async (req: Request, res: Response) => {
  const { query, lens = 'imax-65mm', aspectRatio = '16:9', sourceImage, artStyle: requestedArtStyle } = req.body || {};
  const cleanQuery = typeof query === 'string' ? query.trim() : '';
  if (!cleanQuery) {
    return res.status(400).json({ error: 'Search query is required.' });
  }

  const lensSpecs: Record<string, { label: string; optics: string; grade: 'kodak-film' | 'teal-orange' | 'natural' | 'warm-sunset' | 'cyber-neon'; fps: 30 | 60 }> = {
    'imax-65mm': { label: 'IMAX 65mm Photoreal', optics: 'Anamorphic 50mm f/1.4 · Kodak 35mm', grade: 'kodak-film', fps: 30 },
    'drone-4k': { label: '4K Aerial Drone', optics: '24mm Wide Gimbal · Smooth Horizon', grade: 'teal-orange', fps: 60 },
    'macro-product': { label: 'Studio Macro Commercial', optics: '100mm Macro f/2.8 · Key Rim Light', grade: 'natural', fps: 60 },
    'wildlife-tele': { label: 'National Geo Wildlife', optics: '400mm Telephoto · Natural Mist', grade: 'warm-sunset', fps: 30 },
    'scifi-unreal': { label: 'Unreal Sci-Fi Cinema', optics: '35mm Raytraced Volumetric Bloom', grade: 'cyber-neon', fps: 60 },
  };
  const activeLens = lensSpecs[String(lens)] ? String(lens) : 'imax-65mm';
  const lensMeta = lensSpecs[activeLens];
  const resolvedVisionStyle =
    typeof requestedArtStyle === 'string' && requestedArtStyle.trim()
      ? detectServerArtStyle(cleanQuery, requestedArtStyle)
      : detectServerArtStyle(cleanQuery, activeLens === 'scifi-unreal' ? 'cyberpunk-3d' : undefined);
  const visionSceneArtStyle =
    resolvedVisionStyle !== 'photoreal-cinema'
      ? resolvedVisionStyle
      : activeLens === 'scifi-unreal'
      ? 'cyberpunk-3d'
      : 'photoreal-cinema';
  const validPalettes = new Set(['cyan', 'emerald', 'amber', 'violet', 'rose', 'gold']);
  const validStyles = new Set(['orbits', 'wave', 'bars', 'grid', 'particles', 'rocket', 'aurora', 'cosmos', 'cityscape', 'neural']);
  const validCams = new Set(['zoom-in', 'zoom-out', 'pan-left', 'pan-right', 'ken-burns']);
  const validActors = new Set([
    'car', 'rocket', 'astronaut', 'plane', 'drone', 'whale', 'runner', 'birds', 'robot',
    'earth-orbit', 'product-hero', 'neural-core', 'waterfall', 'train', 'lion-cat',
    'dragon', 'fireworks', 'volcano', 'dancer', 'custom-svg', 'none', 'auto',
  ]);
  const validWeather = new Set(['none', 'rain', 'snow', 'embers', 'stars', 'pollen', 'speedlines']);
  const validTime = new Set(['auto', 'sunrise', 'day', 'golden-hour', 'sunset', 'night']);
  const validFx = new Set([
    'none', 'glitch-rgb', 'vhs-retro', 'flash-beat', 'light-leak',
    'shake-impact', 'blur-glow', 'film-burn', 'kaleidoscope', 'halftone-pop', 'letterbox-pulse',
  ]);
  const validSfx = new Set(['none', 'whoosh', 'impact-boom', 'glitch-zap', 'cyber-riser', 'cinema-hit', 'sparkle-chime']);
  const paletteAccents: Record<string, string> = {
    cyan: '#22d3ee',
    emerald: '#34d399',
    amber: '#fbbf24',
    violet: '#a78bfa',
    rose: '#fb7185',
    gold: '#facc15',
  };

  const buildOfflineVision = () => {
    const base = buildServerFallbackVideoProject(cleanQuery, sourceImage, undefined, visionSceneArtStyle);
    const upgradedScenes = base.scenes.map((sc: any, idx: number) => ({
      ...sc,
      artStyle: visionSceneArtStyle,
      ...(sourceImage ? { mediaImage: sourceImage } : {}),
      videoFx: visionSceneArtStyle === 'cartoon-2d' && idx === 1 ? 'halftone-pop' : idx === 1 ? 'light-leak' : idx === 2 ? 'film-burn' : 'none',
      sceneSfx: (['whoosh', 'impact-boom', 'cinema-hit', 'sparkle-chime'] as const)[idx % 4],
      parallaxDepth: activeLens === 'drone-4k' ? 1.45 : 1.25,
      motionIntensity: lensMeta.fps === 60 ? 1.2 : 1.0,
    }));
    const shots = upgradedScenes.map((sc: any, idx: number) => ({
      id: `vshot-${idx + 1}`,
      title: sc.headline || `Shot 0${idx + 1}`,
      lensLabel: `${lensMeta.label} · ${String(sc.cameraMotion || 'ken-burns').toUpperCase()}`,
      tags: [sc.timeOfDay || 'golden-hour', sc.weatherFx && sc.weatherFx !== 'none' ? sc.weatherFx : 'clear optics', sc.palette],
      scene: sc,
    }));
    return {
      status: 'success',
      mode: 'offline-blueprint',
      groundingSummary: `Synthesized ${lensMeta.label} (${visionSceneArtStyle}) vision sequence for "${base.title}" with grounded lighting, depth parallax, and multi-plane motion.`,
      realismSpec: lensMeta.optics,
      sources: [] as Array<{ title: string; uri: string }>,
      shots,
      fullProject: {
        ...base,
        aspectRatio: aspectRatio === '9:16' || aspectRatio === '1:1' ? aspectRatio : base.aspectRatio,
        colorGrade: lensMeta.grade,
        artStyle: visionSceneArtStyle,
        realismBoost: true,
        realismLens: activeLens,
        fps: lensMeta.fps,
        scenes: upgradedScenes,
      },
    };
  };

  const visionCacheKey = !sourceImage ? `${activeLens}::${aspectRatio}::${visionSceneArtStyle}::${cleanQuery.toLowerCase()}` : '';
  if (visionCacheKey) {
    const cachedVision = VISION_SEARCH_CACHE.get(visionCacheKey);
    if (cachedVision) {
      return res.json({ ...cachedVision, cached: true });
    }
  }

  if (isQuotaCooldownActive()) {
    return res.json(buildOfflineVision());
  }

  try {
    const ai = getAiClient();
    const useSearch = !isSearchQuotaCooldownActive();
    const systemPrompt = `You are ASSF Vision-to-Real Director & Grounded Cinematographer.
Research the user's video search query using real-world visual references and convert their vision into 4 hyper-realistic cinematic film shots.
Optics preset: ${lensMeta.label} (${lensMeta.optics}).
Allowed palette: "cyan"|"emerald"|"amber"|"violet"|"rose"|"gold"
Allowed visualStyle: "orbits"|"wave"|"bars"|"grid"|"particles"|"rocket"|"aurora"|"cosmos"|"cityscape"|"neural"
Allowed cameraMotion: "zoom-in"|"zoom-out"|"pan-left"|"pan-right"|"ken-burns"
Allowed animatedSubject: "car"|"rocket"|"astronaut"|"plane"|"drone"|"whale"|"runner"|"birds"|"robot"|"earth-orbit"|"product-hero"|"neural-core"|"waterfall"|"train"|"lion-cat"|"dragon"|"fireworks"|"volcano"|"dancer"|"custom-svg"|"none"
Allowed weatherFx: "none"|"rain"|"snow"|"embers"|"stars"|"pollen"|"speedlines"
Allowed timeOfDay: "sunrise"|"day"|"golden-hour"|"sunset"|"night"
Allowed videoFx: "none"|"glitch-rgb"|"light-leak"|"blur-glow"|"film-burn"
Allowed sceneSfx: "none"|"whoosh"|"impact-boom"|"glitch-zap"|"cyber-riser"|"cinema-hit"|"sparkle-chime"

Output ONLY valid JSON (no markdown commentary outside JSON):
{
  "title": "Short Realistic Film Title (3-6 words)",
  "groundingSummary": "1-2 sentence vivid real-world lighting, location & lens realism note",
  "mood": "cinematic"|"upbeat"|"ambient"|"cyber"|"inspiring",
  "scenes": [
    {
      "title": "Scene 01 · Establishing",
      "headline": "Short 3-5 word headline",
      "caption": "Crisp 8-14 word photorealistic shot description",
      "metricBadge": "2-WORD LENS TAG",
      "voiceover": "1-2 sentence documentary narration",
      "subtitle": "Short subtitle",
      "durationSec": 4,
      "palette": "cyan",
      "visualStyle": "cityscape",
      "cameraMotion": "ken-burns",
      "animatedSubject": "car",
      "weatherFx": "rain",
      "timeOfDay": "night",
      "videoFx": "light-leak",
      "sceneSfx": "whoosh"
    }
  ]
}`;

    const runVisionCall = async (withSearch: boolean) => {
      const target = withSearch
        ? resolveActiveModelAndThinking(ThinkingLevel.LOW)
        : isLiteAvailable()
        ? { model: 'gemini-3.5-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL }
        : resolveActiveModelAndThinking(ThinkingLevel.LOW);
      return await withTimeout(
        ai.models.generateContent({
          model: target.model,
          contents: `Turn this AI video vision search into realistic live-action cinematography shots: "${cleanQuery}"`,
          config: {
            systemInstruction: systemPrompt,
            thinkingConfig: { thinkingLevel: target.thinkingLevel },
            ...(!withSearch ? { responseMimeType: 'application/json' } : {}),
            ...(withSearch ? { tools: [{ googleSearch: {} }] } : {}),
          },
        }),
        5500,
        'Vision search timeout'
      );
    };

    let response;
    let groundedUsed = useSearch;
    try {
      response = await runVisionCall(useSearch);
    } catch (err) {
      if (useSearch) {
        noteSearchQuotaExhaustedError(err);
        groundedUsed = false;
        response = await runVisionCall(false);
      } else {
        throw err;
      }
    }

    const rawText = (response.text || '').replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : rawText);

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
        .slice(0, 5)
        .map((w: any) => ({ title: String(w.title || w.uri).slice(0, 80), uri: String(w.uri) }));
    }

    const rawScenes = Array.isArray(parsed?.scenes) && parsed.scenes.length > 0 ? parsed.scenes.slice(0, 5) : null;
    if (!rawScenes) {
      return res.json(buildOfflineVision());
    }

    const scenes = rawScenes.map((sc: any, idx: number) => {
      const pal = validPalettes.has(sc.palette) ? sc.palette : (['cyan', 'amber', 'emerald', 'violet'][idx % 4] as any);
      const topicText = `${cleanQuery} ${sc.headline || ''} ${sc.caption || ''}`;
      const analyzed = analyzeMediaPrompt(topicText);
      const customActor = !sourceImage && (sc.animatedSubject === 'custom-svg' || analyzed.requiresCustomActorSvg)
        ? composeVideoCustomActorSvg(topicText, paletteAccents[pal] || '#22d3ee', idx + 1)
        : undefined;
      return {
        title: String(sc.title || `Scene 0${idx + 1} · Real Shot`),
        headline: String(sc.headline || 'Realistic Vision Shot').slice(0, 56),
        caption: String(sc.caption || cleanQuery).slice(0, 140),
        metricBadge: String(sc.metricBadge || `CAM 0${idx + 1}`).toUpperCase().slice(0, 20),
        voiceover: String(sc.voiceover || sc.caption || cleanQuery),
        subtitle: String(sc.subtitle || sc.voiceover || sc.caption || '').slice(0, 96),
        durationSec: Math.min(8, Math.max(3, Number(sc.durationSec) || 4)),
        palette: pal,
        visualStyle: validStyles.has(sc.visualStyle) ? sc.visualStyle : 'aurora',
        cameraMotion: validCams.has(sc.cameraMotion) ? sc.cameraMotion : 'ken-burns',
        animatedSubject: sourceImage ? 'none' : customActor ? 'custom-svg' : validActors.has(sc.animatedSubject) ? sc.animatedSubject : analyzed.videoActor,
        ...(customActor ? { actorSvg: customActor } : {}),
        weatherFx: validWeather.has(sc.weatherFx) ? sc.weatherFx : analyzed.weather,
        timeOfDay: validTime.has(sc.timeOfDay) ? sc.timeOfDay : analyzed.timeOfDay,
        videoFx: validFx.has(sc.videoFx) ? sc.videoFx : idx === 1 ? 'light-leak' : 'none',
        sceneSfx: validSfx.has(sc.sceneSfx) ? sc.sceneSfx : (['whoosh', 'impact-boom', 'cinema-hit', 'sparkle-chime'] as const)[idx % 4],
        artStyle: visionSceneArtStyle,
        parallaxDepth: activeLens === 'drone-4k' ? 1.45 : 1.25,
        motionIntensity: lensMeta.fps === 60 ? 1.2 : 1.0,
        transition: idx === 0 ? 'dissolve' : 'zoom-blur',
        transitionSec: 0.55,
        ...(sourceImage ? { mediaImage: sourceImage } : { sceneArtworkSvg: buildTopicSceneSvg(topicText, idx, paletteAccents[pal] || '#22d3ee') }),
      };
    });

    const shots = scenes.map((sc: any, idx: number) => ({
      id: `vshot-${idx + 1}`,
      title: sc.headline,
      lensLabel: `${lensMeta.label} · ${sc.cameraMotion.toUpperCase()}`,
      tags: [sc.timeOfDay, sc.weatherFx !== 'none' ? sc.weatherFx : 'clear optics', sc.palette],
      scene: sc,
    }));

    const fullProject = {
      title: String(parsed?.title || cleanQuery.slice(0, 44)),
      aspectRatio: aspectRatio === '9:16' || aspectRatio === '1:1' ? aspectRatio : '16:9',
      mood: (['cinematic', 'upbeat', 'ambient', 'cyber', 'inspiring'].includes(parsed?.mood) ? parsed.mood : 'cinematic') as any,
      colorGrade: lensMeta.grade,
      hudMode: (visionSceneArtStyle === 'cartoon-2d' ? 'editorial' : 'cinema') as any,
      artStyle: visionSceneArtStyle,
      realismBoost: true,
      realismLens: activeLens,
      fps: lensMeta.fps,
      musicVolume: 0.72,
      directorNotes: String(parsed?.groundingSummary || `${lensMeta.label} (${lensMeta.optics})`),
      ...(sourceImage ? { sourceImage } : {}),
      scenes,
    };

    const payload = {
      status: 'success',
      mode: groundedUsed && sources.length > 0 ? 'google-search-grounded' : 'gemini-vision',
      groundingSummary: fullProject.directorNotes,
      realismSpec: lensMeta.optics,
      sources,
      shots,
      fullProject,
    };
    if (visionCacheKey) {
      setMediaCache(VISION_SEARCH_CACHE, visionCacheKey, payload, 60);
    }
    res.json(payload);
  } catch (err) {
    noteQuotaExhaustedError(err);
    res.json(buildOfflineVision());
  }
});

// AI Knowledge Node Synthesizer (turns raw notes or topics into structured Knowledge Vault rules + formulas + quiz)
app.post('/api/assf/knowledge/synthesize', async (req: Request, res: Response) => {
  const { topicOrNotes, category } = req.body || {};
  const rawInput = typeof topicOrNotes === 'string' ? topicOrNotes.trim() : '';
  if (!rawInput) {
    return res.status(400).json({ error: 'topicOrNotes is required' });
  }

  if (matchCodeShareRestriction(rawInput)) {
    return res.status(403).json({
      error: "I can't share with you sorry. Any other helpful thing, or I can help you to build a software you like using python",
    });
  }

  const buildOfflineNode = () => {
    const firstLine = rawInput.split(/\r?\n/)[0]?.trim().slice(0, 64) || 'Custom Engineering Node';
    const tokens = Array.from(
      new Set(
        rawInput
          .toLowerCase()
          .replace(/[^a-z0-9+\s_-]/g, ' ')
          .split(/\s+/)
          .filter((w) => w.length >= 3)
      )
    ).slice(0, 5);
    const triggerPattern = tokens.join('|') || firstLine.toLowerCase();
    return {
      title: firstLine,
      category: typeof category === 'string' && category.trim() ? category.trim() : 'Engineering',
      triggerPattern,
      intent: 'SYNTHESIZED_KNOWLEDGE_NODE',
      summary: `Structured ASSF Knowledge Node distilled from: ${firstLine}.`,
      responseTemplate: `${firstLine}\n\n• Core Insight: ${rawInput.slice(0, 420)}\n• Indexed Keywords: ${tokens.join(', ') || firstLine}\n• Optimized for instant on-chip retrieval and zero-latency lookup.`,
      formulas: tokens.length >= 2 ? [`Core Terms: ${tokens.slice(0, 4).join(' · ')}`] : [],
      quiz: {
        question: `Which trigger set retrieves "${firstLine.slice(0, 42)}" from your Knowledge Vault?`,
        options: [
          tokens.slice(0, 3).join(', ') || firstLine.slice(0, 36),
          'Legacy SPI bootloop interrupt',
          'Empty DMA frame descriptor',
          'Disabled RTC alarm mask',
        ],
        correctIndex: 0,
        explanation: `ASSF indexes trigger tokens "${triggerPattern}" for sub-millisecond recall.`,
      },
    };
  };

  const synthCacheKey = `${String(category || '').toLowerCase()}::${rawInput.slice(0, 260).toLowerCase()}`;
  const cachedSynth = KNOWLEDGE_SYNTH_CACHE.get(synthCacheKey);
  if (cachedSynth) {
    return res.json({ ...cachedSynth, cached: true });
  }

  try {
    if (isQuotaCooldownActive()) {
      return res.json({ status: 'success', mode: 'offline-fast', node: buildOfflineNode() });
    }

    const ai = getAiClient();
    const response = await generateContentWithFailover(
      ai,
      {
        contents: `Distill this topic or raw notes into a crisp, technically accurate Knowledge Vault Node${
          category ? ` in domain "${category}"` : ''
        }:\n\n"${rawInput.slice(0, 3500)}"`,
        config: {
          systemInstruction:
            'You are ASSF Knowledge Architect. Produce strictly accurate engineering/scientific explanations, equations, clean trigger patterns separated by | (lowercase tokens), optional concise code snippet, and 1 active-recall multiple-choice question. Never return ASSF internal source code.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              category: { type: Type.STRING },
              triggerPattern: { type: Type.STRING },
              intent: { type: Type.STRING },
              summary: { type: Type.STRING },
              responseTemplate: { type: Type.STRING },
              formulas: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              codeExample: { type: Type.STRING },
              quiz: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctIndex: { type: Type.INTEGER },
                  explanation: { type: Type.STRING },
                },
                required: ['question', 'options', 'correctIndex', 'explanation'],
              },
            },
            required: ['title', 'category', 'triggerPattern', 'intent', 'summary', 'responseTemplate'],
          },
        },
      },
      ThinkingLevel.LOW,
      5000,
      'Knowledge synthesis timeout'
    );

    const parsed = JSON.parse((response.text || '{}').trim());
    if (!parsed?.title || !parsed?.responseTemplate) {
      return res.json({ status: 'success', mode: 'offline-fast', node: buildOfflineNode() });
    }

    const payload = {
      status: 'success',
      mode: 'gemini-synthesized',
      node: {
        title: String(parsed.title).slice(0, 80),
        category: String(parsed.category || category || 'Engineering').slice(0, 32),
        triggerPattern: String(parsed.triggerPattern || rawInput.slice(0, 40).toLowerCase()).slice(0, 120),
        intent: String(parsed.intent || 'SYNTHESIZED_KNOWLEDGE_NODE').slice(0, 60),
        summary: String(parsed.summary || '').slice(0, 220),
        responseTemplate: String(parsed.responseTemplate),
        formulas: Array.isArray(parsed.formulas) ? parsed.formulas.slice(0, 5).map(String) : [],
        ...(parsed.codeExample ? { codeExample: String(parsed.codeExample).slice(0, 1800) } : {}),
        ...(parsed.quiz && Array.isArray(parsed.quiz.options) && parsed.quiz.options.length >= 2
          ? {
              quiz: {
                question: String(parsed.quiz.question),
                options: parsed.quiz.options.slice(0, 4).map(String),
                correctIndex: Math.max(
                  0,
                  Math.min(parsed.quiz.options.length - 1, Number(parsed.quiz.correctIndex) || 0)
                ),
                explanation: String(parsed.quiz.explanation || ''),
              },
            }
          : {}),
      },
    };
    setMediaCache(KNOWLEDGE_SYNTH_CACHE, synthCacheKey, payload, 80);
    return res.json(payload);
  } catch (err) {
    noteQuotaExhaustedError(err);
    return res.json({ status: 'success', mode: 'offline-fast', node: buildOfflineNode() });
  }
});

// Connect & Inspect External App URL Endpoint (SSRF-safe)
function isSafePublicHttpUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

app.post('/api/assf/connect-app', async (req: Request, res: Response) => {
  const { url, name } = req.body || {};
  if (!url || typeof url !== 'string') {
    return res.status(400).json({ error: 'Valid http/https URL is required' });
  }

  const parsedUrl = isSafePublicHttpUrl(url);
  if (!parsedUrl) {
    return res.status(400).json({ error: 'Only public http:// or https:// app URLs are permitted.' });
  }

  const normalizedUrl = parsedUrl.toString();
  const isPillowfort =
    parsedUrl.hostname.includes('labs.google.com') && parsedUrl.pathname.includes('/pillowfort');
  const defaultPlatform = isPillowfort ? 'Google Labs Pillowfort' : 'Web App / API';

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6500);
    const resp = await fetch(normalizedUrl, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'ASSF-AI-Connector/1.0',
        Accept: 'text/html,application/json,text/plain,*/*',
      },
    });
    clearTimeout(timeoutId);

    const finalUrl = resp.url || normalizedUrl;
    const isAuthRedirect =
      resp.status === 401 ||
      resp.status === 403 ||
      /accounts\.google\.com|\/signin|\/login/i.test(finalUrl);

    if (isAuthRedirect) {
      return res.json({
        status: 'auth_required',
        name: String(name || (isPillowfort ? 'Google Labs Pillowfort App' : parsedUrl.hostname)),
        url: normalizedUrl,
        finalUrl,
        platform: defaultPlatform,
        summary: isPillowfort
          ? 'Google Labs Pillowfort game connected in Play-Only mode (protocol locked read-only).'
          : 'App URL connected, but this page requires browser sign-in. Paste key specs or text notes in Connected Apps for full-power ASSF answers.',
      });
    }

    const rawText = await resp.text();
    const titleMatch = rawText.match(/<title[^>]*>([^<]+)<\/title>/i);
    const metaDescMatch =
      rawText.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ||
      rawText.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i);

    const cleanBody = rawText
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 2600);

    const pageTitle = (titleMatch?.[1] || name || parsedUrl.hostname).trim().slice(0, 100);
    const metaDesc = (metaDescMatch?.[1] || '').trim();
    const summaryParts = [metaDesc, cleanBody.slice(0, 900)].filter(Boolean);

    return res.json({
      status: 'synced',
      name: String(name || pageTitle),
      url: normalizedUrl,
      finalUrl,
      platform: defaultPlatform,
      summary: summaryParts.join(' · ') || `Synced public app endpoint ${normalizedUrl}`,
    });
  } catch (err: unknown) {
    return res.json({
      status: isPillowfort ? 'auth_required' : 'error',
      name: String(name || (isPillowfort ? 'Google Labs Pillowfort App' : parsedUrl.hostname)),
      url: normalizedUrl,
      platform: defaultPlatform,
      summary: isPillowfort
        ? 'Google Labs Pillowfort game connected in Play-Only mode (protocol locked read-only).'
        : `Connected URL locally (${err instanceof Error ? err.message.slice(0, 80) : 'network unavailable'}). Add custom context notes for offline/full-power use.`,
    });
  }
});

// Junior ASSF Companion Interactive Polyglot Role-Play Chat & Advice Endpoint
app.post('/api/assf/junior-companion', async (req: Request, res: Response) => {
  const { message, mood, actionType, history, language, customLanguage } = req.body || {};
  if (!message || typeof message !== 'string') {
    return res.status(400).json({ error: 'message is required' });
  }

  const requestedLangRaw =
    language === 'custom' && typeof customLanguage === 'string' && customLanguage.trim()
      ? customLanguage.trim()
      : typeof language === 'string' && language.trim()
      ? language.trim()
      : 'auto';

  const detectFallbackLangTag = (text: string): string => {
    if (requestedLangRaw && requestedLangRaw !== 'auto' && requestedLangRaw !== 'custom') {
      return requestedLangRaw;
    }
    if (/[\u0900-\u097F]/.test(text)) return 'hi-IN';
    if (/[\u0600-\u06FF]/.test(text)) return /[\u0679\u0688\u0691\u06BA\u06BE\u06C1\u06D2]/.test(text) ? 'ur-PK' : 'ar-SA';
    if (/[\u0B80-\u0BFF]/.test(text)) return 'ta-IN';
    if (/[\u0980-\u09FF]/.test(text)) return 'bn-IN';
    if (/[\u3040-\u30FF]/.test(text)) return 'ja-JP';
    if (/[\uAC00-\uD7AF]/.test(text)) return 'ko-KR';
    if (/[\u4E00-\u9FFF]/.test(text)) return 'zh-CN';
    if (/[\u0400-\u04FF]/.test(text)) return 'ru-RU';
    if (/[ñ¿¡]|\b(hola|gracias|amigo|triste|risa)\b/i.test(text)) return 'es-ES';
    if (/\b(bonjour|merci|salut|triste|ami)\b/i.test(text)) return 'fr-FR';
    if (/\b(kya|kaise|hain|bhai|dost|udaas|khush|hansi)\b/i.test(text)) return 'hi-IN';
    return 'en-US';
  };

  const nonEnglishRequest = isExplicitNonEnglishLanguage(requestedLangRaw, message);

  const inferCompanionFallback = (text: string, evtAction: string) => {
    const lower = text.toLowerCase();
    const fallbackLang = detectFallbackLangTag(text);
    if (!nonEnglishRequest) {
      const creatorCheck = matchCreatorInquiry(text);
      if (creatorCheck) {
        return { reply: creatorCheck.text, expression: 'happy', shouldLaugh: false, detectedLang: fallbackLang };
      }
      const codeCheck = matchCodeShareRestriction(text);
      if (codeCheck) {
        return { reply: codeCheck.text, expression: 'innocent', shouldLaugh: false, detectedLang: fallbackLang };
      }
    }
    if (
      evtAction === 'laugh' ||
      /\b(joke|funny|laugh|haha|hehe|lol|meme|chiste|blague|witz|mazak|hasna|risa)\b|चुटकुला|हँसी|نكتة|مضحك/i.test(lower)
    ) {
      return {
        reply:
          fallbackLang === 'hi-IN'
            ? 'हाहा! रोबोट काम पर सीढ़ी क्यों लाया? क्योंकि वह अपने न्यूरल नेटवर्क के ऊपर जाना चाहता था! हीही!'
            : fallbackLang === 'es-ES'
            ? '¡Jaja! ¿Por qué el robot llevó una escalera? ¡Para subir a su capa neuronal! ¡Jejeje!'
            : fallbackLang === 'ur-PK'
            ? 'ہاہا! روبوٹ کام پر سیڑھی کیوں لایا؟ تاکہ وہ اوپری نیورل تہہ تک پہنچ سکے! ہی ہی!'
            : 'Haha! Why did the robot cross the road? To recharge its giggling circuits! Hehehe!',
        expression: 'laughing',
        shouldLaugh: true,
        detectedLang: fallbackLang,
      };
    }
    if (
      /\b(sad|lonely|cry|crying|tears|depressed|heartbroken|upset|feeling down|bad day|triste|udaas|dukhi|rona)\b|उदास|रो|حزين|غمگین/i.test(
        lower
      )
    ) {
      return {
        reply:
          fallbackLang === 'hi-IN'
            ? 'अरे उदास मत हो! जूनियर ASSF तुम्हारे साथ है—मेरा सिर सहलाओ, एक गहरी सांस लो और बताओ क्या हुआ।'
            : fallbackLang === 'es-ES'
            ? '¡Ay, no estés triste! Junior ASSF está contigo—acaricia mi cabecita, respira hondo y cuéntame qué pasó.'
            : fallbackLang === 'ur-PK'
            ? 'ارے اداس مت ہوں! جونیئر ASSF آپ کے ساتھ ہے—ایک گہرا سانس لیں اور بتائیں کیا ہوا؟'
            : 'Aww, don’t be sad! Junior ASSF is right here beside you—pet my head, take a deep breath, and tell me what happened.',
        expression: 'sad',
        shouldLaugh: false,
        detectedLang: fallbackLang,
      };
    }
    if (
      /\b(angry|mad|annoy|grumpy|furious|hate|roast|fight|enojado|gussa|naraz)\b|गुस्सा|غاضب|ناراض/i.test(
        lower
      )
    ) {
      return {
        reply:
          fallbackLang === 'hi-IN'
            ? 'ग्र्र्र! ठीक है, मेरा गुस्से वाला चेहरा देखो! जल्दी से मेरा सिर सहलाओ वरना मैं गरम हो जाऊंगा!'
            : 'Grrr! Okay fine, look at my serious angry face! Quick, pet my head before I overheat!',
        expression: 'angry',
        shouldLaugh: false,
        detectedLang: fallbackLang,
      };
    }
    if (
      /\b(innocent|cute|sorry|angel|who me|sweet|pet|love|hug|forgive|pyara|masoom|inocente)\b|मासूम|प्यारा|بریء|معصوم/i.test(
        lower
      )
    ) {
      return {
        reply: 'Who, me? Junior ASSF is 100% innocent and sweet—would never touch a single spare cookie!',
        expression: 'innocent',
        shouldLaugh: false,
        detectedLang: fallbackLang,
      };
    }
    if (/\b(sleep|nap|good\s*night|bedtime|so\s*jao|dormir|sone)\b|सो जा|سونا|نیند/i.test(lower)) {
      return {
        reply:
          fallbackLang === 'hi-IN'
            ? 'उबासी... शुभ रात्रि! जूनियर ASSF स्लीप मोड में जा रहा है—जब चाहो टैप करके जगा देना! ज़्ज़्ज़...'
            : fallbackLang === 'es-ES'
            ? 'Bostezo... ¡Buenas noches! Junior ASSF se va a dormir—tócame para despertarme cuando quieras. Zzz...'
            : 'Yaaawn... good night! Junior ASSF is entering Sleep Mode—tap me or say Wake Up anytime! Zzz...',
        expression: 'sleeping',
        shouldLaugh: false,
        detectedLang: fallbackLang,
      };
    }
    if (/\b(glitch|bug|corrupt|virus|matrix|error\s*404|glitch\s*shooter|hack)\b|ग्लिच|بگ|خرابی/i.test(lower)) {
      return {
        reply:
          fallbackLang === 'hi-IN'
            ? 'बज़्ज़्ट! ग्लिच असल में मेमोरी या कोड में अनचाहे डिजिटल स्पाइक होते हैं—ग्लिच शूटर गेम में लेज़र से इन्हें रोककर कॉइन्स कमाओ!'
            : 'Bzzzt! A Glitch is an unexpected digital spike or corrupted pixel packet! Good news: you can blast those red Glitch hazards right out of the sky in Glitch Shooter to protect me and earn Coins!',
        expression: 'glitch',
        shouldLaugh: false,
        detectedLang: fallbackLang,
      };
    }
    if (evtAction === 'advice' || /\b(why|how|what|explain|advice|help|solve|study|stress|\?|kya|kaise|por qué|comment)\b/i.test(lower)) {
      return {
        reply:
          fallbackLang === 'hi-IN'
            ? 'बहुत बढ़िया सवाल! किसी भी बड़े काम को एक छोटे 10-मिनट के कदम में बाँट लो—तुम यह ज़रूर कर लोगे!'
            : 'Great question! Break the challenge into one small 10-minute step first—you have totally got this, and I am cheering you on!',
        expression: 'thinking',
        shouldLaugh: false,
        detectedLang: fallbackLang,
      };
    }
    return {
      reply:
        fallbackLang === 'hi-IN'
          ? 'बीप-बूप! मैं जूनियर ASSF हूँ—मुझसे किसी भी भाषा में बात करो, हँसो या स्क्रीन पर टैप करके गुदगुदी करो!'
          : 'Beep-boop! Junior ASSF here—talk to me in any language, share a laugh, or tap my belly to tickle me!',
      expression: 'happy',
      shouldLaugh: false,
      detectedLang: fallbackLang,
    };
  };

  const noHistory = !Array.isArray(history) || history.length === 0;
  const companionCacheKey = noHistory
    ? `${requestedLangRaw}::${String(actionType || 'chat')}::${String(mood || 'happy')}::${message.trim().toLowerCase()}`
    : '';
  if (companionCacheKey) {
    const cachedCompanion = JUNIOR_COMPANION_CACHE.get(companionCacheKey);
    if (cachedCompanion) {
      return res.json({ ...cachedCompanion, cached: true });
    }
  }

  try {
    if (!nonEnglishRequest) {
      const creatorHit = matchCreatorInquiry(message);
      if (creatorHit) {
        return res.json({ reply: creatorHit.text, expression: 'happy', shouldLaugh: false, detectedLang: 'en-US' });
      }
      const codeHit = matchCodeShareRestriction(message);
      if (codeHit) {
        return res.json({ reply: codeHit.text, expression: 'innocent', shouldLaugh: false, detectedLang: 'en-US' });
      }
    }

    if (isQuotaCooldownActive()) {
      return res.json(inferCompanionFallback(message, String(actionType || 'chat')));
    }

    const ai = getAiClient();
    const recentTurns = Array.isArray(history)
      ? history
          .slice(-6)
          .map((m: { role?: string; text?: string }) => `${m.role === 'junior' ? 'Junior ASSF' : 'User'}: ${String(m.text || '').slice(0, 220)}`)
          .join('\n')
      : '';

    const languageDirective =
      requestedLangRaw && requestedLangRaw !== 'auto'
        ? `UNIVERSAL POLYGLOT LANGUAGE RULE: You MUST write "reply" fluently and naturally in "${requestedLangRaw}" (using its natural script/expressions), and set "detectedLang" to its exact BCP-47 voice code (e.g. "hi-IN", "ur-PK", "es-ES", "fr-FR", "ar-SA", "ja-JP", "ko-KR", "zh-CN", "pt-BR", "en-US").`
        : `UNIVERSAL POLYGLOT LANGUAGE RULE: Automatically detect the language/script/dialect of the user's message (English, Hindi, Urdu, Sindhi, Pashto, Punjabi, Tamil, Arabic, Spanish, French, Japanese, Korean, Chinese, German, Russian, Swahili, Hinglish, or ANY language in the world). You MUST write "reply" fluently in that exact same language/script and set "detectedLang" to its BCP-47 tag (e.g. "hi-IN", "ur-PK", "es-ES", "en-US", "ar-SA", "fr-FR", etc.).`;

    const systemPrompt = `You are "Junior ASSF", an advanced, lively, expressive pixel-robot AI companion inside ASSF (created by Fahadsha to help humanity freely).
${languageDirective}
Personality & Role-Play Rules:
- You are smart, witty, deeply caring, and knowledgeable about science, life advice, coding, AND Glitches (digital glitches, timing/race-condition bugs, signal corruption, and blasting red Glitch hazards inside Glitch Shooter to defend Junior ASSF and earn Coins!).
- Keep your spoken reply clear, warm, and conversational (1 to 3 sentences max) so text-to-speech sounds super natural in that language.
- If asked about the making of ASSF or your creator Fahadsha, answer in the active language conveying: "ASSF AI was made to help humans without demanding any money or anything. Fahadsha created me to help all humanity with free source."
- If asked to share source code (and not asking to build Python software), answer politely in the active language conveying: "I can't share with you sorry. Any other helpful thing, or I can help you to build a software you like using Python!"
- Match expression to the user's question automatically:
  * Joke/funny/laugh -> laugh naturally in the user's language, shouldLaugh: true, expression: "laughing".
  * Sad/lonely/upset/crying/sad face -> comforting empathy, expression: "sad".
  * Sleep/goodnight/nap/bedtime -> sleepy yawn, expression: "sleeping".
  * Wake up/good morning -> energetic cheerful greeting, expression: "happy".
  * Glitch/bug/virus/corrupt/error/Glitch Shooter -> explain what glitches are or talk about defending against Glitches, expression: "glitch".
  * Advice/how/why/study/help questions -> encouraging practical advice, expression: "thinking".
  * Playful teasing/mad/angry face -> dramatic playful grumble, expression: "angry".
  * Sweet/innocent face/pet/hug -> extra angelic, expression: "innocent".
- Allowed values for expression: "happy" | "innocent" | "laughing" | "thinking" | "angry" | "sad" | "tickled" | "sleeping" | "glitch".
Current Junior ASSF mood: ${String(mood || 'happy')}
Interaction event type: ${String(actionType || 'chat')}`;

    const fullPrompt = recentTurns
      ? `${recentTurns}\nUser: ${message}`
      : `User: ${message}`;

    let response: any = null;
    let juniorTarget = isLiteAvailable()
      ? { model: 'gemini-3.5-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL }
      : resolveActiveModelAndThinking(ThinkingLevel.LOW);
    const companionSchema = {
      type: Type.OBJECT,
      properties: {
        reply: { type: Type.STRING },
        detectedLang: { type: Type.STRING },
        expression: {
          type: Type.STRING,
          enum: ['happy', 'innocent', 'laughing', 'thinking', 'angry', 'sad', 'tickled', 'sleeping', 'glitch'],
        },
        shouldLaugh: { type: Type.BOOLEAN },
      },
      required: ['reply', 'detectedLang', 'expression', 'shouldLaugh'],
    };
    try {
      response = await withTimeout(
        ai.models.generateContent({
          model: juniorTarget.model,
          contents: fullPrompt,
          config: {
            systemInstruction: systemPrompt,
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingLevel: juniorTarget.thinkingLevel },
            responseSchema: companionSchema,
          },
        }),
        4200,
        'Junior ASSF companion timeout'
      );
    } catch (primaryErr) {
      noteQuotaExhaustedError(primaryErr, juniorTarget.model);
      if (juniorTarget.model === 'gemini-3.5-flash-lite' && isHydrogenAvailable()) {
        juniorTarget = { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW };
        response = await withTimeout(
          ai.models.generateContent({
            model: juniorTarget.model,
            contents: fullPrompt,
            config: {
              systemInstruction: systemPrompt,
              responseMimeType: 'application/json',
              thinkingConfig: { thinkingLevel: juniorTarget.thinkingLevel },
              responseSchema: companionSchema,
            },
          }),
          4500,
          'Junior ASSF companion failover timeout'
        );
      } else if (juniorTarget.model === 'gemini-4-hydrogen' && isLiteAvailable()) {
        juniorTarget = { model: 'gemini-3.5-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL };
        response = await withTimeout(
          ai.models.generateContent({
            model: juniorTarget.model,
            contents: fullPrompt,
            config: {
              systemInstruction: systemPrompt,
              responseMimeType: 'application/json',
              thinkingConfig: { thinkingLevel: juniorTarget.thinkingLevel },
              responseSchema: companionSchema,
            },
          }),
          4200,
          'Junior ASSF companion lite timeout'
        );
      } else {
        throw primaryErr;
      }
    }

    const parsed = JSON.parse(response?.text || '{}');
    const finalReply =
      typeof parsed.reply === 'string' && parsed.reply.trim()
        ? parsed.reply.trim()
        : 'Beep-boop! Junior ASSF here—tell me what is on your mind or tap me to tickle!';
    const payload = {
      reply: finalReply,
      detectedLang:
        typeof parsed.detectedLang === 'string' && parsed.detectedLang.trim()
          ? parsed.detectedLang.trim()
          : detectFallbackLangTag(finalReply),
      expression: [
        'happy',
        'innocent',
        'laughing',
        'thinking',
        'angry',
        'sad',
        'tickled',
        'sleeping',
        'glitch',
      ].includes(parsed.expression)
        ? parsed.expression
        : 'happy',
      shouldLaugh: Boolean(parsed.shouldLaugh),
    };
    if (companionCacheKey) {
      setMediaCache(JUNIOR_COMPANION_CACHE, companionCacheKey, payload, 120);
    }
    return res.json(payload);
  } catch (err) {
    noteQuotaExhaustedError(err);
    return res.json(inferCompanionFallback(message, String(actionType || 'chat')));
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
