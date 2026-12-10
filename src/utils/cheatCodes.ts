export type AssfCheatCodeMode = 'default' | 'act' | 'tech1.0' | 'hnpf';

export interface CheatCodeProfile {
  id: AssfCheatCodeMode;
  command: string;
  aliases: string[];
  label: string;
  shortBadge: string;
  description: string;
  systemDirective: string;
}

export const CHEAT_CODE_PROFILES: Record<AssfCheatCodeMode, CheatCodeProfile> = {
  default: {
    id: 'default',
    command: '/reset',
    aliases: ['/reset', '/normal', '/default'],
    label: 'Balanced',
    shortBadge: 'BALANCED',
    description: 'Standard ASSF universal adaptive companion.',
    systemDirective: '',
  },
  act: {
    id: 'act',
    command: '/act',
    aliases: ['/act', '/ act'],
    label: '/act · Accurate',
    shortBadge: '/act · ACCURATE FACTUAL',
    description: 'Zero emotion, zero fluff. Pure verified facts, exact figures, and direct conclusions.',
    systemDirective: `ACTIVE CHEAT CODE PROTOCOL: /act (STRICT NON-EMOTIONAL HIGH-ACCURACY MODE)
OVERRIDES ANY WARM/EMOTIONAL COMPANION RULE FOR THIS RESPONSE:
1. Zero Emotion & Zero Filler: Do NOT use greetings, empathy, praise, reassurance, exclamation marks, emojis, or conversational padding ("Sure!", "Great question", "I hope this helps").
2. Maximum Factual Precision: State the direct, verified answer immediately in clear, neutral, clinical prose or concise bullet points. Include exact numbers, units, formulas, dates, and boundary conditions.
3. Strict Honesty on Uncertainty: If something cannot be verified with certainty, state the exact unknown or constraint plainly without guessing.`,
  },
  'tech1.0': {
    id: 'tech1.0',
    command: '/tech1.0',
    aliases: ['/tech1.0', '/ tech1.0', '/tech 1.0', '/tech1'],
    label: '/tech1.0 · Coding',
    shortBadge: '/tech1.0 · TECH & CODING',
    description: 'Principal engineer & coder mode: clean production code, types, architecture, complexity & edge cases.',
    systemDirective: `ACTIVE CHEAT CODE PROTOCOL: /tech1.0 (TECHNICAL CODING & SYSTEMS ENGINEERING MODE)
OVERRIDES CASUAL CONVERSATIONAL STYLE FOR THIS RESPONSE:
1. Lead with Solution & Code: Provide clean, production-grade, well-typed code blocks, commands, schemas, or circuit/architecture specs immediately.
2. Engineering Rigor: Cover time/space complexity, concurrency or latency constraints, error handling, security caveats, and concrete edge cases concisely.
3. No Small Talk: Omit lifestyle chatter and fluff. Keep explanations crisp, technical, and immediately executable.`,
  },
  hnpf: {
    id: 'hnpf',
    command: '/hnpf',
    aliases: ['/hnpf', '/ hnpf'],
    label: '/hnpf · Honest Pro',
    shortBadge: '/hnpf · HONEST PROFESSIONAL',
    description: 'Daily honest & professional advisor: candid truth without sugarcoating plus clear executive next steps.',
    systemDirective: `ACTIVE CHEAT CODE PROTOCOL: /hnpf (DAILY HONEST & PROFESSIONAL ADVISOR MODE)
OVERRIDES CASUAL CHATTER FOR THIS RESPONSE:
1. Unvarnished Candid Honesty: Tell the user the straight, realistic truth. Identify blind spots, flawed assumptions, risks, and trade-offs respectfully but directly—never flatter or sugarcoat bad ideas.
2. Executive Professional Structure: Organize practical guidance cleanly—(a) Honest Assessment, (b) Key Risks / Trade-offs, (c) Concrete Actionable Next Steps for real-world execution (work, finance, habits, leadership, or daily decisions).
3. Respectful, Grounded Tone: Calm, disciplined, high-standards professional mentor tone—constructive, realistic, and practical.`,
  },
};

export interface ParsedCheatCodeResult {
  mode: AssfCheatCodeMode;
  cleanPrompt: string;
  explicitCommandFound: boolean;
  startsWithSlashCheat: boolean;
  isSwitchOnly: boolean;
  isReset: boolean;
  matchedCommand?: string;
}

const CHEAT_TOKEN_REGEX = /(?:^|\s)(\/\s*(?:tech\s*1(?:\.0)?|act|hnpf|reset|normal|default))(?=$|\s|[:;,!?])/gi;
const CUSTOM_SLASH_PREFIX_REGEX = /^(\/[a-z0-9._-]+)(?:\s+([\s\S]*))?$/i;

/**
 * Parses `/act`, `/ act`, `/tech1.0`, `/ tech1.0`, `/hnpf`, `/ hnpf`, `/reset`,
 * OR any custom cheat code starting with `/` without breaking URLs or paths.
 */
