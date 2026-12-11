import React, { useState, useEffect, useRef } from 'react';
import {
  Coins,
  Gamepad2,
  Link2,
  Sparkles,
  Zap,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  ArrowRight,
  RotateCcw,
  Trophy,
  Terminal,
  Lock,
  X,
  Maximize2,
  Minimize2,
  Film,
  Image as ImageIcon,
  Ticket,
} from 'lucide-react';
import {
  AI_DEV_QUESTS,
  GAME_BOOSTERS,
  MAX_COIN_LIMIT,
  CHEAT_CODE_COIN_COST,
  ONLINE_CHAT_COIN_COST,
  MAX_ONLINE_CHATS_LIMIT,
  MAX_EDIT_PASS_LIMIT,
  JUNIOR_PASS_GRANT_AMOUNT,
  COIN_PASS_RENEW_COST,
  computeDeveloperLevel,
  type AiDevQuest,
  type BoosterId,
  type PillowfortGameState,
} from '../utils/pillowfortGame';
import { CHEAT_CODE_PROFILES, type AssfCheatCodeMode } from '../utils/cheatCodes';
import { sound } from '../services/soundEffects';
import { NeonAiCompanionGame } from './NeonAiCompanionGame';
import { GlitchShooterDefenseGame } from './GlitchShooterDefenseGame';
import { JuniorAssfCompanion } from './JuniorAssfCompanion';

interface PillowfortGameArenaProps {
  gameState: PillowfortGameState;
  entryNotice?: string | null;
  onClearEntryNotice?: () => void;
  onEarnArcadeCoins: (
    coins: number,
    xp: number,
    sourceLabel?: string
  ) => { addedCoins: number; totalCoins: number; capped: boolean };
  onIssueEditPass?: (
    kind: 'image' | 'video' | 'both',
    amount?: number,
    sourceLabel?: string
  ) => { imageEditPasses: number; videoEditPasses: number; addedImage: number; addedVideo: number };
  onRenewPassWithCoins?: (kind: 'image' | 'video' | 'both') => boolean;
  onBuyBooster: (boosterId: BoosterId) => boolean;
  onCompleteQuest: (quest: AiDevQuest, isCorrect: boolean) => void;
  onToggleBoostersArmed: (armed: boolean) => void;
  onLaunchLinkedPrompt: (prompt: string, cheatMode?: AssfCheatCodeMode) => void;
  onOpenAiConsole?: () => void;
  onOpenVideoEditor?: () => void;
  onOpenConnectedApps?: () => void;
}

type ArenaScreenState = 'SHOOTER' | 'COMPANION' | 'ARCADE' | 'HUB' | 'PLAYING_MODULE' | 'ROUND_SUMMARY';

