import type { AssfCheatCodeMode } from './cheatCodes.ts';

export type UserMood = 'neutral' | 'happy' | 'sad' | 'stressed' | 'motivated';

export interface UserProfileMemory {
  nickname?: string;
  email?: string;
  displayName?: string;
  roleOrWork?: string;
  mainGoal?: string;
  interests?: string;
  recentMood?: UserMood;
  notes?: string;
  updatedAt?: string;
}

const MEMORY_STORAGE_PREFIX = 'assf_user_memory_v1_';

export function loadLocalUserMemory(memberId: string): UserProfileMemory {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(`${MEMORY_STORAGE_PREFIX}${memberId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as UserProfileMemory) : {};
  } catch {
    return {};
  }
}

export function saveLocalUserMemory(memberId: string, memory: UserProfileMemory): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      `${MEMORY_STORAGE_PREFIX}${memberId}`,
      JSON.stringify({ ...memory, updatedAt: new Date().toISOString() })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function formatUserMemoryForPrompt(memory?: UserProfileMemory | null): string {
  if (!memory) return 'No saved personal profile details yet.';
  const lines: string[] = [];
  const name = memory.nickname || memory.displayName;
  if (name) lines.push(`Preferred Name: ${name}`);
  if (memory.email) lines.push(`Signed-In Gmail: ${memory.email}`);
  if (memory.roleOrWork) lines.push(`Role / Study / Work: ${memory.roleOrWork}`);
  if (memory.mainGoal) lines.push(`Current Goal: ${memory.mainGoal}`);
  if (memory.interests) lines.push(`Interests / Likes: ${memory.interests}`);
  if (memory.recentMood && memory.recentMood !== 'neutral') lines.push(`Recent Mood: ${memory.recentMood}`);
  if (memory.notes) lines.push(`Personal Notes: ${memory.notes}`);
  return lines.length > 0 ? lines.join(' | ') : 'No saved personal profile details yet.';
}

const NAME_STOPWORDS = new Set([
  'sad',
  'happy',
  'stressed',
  'tired',
  'exhausted',
  'lonely',
  'fine',
  'good',
  'great',
  'okay',
  'ok',
  'back',
  'here',
  'ready',
  'bored',
  'angry',
  'upset',
  'worried',
  'anxious',
  'confused',
  'down',
  'sick',
  'hungry',
  'sleepy',
  'busy',
  'working',
  'studying',
  'learning',
  'building',
  'making',
  'trying',
  'feeling',
  'going',
  'doing',
  'looking',
  'asking',
  'a',
  'an',
  'the',
  'not',
  'very',
  'so',
  'really',
  'just',
]);

export function extractUserMemoryUpdates(
  message: string,
  current: UserProfileMemory = {}
): { next: UserProfileMemory; learnedFields: string[] } {
  const clean = message.trim();
  if (!clean) return { next: current, learnedFields: [] };

  const next: UserProfileMemory = { ...current };
  const learnedFields: string[] = [];

  // 1. Name / Nickname extraction (strictly avoiding mood/adjective false positives)
  const explicitNameMatch =
    clean.match(/\b(?:my name is|call me|you can call me|i'?m called)\s+([A-Za-z][A-Za-z0-9 .'-]{1,32}?)(?:[,.;!?]|\band\b|\bi\b|$)/i) ||
    clean.match(/\bi(?:'m| am)\s+([A-Z][a-z]{1,20}(?:\s+[A-Z][a-z]{1,20})?)(?:[,.;!?]|\band\b|$)/);

  if (explicitNameMatch && explicitNameMatch[1]) {
    const candidate = explicitNameMatch[1].trim().replace(/\s+/g, ' ');
    const firstWord = candidate.split(' ')[0].toLowerCase();
    if (
      candidate.length >= 2 &&
      candidate.length <= 36 &&
      !NAME_STOPWORDS.has(firstWord) &&
      !/\b(sad|happy|stressed|student|engineer|developer|doctor|teacher|artist)\b/i.test(candidate)
    ) {
      if (next.nickname !== candidate) {
        next.nickname = candidate;
        learnedFields.push(`Name: ${candidate}`);
      }
    }
  }

  // 2. Role / Study / Work extraction
  const roleMatch =
    clean.match(/\bi(?:'m| am)\s+(?:a|an)\s+([a-z0-9 .+\-/#&]{3,48}?)(?:[,.;!?]|\band\b|\bwho\b|\bworking on\b|$)/i) ||
    clean.match(/\bi\s+(?:work as|study|am studying)\s+(?:a|an|in)?\s*([a-z0-9 .+\-/#&]{3,48}?)(?:[,.;!?]|\band\b|$)/i);
  if (roleMatch && roleMatch[1]) {
    const candidate = roleMatch[1].trim();
    if (
      candidate.length >= 3 &&
      !/\b(feeling|little|bit|lot|sad|happy|stressed|good|bad|big fan)\b/i.test(candidate)
    ) {
      if (next.roleOrWork !== candidate) {
        next.roleOrWork = candidate;
        learnedFields.push(`Role: ${candidate}`);
      }
    }
  }

  // 3. Goal / Aspiration extraction
  const goalMatch =
    clean.match(/\bmy\s+(?:main\s+)?goal\s+is\s+(?:to\s+)?([^.!?\n]{4,100})/i) ||
    clean.match(/\bi\s+(?:want to|dream of|plan to|am preparing for|am working on)\s+([^.!?\n]{4,90})/i) ||
    clean.match(/\bworking\s+on\s+([^.!?\n]{4,90})/i);
  if (goalMatch && goalMatch[1]) {
    const candidate = goalMatch[1].trim();
    if (!/\b(die|give up|quit|cry|sleep right now|make a video|make a photo|create a video|create a photo)\b/i.test(candidate)) {
      if (next.mainGoal !== candidate) {
        next.mainGoal = candidate;
        learnedFields.push(`Goal: ${candidate.slice(0, 48)}`);
      }
    }
  }

  // 4. Interests / Likes extraction
  const interestMatch = clean.match(/\b(?:i really enjoy|i love|my hobbies? (?:are|is)|i am interested in)\s+([^.!?\n]{3,90})/i);
  if (interestMatch && interestMatch[1]) {
    const candidate = interestMatch[1].trim();
    if (
      !/\b(you|talking to you|making a video|making videos)\b/i.test(candidate) &&
      next.interests !== candidate
    ) {
      next.interests = candidate;
      learnedFields.push(`Interests: ${candidate.slice(0, 40)}`);
    }
  }

  // 4b. Personal Notes / Location / Skills / Tools extraction ("remember that ...", "note that ...", "i live in ...", "i use ...")
  const noteMatch =
    clean.match(/\b(?:remember that|please note|note that|keep in mind that|fyi)\s+([^.!?\n]{4,140})/i) ||
    clean.match(/\b(?:my skills?(?:\s+are)?|i specialize in|i live in|i am from|i use)\s+([^.!?\n]{3,110})/i);
  if (noteMatch && noteMatch[1]) {
    const candidate = noteMatch[1].trim();
    const existingNotes = (next.notes || '').trim();
    if (candidate.length >= 3 && !existingNotes.toLowerCase().includes(candidate.toLowerCase())) {
      next.notes = existingNotes ? `${existingNotes}; ${candidate}`.slice(0, 260) : candidate;
      learnedFields.push(`Notes: ${candidate.slice(0, 42)}`);
    }
  }

  // 5. Mood detection
  const lower = clean.toLowerCase();
  if (!/\b(make|create|generate|build|draw)\s+(?:a|an|the)?\s*.*\b(video|photo|image|poster|app|website|diagram)\b/i.test(lower)) {
    if (/\b(i feel happy|i am happy|i'm happy|so happy|feeling happy|great news|i passed|i won|got selected|got the job|feeling excited|i'm excited|feeling proud)\b/i.test(lower)) {
      next.recentMood = 'happy';
    } else if (/\b(i feel sad|i am sad|i'm sad|feeling sad|feeling down|lonely|heartbroken|crying|miserable|unhappy|bad day|hurt|depressed)\b/i.test(lower)) {
      next.recentMood = 'sad';
    } else if (/\b(stressed|overwhelmed|anxious|burnt out|burnout|too much pressure|exhausted|worried|panic)\b/i.test(lower)) {
      next.recentMood = 'stressed';
    } else if (/\b(motivate me|need motivation|give up|demotivated|inspire me|ready to grind|let's do this)\b/i.test(lower)) {
      next.recentMood = 'motivated';
    }
  }

  next.updatedAt = new Date().toISOString();
  return { next, learnedFields };
}

export function buildUserProfileKnowledgeDelta(
  memory: UserProfileMemory,
  currentVersion = 'v5.0.0',
  chipName = 'ASSF-Core'
): {
  version: string;
  title: string;
  trigger: string;
  response: string;
  category: 'General' | 'Custom';
  deltaItems: Array<{
    triggerPattern: string;
    intent: string;
    responseTemplate: string;
    category: 'General' | 'Custom';
    actionCode?: string;
  }>;
} {
  const displayName = memory.nickname || memory.displayName || 'User';
  const summaryParts: string[] = [`Name: ${displayName}`];
  if (memory.email) summaryParts.push(`Gmail: ${memory.email}`);
  if (memory.roleOrWork) summaryParts.push(`Role: ${memory.roleOrWork}`);
  if (memory.mainGoal) summaryParts.push(`Goal: ${memory.mainGoal}`);
  if (memory.interests) summaryParts.push(`Interests: ${memory.interests}`);
  if (memory.recentMood && memory.recentMood !== 'neutral') summaryParts.push(`Mood: ${memory.recentMood}`);
  if (memory.notes) summaryParts.push(`Notes: ${memory.notes}`);

  const baseVer = currentVersion.replace(/^v/i, '').split('-')[0];
  const parts = baseVer.split('.').map((n) => parseInt(n, 10));
  const major = Number.isFinite(parts[0]) ? parts[0] : 5;
  const minor = Number.isFinite(parts[1]) ? parts[1] : 0;
  const patch = (Number.isFinite(parts[2]) ? parts[2] : 0) + 1;
  const nextVersion = `v${major}.${minor}.${patch}-user`;

  const responseText = `[Personalized Profile Delta · ${chipName}]\nUpdated ASSF user context for ${displayName}:\n• ${summaryParts.join('\n• ')}`;
  const triggerTokens = [
    displayName.toLowerCase(),
    'my profile',
    'user info',
    'about me',
    ...(memory.roleOrWork ? [memory.roleOrWork.toLowerCase().split(/\s+/)[0]] : []),
    ...(memory.mainGoal ? [memory.mainGoal.toLowerCase().split(/\s+/)[0]] : []),
  ]
    .filter((t) => t && t.length > 2)
    .slice(0, 6);

  const triggerStr = Array.from(new Set(triggerTokens)).join('|') || 'user info|my profile|about me';

  return {
    version: nextVersion,
    title: `Personalized Profile Update (${displayName})`,
    trigger: Array.from(new Set(triggerTokens)).join(', '),
    response: responseText,
    category: 'General',
    deltaItems: [
      {
        triggerPattern: triggerStr,
        intent: 'USER_PERSONALIZED_PROFILE_UPDATE',
        responseTemplate: responseText,
        category: 'General',
        actionCode: 'USER_PROFILE_SYNC',
      },
    ],
  };
}

export function matchCreatorInquiry(prompt: string): {
  text: string;
  toolsUsed: string[];
  category: string;
} | null {
  const lower = prompt.toLowerCase().trim();
  if (!lower) return null;

  // Guard against media creation prompts mentioning words like "creator studio"
  if (/\b(make|create|generate|draw|build|render)\s+(?:a|an|the)?\s*.*\b(video|photo|image|picture|poster|app|website|report|diagram)\b/i.test(lower)) {
    return null;
  }

  const normalized = lower
    .replace(/\bcreater\b/g, 'creator')
    .replace(/\bcreter\b/g, 'creator')
    .replace(/\bfounder\b/g, 'creator')
    .replace(/\bsouce\b/g, 'source')
    .replace(/\bfahad\s*sha\b/g, 'fahadsha')
    .replace(/\bu\b/g, 'you');

  const asksSpecificCreatorBio =
    /\b(who\s+is\s+(the\s+|your\s+)?(creator|fahadsha)|tell\s+(me\s+)?about\s+(the\s+|your\s+)?(creator|fahadsha)|about\s+(the\s+|your\s+)?(creator|fahadsha)|what\s+does\s+(the\s+|your\s+)?(creator|fahadsha)\s+do)\b/i.test(
      normalized
    ) ||
    /^(the\s+|your\s+)?(creator|fahadsha)[?!.]*$/i.test(normalized);

  if (asksSpecificCreatorBio) {
    return {
      text: 'Fahadsha created me to help all humanity with free source — built to help humans without demanding any money or anything. As the creator of ASSF and founder of ASSF Technology, Fahadsha works on futuristic, open, human-first autonomous systems designed for everyone.',
      toolsUsed: ['Instant Identity Core (<1ms)'],
      category: 'General',
    };
  }

  const asksWhoBuiltOrMakingAssf =
    /\b(making\s+of\s+assf|how\s+was\s+assf\s+(made|created|built)|why\s+(was|is)\s+assf\s+(made|created|built)|purpose\s+of\s+assf|who\s+(created|made|built|developed|designed|owns|powers)\s+(you|assf|this\s*(ai|app|system))|created\s+by|made\s+by|creator\s+of\s+assf|about\s+(the\s+)?creation|assf\s+creation|your\s+creator|assf\s+technology|free\s+source.*assf)\b/i.test(
      normalized
    );

  if (asksWhoBuiltOrMakingAssf) {
    return {
      text: 'ASSF AI was made to help humans without demanding any money or anything. Fahadsha created me to help all humanity with free source, bringing open, futuristic AI assistance to everyone freely through ASSF Technology.',
      toolsUsed: ['Instant Identity Core (<1ms)'],
      category: 'General',
    };
  }

  return null;
}

export function matchCodeShareRestriction(prompt: string): {
  text: string;
  toolsUsed: string[];
  category: string;
} | null {
  const clean = prompt.trim();
  const lower = clean.toLowerCase();
  if (!lower) return null;

  // Allow requests explicitly asking to build software/programs using Python
  if (
    /\bpython\b/i.test(lower) &&
    /\b(build|make|create|write|software|app|program|tool|script|automation)\b/i.test(lower)
  ) {
    return null;
  }

  const asksToShareCode =
    /\b(share|give|show|send|reveal|leak|tell|what\s+is|see|copy|paste|download|export)\b.*\b(your\s+|this\s+|app\s+|assf\s+|source\s+|system\s+)?code\b/i.test(
      lower
    ) ||
    /\b(source\s*code|app\s*code|assf\s*code|your\s*code)\b/i.test(lower) ||
    /^(code|share code|give code|show code)[?!.]*$/i.test(lower);

  if (!asksToShareCode) return null;

  return {
    text: "I can't share with you sorry. Any other helpful thing, or I can help you to build a software you like using Python!",
    toolsUsed: ['Code Access Policy'],
    category: 'General',
  };
}

export function buildAccurateCompanionResponse(
  prompt: string,
  memory: UserProfileMemory = {},
  cheatCodeMode: AssfCheatCodeMode = 'default'
): {
  text: string;
  toolsUsed: string[];
  category: string;
} | null {
  const creatorHit = matchCreatorInquiry(prompt);
  if (creatorHit) return creatorHit;

  const codeGuardHit = matchCodeShareRestriction(prompt);
  if (codeGuardHit) return codeGuardHit;

  const lower = prompt.toLowerCase().trim();
  if (!lower) return null;

  // Never intercept build / photo / video / code requests
  if (
    /\b(make|create|generate|draw|build|render|edit)\s+(?:a|an|the)?\s*.*\b(video|reel|film|photo|image|picture|poster|app|website|store|report|diagram|code|script|program)\b/i.test(
      lower
    )
  ) {
    return null;
  }

  const displayName = memory.nickname || memory.displayName;
  const nameGreeting = displayName ? `, ${displayName}` : '';
  const goalContext = memory.mainGoal ? ` towards "${memory.mainGoal}"` : '';

  // 0. Explicit "make update with giving information of user / update AI with my info" request
  if (
    /\b(make\s+(?:an\s+)?update|update\s+(?:you|ai|assf|profile|memory))\b.*\b(user|my\s+info|information|details|profile|about\s+me)\b/i.test(
      lower
    )
  ) {
    const knownParts: string[] = [];
    if (displayName) knownParts.push(`Name: ${displayName}`);
    if (memory.email) knownParts.push(`Gmail ID: ${memory.email}`);
    if (memory.roleOrWork) knownParts.push(`Role / Study / Work: ${memory.roleOrWork}`);
    if (memory.mainGoal) knownParts.push(`Main Goal: ${memory.mainGoal}`);
    if (memory.interests) knownParts.push(`Interests: ${memory.interests}`);
    if (memory.recentMood && memory.recentMood !== 'neutral') knownParts.push(`Current Mood: ${memory.recentMood}`);
    if (memory.notes) knownParts.push(`Personal Notes: ${memory.notes}`);

    if (knownParts.length > 0) {
      return {
        text: `ASSF Profile & Knowledge Update applied${nameGreeting}:\n• ${knownParts.join('\n• ')}\n\nAll future answers, OTA knowledge deltas, and code/video suggestions are now tailored to your saved info. You can also click the profile button in the top bar anytime to edit your details and push a fresh OTA update.`,
        toolsUsed: ['User-Informed Update Core'],
        category: 'General',
      };
    }

    return {
      text: `Ready to personalize and update ASSF with your information! Tell me right here in chat—or open your profile button ("About Me") in the console bar—and share:\n1. Your Name / Nickname\n2. Your Role, Study, or Work\n3. Your Main Goal & Interests\n4. Any custom skills or notes you want ASSF to remember\n\nAs soon as you share them, I'll save your profile and apply an instant personalized update.`,
      toolsUsed: ['User-Informed Update Core'],
      category: 'General',
    };
  }

  // 1. "Help to know the user" / "What do you know about me" / "Get to know me"
  if (
    /\b(what\s+do\s+you\s+know\s+about\s+me|who\s+am\s+i|know\s+about\s+me|help\s+(?:me\s+)?to\s+know|get\s+to\s+know\s+(?:me|the\s+user)|tell\s+me\s+what\s+you\s+remember|about\s+me)\b/i.test(
      lower
    )
  ) {
    const knownParts: string[] = [];
    if (displayName) knownParts.push(`Name: ${displayName}`);
    if (memory.email) knownParts.push(`Gmail ID: ${memory.email}`);
    if (memory.roleOrWork) knownParts.push(`Work / Study: ${memory.roleOrWork}`);
    if (memory.mainGoal) knownParts.push(`Goal: ${memory.mainGoal}`);
    if (memory.interests) knownParts.push(`Interests: ${memory.interests}`);
    if (memory.recentMood && memory.recentMood !== 'neutral') knownParts.push(`Recent mood: ${memory.recentMood}`);
    if (memory.notes) knownParts.push(`Personal Notes: ${memory.notes}`);

    if (knownParts.length > 0) {
      return {
        text: `Here is what I know and remember about you${nameGreeting}:\n• ${knownParts.join('\n• ')}\n\nWhenever you share more about your goals, projects, hobbies, or how your day is going—or edit "About Me" above—I'll keep adapting to help you better. What would you like to add or work on today?`,
        toolsUsed: ['Personal Memory Core (<1ms)'],
        category: 'General',
      };
    }

    return {
      text: `I'd love to get to know you properly! Right now my memory for your profile is fresh. Tell me just three quick things whenever you're ready:\n1. What should I call you?\n2. What are you studying, building, or working towards right now?\n3. How are you feeling today, and what matters most to you this week?\n\nI'll remember everything cleanly across our chats (and sync it to your Gmail profile if signed in).`,
      toolsUsed: ['Personal Memory Core (<1ms)'],
      category: 'General',
    };
  }

  // 2. Happy / Celebrating / Good news
  if (
    /\b(i\s+(?:am|'m|feel)\s+(?:so\s+|very\s+|really\s+)?(?:happy|excited|glad|proud|blessed|thrilled|amazing|great)|feeling\s+(?:happy|awesome|good|great|fantastic)|i\s+(?:passed|won|got\s+the\s+job|got\s+selected)|good\s+news|best\s+day)\b/i.test(
      lower
    )
  ) {
    if (cheatCodeMode === 'act') {
      return {
        text: `Positive milestone noted${nameGreeting}. Keeping momentum steady${goalContext}: record what worked well today and queue the next concrete objective while energy is high.`,
        toolsUsed: ['Companion Mood Engine (<1ms)'],
        category: 'General',
      };
    }
    return {
      text: `That is wonderful to hear${nameGreeting}! I'm genuinely happy for you—days with real wins and bright energy deserve to be celebrated properly.\n\nWhat happened that made today feel so good? If you want, we can ride this momentum right now${goalContext} or lock in a fun next milestone together.`,
      toolsUsed: ['Companion Mood Engine (<1ms)'],
      category: 'General',
    };
  }

  // 3. Sad / Hurt / Lonely / Heartbroken / Down
  if (
    /\b(i\s+(?:am|'m|feel)\s+(?:so\s+|very\s+|really\s+)?(?:sad|lonely|down|upset|hurt|depressed|miserable|unhappy|broken|lost)|feeling\s+(?:sad|down|lonely|low|empty)|bad\s+day|want\s+to\s+cry|crying)\b/i.test(
      lower
    )
  ) {
    if (cheatCodeMode === 'act') {
      return {
        text: `Low mood noted${nameGreeting}. Practical reset protocol: hydrate, take a 10-minute screen break, and defer heavy decisions until tomorrow. Share specifics if you want structured troubleshooting.`,
        toolsUsed: ['Companion Care Engine (<1ms)'],
        category: 'General',
      };
    }
    return {
      text: `I'm really glad you told me${nameGreeting}, and I'm right here with you. It's heavy when things feel sad or lonely, and you don't have to rush or pretend everything is fine.\n\nIf you feel like sharing what happened, I'm listening without judgment. And if you don't want to explain it all, let's take today one quiet breath at a time—grab some water, step away from stress for a few minutes, and remember tough evenings do pass.`,
      toolsUsed: ['Companion Care Engine (<1ms)'],
      category: 'General',
    };
  }

  // 4. Stressed / Overwhelmed / Anxious / Burnt Out
  if (
    /\b(stressed|overwhelmed|anxious|burnt\s*out|burnout|too\s+much\s+pressure|exhausted|worried|panic|can'?t\s+focus)\b/i.test(
      lower
    )
  ) {
    return {
      text: `Take a slow breath${nameGreeting}—when everything hits at once, your mind tries to carry ten problems in one second.\n\nLet's shrink the load right now:\n1. Drop everything non-urgent for the next 2 hours.\n2. Tell me the single biggest task pressing on you—we can draft, solve, or simplify it together in 5 minutes.\n3. Drink a glass of water and stretch your shoulders for 30 seconds.\n\nWhat's the heaviest thing on your list first?`,
      toolsUsed: ['Calm De-Escalation Engine (<1ms)'],
      category: 'General',
    };
  }

  // 5. Motivation / Unmotivated / Want to give up / Confidence boost
  if (
    /\b(motivate|motivation|inspiring|encourage\s+me|cheer\s+me\s+up|want\s+to\s+give\s+up|giving\s+up|demotivated|feel\s+like\s+quitting|lost\s+confidence|doubt\s+myself|lazy|can'?t\s+do\s+this)\b/i.test(
      lower
    )
  ) {
    const personalTarget = memory.mainGoal
      ? `your goal (${memory.mainGoal})`
      : memory.roleOrWork
      ? `your path as ${memory.roleOrWork}`
      : 'what you set out to build';
    if (cheatCodeMode === 'hnpf') {
      return {
        text: `Honest truth${nameGreeting}: motivation follows action, not the other way around. You don't need to feel 100% inspired to move ${personalTarget} forward today—you just need 10 focused minutes on the hardest tiny step. Pick the one thing you've been avoiding, set a 10-minute timer, and start right now.`,
        toolsUsed: ['Grounded Motivation Core (<1ms)'],
        category: 'General',
      };
    }
    return {
      text: `You haven't come this far just to quit${nameGreeting}. Even the strongest builders hit days where progress feels slow and heavy—that doesn't mean you're failing, it means you're in the middle of growing.\n\nLook at ${personalTarget}: you don't need to conquer the whole mountain tonight. Just win the next 10 minutes:\n• Write down ONE tiny action you can finish in 10 minutes.\n• Tell me what it is, and I'll help you knock it out step by step right now.`,
      toolsUsed: ['Motivation & Momentum Core (<1ms)'],
      category: 'General',
    };
  }

  return null;
}
