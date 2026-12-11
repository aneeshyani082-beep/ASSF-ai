import type { AssfCheatCodeMode } from './cheatCodes.ts';

export const MAX_COIN_LIMIT = 150;
export const GAME_ENTRY_COIN_BONUS = 15;
export const ONLINE_CHAT_COIN_COST = 10;
export const CHEAT_CODE_COIN_COST = 50;
export const MAX_ONLINE_CHATS_LIMIT = 15;
export const MAX_EDIT_PASS_LIMIT = 20;
export const STARTER_EDIT_PASSES = 10;
export const JUNIOR_PASS_GRANT_AMOUNT = 5;
export const COIN_PASS_RENEW_COST = 15;

export function clampCoins(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(MAX_COIN_LIMIT, Math.round(value)));
}

export function clampOnlineChatCount(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(MAX_ONLINE_CHATS_LIMIT, Math.round(value)));
}

export function clampEditPasses(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(MAX_EDIT_PASS_LIMIT, Math.round(value)));
}

export type BoosterId = 'cheat-efficiency' | 'pillowfort-combo' | 'ultra-overclock';

export interface GameBoosterSpec {
  id: BoosterId;
  name: string;
  costCoins: number;
  chargesGranted: number;
  summary: string;
  effectNote: string;
}

export const GAME_BOOSTERS: GameBoosterSpec[] = [
  {
    id: 'cheat-efficiency',
    name: 'Cheat Code Efficiency Matrix',
    costCoins: 25,
    chargesGranted: 5,
    summary: 'Sharpens /act, /tech1.0, and /hnpf with strict edge-case checks and zero fluff.',
    effectNote: '+5 Efficiency Charges · Auto-verifies invariants & exact specs',
  },
  {
    id: 'pillowfort-combo',
    name: 'Neon Companion Link Boost',
    costCoins: 35,
    chargesGranted: 5,
    summary: 'Connects Neon AI Companion coin context directly into every prompt (+50% Coin bonus).',
    effectNote: '+5 Linked Charges · +15 Bonus Coins per solved AI prompt',
  },
  {
    id: 'ultra-overclock',
    name: 'Dual-Pass Critic Overclock',
    costCoins: 50,
    chargesGranted: 3,
    summary: 'Arms XHIGH + Dual-Pass Self-Critique auditing when using any Cheat Code.',
    effectNote: '+3 Overclock Charges · Highest precision verification tier',
  },
];

export interface AiDevQuest {
  id: string;
  title: string;
  domain: 'AI Architecture' | 'Neon AI Companion' | 'Edge Algorithms' | 'Game Mechanics';
  difficulty: 'Standard' | 'Pro' | 'Master';
  rewardCoins: number;
  rewardXp: number;
  promptQuestion: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  starterPromptForChat: string;
}

