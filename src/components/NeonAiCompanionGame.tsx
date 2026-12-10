import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Coins,
  Play,
  RotateCcw,
  Shield,
  Terminal,
  Trophy,
} from 'lucide-react';
import { MAX_COIN_LIMIT } from '../utils/pillowfortGame';
import { sound } from '../services/soundEffects';

export interface NeonAiCompanionGameProps {
  currentCoins: number;
  onRoundFinished: (coinsCollected: number, xpEarned: number, score: number) => {
    addedCoins: number;
    totalCoins: number;
    capped: boolean;
  };
  onGoToAiConsole: () => void;
}

type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'ROUND_SUMMARY';

interface FallingEntity {
  id: number;
  kind: 'coin' | 'core' | 'glitch';
  x: number;
  y: number;
  vy: number;
  radius: number;
  phase: number;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface CatchPopup {
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
}

interface StarDot {
  x: number;
  y: number;
  size: number;
  speed: number;
  alpha: number;
}

const CANVAS_W = 720;
const CANVAS_H = 420;
const ROUND_DURATION_SEC = 25;
const MAX_SHIELDS = 3;
const HIGH_SCORE_STORAGE_KEY = 'assf_neon_companion_high_score_v1';

function readStoredBestScore(): number {
  try {
    const raw = window.localStorage.getItem(HIGH_SCORE_STORAGE_KEY);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function saveStoredBestScore(score: number): void {
  try {
    window.localStorage.setItem(HIGH_SCORE_STORAGE_KEY, String(Math.round(score)));
  } catch {
    // Ignore storage errors
  }
}

export const NeonAiCompanionGame: React.FC<NeonAiCompanionGameProps> = ({
  currentCoins,
  onRoundFinished,
  onGoToAiConsole,
}) => {
  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [hudScore, setHudScore] = useState<number>(0);
  const [hudRoundCoins, setHudRoundCoins] = useState<number>(0);
  const [hudShields, setHudShields] = useState<number>(MAX_SHIELDS);
  const [hudTimeLeft, setHudTimeLeft] = useState<number>(ROUND_DURATION_SEC);
  const [hudCombo, setHudCombo] = useState<number>(1);
  const [hudAccuracy, setHudAccuracy] = useState<number>(100);
  const [bestScore, setBestScore] = useState<number>(() => readStoredBestScore());
  const [lastSummary, setLastSummary] = useState<{
    score: number;
    rawCollected: number;
    addedCoins: number;
    totalCoins: number;
    xpEarned: number;
    accuracyPct: number;
    capped: boolean;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef<GamePhase>('TITLE_MENU');
  const onRoundFinishedRef = useRef(onRoundFinished);
  onRoundFinishedRef.current = onRoundFinished;

  const arcadeSpritesRef = useRef<{
    idleSheet: HTMLImageElement | null;
    hype: HTMLImageElement | null;
    paddle: HTMLImageElement | null;
    orbGold: HTMLImageElement | null;
    orbCyan: HTMLImageElement | null;
    glitch: HTMLImageElement | null;
  }>({
    idleSheet: null,
    hype: null,
    paddle: null,
    orbGold: null,
    orbCyan: null,
    glitch: null,
  });

  useEffect(() => {
    const manifest: Record<keyof typeof arcadeSpritesRef.current, string> = {
      idleSheet: '/assets/aistudio/assf_bot_idle_8x4_85388696.png',
      hype: '/assets/aistudio/assf_bot_hype_2b8b0231.png',
      paddle: '/assets/aistudio/paddle_19f7c4b6.png',
      orbGold: '/assets/aistudio/orb_gold_fc8ca5f7.png',
      orbCyan: '/assets/aistudio/orb_cyan_40bbe70a.png',
      glitch: '/assets/aistudio/glitch_hazard_f6d6f3b4.png',
    };
    (Object.keys(manifest) as (keyof typeof manifest)[]).forEach((key) => {
      const img = new Image();
      img.src = manifest[key];
      img.onload = () => {
        arcadeSpritesRef.current[key] = img;
      };
    });
  }, []);

  // Mutable high-frequency game simulation state (never triggering unnecessary React renders)
  const simRef = useRef({
    playerX: CANVAS_W * 0.5,
    targetX: null as number | null,
    playerVyBob: 0,
    keys: { left: false, right: false },
    touchDir: 0 as -1 | 0 | 1,
    entities: [] as FallingEntity[],
    particles: [] as SparkParticle[],
    popups: [] as CatchPopup[],
    stars: Array.from({ length: 48 }, (_, i): StarDot => ({
      x: ((i * 97) % CANVAS_W),
      y: ((i * 53) % (CANVAS_H - 95)),
      size: i % 5 === 0 ? 2.5 : 1.5,
      speed: 14 + (i % 4) * 10,
      alpha: 0.35 + ((i % 5) * 0.14),
    })),
    score: 0,
    roundCoins: 0,
    shields: MAX_SHIELDS,
    combo: 1,
    collectiblesSpawned: 0,
    collectiblesCaught: 0,
    timeLeft: ROUND_DURATION_SEC,
    spawnTimer: 0,
    nextEntityId: 1,
    gridOffset: 0,
    hitFlash: 0,
    happyPulse: 0,
    roundFinalized: false,
  });

  const resetAndStartRound = useCallback(() => {
    sound.playOtaSuccess();
    const s = simRef.current;
    s.playerX = CANVAS_W * 0.5;
    s.targetX = null;
    s.keys.left = false;
    s.keys.right = false;
    s.touchDir = 0;
    s.entities = [];
    s.particles = [];
    s.popups = [];
    s.score = 0;
    s.roundCoins = 0;
    s.shields = MAX_SHIELDS;
    s.combo = 1;
    s.collectiblesSpawned = 0;
    s.collectiblesCaught = 0;
    s.timeLeft = ROUND_DURATION_SEC;
    s.spawnTimer = 0.14;
    s.hitFlash = 0;
    s.happyPulse = 0.6;
    s.roundFinalized = false;

    setHudScore(0);
    setHudRoundCoins(0);
    setHudShields(MAX_SHIELDS);
    setHudTimeLeft(ROUND_DURATION_SEC);
    setHudCombo(1);
    setHudAccuracy(100);
    setLastSummary(null);
    phaseRef.current = 'PLAYING';
    setPhase('PLAYING');
  }, []);

  const finishRound = useCallback(() => {
    const s = simRef.current;
    if (s.roundFinalized) return;
    s.roundFinalized = true;

    const xpEarned = Math.max(25, Math.round(s.score / 8) + s.roundCoins * 4);
    const accuracyPct =
      s.collectiblesSpawned > 0
        ? Math.min(100, Math.round((s.collectiblesCaught / s.collectiblesSpawned) * 100))
        : 100;
    const result = onRoundFinishedRef.current(s.roundCoins, xpEarned, s.score);

    setBestScore((prev) => {
      const nextBest = Math.max(prev, s.score);
      if (nextBest > prev) saveStoredBestScore(nextBest);
      return nextBest;
    });

    setLastSummary({
      score: s.score,
      rawCollected: s.roundCoins,
      addedCoins: result.addedCoins,
      totalCoins: result.totalCoins,
      xpEarned,
      accuracyPct,
      capped: result.capped,
    });

    phaseRef.current = 'ROUND_SUMMARY';
    setPhase('ROUND_SUMMARY');
    sound.playOtaSuccess();
  }, []);

  // Keyboard controls when playing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phaseRef.current !== 'PLAYING') return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        simRef.current.keys.left = true;
        simRef.current.targetX = null;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        simRef.current.keys.right = true;
        simRef.current.targetX = null;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        simRef.current.keys.left = false;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        simRef.current.keys.right = false;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Main high-DPI Canvas render & simulation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();
    let hudSyncAccum = 0;

    const spawnBurst = (x: number, y: number, color: string, count = 10) => {
      const s = simRef.current;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const speed = 55 + Math.random() * 115;
        s.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0.48,
          maxLife: 0.48,
          color,
          size: 3 + (i % 3),
        });
      }
    };

    const drawPixelRobot = (
      cx: number,
      cy: number,
      bobOffset: number,
      isTitleAttract: boolean,
      happyTimer: number,
      hitFlash: number
    ) => {
      const y = cy + bobOffset;
      const imgs = arcadeSpritesRef.current;
      ctx.save();
      ctx.translate(cx, y);
      ctx.imageSmoothingEnabled = false;

      if (hitFlash > 0) {
        ctx.filter = 'brightness(1.7) hue-rotate(-30deg)';
      }

      // Soft neon aura halo
      const haloGrad = ctx.createRadialGradient(0, -6, 8, 0, -6, 68);
      haloGrad.addColorStop(0, 'rgba(34, 211, 238, 0.25)');
      haloGrad.addColorStop(0.55, 'rgba(163, 230, 53, 0.10)');
      haloGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(0, -6, 68, 0, Math.PI * 2);
      ctx.fill();

      // Render attached neon energy paddle underneath Junior ASSF during gameplay
      if (!isTitleAttract && imgs.paddle && imgs.paddle.complete) {
        ctx.drawImage(imgs.paddle, -68, 36, 136, 34);
      }

      if ((isTitleAttract || happyTimer > 0) && imgs.hype && imgs.hype.complete) {
        ctx.drawImage(imgs.hype, -62, -68, 124, 124);
      } else if (imgs.idleSheet && imgs.idleSheet.complete) {
        const frameIdx = Math.floor((performance.now() / 110) % 23);
        const col = frameIdx % 8;
        const row = Math.floor(frameIdx / 8);
        ctx.drawImage(imgs.idleSheet, col * 512, row * 512, 512, 512, -58, -64, 116, 116);
      }

      ctx.restore();
    };

    const drawGridFloor = (offset: number) => {
      const horizonY = CANVAS_H - 86;
      // Floor gradient backdrop
      const floorGrad = ctx.createLinearGradient(0, horizonY, 0, CANVAS_H);
      floorGrad.addColorStop(0, 'rgba(34, 211, 238, 0.14)');
      floorGrad.addColorStop(1, 'rgba(139, 92, 246, 0.18)');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, horizonY, CANVAS_W, CANVAS_H - horizonY);

      ctx.save();
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
      ctx.lineWidth = 1.25;

      // Perspective radiating lines
      const centerX = CANVAS_W * 0.5;
      for (let i = -9; i <= 9; i++) {
        ctx.beginPath();
        ctx.moveTo(centerX + i * 26, horizonY);
        ctx.lineTo(centerX + i * 82, CANVAS_H);
        ctx.stroke();
      }

      // Horizontal scrolling depth lines
      for (let row = 0; row < 6; row++) {
        const t = ((row / 6) + (offset % 1) / 6) % 1;
        const y = horizonY + Math.pow(t, 1.55) * (CANVAS_H - horizonY);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(CANVAS_W, y);
        ctx.stroke();
      }

      // Crisp horizon neon line
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.lineTo(CANVAS_W, horizonY);
      ctx.stroke();
      ctx.restore();
    };

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const s = simRef.current;

