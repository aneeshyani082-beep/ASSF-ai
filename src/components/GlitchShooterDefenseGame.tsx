import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Coins,
  Crosshair,
  Heart,
  Play,
  RotateCcw,
  Shield,
  Terminal,
  Trophy,
  Zap,
} from 'lucide-react';
import { MAX_COIN_LIMIT } from '../utils/pillowfortGame';
import { sound } from '../services/soundEffects';

export interface GlitchShooterDefenseGameProps {
  currentCoins: number;
  onRoundFinished: (
    coinsCollected: number,
    xpEarned: number,
    score: number
  ) => {
    addedCoins: number;
    totalCoins: number;
    capped: boolean;
  };
  onGoToAiConsole: () => void;
}

type ShooterPhase = 'TITLE_MENU' | 'PLAYING' | 'ROUND_SUMMARY';

interface GlitchEnemy {
  id: number;
  kind: 'scout' | 'armored' | 'rusher';
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  radius: number;
  wobblePhase: number;
  rewardCoins: number;
}

interface PlasmaBolt {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  pierce: number;
  color: string;
}

interface LootCoinDrop {
  id: number;
  kind: 'coin' | 'core';
  x: number;
  y: number;
  vy: number;
  value: number;
}

interface BurstFx {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface FloatingTag {
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
}

const CANVAS_W = 720;
const CANVAS_H = 420;
const WAVE_DURATION_SEC = 28;
const MAX_DOME_HP = 5;
const JUNIOR_Y = CANVAS_H - 64;
const HIGH_SCORE_KEY = 'assf_glitch_defender_best_v1';

function readBestScore(): number {
  try {
    const raw = window.localStorage.getItem(HIGH_SCORE_KEY);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function saveBestScore(score: number): void {
  try {
    window.localStorage.setItem(HIGH_SCORE_KEY, String(Math.round(score)));
  } catch {
    // Ignore storage error
  }
}

export const GlitchShooterDefenseGame: React.FC<GlitchShooterDefenseGameProps> = ({
  currentCoins,
  onRoundFinished,
  onGoToAiConsole,
}) => {
  const [phase, setPhase] = useState<ShooterPhase>('TITLE_MENU');
  const [hudScore, setHudScore] = useState<number>(0);
  const [hudRoundCoins, setHudRoundCoins] = useState<number>(0);
  const [hudShieldHp, setHudShieldHp] = useState<number>(MAX_DOME_HP);
  const [hudKills, setHudKills] = useState<number>(0);
  const [hudTimeLeft, setHudTimeLeft] = useState<number>(WAVE_DURATION_SEC);
  const [hudCombo, setHudCombo] = useState<number>(1);
  const [autoFire, setAutoFire] = useState<boolean>(true);
  const [bestScore, setBestScore] = useState<number>(() => readBestScore());
  const [summary, setSummary] = useState<{
    score: number;
    kills: number;
    accuracyPct: number;
    rawCoins: number;
    addedCoins: number;
    totalCoins: number;
    xpEarned: number;
    capped: boolean;
    protectedJunior: boolean;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef<ShooterPhase>('TITLE_MENU');
  const autoFireRef = useRef<boolean>(true);
  autoFireRef.current = autoFire;
  const onRoundFinishedRef = useRef(onRoundFinished);
  onRoundFinishedRef.current = onRoundFinished;

  const spritesRef = useRef<{
    botNormal: HTMLImageElement | null;
    botHype: HTMLImageElement | null;
    botThinking: HTMLImageElement | null;
    paddle: HTMLImageElement | null;
    glitch: HTMLImageElement | null;
    orbGold: HTMLImageElement | null;
    orbCyan: HTMLImageElement | null;
  }>({
    botNormal: null,
    botHype: null,
    botThinking: null,
    paddle: null,
    glitch: null,
    orbGold: null,
    orbCyan: null,
  });

  useEffect(() => {
    const manifest: Record<keyof typeof spritesRef.current, string> = {
      botNormal: '/assets/aistudio/assf_bot_cf94cef4.png',
      botHype: '/assets/aistudio/assf_bot_hype_2b8b0231.png',
      botThinking: '/assets/aistudio/assf_bot_thinking_989fed48.png',
      paddle: '/assets/aistudio/paddle_19f7c4b6.png',
      glitch: '/assets/aistudio/glitch_hazard_f6d6f3b4.png',
      orbGold: '/assets/aistudio/orb_gold_fc8ca5f7.png',
      orbCyan: '/assets/aistudio/orb_cyan_40bbe70a.png',
    };
    (Object.keys(manifest) as (keyof typeof manifest)[]).forEach((k) => {
      const img = new Image();
      img.src = manifest[k];
      img.onload = () => {
        spritesRef.current[k] = img;
      };
    });
  }, []);

  const simRef = useRef({
    juniorX: CANVAS_W * 0.5,
    aimX: CANVAS_W * 0.5,
    aimY: 140,
    keys: { left: false, right: false, space: false },
    touchAimDir: 0 as -1 | 0 | 1,
    enemies: [] as GlitchEnemy[],
    bolts: [] as PlasmaBolt[],
    drops: [] as LootCoinDrop[],
    particles: [] as BurstFx[],
    tags: [] as FloatingTag[],
    score: 0,
    roundCoins: 0,
    shieldHp: MAX_DOME_HP,
    kills: 0,
    shotsFired: 0,
    shotsHit: 0,
    combo: 1,
    timeLeft: WAVE_DURATION_SEC,
    spawnTimer: 0.25,
    fireCooldown: 0,
    hurtFlash: 0,
    cheerPulse: 0,
    nextId: 1,
    finalized: false,
  });

  const fireShotNow = useCallback((targetX?: number, targetY?: number) => {
    if (phaseRef.current !== 'PLAYING') return;
    const s = simRef.current;
    if (s.fireCooldown > 0.02) return;

    const tx = targetX ?? s.aimX;
    const ty = targetY ?? s.aimY;
    const muzzleX = s.juniorX;
    const muzzleY = JUNIOR_Y - 38;
    const dx = tx - muzzleX;
    const dy = Math.min(-45, ty - muzzleY);
    const len = Math.max(1, Math.hypot(dx, dy));
    const boltSpeed = 920;
    const isSuper = s.combo >= 4 && s.kills % 4 === 3;

    s.bolts.push({
      id: s.nextId++,
      x: muzzleX,
      y: muzzleY,
      vx: (dx / len) * boltSpeed,
      vy: (dy / len) * boltSpeed,
      pierce: isSuper ? 2 : 1,
      color: isSuper ? '#a3e635' : '#22d3ee',
    });

    s.shotsFired += 1;
    s.fireCooldown = 0.14;
    sound.playFlashTick();
  }, []);

  const startRound = useCallback(() => {
    sound.playOtaSuccess();
    const s = simRef.current;
    s.juniorX = CANVAS_W * 0.5;
    s.aimX = CANVAS_W * 0.5;
    s.aimY = 120;
    s.keys = { left: false, right: false, space: false };
    s.touchAimDir = 0;
    s.enemies = [];
    s.bolts = [];
    s.drops = [];
    s.particles = [];
    s.tags = [];
    s.score = 0;
    s.roundCoins = 0;
    s.shieldHp = MAX_DOME_HP;
    s.kills = 0;
    s.shotsFired = 0;
    s.shotsHit = 0;
    s.combo = 1;
    s.timeLeft = WAVE_DURATION_SEC;
    s.spawnTimer = 0.25;
    s.fireCooldown = 0;
    s.hurtFlash = 0;
    s.cheerPulse = 0.6;
    s.finalized = false;

    setHudScore(0);
    setHudRoundCoins(0);
    setHudShieldHp(MAX_DOME_HP);
    setHudKills(0);
    setHudTimeLeft(WAVE_DURATION_SEC);
    setHudCombo(1);
    setSummary(null);
    phaseRef.current = 'PLAYING';
    setPhase('PLAYING');
  }, []);

  const finishRound = useCallback(() => {
    const s = simRef.current;
    if (s.finalized) return;
    s.finalized = true;

    const protectedBonus = s.shieldHp > 0 ? 8 : 0;
    const totalRawCoins = s.roundCoins + protectedBonus;
    const xpEarned = Math.max(30, s.kills * 12 + totalRawCoins * 3 + protectedBonus * 5);
    const accuracyPct =
      s.shotsFired > 0 ? Math.min(100, Math.round((s.shotsHit / s.shotsFired) * 100)) : 100;

    const res = onRoundFinishedRef.current(
      totalRawCoins,
      xpEarned,
      s.score
    );

    setBestScore((prev) => {
      const next = Math.max(prev, s.score);
      if (next > prev) saveBestScore(next);
      return next;
    });

    setSummary({
      score: s.score,
      kills: s.kills,
      accuracyPct,
      rawCoins: totalRawCoins,
      addedCoins: res.addedCoins,
      totalCoins: res.totalCoins,
      xpEarned,
      capped: res.capped,
      protectedJunior: s.shieldHp > 0,
    });

    phaseRef.current = 'ROUND_SUMMARY';
    setPhase('ROUND_SUMMARY');
    sound.playOtaSuccess();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phaseRef.current !== 'PLAYING') return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        simRef.current.keys.left = true;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        simRef.current.keys.right = true;
      } else if (e.key === ' ') {
        e.preventDefault();
        simRef.current.keys.space = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        simRef.current.keys.left = false;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        simRef.current.keys.right = false;
      } else if (e.key === ' ') {
        simRef.current.keys.space = false;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let prevTs = performance.now();
    let hudTimer = 0;

    const addBurst = (x: number, y: number, color: string, count = 12) => {
      const s = simRef.current;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const spd = 70 + Math.random() * 145;
        s.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 0.42,
          maxLife: 0.42,
          color,
          size: 3 + (i % 3),
        });
      }
    };

    const addTag = (x: number, y: number, text: string, color: string) => {
      simRef.current.tags.push({
        x,
        y,
        vy: -54,
        life: 0.65,
        maxLife: 0.65,
        text,
        color,
      });
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTs) / 1000));
      prevTs = now;
      const s = simRef.current;
      const imgs = spritesRef.current;