export const AI_DEV_QUESTS: AiDevQuest[] = [
  {
    id: 'quest-binary-overflow',
    title: 'Fix Binary Search Midpoint Bug',
    domain: 'Edge Algorithms',
    difficulty: 'Standard',
    rewardCoins: 40,
    rewardXp: 110,
    promptQuestion:
      'While developing an AI sorting index for your game state, which midpoint formula prevents 32-bit signed integer overflow cleanly?',
    options: [
      'mid = (low + high) / 2',
      'mid = low + Math.floor((high - low) / 2)',
      'mid = (low * 2 + high) / 2',
      'mid = high + low - 1',
    ],
    correctIndex: 1,
    explanation:
      'Subtracting low from high before dividing keeps intermediate values bounded cleanly within range without integer overflow.',
    starterPromptForChat:
      '/tech1.0 Write an overflow-safe binary search module in TypeScript for ranking Neon AI Companion leaderboard scores with full boundary checks.',
  },
  {
    id: 'quest-pillowfort-loop',
    title: 'Design Neon Companion Coin Reward Loop',
    domain: 'Neon AI Companion',
    difficulty: 'Pro',
    rewardCoins: 55,
    rewardXp: 150,
    promptQuestion:
      'When connecting the built-in Neon AI Companion game with ASSF Cheat Codes, what creates the best skill-rewarding AI loop?',
    options: [
      'Award random coins only on page refresh with no prompt link',
      'Hide cheat codes behind paywalls without allowing free experimentation',
      'Let players collect Coins in-game up to 150, then fuel Cheat Code Efficiency + Companion context multipliers',
      'Disable web grounding and memory whenever a game is open',
    ],
    correctIndex: 2,
    explanation:
      'Earning Coins through real arcade skill and investing them into Cheat Code Efficiency + AI context multipliers makes answers progressively smarter.',
    starterPromptForChat:
      '/hnpf Connect my Neon AI Companion game with an ASSF Coin economy and critique the 3 strongest progression hooks.',
  },
  {
    id: 'quest-attention-scale',
    title: 'Calibrate Transformer Self-Attention',
    domain: 'AI Architecture',
    difficulty: 'Pro',
    rewardCoins: 50,
    rewardXp: 140,
    promptQuestion:
      'In Scaled Dot-Product Attention Softmax((Q · K^T) / √d_k) · V, why does dividing by √d_k prevent accuracy collapse?',
    options: [
      'It doubles the vocabulary embedding size automatically',
      'It keeps dot-product variance near 1 so softmax does not saturate into tiny vanishing gradients',
      'It removes the need for Value (V) projection matrices',
      'It converts FP16 weights to INT4 quantization on CPU',
    ],
    correctIndex: 1,
    explanation:
      'Large dot products push softmax into flat regions with near-zero gradients; scaling by √d_k restores unit variance.',
    starterPromptForChat:
      '/act Give the exact mathematical derivation and memory formula for KV-cache sizing in grouped-query attention.',
  },
  {
    id: 'quest-game-state-machine',
    title: 'Lock Glitch-Free Game State Transitions',
    domain: 'Game Mechanics',
    difficulty: 'Standard',
    rewardCoins: 45,
    rewardXp: 120,
    promptQuestion:
      'Which pattern stops double coin payouts or stuck turns in an interactive 2D AI developer game?',
    options: [
      'Allow clicking Claim Reward multiple times during setTimeout',
      'Store score only in CSS classes without React state',
      'Use an explicit finite state machine (HUB -> PLAYING -> SUMMARY) and guard round completion idempotently',
      'Reload window.location after every round',
    ],
    correctIndex: 2,
    explanation:
      'An explicit state machine with idempotent completion guards prevents duplicate coin payouts and keeps transitions snappy.',
    starterPromptForChat:
      '/tech1.0 Design a finite state machine in TypeScript for a Neon AI Companion crafting game with idempotent coin rewards.',
  },
  {
    id: 'quest-rate-limiter',
    title: 'Protect Live API Quota with Token Bucket',
    domain: 'AI Architecture',
    difficulty: 'Master',
    rewardCoins: 65,
    rewardXp: 180,
    promptQuestion:
      'When multiple players send Cheat Code prompts concurrently, which rate-control mechanism handles smooth bursts without starving normal turns?',
    options: [
      'Token Bucket (burst capacity B with steady refill rate r) paired with graceful fallback',
      'Sleeping the main UI thread for 10 seconds per message',
      'Permanently blocking all future calls after a single 429 error',
      'Running an infinite retry loop with 0ms delay',
    ],
    correctIndex: 0,
    explanation:
      'A Token Bucket absorbs short legitimate bursts up to capacity B while enforcing steady sustainable throughput.',
    starterPromptForChat:
      '/tech1.0 Implement a clean TypeScript Token Bucket + circuit breaker utility for AI game tool calls.',
  },
];

export interface CoinEvent {
  id: string;
  label: string;
  delta: number;
  timestamp: string;
}

export interface PillowfortGameState {
  coins: number;
  onlineChatCount: number;
  imageEditPasses: number;
  videoEditPasses: number;
  xp: number;
  level: number;
  streak: number;
  totalSolvedWithAi: number;
  questsCompletedIds: string[];
  boosterCharges: Record<BoosterId, number>;
  boostersArmed: boolean;
  pillowfortLinked: boolean;
  linkedStrategyNote: string;
  history: CoinEvent[];
}

const GAME_STORAGE_KEY = 'assf_pillowfort_game_v1';

export const DEFAULT_PILLOWFORT_GAME_STATE: PillowfortGameState = {
  coins: 150,
  onlineChatCount: 0,
  imageEditPasses: STARTER_EDIT_PASSES,
  videoEditPasses: STARTER_EDIT_PASSES,
  xp: 0,
  level: 1,
  streak: 0,
  totalSolvedWithAi: 0,
  questsCompletedIds: [],
  boosterCharges: {
    'cheat-efficiency': 2,
    'pillowfort-combo': 2,
    'ultra-overclock': 1,
  },
  boostersArmed: true,
  pillowfortLinked: true,
  linkedStrategyNote:
    'Online Chat: -10 Coins (15 chats limit) · Image/Video Edit Pass issued by Junior ASSF (20 max) · Play Junior ASSF or Arcade to earn Coins & Studio Passes.',
  history: [
    {
      id: 'init-starter',
      label: 'Starter AI Developer Grant (+10 Image & +10 Video Edit Passes)',
      delta: 150,
      timestamp: 'Starter',
    },
  ],
};