      // Background cosmic space
      const bgGrad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
      bgGrad.addColorStop(0, '#040611');
      bgGrad.addColorStop(0.65, '#090b22');
      bgGrad.addColorStop(1, '#130b2e');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Twinkling stars
      s.stars.forEach((st, idx) => {
        st.y += st.speed * dt * (phaseRef.current === 'PLAYING' ? 2.2 : 0.7);
        if (st.y > CANVAS_H - 92) st.y = 4;
        const flicker = st.alpha + Math.sin(now * 0.003 + idx) * 0.15;
        ctx.fillStyle = idx % 7 === 0 ? `rgba(163, 230, 53, ${flicker})` : `rgba(148, 163, 184, ${flicker})`;
        ctx.fillRect(st.x, st.y, st.size, st.size);
      });

      // Subtle equalizer pixel bars
      ctx.save();
      for (let b = 0; b < 14; b++) {
        const barH = 10 + Math.abs(Math.sin(now * 0.004 + b * 0.7)) * 34;
        ctx.fillStyle = b % 3 === 0 ? 'rgba(163, 230, 53, 0.22)' : 'rgba(244, 63, 94, 0.18)';
        ctx.fillRect(42 + b * 18, 220 - barH, 8, barH);
      }
      ctx.restore();

      s.gridOffset += dt * (phaseRef.current === 'PLAYING' ? 2.9 : 0.7);
      drawGridFloor(s.gridOffset);