      // Backdrop grid + space arena
      const bg = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
      bg.addColorStop(0, s.hurtFlash > 0 ? '#1f0715' : '#030712');
      bg.addColorStop(0.65, '#090d24');
      bg.addColorStop(1, '#140c30');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Synth defense grid floor
      const floorY = CANVAS_H - 96;
      ctx.save();
      ctx.strokeStyle = s.hurtFlash > 0 ? 'rgba(244,63,94,0.35)' : 'rgba(34,211,238,0.28)';
      ctx.lineWidth = 1.2;
      for (let i = -8; i <= 8; i++) {
        ctx.beginPath();
        ctx.moveTo(CANVAS_W * 0.5 + i * 28, floorY);
        ctx.lineTo(CANVAS_W * 0.5 + i * 82, CANVAS_H);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, floorY);
      ctx.lineTo(CANVAS_W, floorY);
      ctx.stroke();
      ctx.restore();

      if (phaseRef.current === 'PLAYING') {
        s.timeLeft = Math.max(0, s.timeLeft - dt);
        s.fireCooldown = Math.max(0, s.fireCooldown - dt);
        s.hurtFlash = Math.max(0, s.hurtFlash - dt);
        s.cheerPulse = Math.max(0, s.cheerPulse - dt);

        // Move Junior ASSF / Turret shield rail left-right smoothly
        const moveDir = (s.keys.left || s.touchAimDir === -1 ? -1 : 0) + (s.keys.right || s.touchAimDir === 1 ? 1 : 0);
        if (moveDir !== 0) {
          s.juniorX += moveDir * 440 * dt;
          s.aimX += moveDir * 520 * dt;
        } else {
          // Subtle follow toward aimX so dodging + shooting feels dynamic
          const targetJuniorX = CANVAS_W * 0.5 + (s.aimX - CANVAS_W * 0.5) * 0.55;
          s.juniorX += (targetJuniorX - s.juniorX) * Math.min(1, dt * 8);
        }
        s.juniorX = Math.max(76, Math.min(CANVAS_W - 76, s.juniorX));
        s.aimX = Math.max(24, Math.min(CANVAS_W - 24, s.aimX));

        // Auto-fire or Spacebar rapid fire
        if ((autoFireRef.current || s.keys.space) && s.fireCooldown <= 0) {
          fireShotNow(s.aimX, s.aimY);
        }

        // Spawn Glitch Enemies wave curve
        s.spawnTimer -= dt;
        if (s.spawnTimer <= 0) {
          const progress = 1 - s.timeLeft / WAVE_DURATION_SEC;
          s.spawnTimer = Math.max(0.24, 0.62 - progress * 0.34);

          const roll = Math.random();
          const kind: GlitchEnemy['kind'] =
            roll < 0.55 ? 'scout' : roll < 0.8 ? 'rusher' : 'armored';
          const spawnX = 48 + Math.random() * (CANVAS_W - 96);
          const aimAtJuniorDx = s.juniorX - spawnX;
          const baseSpeed = kind === 'rusher' ? 205 + progress * 90 : kind === 'armored' ? 115 + progress * 55 : 148 + progress * 75;

          s.enemies.push({
            id: s.nextId++,
            kind,
            x: spawnX,
            y: -26,
            vx: (aimAtJuniorDx / 420) * (42 + progress * 30),
            vy: baseSpeed,
            hp: kind === 'armored' ? 2 : 1,
            maxHp: kind === 'armored' ? 2 : 1,
            radius: kind === 'armored' ? 24 : kind === 'rusher' ? 18 : 20,
            wobblePhase: Math.random() * Math.PI * 2,
            rewardCoins: kind === 'armored' ? 6 : kind === 'rusher' ? 4 : 3,
          });
        }

        // Update Plasma Bolts
        const liveBolts: PlasmaBolt[] = [];
        for (const b of s.bolts) {
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (b.x > -20 && b.x < CANVAS_W + 20 && b.y > -20 && b.y < CANVAS_H + 20) {
            liveBolts.push(b);
          }
        }
        s.bolts = liveBolts;

        // Update Enemies & Bolt Collisions
        const nextEnemies: GlitchEnemy[] = [];
        for (const en of s.enemies) {
          en.wobblePhase += dt * 7;
          en.x += (en.vx + (en.kind === 'rusher' ? Math.sin(en.wobblePhase) * 95 : 0)) * dt;
          en.y += en.vy * dt;
          en.x = Math.max(26, Math.min(CANVAS_W - 26, en.x));

          let destroyed = false;
          for (let bi = s.bolts.length - 1; bi >= 0; bi--) {
            const b = s.bolts[bi];
            const dist = Math.hypot(b.x - en.x, b.y - en.y);
            if (dist <= en.radius + 9) {
              en.hp -= 1;
              s.shotsHit += 1;
              b.pierce -= 1;
              if (b.pierce <= 0) {
                s.bolts.splice(bi, 1);
              }
              addBurst(b.x, b.y, '#22d3ee', 6);
              if (en.hp <= 0) {
                destroyed = true;
                s.kills += 1;
                s.combo = Math.min(5, s.combo + 1);
                s.cheerPulse = 0.42;
                const pts = (en.kind === 'armored' ? 85 : en.kind === 'rusher' ? 60 : 40) * s.combo;
                s.score += pts;
                sound.playChipBuzzer(1920);
                addBurst(en.x, en.y, en.kind === 'armored' ? '#f43f5e' : '#fb7185', 14);
                addTag(en.x, en.y - 8, `+${pts}`, '#a3e635');
                s.drops.push({
                  id: s.nextId++,
                  kind: en.kind === 'armored' ? 'core' : 'coin',
                  x: en.x,
                  y: en.y,
                  vy: 190,
                  value: en.rewardCoins,
                });
                break;
              } else {
                sound.playFlashTick();
              }
            }
          }

          if (destroyed) continue;

          // Check Glitch reaching Junior ASSF Protective Dome
          const domeDist = Math.hypot(en.x - s.juniorX, en.y - JUNIOR_Y);
          if (domeDist < en.radius + 46 || en.y >= CANVAS_H - 18) {
            s.shieldHp = Math.max(0, s.shieldHp - 1);
            s.combo = 1;
            s.hurtFlash = 0.42;
            sound.playAlarmTone();
            addBurst(en.x, en.y, '#e11d48', 16);
            addTag(s.juniorX, JUNIOR_Y - 56, 'SHIELD HIT!', '#fb7185');
            continue;
          }

          nextEnemies.push(en);
        }
        s.enemies = nextEnemies;

        // Update Drops (Auto-magnetizes toward Junior ASSF dome!)
        const nextDrops: LootCoinDrop[] = [];
        for (const dr of s.drops) {
          const dx = s.juniorX - dr.x;
          const dy = JUNIOR_Y - dr.y;
          const dist = Math.max(1, Math.hypot(dx, dy));
          dr.x += (dx / dist) * 290 * dt;
          dr.y += Math.max(dr.vy, (dy / dist) * 290) * dt;
          if (dist < 48 || dr.y >= JUNIOR_Y + 26) {
            s.roundCoins += dr.value;
            s.cheerPulse = 0.35;
            sound.playOtaSuccess();
            addTag(s.juniorX + (Math.random() - 0.5) * 32, JUNIOR_Y - 46, `+${dr.value} Coin`, '#facc15');
            continue;
          }
          nextDrops.push(dr);
        }
        s.drops = nextDrops;

        // Draw Enemies
        for (const en of s.enemies) {
          ctx.save();
          ctx.translate(en.x, en.y);
          ctx.imageSmoothingEnabled = false;
          ctx.rotate(Math.sin(en.wobblePhase) * 0.14);
          const sz = en.kind === 'armored' ? 48 : en.kind === 'rusher' ? 36 : 40;
          if (imgs.glitch && imgs.glitch.complete) {
            ctx.drawImage(imgs.glitch, -sz / 2, -sz / 2, sz, sz);
          } else {
            ctx.fillStyle = '#e11d48';
            ctx.beginPath();
            ctx.arc(0, 0, en.radius, 0, Math.PI * 2);
            ctx.fill();
          }
          if (en.maxHp > 1 && en.hp > 0) {
            ctx.rotate(-Math.sin(en.wobblePhase) * 0.14);
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(-16, -sz / 2 - 9, 32, 4);
            ctx.fillStyle = '#fb7185';
            ctx.fillRect(-16, -sz / 2 - 9, (32 * en.hp) / en.maxHp, 4);
          }
          ctx.restore();
        }

        // Draw Magnetized Coins/Cores
        for (const dr of s.drops) {
          ctx.save();
          ctx.imageSmoothingEnabled = false;
          const sprite = dr.kind === 'core' ? imgs.orbCyan : imgs.orbGold;
          if (sprite && sprite.complete) {
            ctx.drawImage(sprite, dr.x - 14, dr.y - 14, 28, 28);
          } else {
            ctx.fillStyle = dr.kind === 'core' ? '#22d3ee' : '#facc15';
            ctx.beginPath();
            ctx.arc(dr.x, dr.y, 10, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        // Draw Plasma Bolts
        for (const b of s.bolts) {
          ctx.save();
          ctx.strokeStyle = b.color;
          ctx.lineWidth = 4;
          ctx.lineCap = 'round';
          const len = Math.max(1, Math.hypot(b.vx, b.vy));
          ctx.beginPath();
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(b.x - (b.vx / len) * 16, b.y - (b.vy / len) * 16);
          ctx.stroke();
          ctx.restore();
        }

        // Draw Crosshair Laser Sightline + Target
        ctx.save();
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.25)';
        ctx.setLineDash([5, 6]);
        ctx.beginPath();
        ctx.moveTo(s.juniorX, JUNIOR_Y - 38);
        ctx.lineTo(s.aimX, s.aimY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(s.aimX, s.aimY, 13, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Sync HUD every ~80ms
        hudTimer += dt;
        if (hudTimer >= 0.08) {
          hudTimer = 0;
          setHudScore(s.score);
          setHudRoundCoins(s.roundCoins);
          setHudShieldHp(s.shieldHp);
          setHudKills(s.kills);
          setHudTimeLeft(Math.ceil(s.timeLeft));
          setHudCombo(s.combo);
        }

        if (s.timeLeft <= 0 || s.shieldHp <= 0) {
          setHudScore(s.score);
          setHudRoundCoins(s.roundCoins);
          setHudShieldHp(s.shieldHp);
          setHudKills(s.kills);
          setHudTimeLeft(0);
          finishRound();
        }
      }

      // Draw Junior ASSF & Protective Shield Dome at bottom
      const jX = phaseRef.current === 'PLAYING' ? s.juniorX : CANVAS_W * 0.72;
      const jY = phaseRef.current === 'PLAYING' ? JUNIOR_Y : CANVAS_H - 132;
      const bob = Math.sin(now * 0.006) * 4;

      ctx.save();
      ctx.translate(jX, jY + bob);
      ctx.imageSmoothingEnabled = false;

      // Energy Shield Dome Arc around Junior ASSF
      const domeRadius = 56;
      const shieldStroke =
        s.hurtFlash > 0
          ? 'rgba(244, 63, 94, 0.9)'
          : s.shieldHp <= 2
          ? 'rgba(251, 191, 36, 0.75)'
          : 'rgba(34, 211, 238, 0.72)';
      const domeGrad = ctx.createRadialGradient(0, 0, 12, 0, 0, domeRadius);
      domeGrad.addColorStop(0, 'rgba(34, 211, 238, 0.05)');
      domeGrad.addColorStop(1, s.hurtFlash > 0 ? 'rgba(244, 63, 94, 0.25)' : 'rgba(34, 211, 238, 0.22)');
      ctx.fillStyle = domeGrad;
      ctx.beginPath();
      ctx.arc(0, -6, domeRadius, Math.PI * 0.95, Math.PI * 2.05);
      ctx.fill();
      ctx.strokeStyle = shieldStroke;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Junior Sprite matching real-time defense expression
      const dangerNear = s.enemies.some((en) => en.y > CANVAS_H - 175);
      if ((phaseRef.current !== 'PLAYING' || s.cheerPulse > 0) && imgs.botHype && imgs.botHype.complete) {
        ctx.drawImage(imgs.botHype, -46, -50, 92, 92);
      } else if (dangerNear && imgs.botThinking && imgs.botThinking.complete) {
        ctx.drawImage(imgs.botThinking, -24, -48, 48, 96);
      } else if (imgs.botNormal && imgs.botNormal.complete) {
        ctx.drawImage(imgs.botNormal, -44, -48, 88, 88);
      }

      if (imgs.paddle && imgs.paddle.complete) {
        ctx.drawImage(imgs.paddle, -58, 28, 116, 26);
      }
      ctx.restore();

      // Render Particles & Floating Score/Coin Tags
      const aliveFx: BurstFx[] = [];
      for (const p of s.particles) {
        p.life -= dt;
        if (p.life <= 0) continue;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size, p.size);
        aliveFx.push(p);
      }
      s.particles = aliveFx;

      const aliveTags: FloatingTag[] = [];
      for (const tg of s.tags) {
        tg.life -= dt;
        if (tg.life <= 0) continue;
        tg.y += tg.vy * dt;
        ctx.globalAlpha = Math.max(0, tg.life / tg.maxLife);
        ctx.fillStyle = tg.color;
        ctx.font = 'bold 13px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(tg.text, tg.x, tg.y);
        aliveTags.push(tg);
      }
      ctx.globalAlpha = 1;
      s.tags = aliveTags;

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [finishRound, fireShotNow]);

  const handleCanvasPointer = (e: React.PointerEvent<HTMLCanvasElement>, fireImmediate: boolean) => {
    if (phaseRef.current !== 'PLAYING') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const rx = ((e.clientX - rect.left) / rect.width) * CANVAS_W;
    const ry = ((e.clientY - rect.top) / rect.height) * CANVAS_H;
    simRef.current.aimX = Math.max(20, Math.min(CANVAS_W - 20, rx));
    simRef.current.aimY = Math.max(20, Math.min(JUNIOR_Y - 45, ry));
    if (fireImmediate) {
      fireShotNow(simRef.current.aimX, simRef.current.aimY);
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
      {/* Unobtrusive Top Defense HUD */}
      <div className="px-5 py-3.5 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-base font-black tracking-wide text-rose-400">
            GLITCH DEFENDER
          </span>
          <span className="text-xs text-slate-400">
            Shoot Glitches · Protect Junior ASSF &amp; Earn Coins
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums">
          <span className="text-slate-300">
            Score: <strong className="text-white">{hudScore}</strong>
          </span>
          <span className="text-amber-300 flex items-center gap-1">
            <Coins className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>
              {phase === 'PLAYING' ? `+${hudRoundCoins} Coins` : `${currentCoins}/${MAX_COIN_LIMIT}`}
            </span>
          </span>
          {phase === 'PLAYING' && (
            <>
              <span className="text-rose-300 flex items-center gap-1">
                <Heart className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span>{hudShieldHp}/{MAX_DOME_HP}</span>
              </span>
              <span className="text-cyan-300">{hudTimeLeft}s</span>
              <span className="text-lime-300">{hudKills} Blasted</span>
              {hudCombo > 1 && <span className="text-amber-300">{hudCombo}x</span>}
            </>
          )}
          <span className="text-slate-400 flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Best {bestScore}</span>
          </span>
        </div>
      </div>

      {/* Playable 2D Shooter Canvas */}
      <div className="relative bg-slate-950">
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          onPointerDown={(e) => handleCanvasPointer(e, true)}
          onPointerMove={(e) => handleCanvasPointer(e, false)}
          className="w-full h-auto block touch-none cursor-crosshair select-none"
        />

        {phase === 'TITLE_MENU' && (
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/92 via-slate-950/65 to-transparent flex items-center p-6 sm:p-10">
            <div className="max-w-sm space-y-4">
              <div className="space-y-1.5">
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-rose-400">
                  PROTECT JUNIOR ASSF
                </h2>
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  Blast falling Red Glitches before they crack Junior ASSF&apos;s Energy Dome! Every Glitch drops Gold Coins &amp; Cyan Cores up to{' '}
                  <span className="font-mono font-bold text-amber-300">{MAX_COIN_LIMIT} Coins</span> and renews your 15 AI Chats.
                </p>
              </div>

              <div className="text-xs text-slate-400 space-y-1">
                <div>Aim &amp; Shoot: Move Mouse / Touch anywhere on screen or Spacebar</div>
                <div>Survive 28s Wave for +8 Shield Bonus Coins</div>
              </div>

              <button
                type="button"
                onClick={startRound}
                className="px-7 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-bold text-sm flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Crosshair className="w-4 h-4 shrink-0" />
                <span>Start Defense</span>
              </button>
            </div>
          </div>
        )}

        {phase === 'ROUND_SUMMARY' && summary && (
          <div className="absolute inset-0 bg-slate-950/88 flex items-center justify-center p-6">
            <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-xl p-6 space-y-5 text-center">
              <div className="space-y-1">
                <h3 className="text-xl font-black text-lime-400">
                  {summary.protectedJunior ? 'Junior ASSF Protected!' : 'Wave Over!'}
                </h3>
                <p className="text-xs text-slate-300">
                  {summary.capped
                    ? `Earned +${summary.rawCoins} Coins (Wallet full at ${MAX_COIN_LIMIT}) · 15/15 Online AI Chats renewed!`
                    : `Collected +${summary.rawCoins} Coins (+${summary.addedCoins} added) · 15/15 Online AI Chats renewed!`}
                </p>
              </div>

              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-400">Score</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-white mt-0.5">
                    {summary.score}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-400">Blasted</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-rose-300 mt-0.5">
                    {summary.kills}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-400">Accuracy</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-cyan-300 mt-0.5">
                    {summary.accuracyPct}%
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-400">Coins</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-amber-300 mt-0.5">
                    {summary.totalCoins}/{MAX_COIN_LIMIT}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={startRound}
                  className="px-5 py-2.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-bold text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap"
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
                  <span>Use Coins in AI Chat</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Shooter Controls Strip */}
      <div className="px-5 py-3 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={phase !== 'PLAYING'}
            onPointerDown={() => {
              simRef.current.touchAimDir = -1;
            }}
            onPointerUp={() => {
              simRef.current.touchAimDir = 0;
            }}
            onPointerLeave={() => {
              simRef.current.touchAimDir = 0;
            }}
            className="min-w-[44px] h-9 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white text-xs font-semibold select-none touch-none"
          >
            Aim Left
          </button>
          <button
            type="button"
            disabled={phase !== 'PLAYING'}
            onPointerDown={() => fireShotNow()}
            className="h-9 px-4 rounded-lg bg-rose-500 hover:bg-rose-400 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 select-none touch-none"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Fire</span>
          </button>
          <button
            type="button"
            disabled={phase !== 'PLAYING'}
            onPointerDown={() => {
              simRef.current.touchAimDir = 1;
            }}
            onPointerUp={() => {
              simRef.current.touchAimDir = 0;
            }}
            onPointerLeave={() => {
              simRef.current.touchAimDir = 0;
            }}
            className="min-w-[44px] h-9 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white text-xs font-semibold select-none touch-none"
          >
            Aim Right
          </button>
          <button
            type="button"
            onClick={() => setAutoFire((v) => !v)}
            className={`h-9 px-3 rounded-lg border text-xs font-semibold flex items-center gap-1 transition-colors ${
              autoFire
                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                : 'bg-slate-900 border-slate-700 text-slate-400'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Auto-Fire {autoFire ? 'ON' : 'OFF'}</span>
          </button>
        </div>

        <div className="text-xs text-slate-400 font-mono tabular-nums">
          Scout +3 Coins · Rusher +4 Coins · Armored +6 Coins
        </div>
      </div>
    </div>
  );
};