export function computeDeveloperLevel(xp: number): {
  level: number;
  title: string;
  nextLevelXp: number;
  progressPct: number;
} {
  const level = Math.max(1, Math.floor(xp / 250) + 1);
  const titles = [
    'Prompt Apprentice',
    'Silicon Tinkerer',
    'Algorithm Crafter',
    'Neural Architect',
    'Frontier Game Master',
  ];
  const title = titles[Math.min(titles.length - 1, level - 1)];
  const floorXp = (level - 1) * 250;
  const nextLevelXp = level * 250;
  const progressPct = Math.min(100, Math.max(0, Math.round(((xp - floorXp) / 250) * 100)));
  return { level, title, nextLevelXp, progressPct };
}

export function loadPillowfortGameState(): PillowfortGameState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return DEFAULT_PILLOWFORT_GAME_STATE;
  }
  try {
    const raw = window.localStorage.getItem(GAME_STORAGE_KEY);
    if (!raw) return DEFAULT_PILLOWFORT_GAME_STATE;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return DEFAULT_PILLOWFORT_GAME_STATE;
    return {
      ...DEFAULT_PILLOWFORT_GAME_STATE,
      ...parsed,
      coins: clampCoins(typeof parsed.coins === 'number' ? parsed.coins : DEFAULT_PILLOWFORT_GAME_STATE.coins),
      onlineChatCount: clampOnlineChatCount(typeof parsed.onlineChatCount === 'number' ? parsed.onlineChatCount : 0),
      imageEditPasses: clampEditPasses(
        typeof parsed.imageEditPasses === 'number' ? parsed.imageEditPasses : STARTER_EDIT_PASSES
      ),
      videoEditPasses: clampEditPasses(
        typeof parsed.videoEditPasses === 'number' ? parsed.videoEditPasses : STARTER_EDIT_PASSES
      ),
      pillowfortLinked: true,
      linkedStrategyNote: DEFAULT_PILLOWFORT_GAME_STATE.linkedStrategyNote,
      boosterCharges: {
        ...DEFAULT_PILLOWFORT_GAME_STATE.boosterCharges,
        ...(parsed.boosterCharges || {}),
      },
      questsCompletedIds: Array.isArray(parsed.questsCompletedIds) ? parsed.questsCompletedIds : [],
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 20) : DEFAULT_PILLOWFORT_GAME_STATE.history,
    };
  } catch {
    return DEFAULT_PILLOWFORT_GAME_STATE;
  }
}

export function savePillowfortGameState(state: PillowfortGameState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const lockedState: PillowfortGameState = {
      ...state,
      coins: clampCoins(state.coins),
      onlineChatCount: clampOnlineChatCount(state.onlineChatCount),
      imageEditPasses: clampEditPasses(state.imageEditPasses),
      videoEditPasses: clampEditPasses(state.videoEditPasses),
      pillowfortLinked: true,
      linkedStrategyNote: DEFAULT_PILLOWFORT_GAME_STATE.linkedStrategyNote,
    };
    window.localStorage.setItem(GAME_STORAGE_KEY, JSON.stringify(lockedState));
  } catch {
    // Ignore storage quota errors
  }
}

export interface CheatCodeEfficiencyPayload {
  boostActive: boolean;
  pillowfortLinked: boolean;
  ultraOverclock: boolean;
  developerLevel: number;
  coinsBalance: number;
  activeCheatCode: AssfCheatCodeMode;
}

export function buildEfficiencyPayloadFromGame(
  state: PillowfortGameState,
  activeCheatCode: AssfCheatCodeMode
): CheatCodeEfficiencyPayload {
  const boostActive =
    state.boostersArmed &&
    (state.boosterCharges['cheat-efficiency'] > 0 || activeCheatCode !== 'default');
  const pillowfortLinked = state.pillowfortLinked;
  const ultraOverclock =
    state.boostersArmed &&
    state.boosterCharges['ultra-overclock'] > 0 &&
    activeCheatCode !== 'default';

  return {
    boostActive,
    pillowfortLinked,
    ultraOverclock,
    developerLevel: state.level,
    coinsBalance: state.coins,
    activeCheatCode,
  };
}