      if (phaseRef.current === 'PLAYING') {
        const moveSpeed = 640;
        let dir = 0;
        if (s.keys.left || s.touchDir === -1) dir -= 1;
        if (s.keys.right || s.touchDir === 1) dir += 1;

        if (dir !== 0) {
          s.playerX += dir * moveSpeed * dt;
        } else if (s.targetX !== null) {
          const diff = s.targetX - s.playerX;
          if (Math.abs(diff) > 1.5) {
            s.playerX += diff * Math.min(1, dt * 24);
          } else {
            s.playerX = s.targetX;
          }
        }
        s.playerX = Math.max(62, Math.min(CANVAS_W - 62, s.playerX));

        s.timeLeft = Math.max(0, s.timeLeft - dt);
        s.hitFlash = Math.max(0, s.hitFlash - dt);
        s.happyPulse = Math.max(0, s.happyPulse - dt);

        s.spawnTimer -= dt;
        if (s.spawnTimer <= 0) {
          const elapsedRatio = 1 - s.timeLeft / ROUND_DURATION_SEC;
          s.spawnTimer = Math.max(0.18, 0.38 - elapsedRatio * 0.16);
          const roll = Math.random();
          const kind: FallingEntity['kind'] =
            roll < 0.56 ? 'coin' : roll < 0.77 ? 'core' : 'glitch';
          const comboBoost = (s.combo - 1) * 14;
          const fallSpeed =
            (kind === 'coin'
              ? 260 + elapsedRatio * 120
              : kind === 'core'
              ? 305 + elapsedRatio * 135
              : 340 + elapsedRatio * 155) + comboBoost;

          // Prevent overlapping opposite-kind spawns near the top horizon
          let spawnX = 42 + Math.random() * (CANVAS_W - 84);
          const recentOpposite = s.entities.filter((e) => e.y < 95 && e.kind !== kind);
          for (let attempt = 0; attempt < 5; attempt++) {
            const clash = recentOpposite.some((e) => Math.abs(e.x - spawnX) < 58);
            if (!clash) break;
            spawnX = 42 + Math.random() * (CANVAS_W - 84);
          }

          if (kind !== 'glitch') {
            s.collectiblesSpawned += 1;
          }

          s.entities.push({
            id: s.nextEntityId++,
            kind,
            x: spawnX,
            y: -24,
            vy: fallSpeed,
            radius: 17,
            phase: Math.random() * Math.PI * 2,
          });
        }

        const robotY = CANVAS_H - 96;
        const remaining: FallingEntity[] = [];
        for (const ent of s.entities) {
          ent.y += ent.vy * dt;
          ent.phase += dt * 7;

          const dxAbs = Math.abs(ent.x - s.playerX);
          const dyRel = ent.y - robotY;
          const hitPaddle =
            dxAbs <= 66 + ent.radius * 0.45 && dyRel >= 24 && dyRel <= 68;
          const hitChassis =
            dxAbs <= 42 + ent.radius * 0.35 && dyRel >= -56 && dyRel <= 26;
          const hitGlitch =
            dxAbs <= 40 + ent.radius * 0.35 && Math.abs(dyRel + 4) <= 44;

          if ((ent.kind === 'glitch' && hitGlitch) || (ent.kind !== 'glitch' && (hitPaddle || hitChassis))) {
            if (ent.kind === 'coin') {
              const gainCoins = 3;
              s.roundCoins += gainCoins;
              s.collectiblesCaught += 1;
              s.score += 30 * s.combo;
              s.happyPulse = 0.35;
              sound.playFlashTick();
              spawnBurst(ent.x, ent.y, '#facc15', 10);
              s.popups.push({ x: ent.x, y: ent.y - 10, vy: -64, life: 0.55, maxLife: 0.55, text: '+3', color: '#fde047' });
            } else if (ent.kind === 'core') {
              const gainCoins = 6;
              s.roundCoins += gainCoins;
              s.collectiblesCaught += 1;
              s.combo = Math.min(4, s.combo + 1);
              s.score += 75 * s.combo;
              s.happyPulse = 0.5;
              sound.playOtaSuccess();
              spawnBurst(ent.x, ent.y, '#22d3ee', 14);
              s.popups.push({ x: ent.x, y: ent.y - 10, vy: -72, life: 0.6, maxLife: 0.6, text: '+6 CORE', color: '#22d3ee' });
            } else {
              s.shields = Math.max(0, s.shields - 1);
              s.combo = 1;
              s.hitFlash = 0.35;
              sound.playAlarmTone();
              spawnBurst(ent.x, ent.y, '#f43f5e', 16);
              s.popups.push({ x: ent.x, y: ent.y - 12, vy: -58, life: 0.65, maxLife: 0.65, text: '-1 SHIELD', color: '#fb7185' });
            }
            continue;
          }

          if (ent.y < CANVAS_H + 30) {
            remaining.push(ent);
          }
        }
        s.entities = remaining;

        // Draw falling sprite entities cleanly
        const imgs = arcadeSpritesRef.current;
        for (const ent of s.entities) {
          ctx.save();
          ctx.translate(ent.x, ent.y);
          ctx.imageSmoothingEnabled = false;
          if (ent.kind === 'coin' && imgs.orbGold && imgs.orbGold.complete) {
            ctx.drawImage(imgs.orbGold, -18, -18, 36, 36);
          } else if (ent.kind === 'core' && imgs.orbCyan && imgs.orbCyan.complete) {
            ctx.rotate(Math.sin(ent.phase * 0.6) * 0.14);
            ctx.drawImage(imgs.orbCyan, -19, -19, 38, 38);
          } else if (ent.kind === 'glitch' && imgs.glitch && imgs.glitch.complete) {
            ctx.rotate(Math.sin(ent.phase) * 0.15);
            ctx.drawImage(imgs.glitch, -19, -19, 38, 38);
          } else {
            ctx.fillStyle = ent.kind === 'coin' ? '#facc15' : ent.kind === 'core' ? '#22d3ee' : '#e11d48';
            ctx.beginPath();
            ctx.arc(0, 0, ent.radius, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        // Draw Robot at bottom horizon
        const bob = Math.sin(now * 0.008) * 4;
        drawPixelRobot(s.playerX, robotY, bob, false, s.happyPulse, s.hitFlash);

        // Sync HUD every ~80ms
        hudSyncAccum += dt;
        if (hudSyncAccum >= 0.08) {
          hudSyncAccum = 0;
          setHudScore(s.score);
          setHudRoundCoins(s.roundCoins);
          setHudShields(s.shields);
          setHudTimeLeft(Math.ceil(s.timeLeft));
          setHudCombo(s.combo);
          setHudAccuracy(
            s.collectiblesSpawned > 0
              ? Math.min(100, Math.round((s.collectiblesCaught / s.collectiblesSpawned) * 100))
              : 100
          );
        }

        if (s.timeLeft <= 0 || s.shields <= 0) {
          setHudScore(s.score);
          setHudRoundCoins(s.roundCoins);
          setHudShields(s.shields);
          setHudTimeLeft(0);
          finishRound();
        }
      } else {
        // Attract / Summary pose
        const attractX = phaseRef.current === 'TITLE_MENU' ? CANVAS_W * 0.72 : CANVAS_W * 0.5;
        const attractY = CANVAS_H - 150;
        const bob = Math.sin(now * 0.004) * 6;
        drawPixelRobot(attractX, attractY, bob, true, 1, 0);

        const sparkleColors = ['#facc15', '#22d3ee', '#a3e635', '#f472b6'];
        for (let i = 0; i < 14; i++) {
          const ang = (now * 0.0012) + (i * Math.PI * 2) / 14;
          const dist = 56 + ((i * 19) % 34);
          const px = attractX + Math.cos(ang) * dist;
          const py = attractY - 10 + Math.sin(ang * 1.3) * (dist * 0.72) + bob;
          ctx.fillStyle = sparkleColors[i % sparkleColors.length];
          ctx.fillRect(px, py, i % 2 === 0 ? 4 : 3, i % 2 === 0 ? 4 : 3);
        }
      }

      // Draw & update particles
      const aliveParticles: SparkParticle[] = [];
      for (const p of s.particles) {
        p.life -= dt;
        if (p.life <= 0) continue;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size, p.size);
        aliveParticles.push(p);
      }
      ctx.globalAlpha = 1;
      s.particles = aliveParticles;

      const alivePopups: CatchPopup[] = [];
      for (const pop of s.popups) {
        pop.life -= dt;
        if (pop.life <= 0) continue;
        pop.y += pop.vy * dt;
        ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
        ctx.fillStyle = pop.color;
        ctx.font = 'bold 13px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(pop.text, pop.x, pop.y);
        alivePopups.push(pop);
      }
      ctx.globalAlpha = 1;
      s.popups = alivePopups;

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [finishRound]);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== 'PLAYING') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * CANVAS_W;
    simRef.current.targetX = Math.max(48, Math.min(CANVAS_W - 48, relX));
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
      {/* Unobtrusive Top Arcade HUD */}
      <div className="px-5 py-3.5 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-base font-black tracking-wide text-lime-400">
            NEON AI COMPANION
          </span>
          <span className="text-xs text-slate-400">
            Built-in Arcade · No Pillowfort login required
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums">
          <span className="text-slate-300">
            Score: <strong className="text-white">{hudScore}</strong>
          </span>
          <span className="text-amber-300 flex items-center gap-1">
            <Coins className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>
              {phase === 'PLAYING' ? `+${hudRoundCoins} Round` : `${currentCoins} / ${MAX_COIN_LIMIT}`}
            </span>
          </span>
          {phase === 'PLAYING' && (
            <>
              <span className="text-emerald-300 flex items-center gap-1">
                <Shield className="w-3.5 h-3.5 shrink-0" />
                <span>{hudShields}/{MAX_SHIELDS}</span>
              </span>
              <span className="text-cyan-300">{hudTimeLeft}s</span>
              <span className="text-lime-300">{hudAccuracy}%</span>
              {hudCombo > 1 && <span className="text-amber-300">{hudCombo}x</span>}
            </>
          )}
          <span className="text-slate-400 flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Best {bestScore}</span>
          </span>
        </div>
      </div>