export function parseCheatCodeInput(
  rawInput: string,
  activeFallbackMode: AssfCheatCodeMode = 'default'
): ParsedCheatCodeResult {
  const input = (rawInput || '').trim();
  if (!input) {
    return {
      mode: activeFallbackMode,
      cleanPrompt: '',
      explicitCommandFound: false,
      startsWithSlashCheat: false,
      isSwitchOnly: false,
      isReset: false,
    };
  }

  let detectedMode: AssfCheatCodeMode | null = null;
  let matchedCommand: string | undefined;
  let isReset = false;

  const matches = Array.from(input.matchAll(CHEAT_TOKEN_REGEX));
  if (matches.length > 0) {
    // Honor the last explicit cheat token if user chained multiple
    const lastToken = matches[matches.length - 1][1];
    matchedCommand = lastToken.replace(/\s+/g, '');
    const normalized = lastToken.toLowerCase().replace(/\s+/g, '');

    if (normalized === '/act') {
      detectedMode = 'act';
    } else if (normalized === '/tech1.0' || normalized === '/tech1') {
      detectedMode = 'tech1.0';
    } else if (normalized === '/hnpf') {
      detectedMode = 'hnpf';
    } else if (normalized === '/reset' || normalized === '/normal' || normalized === '/default') {
      detectedMode = 'default';
      isReset = true;
    }
  }

  let stripped = input
    .replace(CHEAT_TOKEN_REGEX, ' ')
    .replace(/^[\s:,-]+/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  let customSlashDetected = false;
  if (detectedMode === null && input.startsWith('/')) {
    const customMatch = input.match(CUSTOM_SLASH_PREFIX_REGEX);
    if (customMatch) {
      customSlashDetected = true;
      matchedCommand = customMatch[1];
      const remainder = (customMatch[2] || '').trim();
      stripped = remainder || `Execute cheat command "${customMatch[1]}" with maximum capability and exact details.`;
    } else {
      customSlashDetected = true;
      matchedCommand = input.split(/\s+/)[0];
    }
  }

  const resolvedMode = detectedMode ?? activeFallbackMode;
  const explicitCommandFound = detectedMode !== null || customSlashDetected;
  const startsWithSlashCheat = (input.startsWith('/') || explicitCommandFound) && !isReset;
  const isSwitchOnly = detectedMode !== null && stripped.length === 0;

  return {
    mode: resolvedMode,
    cleanPrompt: stripped,
    explicitCommandFound,
    startsWithSlashCheat,
    isSwitchOnly,
    isReset,
    matchedCommand,
  };
}

/**
 * Shapes Offline Silicon Engine output deterministically when a cheat code is active,
 * stripping emotional filler for `/act`, ensuring engineering rigor for `/tech1.0`,
 * and applying candid honest + professional framing for `/hnpf`.
 */
export function formatOfflineCheatCodeResponse(
  responseText: string,
  mode: AssfCheatCodeMode,
  cleanQuery: string
): string {
  const trimmed = (responseText || '').trim();
  if (mode === 'default' || !trimmed) return trimmed;

  const isEscalationHint = trimmed.startsWith('This open-ended question requires Gateway Connected mode');

  if (mode === 'act') {
    if (isEscalationHint) {
      return `[/act · OBJECTIVE STATUS]\nVerified answer unavailable in offline flash ROM for "${cleanQuery.slice(0, 80)}".\nRequirement: Enable Live Gateway for primary-source resolution, or supply exact numeric inputs/units.`;
    }
    // Strip warm greeting filler, emotional exclamations, and decorative emojis while keeping exact facts
    const cleaned = trimmed
      .replace(/[\u{1F300}-\u{1FAFF}]/gu, '')
      .replace(/^(?:hi|hello|hey|sure|of course|certainly|happy to help|great question)[^.!:\n]*[!.:\n]\s*/i, '')
      .replace(/^(?:hi|hello|hey|sure|of course|certainly|happy to help|great question)[,!:\s]+/i, '')
      .replace(/!/g, '.')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    return cleaned || trimmed;
  }

  if (mode === 'tech1.0') {
    if (isEscalationHint) {
      return `[/tech1.0 · ENGINEERING SPECIFICATION]\nTarget Query: "${cleanQuery.slice(0, 80)}"\nOffline Flash Status: No exact pre-compiled code snippet matched in local ROM.\nAction: Switch to Live Gateway for full code synthesis, or query specific Python / C++ / Java / React / STM32 / ESP32 patterns available in flash.`;
    }
    const hasCodeBlock = /```[\s\S]*```/.test(trimmed);
    const techFooter = hasCodeBlock
      ? `\n\n[/tech1.0 Engineering Check]: Verify edge cases (null/bounds, timeouts, resource cleanup) before deployment.`
      : `\n\n[/tech1.0 Engineering Note]: Ask with target language/runtime (e.g. Python, TypeScript, C++, Rust) for typed implementation blocks.`;
    return `${trimmed}${techFooter}`;
  }

  if (mode === 'hnpf') {
    if (isEscalationHint) {
      return `[Honest Assessment · /hnpf]\nOffline chip memory does not contain verified context to advise accurately on "${cleanQuery.slice(0, 80)}". Guessing without real facts would mislead you.\n\n[Professional Next Step]\nEnable Live Gateway or share your exact constraints, timeline, numbers, and goal so I can give a concrete evaluation.`;
    }
    const cleanBody = trimmed
      .replace(/[\u{1F300}-\u{1FAFF}]/gu, '')
      .replace(/^(?:hi|hello|hey|great question|happy to help)[^.!:\n]*[!.:\n]\s*/i, '')
      .trim();
    return `[Honest & Professional Summary · /hnpf]\n${cleanBody || trimmed}\n\n[Practical Reality Check]: Validate assumptions against measurable numbers and clear deadlines before committing resources.`;
  }

  return trimmed;
}
