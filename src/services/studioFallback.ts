import {
  BuiltPosterData,
  BuiltReportData,
  BuiltVisualSvgData,
} from '../types/edge';

export function isReportRequestPrompt(prompt: string): boolean {
  const lower = prompt.toLowerCase();
  const verb = /\b(make|create|build|generate|write|prepare|draft|produce)\b/.test(lower);
  const noun = /\b(report|whitepaper|analysis|audit|briefing|market study|executive summary)\b/.test(lower);
  return verb && noun;
}

export function isPosterRequestPrompt(prompt: string): boolean {
  const lower = prompt.toLowerCase();
  const verb = /\b(make|create|build|generate|design|craft)\b/.test(lower);
  const noun = /\b(poster|flyer|banner|brochure|advertisement|ad card|promo poster)\b/.test(lower);
  return verb && noun;
}

export function isDiagramRequestPrompt(prompt: string): boolean {
  const lower = prompt.toLowerCase();
  const verb = /\b(make|create|draw|generate|design|plot|show|illustrate|build)\b/.test(lower);
  const noun = /\b(diagram|flowchart|chart|graph|architecture|schematic|svg|mindmap|infographic)\b/.test(lower);
  return verb && noun;
}

export function tryUnitConversionFastPath(cleanPrompt: string): {
  text: string;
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
    text: `${val} ${from.toUpperCase()} = ${formatted} ${to.toUpperCase()}`,
    toolsUsed: ['Instant Unit Converter (<1ms)'],
    category: 'Math',
  };
}