export const PillowfortGameArena: React.FC<PillowfortGameArenaProps> = ({
  gameState,
  entryNotice,
  onClearEntryNotice,
  onEarnArcadeCoins,
  onIssueEditPass,
  onRenewPassWithCoins,
  onBuyBooster,
  onCompleteQuest,
  onToggleBoostersArmed,
  onLaunchLinkedPrompt,
  onOpenAiConsole,
  onOpenVideoEditor,
}) => {
  const [screenState, setScreenState] = useState<ArenaScreenState>('COMPANION');
  const [activeQuest, setActiveQuest] = useState<AiDevQuest | null>(null);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [lastOutcomeCorrect, setLastOutcomeCorrect] = useState<boolean>(false);
  const [selectedCheatForLaunch, setSelectedCheatForLaunch] = useState<AssfCheatCodeMode>('tech1.0');
  const [customGamePrompt, setCustomGamePrompt] = useState('');
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [isGameExpanded, setIsGameExpanded] = useState(false);
  const gamePointerDownRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!isGameExpanded) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setIsGameExpanded(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isGameExpanded]);

  const handleGameSurfacePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    gamePointerDownRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleGameSurfaceClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const start = gamePointerDownRef.current;
    gamePointerDownRef.current = null;
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) return;
    if (window.getSelection()?.toString().trim()) return;
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        'button, a, input, textarea, select, option, label, canvas, pre, code, img, video, audio, iframe, [role="button"], [data-no-expand-toggle]'
      )
    ) {
      return;
    }
    setIsGameExpanded((v) => !v);
  };

  const levelInfo = computeDeveloperLevel(gameState.xp);

  const showToast = (msg: string) => {
    setActionFeedback(msg);
    setTimeout(() => setActionFeedback(null), 3000);
  };

  const handleStartQuest = (quest: AiDevQuest) => {
    sound.playFlashTick();
    setActiveQuest(quest);
    setSelectedOption(null);
    setScreenState('PLAYING_MODULE');
  };

  const handleSubmitAnswer = () => {
    if (!activeQuest || selectedOption === null) return;
    const isCorrect = selectedOption === activeQuest.correctIndex;
    setLastOutcomeCorrect(isCorrect);
    onCompleteQuest(activeQuest, isCorrect);
    if (isCorrect) {
      sound.playOtaSuccess();
    } else {
      sound.playAlarmTone();
    }
    setScreenState('ROUND_SUMMARY');
  };

  const handlePurchaseBooster = (id: BoosterId) => {
    const ok = onBuyBooster(id);
    if (ok) {
      sound.playOtaSuccess();
      const spec = GAME_BOOSTERS.find((b) => b.id === id);
      showToast(`Activated ${spec?.name || 'Booster'} (+${spec?.chargesGranted || 0} charges)`);
    } else {
      sound.playAlarmTone();
      showToast('Not enough ASSF Coins — play Neon AI Companion or a challenge to earn more!');
    }
  };

  const handleLaunchCombinedChat = () => {
    sound.playFlashTick();
    const prof = CHEAT_CODE_PROFILES[selectedCheatForLaunch];
    const basePrompt =
      customGamePrompt.trim() ||
      (activeQuest?.starterPromptForChat.replace(/^\/\S+\s+/, '') ??
        'Design the next high-engagement gameplay loop, coin reward curve, and accurate mechanics connecting Neon AI Companion with ASSF.');
    const finalPrompt =
      selectedCheatForLaunch !== 'default'
        ? `${prof.command} [Linked Neon AI Companion · ${gameState.linkedStrategyNote}] ${basePrompt}`
        : `[Linked Neon AI Companion · ${gameState.linkedStrategyNote}] ${basePrompt}`;
    onLaunchLinkedPrompt(finalPrompt, selectedCheatForLaunch);
  };

  return (
    <div
      onPointerDown={handleGameSurfacePointerDown}
      onClick={handleGameSurfaceClick}
      className={`space-y-6 transition-all duration-200 ${
        isGameExpanded
          ? 'fixed inset-1 sm:inset-3 z-50 bg-slate-950 border border-lime-500/50 rounded-xl p-4 sm:p-5 overflow-y-auto shadow-2xl'
          : ''
      }`}
    >
      {/* Unobtrusive Top Arena HUD (Coins, Level, Streak, Play-Only Controls) */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <Gamepad2 className="w-5 h-5 text-lime-400 shrink-0" />
            <h1 className="text-lg font-bold text-white tracking-tight">
              Junior ASSF &amp; Neon Companion Arena
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span>Role-Play AI Companion &amp; Coin Arcade</span>
            <span aria-hidden="true">·</span>
            <span>Level {levelInfo.level} {levelInfo.title}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-300">{gameState.xp} / {levelInfo.nextLevelXp} XP</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-emerald-400">Streak {gameState.streak}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="px-3.5 py-2 rounded-lg bg-slate-950 border border-amber-500/40 flex items-center gap-2">
            <Coins className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="text-sm font-bold font-mono tabular-nums text-amber-300">
              {gameState.coins} / {MAX_COIN_LIMIT} Coins
            </span>
          </div>

          <div
            aria-label="Remaining online AI chats before playing a game to renew"
            className="px-3.5 py-2 rounded-lg text-xs font-mono font-semibold border bg-cyan-950/60 border-cyan-500/50 text-cyan-200 whitespace-nowrap select-none"
          >
            {Math.max(0, MAX_ONLINE_CHATS_LIMIT - (gameState.onlineChatCount || 0))}/{MAX_ONLINE_CHATS_LIMIT} Online Chats (-{ONLINE_CHAT_COIN_COST})
          </div>

          <div
            aria-label="Junior ASSF Image Edit Pass balance"
            className="px-3 py-2 rounded-lg text-xs font-mono font-semibold border bg-amber-950/60 border-amber-500/50 text-amber-200 flex items-center gap-1.5 whitespace-nowrap select-none"
          >
            <ImageIcon className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>Image Pass {gameState.imageEditPasses ?? 0}/{MAX_EDIT_PASS_LIMIT}</span>
          </div>

          <div
            aria-label="Junior ASSF Video Edit Pass balance"
            className="px-3 py-2 rounded-lg text-xs font-mono font-semibold border bg-violet-950/60 border-violet-500/50 text-violet-200 flex items-center gap-1.5 whitespace-nowrap select-none"
          >
            <Film className="w-3.5 h-3.5 text-violet-300 shrink-0" />
            <span>Video Pass {gameState.videoEditPasses ?? 0}/{MAX_EDIT_PASS_LIMIT}</span>
          </div>

          <div
            aria-label="Play-only mode protocol locked"
            className="px-3.5 py-2 rounded-lg text-xs font-semibold border bg-emerald-950/60 border-emerald-500/50 text-emerald-300 flex items-center gap-1.5 whitespace-nowrap select-none"
          >
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>Play-Only · Protocol Locked</span>
          </div>

          <button
            type="button"
            onClick={() => setIsGameExpanded((v) => !v)}
            className={`px-3 py-2 rounded-lg text-xs font-semibold border flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              isGameExpanded
                ? 'bg-lime-400 text-slate-950 border-lime-300'
                : 'bg-slate-950 text-lime-300 border-slate-700 hover:border-lime-400'
            }`}
            title={
              isGameExpanded
                ? 'Tap arena or button to return to original compact shape'
                : 'Tap arena screen or button for bigger play space'
            }
          >
            {isGameExpanded ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Original Shape</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Bigger Space</span>
              </>
            )}
          </button>
        </div>
      </div>

      {(actionFeedback || entryNotice) && (
        <div className="px-4 py-2.5 rounded-lg bg-slate-900 border border-cyan-500/40 text-xs text-cyan-200 flex items-center justify-between gap-2">
          <span>{actionFeedback || entryNotice}</span>
          {!actionFeedback && onClearEntryNotice && (
            <button
              type="button"
              onClick={onClearEntryNotice}
              className="text-slate-400 hover:text-white"
              aria-label="Dismiss coin notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Main 2-Column Arena Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left 7 Cols: Mode Switcher + Junior ASSF Companion / Neon Coin Run / AI Dev Challenges */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 p-1 bg-slate-900 border border-slate-800 rounded-xl">
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setScreenState('COMPANION')}
                className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  screenState === 'COMPANION'
                    ? 'bg-lime-400 text-slate-950'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                Junior ASSF (Chat &amp; Pet)
              </button>
              <button
                type="button"
                onClick={() => setScreenState('SHOOTER')}
                className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  screenState === 'SHOOTER'
                    ? 'bg-rose-400 text-slate-950'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                Glitch Shooter (Protect Junior)
              </button>
              <button
                type="button"
                onClick={() => setScreenState('ARCADE')}
                className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  screenState === 'ARCADE'
                    ? 'bg-indigo-400 text-slate-950'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                Coin Run Arcade
              </button>
              <button
                type="button"
                onClick={() => setScreenState('HUB')}
                className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  screenState !== 'ARCADE' && screenState !== 'COMPANION' && screenState !== 'SHOOTER'
                    ? 'bg-cyan-400 text-slate-950'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                AI Dev Challenges ({gameState.questsCompletedIds.length}/{AI_DEV_QUESTS.length})
              </button>
            </div>
            <span className="hidden sm:inline text-xs text-slate-400 pr-3 font-mono tabular-nums">
              Cap: {MAX_COIN_LIMIT} Coins
            </span>
          </div>

          {screenState === 'COMPANION' && (
            <JuniorAssfCompanion
              currentCoins={gameState.coins}
              imageEditPasses={gameState.imageEditPasses}
              videoEditPasses={gameState.videoEditPasses}
              onEarnCompanionCoins={onEarnArcadeCoins}
              onIssueJuniorPass={onIssueEditPass}
              onOpenVideoEditor={onOpenVideoEditor}
            />
          )}

          {screenState === 'SHOOTER' && (
            <GlitchShooterDefenseGame
              currentCoins={gameState.coins}
              onRoundFinished={(coinsCollected, xpEarned, score) =>
                onEarnArcadeCoins(
                  coinsCollected,
                  xpEarned,
                  `Glitch Defender (Score ${score})`
                )
              }
              onGoToAiConsole={() => {
                if (onOpenAiConsole) onOpenAiConsole();
                else handleLaunchCombinedChat();
              }}
            />
          )}

          {screenState === 'ARCADE' && (
            <NeonAiCompanionGame
              currentCoins={gameState.coins}
              onRoundFinished={(coinsCollected, xpEarned, score) =>
                onEarnArcadeCoins(
                  coinsCollected,
                  xpEarned,
                  `Neon AI Companion (Score ${score})`
                )
              }
              onGoToAiConsole={() => {
                if (onOpenAiConsole) onOpenAiConsole();
                else handleLaunchCombinedChat();
              }}
            />
          )}

          {screenState !== 'ARCADE' && screenState !== 'COMPANION' && screenState !== 'SHOOTER' && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 flex-1 flex flex-col justify-between space-y-5">
              {screenState === 'HUB' && (
                <>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800">
                      <div>
                        <h2 className="text-base font-semibold text-white">
                          Build &amp; Train AI Modules
                        </h2>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Solve AI architecture and algorithm tasks to earn extra ASSF Coins up to {MAX_COIN_LIMIT}.
                        </p>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-slate-400">
                        {gameState.questsCompletedIds.length}/{AI_DEV_QUESTS.length} Mastered
                      </span>
                    </div>

                    <div className="space-y-3">
                      {AI_DEV_QUESTS.map((quest) => {
                        const completed = gameState.questsCompletedIds.includes(quest.id);
                        return (
                          <div
                            key={quest.id}
                            className="p-4 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-2 text-xs text-slate-400">
                                <span>{quest.domain}</span>
                                <span aria-hidden="true">·</span>
                                <span>{quest.difficulty}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums text-amber-400">
                                  +{quest.rewardCoins} Coins
                                </span>
                                {completed && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-emerald-400 font-medium">Completed</span>
                                  </>
                                )}
                              </div>
                              <div className="text-sm font-semibold text-white">
                                {quest.title}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleStartQuest(quest)}
                              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-cyan-400 hover:text-slate-950 text-cyan-300 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
                            >
                              <span>{completed ? 'Replay Module' : 'Start Module'}</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                    <span>XP Progress to Level {levelInfo.level + 1}</span>
                    <div className="flex items-center gap-2 flex-1 max-w-xs">
                      <div className="w-full h-2 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
                        <div
                          className="h-full bg-cyan-400 transition-all duration-300"
                          style={{ width: `${levelInfo.progressPct}%` }}
                        />
                      </div>
                      <span className="font-mono tabular-nums text-slate-300">{levelInfo.progressPct}%</span>
                    </div>
                  </div>
                </>
              )}

          {screenState === 'PLAYING_MODULE' && activeQuest && (
            <div className="space-y-5 flex-1 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800">
                  <div className="text-xs text-slate-400 flex items-center gap-2">
                    <span>{activeQuest.domain}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-amber-400">
                      Reward: +{activeQuest.rewardCoins} Coins
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScreenState('HUB')}
                    className="text-xs text-slate-400 hover:text-white px-2.5 py-1 rounded bg-slate-950 border border-slate-800"
                  >
                    Back
                  </button>
                </div>

                <h2 className="text-base font-bold text-white">{activeQuest.title}</h2>
                <p className="text-sm text-slate-200 leading-relaxed">{activeQuest.promptQuestion}</p>

                <div className="space-y-2.5 pt-1">
                  {activeQuest.options.map((opt, idx) => {
                    const chosen = selectedOption === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          sound.playFlashTick();
                          setSelectedOption(idx);
                        }}
                        className={`w-full text-left p-3.5 rounded-xl border text-xs sm:text-sm transition-colors ${
                          chosen
                            ? 'bg-cyan-950/60 border-cyan-400 text-white font-medium'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <span className="font-mono text-slate-400 mr-2">{String.fromCharCode(65 + idx)}.</span>
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setScreenState('HUB')}
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={selectedOption === null}
                  onClick={handleSubmitAnswer}
                  className="px-5 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:opacity-40 text-slate-950 text-xs font-bold"
                >
                  Submit Solution
                </button>
              </div>
            </div>
          )}

          {screenState === 'ROUND_SUMMARY' && activeQuest && (
            <div className="space-y-5 flex-1 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center gap-2.5 pb-3 border-b border-slate-800">
                  {lastOutcomeCorrect ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  ) : (
                    <XCircle className="w-5 h-5 text-rose-400 shrink-0" />
                  )}
                  <h2 className="text-base font-bold text-white">
                    {lastOutcomeCorrect
                      ? `Module Verified — Earned +${activeQuest.rewardCoins} ASSF Coins`
                      : 'Review Solution — Earned +10 Training Coins'}
                  </h2>
                </div>

                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-xs text-slate-300 leading-relaxed">
                  <div className="font-semibold text-white">Engineering Explanation:</div>
                  <p>{activeQuest.explanation}</p>
                </div>

                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
                  <div className="font-semibold text-cyan-300">
                    Test This Concept with Linked Cheat Code in AI Chat
                  </div>
                  <p className="text-slate-400 font-mono">{activeQuest.starterPromptForChat}</p>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setScreenState('HUB')}
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Play Another Module</span>
                </button>
                <button
                  type="button"
                  onClick={() => onLaunchLinkedPrompt(activeQuest.starterPromptForChat)}
                  className="px-4 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-bold flex items-center gap-1.5"
                >
                  <Terminal className="w-3.5 h-3.5" />
                  <span>Open in AI Console</span>
                </button>
              </div>
            </div>
          )}
            </div>
          )}
        </div>

        {/* Right 5 Cols: Coin Booster Shop & Cheat-Code + Pillowfort Answer Linker */}
        <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Cheat Code Efficiency Store
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Spend Coins to power up /act, /tech1.0, and /hnpf + Neon Companion context.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onToggleBoostersArmed(!gameState.boostersArmed)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                  gameState.boostersArmed
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                    : 'bg-slate-950 border-slate-700 text-slate-400'
                }`}
              >
                {gameState.boostersArmed ? 'Boosts Armed' : 'Boosts Paused'}
              </button>
            </div>

            <div className="space-y-2.5">
              {GAME_BOOSTERS.map((booster) => {
                const charges = gameState.boosterCharges[booster.id] || 0;
                const canAfford = gameState.coins >= booster.costCoins;
                return (
                  <div
                    key={booster.id}
                    className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                        {booster.id === 'cheat-efficiency' ? (
                          <Zap className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        ) : booster.id === 'pillowfort-combo' ? (
                          <Link2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <ShieldCheck className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                        )}
                        <span className="truncate">{booster.name}</span>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-snug">{booster.summary}</p>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                        Charges ready: <span className="text-cyan-300 font-bold">{charges}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => handlePurchaseBooster(booster.id)}
                      className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 font-bold text-xs whitespace-nowrap shrink-0"
                    >
                      {booster.costCoins} Coins
                    </button>
                  </div>
                );
              })}

              {/* Junior ASSF Image & Video Edit Pass Refill Card */}
              <div className="p-3.5 rounded-xl bg-slate-950 border border-lime-500/35 flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="text-xs font-semibold text-lime-300 flex items-center gap-1.5">
                    <Ticket className="w-3.5 h-3.5 text-lime-400 shrink-0" />
                    <span className="truncate">Image + Video Studio Pass (+{JUNIOR_PASS_GRANT_AMOUNT} Each)</span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug">
                    Issued by Junior ASSF for editing images &amp; videos. Or renew instantly with Coins!
                  </p>
                  <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                    Image: <span className="text-amber-300 font-bold">{gameState.imageEditPasses ?? 0}</span> · Video: <span className="text-violet-300 font-bold">{gameState.videoEditPasses ?? 0}</span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!onRenewPassWithCoins || gameState.coins < COIN_PASS_RENEW_COST}
                  onClick={() => {
                    if (onRenewPassWithCoins?.('both')) {
                      sound.playOtaSuccess();
                      showToast(`Renewed +${JUNIOR_PASS_GRANT_AMOUNT} Image & +${JUNIOR_PASS_GRANT_AMOUNT} Video Edit Passes!`);
                    } else {
                      sound.playAlarmTone();
                      showToast('Play with Junior ASSF to claim free Image & Video Edit Passes!');
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-lime-400 hover:bg-lime-300 disabled:opacity-40 text-slate-950 font-bold text-xs whitespace-nowrap shrink-0"
                >
                  {COIN_PASS_RENEW_COST} Coins
                </button>
              </div>
            </div>

            {/* Linked Prompt & Pillowfort Sync Launch Box */}
            <div className="pt-3 border-t border-slate-800 space-y-3">
              <div className="text-xs font-semibold text-white">
                Link Neon AI Companion + Cheat Code for Better Answers
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(['act', 'tech1.0', 'hnpf', 'default'] as AssfCheatCodeMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setSelectedCheatForLaunch(mode)}
                    className={`px-2.5 py-1 rounded-md text-xs font-mono border transition-colors ${
                      selectedCheatForLaunch === mode
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 font-semibold'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {CHEAT_CODE_PROFILES[mode].command}
                  </button>
                ))}
              </div>

              <div className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-xs text-slate-300 select-none space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400">
                  <Lock className="w-3 h-3 shrink-0" />
                  <span>Arena Protocol · Read-Only</span>
                </div>
                <p className="text-slate-300 leading-relaxed">{gameState.linkedStrategyNote}</p>
              </div>

              <textarea
                rows={2}
                value={customGamePrompt}
                onChange={(e) => setCustomGamePrompt(e.target.value)}
                placeholder="Ask a Neon AI Companion + Cheat Code question to solve at full Coin-boosted power..."
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-400 resize-none"
              />

              <button
                type="button"
                onClick={handleLaunchCombinedChat}
                className="w-full py-2.5 px-4 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {selectedCheatForLaunch !== 'default'
                    ? `Send Linked Cheat Prompt (-${CHEAT_CODE_COIN_COST} Coins)`
                    : 'Send Linked Prompt to AI Console'}
                </span>
              </button>
            </div>
          </div>

          {/* Recent Coin Activity Ledger */}
          <div className="pt-3 border-t border-slate-800 space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-400 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-amber-400" />
                Recent Coin Activity
              </span>
              <span className="font-mono tabular-nums">{gameState.totalSolvedWithAi} AI Solves</span>
            </div>
            <div className="space-y-1 max-h-24 overflow-y-auto text-[11px] text-slate-400">
              {gameState.history.slice(0, 4).map((ev) => (
                <div key={ev.id} className="flex items-center justify-between gap-2">
                  <span className="truncate">{ev.label}</span>
                  <span
                    className={`font-mono tabular-nums shrink-0 ${
                      ev.delta >= 0 ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  >
                    {ev.delta >= 0 ? `+${ev.delta}` : ev.delta} Coins
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

    </div>
  );
};