      {/* Playable 2D Canvas Stage */}
      <div className="relative bg-slate-950">
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          onPointerDown={handlePointerMove}
          onPointerMove={handlePointerMove}
          className="w-full h-auto block touch-none cursor-crosshair select-none"
        />

        {phase === 'TITLE_MENU' && (
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/60 to-transparent flex items-center p-6 sm:p-10">
            <div className="max-w-sm space-y-4">
              <div className="space-y-1.5">
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-lime-400">
                  NEON AI COMPANION
                </h2>
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  High-speed Coin Rush inside ASSF! Collect Gold Coins &amp; Cyan Cores up to{' '}
                  <span className="font-mono font-bold text-amber-300">
                    {MAX_COIN_LIMIT} Coins
                  </span>{' '}
                  &amp; renew 15/15 Online AI Chats.
                </p>
              </div>

              <div className="text-xs text-slate-400 space-y-1">
                <div>Move: Arrow Keys / A &amp; D / Drag or Touch</div>
                <div>Avoid red Glitch Spikes · Fast 25-second turbo rounds</div>
              </div>

              <div className="pt-1 flex items-center gap-3">
                <button
                  type="button"
                  onClick={resetAndStartRound}
                  className="px-7 py-2.5 rounded-xl bg-indigo-400 hover:bg-indigo-300 text-slate-950 font-bold text-sm flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current shrink-0" />
                  <span>Play</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {phase === 'ROUND_SUMMARY' && lastSummary && (
          <div className="absolute inset-0 bg-slate-950/85 flex items-center justify-center p-6">
            <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-xl p-6 space-y-5 text-center">
              <div className="space-y-1">
                <h3 className="text-xl font-black text-lime-400">Round Complete</h3>
                <p className="text-xs text-slate-300">
                  {lastSummary.capped
                    ? `Wallet full at ${MAX_COIN_LIMIT}/${MAX_COIN_LIMIT} Coins · 15/15 Online Chats renewed!`
                    : `Collected +${lastSummary.rawCollected} Coins (+${lastSummary.addedCoins} added) · 15/15 Online Chats renewed!`}
                </p>
              </div>

              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-400">Score</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-white mt-0.5">
                    {lastSummary.score}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-400">Accuracy</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-lime-300 mt-0.5">
                    {lastSummary.accuracyPct}%
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-400">Coins</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-amber-300 mt-0.5">
                    {lastSummary.totalCoins}/{MAX_COIN_LIMIT}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-400">XP</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-cyan-300 mt-0.5">
                    +{lastSummary.xpEarned}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={resetAndStartRound}
                  className="px-5 py-2.5 rounded-lg bg-indigo-400 hover:bg-indigo-300 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>Play Again</span>
                </button>
                <button
                  type="button"
                  onClick={onGoToAiConsole}
                  className="px-5 py-2.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Terminal className="w-3.5 h-3.5 shrink-0" />
                  <span>Use Coins in AI Console</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Touch / Mobile Arcade Controls Strip */}
      <div className="px-5 py-3 bg-slate-950 border-t border-slate-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={phase !== 'PLAYING'}
            onPointerDown={() => {
              simRef.current.touchDir = -1;
              simRef.current.targetX = null;
            }}
            onPointerUp={() => {
              simRef.current.touchDir = 0;
            }}
            onPointerLeave={() => {
              simRef.current.touchDir = 0;
            }}
            className="min-w-[44px] h-10 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1 select-none touch-none"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Left</span>
          </button>
          <button
            type="button"
            disabled={phase !== 'PLAYING'}
            onPointerDown={() => {
              simRef.current.touchDir = 1;
              simRef.current.targetX = null;
            }}
            onPointerUp={() => {
              simRef.current.touchDir = 0;
            }}
            onPointerLeave={() => {
              simRef.current.touchDir = 0;
            }}
            className="min-w-[44px] h-10 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1 select-none touch-none"
          >
            <span>Right</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="text-xs text-slate-400 font-mono tabular-nums">
          Gold Coin +3 · Cyan Core +6 · Glitch Spike -1 Shield
        </div>
      </div>
    </div>
  );
};