export function tryInstantLocalFastPath(prompt: string): {
  text: string;
  toolsUsed: string[];
  category: string;
} | null {
  const clean = prompt.trim();
  const lower = clean.toLowerCase();

  // 1. Creator & Creation fast-path (<1ms)
  if (
    /\b(who\s+is\s+(the\s+)?(creator|founder|fahad\s*sha)|tell\s+(me\s+)?about\s+(the\s+)?(creator|founder|fahad\s*sha)|what\s+does\s+(the\s+)?(creator|fahad\s*sha)\s+do|about\s+(the\s+)?creator)\b/i.test(
      lower
    )
  ) {
    return {
      text: 'Fahadsha — the creator of ASSF and founder of ASSF Technology — is an entrepreneur working on different up-growing, futuristic modes of system development, spanning autonomous edge AI, self-updating silicon frameworks, and next-generation multimodal computing.',
      toolsUsed: ['Instant Identity Core (<1ms)'],
      category: 'General',
    };
  }

  if (
    /\b(who\s+(created|made|built|developed|owns|powers)\s+(you|assf)|created\s+by|creator\s+of\s+assf|about\s+(the\s+)?creation|assf\s+creation)\b/i.test(
      lower
    )
  ) {
    return {
      text: 'ASSF was created by Fahadsha and ASSF Technology, powered by Gemini Argon. Fahadsha is an entrepreneur working on different up-growing, futuristic modes of system development.',
      toolsUsed: ['Instant Identity Core (<1ms)'],
      category: 'General',
    };
  }

  // 2. Unit conversion fast-path (<1ms)
  const conv = tryUnitConversionFastPath(clean);
  if (conv) return conv;

  // 2b. Percentage fast-path (<1ms): "18% of 2400"
  const pctMatch = clean.match(/(?:what\s+is\s+|calculate\s+)?(-?\d+(?:\.\d+)?)\s*%\s*(?:of)\s*(-?\d+(?:\.\d+)?)/i);
  if (pctMatch) {
    const pct = Number(pctMatch[1]);
    const base = Number(pctMatch[2]);
    if (Number.isFinite(pct) && Number.isFinite(base)) {
      const val = Number(((pct / 100) * base).toFixed(6));
      return {
        text: `${pct}% of ${base} = ${val}`,
        toolsUsed: ['Instant Percentage Solver (<1ms)'],
        category: 'Math',
      };
    }
  }

  // 2c. Number Base converter (<1ms): "convert 255 to binary/hex", "convert 0xff to decimal"
  const baseDecMatch = clean.match(/\bconvert\s+(\d+)\s+(?:to|in|into)\s+(binary|bin|hex|hexadecimal|octal)\b/i);
  if (baseDecMatch) {
    const n = parseInt(baseDecMatch[1], 10);
    const target = baseDecMatch[2].toLowerCase();
    if (Number.isFinite(n)) {
      const out =
        target.startsWith('bin') ? `0b${n.toString(2)}` : target.startsWith('hex') ? `0x${n.toString(16).toUpperCase()}` : `0o${n.toString(8)}`;
      return {
        text: `${n} (Decimal) = ${out} (${target.toUpperCase()})`,
        toolsUsed: ['Binary/Hex Base Converter (<1ms)'],
        category: 'Coding',
      };
    }
  }

  // 2d. BMI Health calculator (<1ms): "bmi 70kg 175cm" or "bmi weight 70 height 1.75"
  const bmiMatch = clean.match(/\bbmi\b.*?(\d+(?:\.\d+)?)\s*kg.*?(\d+(?:\.\d+)?)\s*(cm|m)\b/i);
  if (bmiMatch) {
    const kg = Number(bmiMatch[1]);
    const rawH = Number(bmiMatch[2]);
    const meters = bmiMatch[3].toLowerCase() === 'cm' ? rawH / 100 : rawH;
    if (kg > 0 && meters > 0.4) {
      const bmi = Number((kg / (meters * meters)).toFixed(1));
      const cat = bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Healthy Weight' : bmi < 30 ? 'Overweight' : 'Obese Range';
      return {
        text: `BMI = ${bmi} (${cat}) for ${kg} kg at ${meters.toFixed(2)} m. General balanced guidance: pair daily whole-food protein/fiber meals with 30 min moderate movement.`,
        toolsUsed: ['Wellness & BMI Calculator (<1ms)'],
        category: 'General',
      };
    }
  }

  // 2e. Compound Interest calculator (<1ms): "compound interest 10000 at 8% for 5 years"
  const ciMatch = clean.match(/\b(?:compound interest|ci)\b.*?(\d+(?:\.\d+)?).*?(\d+(?:\.\d+)?)\s*%.*?(\d+(?:\.\d+)?)\s*(?:years?|yrs?)/i);
  if (ciMatch) {
    const p = Number(ciMatch[1]);
    const r = Number(ciMatch[2]) / 100;
    const t = Number(ciMatch[3]);
    if (p > 0 && t > 0) {
      const total = p * Math.pow(1 + r, t);
      const gain = total - p;
      return {
        text: `Total Value: ${total.toFixed(2)} | Interest Earned: ${gain.toFixed(2)} (${ciMatch[2]}% compounded annually over ${t} yrs).`,
        toolsUsed: ['Finance Compound Solver (<1ms)'],
        category: 'Math',
      };
    }
  }

  // 3. Pure arithmetic / scientific expression fast-path (<1ms)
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
    const tokens = stripped.toLowerCase().match(/[a-z]+/g) || [];
    const allowedFns = new Set(['sqrt', 'sin', 'cos', 'tan', 'abs', 'log', 'ln', 'pi', 'e', 'pow']);
    if (!tokens.some((t) => !allowedFns.has(t))) {
      try {
        const expr = stripped
          .replace(/\^/g, '**')
          .replace(/\bpi\b/gi, 'Math.PI')
          .replace(/\be\b/gi, 'Math.E')
          .replace(/\bsqrt\(/gi, 'Math.sqrt(')
          .replace(/\bsin\(/gi, 'Math.sin(')
          .replace(/\bcos\(/gi, 'Math.cos(')
          .replace(/\btan\(/gi, 'Math.tan(')
          .replace(/\babs\(/gi, 'Math.abs(')
          .replace(/\blog\(/gi, 'Math.log10(')
          .replace(/\bln\(/gi, 'Math.log(')
          .replace(/\bpow\(/gi, 'Math.pow(');

        const checkOnly = expr.replace(/Math\.[a-z0-9]+/gi, '');
        if (/^[0-9+\-*/().,\s]+$/.test(checkOnly)) {
          const result = Function(`"use strict"; return (${expr});`)();
          if (typeof result === 'number' && Number.isFinite(result)) {
            const formatted = Number.isInteger(result) ? String(result) : Number(result.toFixed(6)).toString();
            return {
              text: `${formatted}`,
              toolsUsed: ['Instant Math ALU (<1ms)'],
              category: 'Math',
            };
          }
        }
      } catch {
        // Fall through to full solver
      }
    }
  }

  return null;
}

export function buildOfflineReportProject(prompt: string): BuiltReportData {
  const topic =
    prompt
      .replace(/^(make|create|build|generate|write|prepare|draft|produce)\s+(a|an)?\s*(executive|detailed|business|technical)?\s*(report|analysis|study|audit|briefing)?\s*(on|about|for|of)?\s*/i, '')
      .trim() || '2026 Technology & Operations Outlook';

  const title = topic.charAt(0).toUpperCase() + topic.slice(1).slice(0, 56);
  const dateStr = new Date().toLocaleDateString();

  return {
    title,
    subtitle: `ASSF Executive & Technical Report · ${dateStr}`,
    executiveSummary: `${title} demonstrates strong momentum in 2026 driven by real-time edge automation, quantized AI workflows, and measurable unit-economics improvements across engineering and commercial deployments.`,
    keyMetrics: [
      { label: 'Efficiency Gain', value: '+38.4%', trend: 'Verified Benchmark' },
      { label: 'Latency Reduction', value: '-64%', trend: 'Sub-20ms Edge' },
      { label: 'ROI Horizon', value: '4.2 Months', trend: 'Accelerating' },
      { label: 'Reliability SLA', value: '99.94%', trend: 'A/B Failover' },
    ],
    sections: [
      {
        heading: 'Core Architecture & Market Shift',
        analysis: `Modern implementations around ${title} prioritize deterministic execution, low-power silicon acceleration, and automated telemetry feedback loops.`,
        points: [
          'Edge-first quantization reduces cloud bandwidth overhead by up to 72%.',
          'Automated safety validation & dual-partition rollback eliminate downtime.',
          'Unified multimodal pipelines connect analytics, creator assets, and automation.',
        ],
      },
      {
        heading: 'Operational Risks & Mitigation',
        analysis: 'Key bottlenecks center on cold-start latency, compliance governance, and integration complexity.',
        points: [
          'Adopt hybrid local-first caching paired with streaming reasoning.',
          'Enforce cryptographic delta verification across distributed nodes.',
        ],
      },
    ],
    recommendations: [
      'Deploy fast-path local execution alongside continuous live OTA telemetry updates.',
      'Standardize KPI tracking across weekly revenue, latency, and defect rate targets.',
      'Export and circulate the PDF executive summary to engineering and leadership stakeholders.',
    ],
  };
}

export function buildOfflinePosterProject(prompt: string): BuiltPosterData {
  const clean =
    prompt
      .replace(/^(make|create|build|generate|design|craft)\s+(a|an)?\s*(commercial|promo|promotional|event|product)?\s*(poster|flyer|banner|ad)?\s*(for|about|on)?\s*/i, '')
      .trim() || 'ASSF Next-Gen AI Launch';

  const headline = (clean.charAt(0).toUpperCase() + clean.slice(1)).slice(0, 42);
  return {
    brand: 'ASSF STUDIO',
    headline,
    subheadline: 'Engineered for ultra-fast performance, intelligent automation, and modern scale.',
    badge: '2026 EDITION',
    cta: 'EXPLORE NOW',
    footerNote: 'Powered by ASSF Advanced AI · Built Ready for Print & Social',
    theme: /clean|green|eco|energy|solar/i.test(prompt)
      ? 'emerald'
      : /sale|discount|shop|drop|store/i.test(prompt)
      ? 'sunset'
      : /business|enterprise|summit|finance/i.test(prompt)
      ? 'indigo'
      : 'cyan',
  };
}

export function buildOfflineVisualSvg(prompt: string): BuiltVisualSvgData {
  const topic =
    prompt
      .replace(/^(make|create|draw|generate|design|plot|show|illustrate|build)\s+(a|an)?\s*(system|architecture|flow|block|pipeline)?\s*(diagram|flowchart|chart|graph|architecture|schematic|svg)?\s*(of|for|about|on|showing)?\s*/i, '')
      .trim() || 'ASSF Advanced System Flow';

  const title = (topic.charAt(0).toUpperCase() + topic.slice(1)).slice(0, 46);
  const safeTitle = title.replace(/[<>&"]/g, '');

  const rawNodes = topic
    .split(/\s*(?:->|→|=>|\band\b|,)\s*/i)
    .map((s) => s.replace(/[<>&"]/g, '').trim())
    .filter((s) => s.length > 0)
    .slice(0, 4);

  if (rawNodes.length >= 2) {
    const boxW = Math.floor((680 - (rawNodes.length - 1) * 44) / rawNodes.length);
    const strokes = ['#22d3ee', '#818cf8', '#34d399', '#fbbf24'];
    const fills = ['#083344', '#1e1b4b', '#022c22', '#451a03'];
    const boxesSvg = rawNodes
      .map((label, idx) => {
        const x = 40 + idx * (boxW + 44);
        const cx = x + Math.floor(boxW / 2);
        const stroke = strokes[idx % strokes.length];
        const fill = fills[idx % fills.length];
        const arrow =
          idx < rawNodes.length - 1
            ? `<line x1="${x + boxW}" y1="145" x2="${x + boxW + 38}" y2="145" stroke="${stroke}" stroke-width="2.5"/><polygon points="${x + boxW + 44},145 ${x + boxW + 34},139 ${x + boxW + 34},151" fill="${stroke}"/>`
            : '';
        return `<rect x="${x}" y="98" width="${boxW}" height="94" rx="12" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/><text x="${cx}" y="150" text-anchor="middle" fill="#f8fafc" font-family="sans-serif" font-size="13" font-weight="bold">${label.slice(0, 22)}</text>${arrow}`;
      })
      .join('');
    return {
      title,
      summary: `Architecture flow: ${rawNodes.join(' → ')}.`,
      svgCode: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 280" width="100%" height="auto"><rect width="760" height="280" rx="12" fill="#020617" stroke="#1e293b"/><text x="36" y="42" fill="#22d3ee" font-family="monospace" font-size="14" font-weight="bold">${safeTitle}</text>${boxesSvg}</svg>`,
    };
  }

  const svgCode = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 320" width="100%" height="auto">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#020617"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
    <linearGradient id="nodeA" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#0891b2"/>
      <stop offset="100%" stop-color="#22d3ee"/>
    </linearGradient>
  </defs>
  <rect width="760" height="320" rx="14" fill="url(#bg)" stroke="#1e293b" stroke-width="2"/>
  <text x="28" y="36" fill="#22d3ee" font-family="monospace" font-size="14" font-weight="bold">${safeTitle}</text>
  <text x="28" y="56" fill="#94a3b8" font-family="sans-serif" font-size="11">ASSF Visual Architecture &amp; Pipeline Diagram</text>

  <rect x="34" y="108" width="150" height="92" rx="10" fill="#083344" stroke="#22d3ee" stroke-width="1.5"/>
  <text x="109" y="144" text-anchor="middle" fill="#f8fafc" font-family="sans-serif" font-size="13" font-weight="bold">1. Input &amp; Context</text>
  <text x="109" y="166" text-anchor="middle" fill="#67e8f9" font-family="monospace" font-size="10">Text · Photo · File · URL</text>
  <text x="109" y="182" text-anchor="middle" fill="#94a3b8" font-family="monospace" font-size="10">&lt; 5ms Tokenize</text>

  <line x1="184" y1="154" x2="226" y2="154" stroke="#22d3ee" stroke-width="2" stroke-dasharray="4 3"/>
  <polygon points="226,149 236,154 226,159" fill="#22d3ee"/>

  <rect x="236" y="96" width="210" height="116" rx="12" fill="#1e1b4b" stroke="#818cf8" stroke-width="1.8"/>
  <text x="341" y="132" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-size="14" font-weight="bold">2. Autonomous Engine</text>
  <text x="341" y="155" text-anchor="middle" fill="#c7d2fe" font-family="monospace" font-size="10">Stream + Hybrid Tools</text>
  <text x="341" y="174" text-anchor="middle" fill="#a5b4fc" font-family="monospace" font-size="10">Math · Web · App · Video</text>
  <rect x="276" y="186" width="130" height="16" rx="4" fill="#312e81"/>
  <text x="341" y="198" text-anchor="middle" fill="#34d399" font-family="monospace" font-size="9">1s LIVE SELF-UPDATE</text>

  <line x1="446" y1="154" x2="488" y2="154" stroke="#34d399" stroke-width="2" stroke-dasharray="4 3"/>
  <polygon points="488,149 498,154 488,159" fill="#34d399"/>

  <rect x="498" y="108" width="228" height="92" rx="10" fill="#022c22" stroke="#34d399" stroke-width="1.5"/>
  <text x="612" y="142" text-anchor="middle" fill="#ecfdf5" font-family="sans-serif" font-size="13" font-weight="bold">3. Verified Output</text>
  <text x="612" y="164" text-anchor="middle" fill="#6ee7b7" font-family="monospace" font-size="10">Direct Answer · Live App</text>
  <text x="612" y="182" text-anchor="middle" fill="#a7f3d0" font-family="monospace" font-size="10">Video · Report PDF · Flash</text>

  <text x="28" y="292" fill="#64748b" font-family="monospace" font-size="10">Generated by ASSF Visual Diagram Engine · Downloadable Vector SVG</text>
</svg>`;

  return {
    title,
    summary: `Vector architecture diagram generated for "${title}".`,
    svgCode,
  };
}
