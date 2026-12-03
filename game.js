'use strict';

// ============================================================================
// G0339: DISGUISE RUN - Complete 2D HTML5 Canvas Stealth Platformer
// ============================================================================

if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
    const radius = Math.min(r || 0, Math.abs(w) / 2, Math.abs(h) / 2);
    this.beginPath();
    this.moveTo(x + radius, y);
    this.lineTo(x + w - radius, y);
    this.quadraticCurveTo(x + w, y, x + w, y + radius);
    this.lineTo(x + w, y + h - radius);
    this.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    this.lineTo(x + radius, y + h);
    this.quadraticCurveTo(x, y + h, x, y + h - radius);
    this.lineTo(x, y + radius);
    this.quadraticCurveTo(x, y, x + radius, y);
    this.closePath();
    return this;
  };
}

const LOGICAL_WIDTH = 960;
const LOGICAL_HEIGHT = 540;
const SAVE_KEY = 'g0339_disguise_run_save_v1';

const PHYSICS = {
  gravity: 1550,
  moveSpeed: 275,
  groundAccel: 2200,
  airAccel: 1450,
  groundFriction: 2100,
  jumpVelocity: -595,
  coyoteTime: 0.1,
  jumpBuffer: 0.1,
  maxFallSpeed: 880
};

const DISGUISES = {
  guard: {
    id: 'guard',
    key: '1',
    name: 'Guard',
    short: 'GRD',
    primary: '#2563eb',
    secondary: '#1e3a8a',
    hat: '#1d4ed8',
    accent: '#facc15'
  },
  worker: {
    id: 'worker',
    key: '2',
    name: 'Worker',
    short: 'WRK',
    primary: '#f97316',
    secondary: '#c2410c',
    hat: '#facc15',
    accent: '#fef08a'
  },
  scientist: {
    id: 'scientist',
    key: '3',
    name: 'Scientist',
    short: 'SCI',
    primary: '#f8fafc',
    secondary: '#94a3b8',
    hat: '#38bdf8',
    accent: '#0ea5e9'
  },
  delivery: {
    id: 'delivery',
    key: '4',
    name: 'Delivery',
    short: 'DLV',
    primary: '#b45309',
    secondary: '#78350f',
    hat: '#14b8a6',
    accent: '#fde68a'
  }
};

const DISGUISE_ORDER = ['guard', 'worker', 'scientist', 'delivery'];

// ============================================================================
// Web Audio Sound Synthesizer
// ============================================================================
class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  init() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  playTone(freq, duration, type = 'sine', volume = 0.12, slideTo = null, delay = 0) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playJump() {
    this.playTone(260, 0.14, 'triangle', 0.14, 540);
  }

  playDisguise() {
    this.playTone(340, 0.08, 'sine', 0.1, 620);
    this.playTone(520, 0.09, 'triangle', 0.09, 760, 0.05);
  }

  playCoin() {
    this.playTone(880, 0.08, 'sine', 0.11);
    this.playTone(1318, 0.14, 'sine', 0.11, null, 0.06);
  }

  playIntel() {
    this.playTone(523, 0.09, 'triangle', 0.12);
    this.playTone(659, 0.09, 'triangle', 0.12, null, 0.07);
    this.playTone(1046, 0.2, 'triangle', 0.14, null, 0.14);
  }

  playKey() {
    this.playTone(660, 0.1, 'square', 0.07);
    this.playTone(880, 0.1, 'square', 0.07, null, 0.08);
    this.playTone(1174, 0.18, 'square', 0.08, null, 0.16);
  }

  playUnlock() {
    this.playTone(320, 0.12, 'sawtooth', 0.08, 640);
    this.playTone(640, 0.16, 'triangle', 0.11, 960, 0.09);
  }

  playSwitch() {
    this.playTone(440, 0.08, 'square', 0.08);
    this.playTone(720, 0.14, 'sine', 0.1, null, 0.06);
  }

  playAlertBlip() {
    this.playTone(740, 0.06, 'square', 0.05, 820);
  }

  playCaught() {
    this.playTone(320, 0.18, 'sawtooth', 0.15, 160);
    this.playTone(210, 0.28, 'sawtooth', 0.15, 110, 0.14);
  }

  playWin() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.18, 'triangle', 0.13, null, idx * 0.09);
    });
  }

  playFail() {
    const notes = [392, 349, 311, 247];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.22, 'sawtooth', 0.1, null, idx * 0.12);
    });
  }

  playClick() {
    this.playTone(560, 0.05, 'sine', 0.07, 680);
  }
}

// ============================================================================
// Save Progress Manager (localStorage)
// ============================================================================
class SaveManager {
  constructor() {
    this.data = this.load();
  }

  defaultData() {
    return {
      unlockedLevel: 1,
      muted: false,
      levels: {
        1: { stars: 0, bestScore: 0, bestTime: null },
        2: { stars: 0, bestScore: 0, bestTime: null },
        3: { stars: 0, bestScore: 0, bestTime: null },
        4: { stars: 0, bestScore: 0, bestTime: null },
        5: { stars: 0, bestScore: 0, bestTime: null }
      }
    };
  }

  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return this.defaultData();
      const parsed = JSON.parse(raw);
      const base = this.defaultData();
      return {
        unlockedLevel: Math.max(1, Math.min(5, Number(parsed.unlockedLevel) || 1)),
        muted: Boolean(parsed.muted),
        levels: { ...base.levels, ...(parsed.levels || {}) }
      };
    } catch {
      return this.defaultData();
    }
  }

  save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage errors in restricted browsing modes
    }
  }

  reset() {
    this.data = this.defaultData();
    this.save();
  }

  recordLevelWin(levelId, stars, score, elapsedTime) {
    const prev = this.data.levels[levelId] || { stars: 0, bestScore: 0, bestTime: null };
    this.data.levels[levelId] = {
      stars: Math.max(prev.stars || 0, stars),
      bestScore: Math.max(prev.bestScore || 0, score),
      bestTime: prev.bestTime === null ? elapsedTime : Math.min(prev.bestTime, elapsedTime)
    };
    if (levelId >= this.data.unlockedLevel && levelId < 5) {
      this.data.unlockedLevel = levelId + 1;
    }
    this.save();
  }

  getTotalStars() {
    return Object.values(this.data.levels).reduce((sum, l) => sum + (l.stars || 0), 0);
  }
}

// ============================================================================
// 5 Unique Playable Levels
// ============================================================================
function createLevelDefinitions() {
  return [
    // LEVEL 1: TRAINING ROOM
    {
      id: 1,
      name: 'Training Room',
      subtitle: 'Basic disguise switching and simple guards.',
      width: 1850,
      height: 540,
      timeLimit: 0,
      parTime: 60,
      theme: {
        bgTop: '#16253b',
        bgBottom: '#0f172a',
        gridColor: 'rgba(56, 189, 248, 0.07)',
        wallColor: '#334155',
        wallTop: '#64748b',
        accent: '#38bdf8'
      },
      spawn: { x: 65, y: 420, disguise: 'guard' },
      exit: { x: 1735, y: 398, w: 54, h: 72 },
      signs: [
        { x: 135, y: 365, title: 'KEYS 1 - 4', text: 'Switch Disguise' },
        { x: 355, y: 365, title: 'MATCH BADGE', text: 'Press [2] Worker' },
        { x: 755, y: 270, title: 'JUMP & COVER', text: 'Space / W to Jump' }
      ],
      platforms: [
        { x: 0, y: 470, w: 1850, h: 80, type: 'solid' },
        { x: -20, y: 0, w: 20, h: 540, type: 'solid' },
        { x: 1850, y: 0, w: 20, h: 540, type: 'solid' },
        { x: 235, y: 420, w: 56, h: 50, type: 'solid' },
        { x: 620, y: 410, w: 60, h: 60, type: 'solid' },
        { x: 705, y: 345, w: 155, h: 18, type: 'oneway' },
        { x: 1055, y: 385, w: 42, h: 85, type: 'solid' },
        { x: 1020, y: 300, w: 115, h: 18, type: 'oneway' },
        { x: 1410, y: 415, w: 54, h: 55, type: 'solid' }
      ],
      guards: [
        { x: 430, y: 422, minX: 360, maxX: 525, speed: 55, facing: -1, requiredDisguise: 'worker', visionRange: 175, alertSpeed: 85 },
        { x: 890, y: 422, minX: 775, maxX: 985, speed: 68, facing: -1, requiredDisguise: 'scientist', visionRange: 185, alertSpeed: 90 },
        { x: 1260, y: 422, minX: 1170, maxX: 1355, speed: 70, facing: -1, requiredDisguise: 'delivery', visionRange: 185, alertSpeed: 90 },
        { x: 1560, y: 422, minX: 1495, maxX: 1650, speed: 68, facing: -1, requiredDisguise: 'guard', visionRange: 175, alertSpeed: 95 }
      ],
      cameras: [],
      doors: [],
      switches: [],
      lasers: [],
      checkpoints: [],
      collectibles: [
        { type: 'coin', x: 248, y: 382 },
        { type: 'coin', x: 278, y: 382 },
        { type: 'coin', x: 445, y: 432 },
        { type: 'coin', x: 650, y: 372 },
        { type: 'coin', x: 740, y: 310 },
        { type: 'coin', x: 785, y: 310 },
        { type: 'coin', x: 830, y: 310 },
        { type: 'intel', x: 1076, y: 262 },
        { type: 'coin', x: 1265, y: 432 },
        { type: 'coin', x: 1437, y: 376 },
        { type: 'coin', x: 1600, y: 432 }
      ]
    },

    // LEVEL 2: SHIFTING CORRIDOR
    {
      id: 2,
      name: 'Shifting Corridor',
      subtitle: 'Moving platforms, changing layouts, and countdown timer.',
      width: 2150,
      height: 540,
      timeLimit: 75,
      parTime: 55,
      theme: {
        bgTop: '#2b1d12',
        bgBottom: '#130e0a',
        gridColor: 'rgba(251, 146, 60, 0.08)',
        wallColor: '#443528',
        wallTop: '#d97706',
        accent: '#fb923c'
      },
      spawn: { x: 60, y: 420, disguise: 'guard' },
      exit: { x: 2065, y: 268, w: 54, h: 72 },
      signs: [
        { x: 165, y: 365, title: 'HURRY!', text: 'Beat the Timer!' },
        { x: 1110, y: 345, title: 'PHASING BRIDGE', text: 'Watch for Blink' }
      ],
      platforms: [
        { x: -20, y: 0, w: 20, h: 540, type: 'solid' },
        { x: 2150, y: 0, w: 20, h: 540, type: 'solid' },
        // Floor A
        { x: 0, y: 470, w: 420, h: 80, type: 'solid' },
        { x: 250, y: 415, w: 60, h: 55, type: 'solid' },
        // Pit 1 moving platform (420..650)
        { x: 430, y: 435, endX: 545, endY: 435, w: 100, h: 18, type: 'moving', speed: 105 },
        // Floor B
        { x: 650, y: 470, w: 430, h: 80, type: 'solid' },
        // Shifting bonus platform above Floor B
        { x: 770, y: 385, w: 135, h: 18, type: 'shifting', onTime: 2.6, offTime: 1.6, phaseOffset: 0.4 },
        // Pit 2 shifting bridges (1080..1460)
        { x: 1105, y: 440, w: 135, h: 18, type: 'shifting', onTime: 2.7, offTime: 1.5, phaseOffset: 0 },
        { x: 1295, y: 405, w: 135, h: 18, type: 'shifting', onTime: 2.7, offTime: 1.5, phaseOffset: 1.2 },
        // Floor C
        { x: 1460, y: 470, w: 690, h: 80, type: 'solid' },
        // Vertical elevator to upper exit wing
        { x: 1795, y: 445, endX: 1795, endY: 345, w: 85, h: 18, type: 'moving', speed: 85 },
        // Upper exit wing
        { x: 1895, y: 340, w: 255, h: 22, type: 'oneway' }
      ],
      guards: [
        { x: 830, y: 422, minX: 695, maxX: 985, speed: 88, facing: -1, requiredDisguise: 'worker', visionRange: 195, alertSpeed: 105 },
        { x: 1580, y: 422, minX: 1485, maxX: 1685, speed: 92, facing: -1, requiredDisguise: 'delivery', visionRange: 195, alertSpeed: 105 },
        { x: 1965, y: 292, minX: 1905, maxX: 2025, speed: 80, facing: -1, requiredDisguise: 'scientist', visionRange: 180, alertSpeed: 110 }
      ],
      cameras: [],
      doors: [],
      switches: [],
      lasers: [
        { id: 'l2_laser1', x: 1735, y: 385, w: 12, h: 85, onTime: 1.4, offTime: 1.7, phaseOffset: 0 }
      ],
      checkpoints: [
        { x: 1475, y: 422 }
      ],
      collectibles: [
        { type: 'coin', x: 265, y: 376 },
        { type: 'coin', x: 295, y: 376 },
        { type: 'coin', x: 495, y: 385 },
        { type: 'coin', x: 545, y: 385 },
        { type: 'coin', x: 805, y: 345 },
        { type: 'intel', x: 845, y: 345 },
        { type: 'coin', x: 1165, y: 398 },
        { type: 'coin', x: 1355, y: 365 },
        { type: 'coin', x: 1580, y: 432 },
        { type: 'coin', x: 1930, y: 432 },
        { type: 'coin', x: 1985, y: 432 },
        { type: 'coin', x: 2040, y: 432 },
        { type: 'coin', x: 1975, y: 302 }
      ]
    },

    // LEVEL 3: GUARD HEADQUARTERS
    {
      id: 3,
      name: 'Guard Headquarters',
      subtitle: 'Multiple guards requiring different disguises.',
      width: 2250,
      height: 640,
      timeLimit: 0,
      parTime: 85,
      theme: {
        bgTop: '#172038',
        bgBottom: '#0b1020',
        gridColor: 'rgba(96, 165, 250, 0.08)',
        wallColor: '#313c59',
        wallTop: '#60a5fa',
        accent: '#60a5fa'
      },
      spawn: { x: 65, y: 515, disguise: 'guard' },
      exit: { x: 2150, y: 498, w: 54, h: 72 },
      signs: [
        { x: 140, y: 465, title: 'GUARD HQ', text: 'Use Cover & Tiers' }
      ],
      platforms: [
        { x: -20, y: 0, w: 20, h: 640, type: 'solid' },
        { x: 2250, y: 0, w: 20, h: 640, type: 'solid' },
        { x: 0, y: 570, w: 2250, h: 80, type: 'solid' },
        // Section 1 crates & mezzanine
        { x: 175, y: 510, w: 58, h: 60, type: 'solid' },
        { x: 270, y: 455, w: 430, h: 18, type: 'oneway' },
        { x: 540, y: 485, w: 38, h: 85, type: 'solid' },
        // Section 2 multi-tier
        { x: 760, y: 485, w: 50, h: 85, type: 'solid' },
        { x: 830, y: 440, w: 340, h: 18, type: 'oneway' },
        { x: 870, y: 350, w: 340, h: 18, type: 'oneway' },
        // Section 3 security hall
        { x: 1450, y: 485, w: 36, h: 85, type: 'solid' },
        { x: 1765, y: 485, w: 36, h: 85, type: 'solid' },
        { x: 1480, y: 395, w: 400, h: 18, type: 'oneway' }
      ],
      guards: [
        { x: 360, y: 522, minX: 245, maxX: 490, speed: 88, facing: -1, requiredDisguise: 'guard', visionRange: 190, alertSpeed: 110 },
        { x: 460, y: 407, minX: 295, maxX: 650, speed: 95, facing: -1, requiredDisguise: 'scientist', visionRange: 195, alertSpeed: 110 },
        { x: 940, y: 522, minX: 830, maxX: 1120, speed: 95, facing: -1, requiredDisguise: 'worker', visionRange: 205, alertSpeed: 115 },
        { x: 1020, y: 302, minX: 890, maxX: 1165, speed: 95, facing: -1, requiredDisguise: 'delivery', visionRange: 200, alertSpeed: 115 },
        { x: 1610, y: 522, minX: 1500, maxX: 1720, speed: 105, facing: -1, requiredDisguise: 'scientist', visionRange: 200, alertSpeed: 120 },
        { x: 1670, y: 347, minX: 1500, maxX: 1835, speed: 108, facing: -1, requiredDisguise: 'worker', visionRange: 200, alertSpeed: 120 },
        { x: 1960, y: 522, minX: 1825, maxX: 2085, speed: 110, facing: -1, requiredDisguise: 'guard', visionRange: 205, alertSpeed: 125 }
      ],
      cameras: [],
      doors: [],
      switches: [],
      lasers: [],
      checkpoints: [
        { x: 1245, y: 522 }
      ],
      collectibles: [
        { type: 'coin', x: 204, y: 472 },
        { type: 'coin', x: 350, y: 416 },
        { type: 'coin', x: 430, y: 416 },
        { type: 'intel', x: 645, y: 416 },
        { type: 'coin', x: 560, y: 446 },
        { type: 'coin', x: 960, y: 400 },
        { type: 'coin', x: 1030, y: 400 },
        { type: 'coin', x: 940, y: 312 },
        { type: 'coin', x: 1100, y: 312 },
        { type: 'coin', x: 1560, y: 530 },
        { type: 'coin', x: 1670, y: 530 },
        { type: 'coin', x: 1580, y: 356 },
        { type: 'intel', x: 1810, y: 356 },
        { type: 'coin', x: 1920, y: 530 },
        { type: 'coin', x: 2030, y: 530 },
        { type: 'coin', x: 2100, y: 530 }
      ]
    },

    // LEVEL 4: SECURITY ZONE
    {
      id: 4,
      name: 'Security Zone',
      subtitle: 'Security cameras, patrol guards, and locked doors.',
      width: 2450,
      height: 600,
      timeLimit: 0,
      parTime: 95,
      theme: {
        bgTop: '#0f292e',
        bgBottom: '#071519',
        gridColor: 'rgba(45, 212, 191, 0.08)',
        wallColor: '#1e3a40',
        wallTop: '#2dd4bf',
        accent: '#2dd4bf'
      },
      spawn: { x: 65, y: 475, disguise: 'guard' },
      exit: { x: 2345, y: 458, w: 54, h: 72 },
      signs: [
        { x: 160, y: 420, title: 'CAMERAS', text: 'Spot ALL Disguises!' },
        { x: 560, y: 420, title: 'KEYCARDS', text: 'Unlock Security Doors' }
      ],
      platforms: [
        { x: -20, y: 0, w: 20, h: 600, type: 'solid' },
        { x: 2450, y: 0, w: 20, h: 600, type: 'solid' },
        // Main floor left
        { x: 0, y: 530, w: 1560, h: 80, type: 'solid' },
        // Pit 1560..1760 moving platform
        { x: 1575, y: 495, endX: 1675, endY: 495, w: 95, h: 18, type: 'moving', speed: 95 },
        // Main floor right
        { x: 1760, y: 530, w: 690, h: 80, type: 'solid' },
        // Cover crates & platforms Section 1
        { x: 240, y: 455, w: 55, h: 75, type: 'solid' },
        { x: 465, y: 455, w: 55, h: 75, type: 'solid' },
        { x: 565, y: 465, w: 50, h: 65, type: 'solid' },
        { x: 645, y: 405, w: 145, h: 18, type: 'oneway' },
        // Bulkhead wall above Gold Door (x=835)
        { x: 835, y: 0, w: 32, h: 410, type: 'solid' },
        // Section 2 platforms
        { x: 965, y: 455, w: 65, h: 18, type: 'oneway' },
        { x: 1045, y: 385, w: 130, h: 18, type: 'oneway' },
        { x: 1315, y: 455, w: 45, h: 75, type: 'solid' },
        // Bulkhead wall above Cyan Door (x=1825)
        { x: 1825, y: 0, w: 32, h: 410, type: 'solid' },
        // Section 3 cover
        { x: 2015, y: 455, w: 55, h: 75, type: 'solid' }
      ],
      guards: [
        { x: 650, y: 482, minX: 625, maxX: 795, speed: 92, facing: -1, requiredDisguise: 'worker', visionRange: 195, alertSpeed: 120 },
        { x: 1160, y: 482, minX: 1000, maxX: 1295, speed: 100, facing: -1, requiredDisguise: 'scientist', visionRange: 205, alertSpeed: 120 },
        { x: 1440, y: 482, minX: 1375, maxX: 1525, speed: 95, facing: -1, requiredDisguise: 'delivery', visionRange: 185, alertSpeed: 125 },
        { x: 2150, y: 482, minX: 2085, maxX: 2295, speed: 112, facing: -1, requiredDisguise: 'guard', visionRange: 205, alertSpeed: 130 }
      ],
      cameras: [
        { id: 'cam4_1', x: 375, y: 195, angleMin: 1.08, angleMax: 2.08, speed: 0.9, range: 355, spread: 0.32, alertSpeed: 155 },
        { id: 'cam4_2', x: 1165, y: 195, angleMin: 1.05, angleMax: 2.12, speed: 0.95, range: 355, spread: 0.34, alertSpeed: 155 },
        { id: 'cam4_3', x: 2025, y: 195, angleMin: 1.12, angleMax: 2.05, speed: 1.05, range: 355, spread: 0.32, alertSpeed: 165 }
      ],
      doors: [
        { id: 'door_gold', x: 835, y: 410, w: 32, h: 120, color: '#facc15', keyId: 'gold' },
        { id: 'door_cyan', x: 1825, y: 410, w: 32, h: 120, color: '#22d3ee', keyId: 'cyan' }
      ],
      switches: [
        { id: 'sw4_1', x: 1105, y: 355, targetCameraIds: ['cam4_2'], targetLaserIds: [] }
      ],
      lasers: [],
      checkpoints: [
        { x: 915, y: 482 }
      ],
      collectibles: [
        { type: 'key', x: 735, y: 368, keyId: 'gold', color: '#facc15' },
        { type: 'key', x: 1505, y: 490, keyId: 'cyan', color: '#22d3ee' },
        { type: 'coin', x: 267, y: 418 },
        { type: 'coin', x: 375, y: 492 },
        { type: 'coin', x: 492, y: 418 },
        { type: 'coin', x: 675, y: 368 },
        { type: 'coin', x: 995, y: 418 },
        { type: 'intel', x: 1065, y: 348 },
        { type: 'coin', x: 1140, y: 492 },
        { type: 'coin', x: 1240, y: 492 },
        { type: 'coin', x: 1337, y: 418 },
        { type: 'coin', x: 1450, y: 492 },
        { type: 'coin', x: 1630, y: 445 },
        { type: 'coin', x: 1675, y: 445 },
        { type: 'coin', x: 2042, y: 418 },
        { type: 'intel', x: 2190, y: 492 },
        { type: 'coin', x: 2260, y: 492 }
      ]
    },

    // LEVEL 5: ULTIMATE CHALLENGE
    {
      id: 5,
      name: 'Ultimate Challenge',
      subtitle: 'Faster guards, complex obstacles, and multiple disguise changes.',
      width: 2720,
      height: 640,
      timeLimit: 105,
      parTime: 85,
      theme: {
        bgTop: '#2c1020',
        bgBottom: '#12070e',
        gridColor: 'rgba(244, 63, 94, 0.09)',
        wallColor: '#431a2c',
        wallTop: '#f43f5e',
        accent: '#f43f5e'
      },
      spawn: { x: 60, y: 515, disguise: 'guard' },
      exit: { x: 2625, y: 498, w: 54, h: 72 },
      signs: [
        { x: 145, y: 465, title: 'FINAL VAULT', text: 'Stay Sharp!' }
      ],
      platforms: [
        { x: -20, y: 0, w: 20, h: 640, type: 'solid' },
        { x: 2720, y: 0, w: 20, h: 640, type: 'solid' },
        // Floor 1 (0..480)
        { x: 0, y: 570, w: 480, h: 80, type: 'solid' },
        // Gap 1 (480..760) moving platform
        { x: 495, y: 535, endX: 650, endY: 535, w: 92, h: 18, type: 'moving', speed: 120 },
        // Floor 2 (760..1720)
        { x: 760, y: 570, w: 960, h: 80, type: 'solid' },
        { x: 850, y: 490, w: 50, h: 18, type: 'oneway' },
        { x: 920, y: 425, w: 280, h: 18, type: 'oneway' },
        // Bulkhead above Vault Door (x=1500)
        { x: 1500, y: 0, w: 32, h: 450, type: 'solid' },
        // Gap 2 (1720..2030) shifting bridges
        { x: 1740, y: 535, w: 120, h: 18, type: 'shifting', onTime: 2.3, offTime: 1.4, phaseOffset: 0 },
        { x: 1900, y: 495, w: 115, h: 18, type: 'shifting', onTime: 2.3, offTime: 1.4, phaseOffset: 1.05 },
        // Floor 3 (2030..2720)
        { x: 2030, y: 570, w: 690, h: 80, type: 'solid' },
        { x: 2150, y: 495, w: 55, h: 75, type: 'solid' },
        { x: 2395, y: 485, w: 36, h: 85, type: 'solid' }
      ],
      guards: [
        { x: 300, y: 522, minX: 190, maxX: 435, speed: 122, facing: -1, requiredDisguise: 'delivery', visionRange: 210, alertSpeed: 135 },
        { x: 910, y: 522, minX: 785, maxX: 1045, speed: 126, facing: -1, requiredDisguise: 'worker', visionRange: 215, alertSpeed: 135 },
        { x: 1220, y: 522, minX: 1090, maxX: 1335, speed: 130, facing: -1, requiredDisguise: 'scientist', visionRange: 210, alertSpeed: 140 },
        { x: 1620, y: 522, minX: 1560, maxX: 1695, speed: 122, facing: -1, requiredDisguise: 'guard', visionRange: 195, alertSpeed: 140 },
        { x: 2300, y: 522, minX: 2225, maxX: 2375, speed: 134, facing: -1, requiredDisguise: 'worker', visionRange: 205, alertSpeed: 145 },
        { x: 2510, y: 522, minX: 2445, maxX: 2585, speed: 136, facing: -1, requiredDisguise: 'scientist', visionRange: 205, alertSpeed: 145 }
      ],
      cameras: [
        { id: 'cam5_1', x: 1055, y: 210, angleMin: 1.05, angleMax: 2.1, speed: 1.05, range: 375, spread: 0.34, alertSpeed: 170 },
        { id: 'cam5_2', x: 2175, y: 225, angleMin: 1.08, angleMax: 2.08, speed: 1.15, range: 365, spread: 0.34, alertSpeed: 175 }
      ],
      doors: [
        { id: 'door_vault', x: 1500, y: 450, w: 32, h: 120, color: '#f43f5e', keyId: 'vault' }
      ],
      switches: [
        { id: 'sw5_1', x: 1155, y: 395, targetCameraIds: ['cam5_1'], targetLaserIds: ['l5_laser2'] }
      ],
      lasers: [
        { id: 'l5_laser1', x: 615, y: 400, w: 12, h: 115, onTime: 1.5, offTime: 1.6, phaseOffset: 0 },
        { id: 'l5_laser2', x: 1445, y: 475, w: 12, h: 95, onTime: 1.8, offTime: 1.2, phaseOffset: 0.6 }
      ],
      checkpoints: [
        { x: 1390, y: 522 }
      ],
      collectibles: [
        { type: 'key', x: 1285, y: 530, keyId: 'vault', color: '#f43f5e' },
        { type: 'coin', x: 230, y: 530 },
        { type: 'coin', x: 350, y: 530 },
        { type: 'coin', x: 560, y: 485 },
        { type: 'coin', x: 670, y: 485 },
        { type: 'coin', x: 875, y: 450 },
        { type: 'coin', x: 965, y: 386 },
        { type: 'intel', x: 1055, y: 386 },
        { type: 'coin', x: 1175, y: 530 },
        { type: 'coin', x: 1620, y: 530 },
        { type: 'coin', x: 1795, y: 495 },
        { type: 'coin', x: 1955, y: 455 },
        { type: 'coin', x: 2178, y: 456 },
        { type: 'intel', x: 2310, y: 530 },
        { type: 'coin', x: 2413, y: 445 },
        { type: 'intel', x: 2515, y: 530 },
        { type: 'coin', x: 2565, y: 530 }
      ]
    }
  ];
}

// ============================================================================
// Geometry & Line-of-Sight Helpers
// ============================================================================
function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function rayAABBIntersect(ox, oy, dx, dy, maxDist, box) {
  let tmin = 0;
  let tmax = maxDist;

  if (Math.abs(dx) < 1e-8) {
    if (ox < box.x || ox > box.x + box.w) return null;
  } else {
    const invD = 1 / dx;
    let t1 = (box.x - ox) * invD;
    let t2 = (box.x + box.w - ox) * invD;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (Math.abs(dy) < 1e-8) {
    if (oy < box.y || oy > box.y + box.h) return null;
  } else {
    const invD = 1 / dy;
    let t1 = (box.y - oy) * invD;
    let t2 = (box.y + box.h - oy) * invD;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  return tmin;
}

function castVisionRay(ox, oy, angle, maxDist, occluders) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let closest = maxDist;

  for (let i = 0; i < occluders.length; i++) {
    const t = rayAABBIntersect(ox, oy, dx, dy, closest, occluders[i]);
    if (t !== null && t < closest) {
      closest = t;
    }
  }
  return {
    dist: closest,
    x: ox + dx * closest,
    y: oy + dy * closest
  };
}

function hasLineOfSight(x1, y1, x2, y2, occluders) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const dist = Math.hypot(vx, vy);
  if (dist < 1) return true;
  const dx = vx / dist;
  const dy = vy / dist;

  for (let i = 0; i < occluders.length; i++) {
    const t = rayAABBIntersect(x1, y1, dx, dy, dist, occluders[i]);
    if (t !== null && t < dist - 2) {
      return false;
    }
  }
  return true;
}

function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// ============================================================================
// Main Game Engine
// ============================================================================
class DisguiseRunGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.audio = new AudioEngine();
    this.save = new SaveManager();
    this.audio.muted = this.save.data.muted;

    this.levelDefs = createLevelDefinitions();
    this.state = 'menu'; // menu | levels | howto | playing | paused | win | gameover
    this.currentLevelIndex = 0;
    this.level = null;

    this.keys = {};
    this.touch = { left: false, right: false, jump: false, down: false };
    this.jumpBufferTimer = 0;
    const isTouchCapable = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    this.touchEnabled = (isTouchCapable && window.innerWidth <= 1024) || window.innerWidth <= 768;
    this.resetArmed = false;

    this.particles = [];
    this.popups = [];
    this.camera = { x: 0, y: 0 };
    this.lastTime = 0;
    this.animTime = 0;
    this.screenShake = 0;
    this.flashTimer = 0;

    this.bindUI();
    this.bindInput();
    this.updateSoundButtons();
    this.updateTouchVisibility();
    this.showScreen('menu');

    requestAnimationFrame((ts) => this.loop(ts));
  }

  // --------------------------------------------------------------------------
  // UI & Input Binding
  // --------------------------------------------------------------------------
  bindUI() {
    this.dom = {
      hud: document.getElementById('hud'),
      hudLevel: document.getElementById('hud-level'),
      hudLives: document.getElementById('hud-lives'),
      hudDisguise: document.getElementById('hud-disguise'),
      hudKeys: document.getElementById('hud-keys'),
      hudTimer: document.getElementById('hud-timer'),
      hudScore: document.getElementById('hud-score'),
      hudCoins: document.getElementById('hud-coins'),
      disguiseBtns: Array.from(document.querySelectorAll('.disguise-btn')),
      touchControls: document.getElementById('touch-controls'),
      screens: {
        menu: document.getElementById('screen-menu'),
        levels: document.getElementById('screen-levels'),
        howto: document.getElementById('screen-howto'),
        pause: document.getElementById('screen-pause'),
        win: document.getElementById('screen-win'),
        gameover: document.getElementById('screen-gameover')
      }
    };

    const onClick = (id, fn) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('click', () => {
          this.audio.playClick();
          fn();
        });
      }
    };

    onClick('btn-play', () => {
      const targetLevel = Math.min(this.save.data.unlockedLevel, this.levelDefs.length);
      this.startLevel(targetLevel - 1);
    });
    onClick('btn-level-select', () => this.openLevelSelect());
    onClick('btn-how-to', () => this.showScreen('howto'));
    onClick('btn-levels-back', () => this.showScreen('menu'));
    onClick('btn-howto-back', () => this.showScreen('menu'));
    onClick('btn-menu-sound', () => this.toggleMute());
    onClick('btn-mute', () => this.toggleMute());
    onClick('btn-touch-toggle', () => {
      this.touchEnabled = !this.touchEnabled;
      this.updateTouchVisibility();
    });
    onClick('btn-reset-save', () => {
      const btn = document.getElementById('btn-reset-save');
      if (!this.resetArmed) {
        this.resetArmed = true;
        btn.textContent = '⚠ Click Again to Reset';
        setTimeout(() => {
          this.resetArmed = false;
          btn.textContent = '🗑 Reset Progress';
        }, 3000);
      } else {
        this.resetArmed = false;
        this.save.reset();
        btn.textContent = '✓ Progress Reset';
        setTimeout(() => {
          btn.textContent = '🗑 Reset Progress';
        }, 1800);
        this.renderLevelSelect();
      }
    });

    onClick('btn-pause', () => this.togglePause());
    onClick('btn-restart-hud', () => this.startLevel(this.currentLevelIndex));
    onClick('btn-resume', () => this.togglePause());
    onClick('btn-pause-restart', () => this.startLevel(this.currentLevelIndex));
    onClick('btn-pause-levels', () => this.openLevelSelect());
    onClick('btn-pause-menu', () => this.showScreen('menu'));

    onClick('btn-next-level', () => {
      if (this.currentLevelIndex < this.levelDefs.length - 1) {
        this.startLevel(this.currentLevelIndex + 1);
      } else {
        this.openLevelSelect();
      }
    });
    onClick('btn-win-replay', () => this.startLevel(this.currentLevelIndex));
    onClick('btn-win-levels', () => this.openLevelSelect());
    onClick('btn-win-menu', () => this.showScreen('menu'));

    onClick('btn-retry', () => this.startLevel(this.currentLevelIndex));
    onClick('btn-gameover-levels', () => this.openLevelSelect());
    onClick('btn-gameover-menu', () => this.showScreen('menu'));

    this.dom.disguiseBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.state === 'playing') {
          this.switchDisguise(btn.dataset.disguise);
        }
      });
    });

    // Touch button handlers
    this.bindTouchBtn('touch-left', 'left');
    this.bindTouchBtn('touch-right', 'right');
    this.bindTouchBtn('touch-down', 'down');
    this.bindTouchBtn('touch-jump', 'jump', () => {
      this.jumpBufferTimer = PHYSICS.jumpBuffer;
    });
  }

  bindTouchBtn(id, prop, onPress = null) {
    const btn = document.getElementById(id);
    if (!btn) return;
    const press = (e) => {
      e.preventDefault();
      this.touch[prop] = true;
      btn.classList.add('pressed');
      if (onPress) onPress();
    };
    const release = (e) => {
      e.preventDefault();
      this.touch[prop] = false;
      btn.classList.remove('pressed');
    };
    btn.addEventListener('pointerdown', press);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('pointerleave', release);
  }

  bindInput() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }

      if (!this.keys[code]) {
        this.keys[code] = true;
        if (this.state === 'playing') {
          if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') {
            this.jumpBufferTimer = PHYSICS.jumpBuffer;
          }
          if (code === 'Digit1' || code === 'Numpad1') this.switchDisguise('guard');
          if (code === 'Digit2' || code === 'Numpad2') this.switchDisguise('worker');
          if (code === 'Digit3' || code === 'Numpad3') this.switchDisguise('scientist');
          if (code === 'Digit4' || code === 'Numpad4') this.switchDisguise('delivery');
          if (code === 'KeyQ') this.cycleDisguise(-1);
          if (code === 'KeyE') this.cycleDisguise(1);
          if (code === 'KeyR') this.startLevel(this.currentLevelIndex);
        }
        if (code === 'KeyP' || code === 'Escape') {
          if (this.state === 'playing' || this.state === 'paused') {
            this.togglePause();
          }
        }
        if (code === 'KeyM') {
          this.toggleMute();
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });

    window.addEventListener('blur', () => {
      this.keys = {};
      this.touch = { left: false, right: false, jump: false, down: false };
    });
  }

  toggleMute() {
    this.audio.muted = !this.audio.muted;
    this.save.data.muted = this.audio.muted;
    this.save.save();
    this.updateSoundButtons();
  }

  updateSoundButtons() {
    const menuBtn = document.getElementById('btn-menu-sound');
    const hudBtn = document.getElementById('btn-mute');
    if (menuBtn) menuBtn.textContent = this.audio.muted ? '🔇 Sound: OFF' : '🔊 Sound: ON';
    if (hudBtn) hudBtn.textContent = this.audio.muted ? '🔇' : '🔊';
  }

  updateTouchVisibility() {
    if (!this.dom.touchControls) return;
    if (this.touchEnabled && this.state === 'playing') {
      this.dom.touchControls.classList.remove('hidden');
    } else {
      this.dom.touchControls.classList.add('hidden');
    }
  }

  showScreen(screenName) {
    Object.entries(this.dom.screens).forEach(([key, el]) => {
      el.classList.toggle('hidden', key !== screenName);
    });
    if (screenName === 'playing') {
      this.dom.hud.classList.remove('hidden');
      this.state = 'playing';
    } else if (screenName === 'paused') {
      this.dom.hud.classList.remove('hidden');
      this.state = 'paused';
    } else {
      this.dom.hud.classList.add('hidden');
      this.state = screenName;
    }
    this.updateTouchVisibility();
  }

  openLevelSelect() {
    this.renderLevelSelect();
    this.showScreen('levels');
  }

  renderLevelSelect() {
    const grid = document.getElementById('levels-grid');
    const totalStarsEl = document.getElementById('total-stars-label');
    if (!grid) return;

    totalStarsEl.textContent = `★ ${this.save.getTotalStars()} / ${this.levelDefs.length * 3}`;
    grid.innerHTML = '';

    this.levelDefs.forEach((lvl, idx) => {
      const unlocked = lvl.id <= this.save.data.unlockedLevel;
      const stats = this.save.data.levels[lvl.id] || { stars: 0, bestScore: 0, bestTime: null };

      const card = document.createElement('button');
      card.className = `level-card ${unlocked ? '' : 'locked'}`;
      card.disabled = !unlocked;

      const starHtml = [1, 2, 3]
        .map((s) => `<span class="${s <= stats.stars ? '' : 'empty'}">★</span>`)
        .join('');

      const bestTimeStr = stats.bestTime !== null ? this.formatTime(stats.bestTime) : '--:--';
      card.innerHTML = `
        <div class="level-card-top">
          <span class="level-num">${unlocked ? `Mission ${lvl.id}` : `🔒 Locked`}</span>
          <span class="level-stars">${starHtml}</span>
        </div>
        <div class="level-name">${lvl.name}</div>
        <div class="level-desc">${lvl.subtitle}</div>
        <div class="level-best">Best: ${stats.bestScore} pts • ${bestTimeStr}</div>
      `;

      if (unlocked) {
        card.addEventListener('click', () => {
          this.audio.playClick();
          this.startLevel(idx);
        });
      }
      grid.appendChild(card);
    });
  }

  togglePause() {
    if (this.state === 'playing') {
      document.getElementById('pause-level-label').textContent =
        `Level ${this.level.id}: ${this.level.name}`;
      this.showScreen('paused');
    } else if (this.state === 'paused') {
      this.showScreen('playing');
    }
  }

  // --------------------------------------------------------------------------
  // Level Initialization & Reset
  // --------------------------------------------------------------------------
  startLevel(index) {
    this.currentLevelIndex = Math.max(0, Math.min(this.levelDefs.length - 1, index));
    const def = this.levelDefs[this.currentLevelIndex];

    this.level = {
      id: def.id,
      name: def.name,
      subtitle: def.subtitle,
      width: def.width,
      height: def.height,
      timeLimit: def.timeLimit,
      parTime: def.parTime,
      theme: def.theme,
      exit: { ...def.exit },
      signs: def.signs.map((s) => ({ ...s })),
      platforms: def.platforms.map((p) => ({
        ...p,
        startX: p.x,
        startY: p.y,
        prevX: p.x,
        prevY: p.y,
        dx: 0,
        dy: 0,
        movePhase: 0,
        active: true,
        warning: false
      })),
      guards: def.guards.map((g) => ({
        ...g,
        w: 34,
        h: 48,
        alert: 0,
        pauseTimer: 0,
        status: 'patrol',
        walkAnim: Math.random() * 10,
        lastBlipAt: 0
      })),
      cameras: def.cameras.map((c) => ({
        ...c,
        angle: (c.angleMin + c.angleMax) * 0.5,
        dir: 1,
        disabled: false,
        alert: 0,
        lastBlipAt: 0
      })),
      doors: def.doors.map((d) => ({
        ...d,
        baseY: d.y,
        opened: false,
        openProgress: 0
      })),
      switches: def.switches.map((s) => ({
        ...s,
        w: 34,
        h: 30,
        activated: false
      })),
      lasers: def.lasers.map((l) => ({
        ...l,
        active: true,
        disabled: false
      })),
      checkpoints: def.checkpoints.map((cp) => ({
        x: cp.x,
        y: cp.y,
        w: 34,
        h: 48,
        activated: false
      })),
      collectibles: def.collectibles.map((c) => ({
        ...c,
        collected: false,
        bobOffset: Math.random() * Math.PI * 2
      }))
    };

    const totalCoins = this.level.collectibles.filter((c) => c.type === 'coin').length;

    this.player = {
      x: def.spawn.x,
      y: def.spawn.y,
      w: 30,
      h: 46,
      vx: 0,
      vy: 0,
      facing: 1,
      disguise: def.spawn.disguise,
      onGround: false,
      coyoteTimer: 0,
      dropThroughTimer: 0,
      standingPlatform: null,
      invulnTimer: 0.6,
      walkAnim: 0,
      spawnX: def.spawn.x,
      spawnY: def.spawn.y,
      lives: 3,
      score: 0,
      coinsCollected: 0,
      totalCoins,
      intelCollected: 0,
      keys: []
    };

    this.elapsedTime = 0;
    this.timeRemaining = def.timeLimit;
    this.particles = [];
    this.popups = [];
    this.screenShake = 0;
    this.flashTimer = 0;
    this.jumpBufferTimer = 0;

    this.updateCamera(1);
    this.updateDisguiseBar();
    this.updateHUD();
    this.showScreen('playing');
  }

  switchDisguise(disguiseId) {
    if (!DISGUISES[disguiseId] || !this.player) return;
    if (this.player.disguise === disguiseId) return;
    this.player.disguise = disguiseId;
    this.audio.playDisguise();
    this.spawnSmokeBurst(
      this.player.x + this.player.w / 2,
      this.player.y + this.player.h / 2,
      DISGUISES[disguiseId].primary
    );
    this.addPopup(
      this.player.x + this.player.w / 2,
      this.player.y - 10,
      DISGUISES[disguiseId].name.toUpperCase(),
      DISGUISES[disguiseId].accent
    );
    this.updateDisguiseBar();
  }

  cycleDisguise(dir) {
    const idx = DISGUISE_ORDER.indexOf(this.player.disguise);
    const next = (idx + dir + DISGUISE_ORDER.length) % DISGUISE_ORDER.length;
    this.switchDisguise(DISGUISE_ORDER[next]);
  }

  updateDisguiseBar() {
    if (!this.player) return;
    this.dom.disguiseBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.disguise === this.player.disguise);
    });
    if (this.dom.hudDisguise) {
      const d = DISGUISES[this.player.disguise];
      this.dom.hudDisguise.textContent = `🎭 ${d.name}`;
      this.dom.hudDisguise.style.borderColor = d.primary;
    }
  }

  // --------------------------------------------------------------------------
  // Main Loop & Update
  // --------------------------------------------------------------------------
  loop(timestamp) {
    if (!this.lastTime) this.lastTime = timestamp;
    const dt = Math.min(0.05, Math.max(0.001, (timestamp - this.lastTime) / 1000));
    this.lastTime = timestamp;
    this.animTime += dt;

    if (this.state === 'playing' && this.level) {
      this.update(dt);
    }

    this.render();
    requestAnimationFrame((ts) => this.loop(ts));
  }

  update(dt) {
    this.elapsedTime += dt;
    if (this.level.timeLimit > 0) {
      this.timeRemaining = Math.max(0, this.level.timeLimit - this.elapsedTime);
      if (this.timeRemaining <= 0) {
        this.triggerGameOver('Time Ran Out!');
        return;
      }
    }

    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 18);
    if (this.flashTimer > 0) this.flashTimer = Math.max(0, this.flashTimer - dt);
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

    this.updatePlatforms(dt);
    this.updateDoors(dt);
    this.updateLasers();
    this.updatePlayer(dt);
    this.updateCollectiblesAndWorld();
    this.updateGuards(dt);
    this.updateCameras(dt);
    this.updateParticlesAndPopups(dt);
    this.updateCamera(dt * 8);
    this.updateHUD();
  }

  updatePlatforms(dt) {
    for (const p of this.level.platforms) {
      p.prevX = p.x;
      p.prevY = p.y;
      p.dx = 0;
      p.dy = 0;

      if (p.type === 'moving') {
        const dist = Math.hypot(p.endX - p.startX, p.endY - p.startY);
        if (dist > 0) {
          p.movePhase += (dt * p.speed) / dist;
          const t = 0.5 - 0.5 * Math.cos(p.movePhase * Math.PI);
          p.x = p.startX + (p.endX - p.startX) * t;
          p.y = p.startY + (p.endY - p.startY) * t;
          p.dx = p.x - p.prevX;
          p.dy = p.y - p.prevY;
        }
      } else if (p.type === 'shifting') {
        const cycle = p.onTime + p.offTime;
        const phase = (this.elapsedTime + (p.phaseOffset || 0)) % cycle;
        p.active = phase < p.onTime;
        p.warning = p.active && phase > p.onTime - 0.75;
      }
    }
  }

  updateDoors(dt) {
    for (const d of this.level.doors) {
      if (d.opened && d.openProgress < 1) {
        d.openProgress = Math.min(1, d.openProgress + dt * 3.2);
        d.y = d.baseY - d.h * d.openProgress;
      }
    }
  }

  updateLasers() {
    for (const l of this.level.lasers) {
      if (l.disabled) {
        l.active = false;
        continue;
      }
      if (!l.offTime) {
        l.active = true;
      } else {
        const cycle = l.onTime + l.offTime;
        const phase = (this.elapsedTime + (l.phaseOffset || 0)) % cycle;
        l.active = phase < l.onTime;
      }
    }
  }

  getSolidColliders() {
    const solids = [];
    for (const p of this.level.platforms) {
      if (p.type === 'solid' || (p.type === 'shifting' && p.active)) {
        solids.push(p);
      }
    }
    for (const d of this.level.doors) {
      if (!d.opened) {
        solids.push(d);
      }
    }
    return solids;
  }

  getVisionOccluders() {
    const occ = [];
    for (const p of this.level.platforms) {
      if (p.type === 'solid') {
        occ.push(p);
      }
    }
    for (const d of this.level.doors) {
      if (!d.opened) {
        occ.push(d);
      }
    }
    return occ;
  }

  updatePlayer(dt) {
    const pl = this.player;
    if (pl.invulnTimer > 0) pl.invulnTimer = Math.max(0, pl.invulnTimer - dt);
    if (pl.dropThroughTimer > 0) pl.dropThroughTimer = Math.max(0, pl.dropThroughTimer - dt);

    // Carry player on moving platform
    if (pl.onGround && pl.standingPlatform && pl.standingPlatform.type === 'moving') {
      pl.x += pl.standingPlatform.dx;
      pl.y += pl.standingPlatform.dy;
    }

    const moveLeft = this.keys.ArrowLeft || this.keys.KeyA || this.touch.left;
    const moveRight = this.keys.ArrowRight || this.keys.KeyD || this.touch.right;
    const pressDown = this.keys.ArrowDown || this.keys.KeyS || this.touch.down;

    if (pressDown && pl.onGround && pl.standingPlatform && pl.standingPlatform.type === 'oneway') {
      pl.dropThroughTimer = 0.22;
      pl.onGround = false;
      pl.standingPlatform = null;
      pl.y += 4;
    }

    const inputDir = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);
    if (inputDir !== 0) {
      pl.facing = inputDir;
      const accel = pl.onGround ? PHYSICS.groundAccel : PHYSICS.airAccel;
      pl.vx += inputDir * accel * dt;
      if (Math.abs(pl.vx) > PHYSICS.moveSpeed) {
        pl.vx = inputDir * PHYSICS.moveSpeed;
      }
      if (pl.onGround) {
        pl.walkAnim += dt * 12;
      }
    } else {
      const decel = pl.onGround ? PHYSICS.groundFriction : PHYSICS.airAccel * 0.55;
      if (Math.abs(pl.vx) <= decel * dt) {
        pl.vx = 0;
      } else {
        pl.vx -= Math.sign(pl.vx) * decel * dt;
      }
    }

    if (pl.onGround) {
      pl.coyoteTimer = PHYSICS.coyoteTime;
    } else {
      pl.coyoteTimer = Math.max(0, pl.coyoteTimer - dt);
    }

    if (this.jumpBufferTimer > 0 && pl.coyoteTimer > 0) {
      pl.vy = PHYSICS.jumpVelocity;
      pl.onGround = false;
      pl.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      pl.standingPlatform = null;
      this.audio.playJump();
      this.spawnDust(pl.x + pl.w / 2, pl.y + pl.h);
    }

    pl.vy = Math.min(PHYSICS.maxFallSpeed, pl.vy + PHYSICS.gravity * dt);

    const solids = this.getSolidColliders();

    // Horizontal movement & collision
    pl.x += pl.vx * dt;
    for (const s of solids) {
      if (rectsOverlap(pl, s)) {
        if (pl.vx > 0) {
          pl.x = s.x - pl.w;
          pl.vx = 0;
        } else if (pl.vx < 0) {
          pl.x = s.x + s.w;
          pl.vx = 0;
        }
      }
    }

    // Unlock locked doors on contact if holding keycard
    for (const d of this.level.doors) {
      if (!d.opened && pl.keys.includes(d.keyId)) {
        const expanded = { x: d.x - 14, y: d.y - 6, w: d.w + 28, h: d.h + 12 };
        if (rectsOverlap(pl, expanded)) {
          d.opened = true;
          this.audio.playUnlock();
          this.addPopup(d.x + d.w / 2, d.y + 20, 'DOOR UNLOCKED!', d.color);
          this.spawnSmokeBurst(d.x + d.w / 2, d.y + d.h / 2, d.color);
        }
      }
    }

    // Vertical movement & collision
    const prevBottom = pl.y + pl.h;
    pl.y += pl.vy * dt;
    pl.onGround = false;
    pl.standingPlatform = null;

    for (const s of solids) {
      if (rectsOverlap(pl, s)) {
        if (pl.vy > 0) {
          pl.y = s.y - pl.h;
          pl.vy = 0;
          pl.onGround = true;
          pl.standingPlatform = s;
        } else if (pl.vy < 0) {
          pl.y = s.y + s.h;
          pl.vy = 0;
        }
      }
    }

    // One-way and moving platforms landing check
    if (pl.vy >= 0) {
      for (const p of this.level.platforms) {
        if (p.type !== 'oneway' && p.type !== 'moving') continue;
        if (p.type === 'oneway' && pl.dropThroughTimer > 0) continue;

        const horizOverlap = pl.x + pl.w > p.x + 2 && pl.x < p.x + p.w - 2;
        const nextBottom = pl.y + pl.h;
        if (horizOverlap && prevBottom <= p.prevY + 10 && nextBottom >= p.y) {
          pl.y = p.y - pl.h;
          pl.vy = 0;
          pl.onGround = true;
          pl.standingPlatform = p;
        }
      }
    }

    // Laser hazard check
    if (pl.invulnTimer <= 0) {
      for (const l of this.level.lasers) {
        if (l.active && rectsOverlap(pl, l)) {
          this.handlePlayerCaught('Zapped by Security Laser!');
          return;
        }
      }
    }

    // Pit fall check
    if (pl.y > this.level.height + 30) {
      this.handlePlayerCaught('Fell into Hazard Pit!');
    }
  }

  updateCollectiblesAndWorld() {
    const pl = this.player;

    // Collectibles
    for (const c of this.level.collectibles) {
      if (c.collected) continue;
      const box = { x: c.x - 14, y: c.y - 14, w: 28, h: 28 };
      if (rectsOverlap(pl, box)) {
        c.collected = true;
        if (c.type === 'coin') {
          pl.coinsCollected += 1;
          pl.score += 100;
          this.audio.playCoin();
          this.addPopup(c.x, c.y - 10, '+100', '#facc15');
          this.spawnSmokeBurst(c.x, c.y, '#facc15', 7);
        } else if (c.type === 'intel') {
          pl.intelCollected += 1;
          pl.score += 350;
          this.audio.playIntel();
          this.addPopup(c.x, c.y - 12, 'SECRET INTEL +350', '#38bdf8');
          this.spawnSmokeBurst(c.x, c.y, '#38bdf8', 12);
        } else if (c.type === 'key') {
          if (!pl.keys.includes(c.keyId)) pl.keys.push(c.keyId);
          pl.score += 200;
          this.audio.playKey();
          this.addPopup(c.x, c.y - 12, 'KEYCARD!', c.color);
          this.spawnSmokeBurst(c.x, c.y, c.color, 12);
        }
      }
    }

    // Terminal switches
    for (const sw of this.level.switches) {
      if (sw.activated) continue;
      if (rectsOverlap(pl, sw)) {
        sw.activated = true;
        pl.score += 150;
        this.audio.playSwitch();
        for (const camId of sw.targetCameraIds || []) {
          const cam = this.level.cameras.find((c) => c.id === camId);
          if (cam) cam.disabled = true;
        }
        for (const lasId of sw.targetLaserIds || []) {
          const las = this.level.lasers.find((l) => l.id === lasId);
          if (las) las.disabled = true;
        }
        this.addPopup(sw.x + 16, sw.y - 14, 'SYSTEM DISABLED!', '#4ade80');
        this.spawnSmokeBurst(sw.x + 16, sw.y + 12, '#4ade80', 12);
      }
    }

    // Checkpoints
    for (const cp of this.level.checkpoints) {
      if (!cp.activated && rectsOverlap(pl, cp)) {
        cp.activated = true;
        pl.spawnX = cp.x;
        pl.spawnY = cp.y - 6;
        this.audio.playSwitch();
        this.addPopup(cp.x + 16, cp.y - 14, 'CHECKPOINT!', '#4ade80');
      }
    }

    // Exit check
    if (rectsOverlap(pl, this.level.exit)) {
      this.triggerWin();
    }
  }

  updateGuards(dt) {
    const pl = this.player;
    const px = pl.x + pl.w / 2;
    const py = pl.y + pl.h / 2;
    const occluders = this.getVisionOccluders();

    for (const g of this.level.guards) {
      const gx = g.x + g.w / 2;
      const gy = g.y + 15;
      const dx = px - gx;
      const dy = py - gy;
      const dist = Math.hypot(dx, dy);

      let seesPlayer = false;
      if (pl.invulnTimer <= 0 && dist <= g.visionRange) {
        const angleToPlayer = Math.atan2(dy, dx);
        const lookAngle = g.facing === 1 ? 0 : Math.PI;
        const diff = Math.abs(normalizeAngle(angleToPlayer - lookAngle));
        if (diff <= 0.34 && hasLineOfSight(gx, gy, px, py, occluders)) {
          seesPlayer = true;
        }
      }

      // Close bump detection if wearing wrong disguise
      const touchingWrong =
        pl.invulnTimer <= 0 &&
        rectsOverlap(pl, g) &&
        pl.disguise !== g.requiredDisguise;

      if (touchingWrong) {
        g.facing = px >= gx ? 1 : -1;
        g.status = 'suspicious';
        g.alert = Math.min(100, g.alert + g.alertSpeed * 2.4 * dt);
      } else if (seesPlayer) {
        if (pl.disguise === g.requiredDisguise) {
          g.status = 'ok';
          g.alert = Math.max(0, g.alert - 140 * dt);
        } else {
          g.status = 'suspicious';
          const proxBoost = 1 + Math.max(0, 1 - dist / g.visionRange) * 0.45;
          g.alert = Math.min(100, g.alert + g.alertSpeed * proxBoost * dt);
          if (this.elapsedTime - g.lastBlipAt > 0.26) {
            g.lastBlipAt = this.elapsedTime;
            this.audio.playAlertBlip();
          }
        }
      } else {
        g.status = 'patrol';
        g.alert = Math.max(0, g.alert - 70 * dt);
      }

      if (g.alert >= 100) {
        const reqName = DISGUISES[g.requiredDisguise].name;
        this.handlePlayerCaught(`Caught! Guard required ${reqName} disguise.`);
        return;
      }

      // Patrol movement when not actively suspicious
      if (g.status !== 'suspicious') {
        if (g.pauseTimer > 0) {
          g.pauseTimer -= dt;
        } else if (g.maxX > g.minX) {
          g.x += g.facing * g.speed * dt;
          g.walkAnim += dt * (g.speed / 12);
          if (g.x >= g.maxX) {
            g.x = g.maxX;
            g.facing = -1;
            g.pauseTimer = 0.55;
          } else if (g.x <= g.minX) {
            g.x = g.minX;
            g.facing = 1;
            g.pauseTimer = 0.55;
          }
        }
      }
    }
  }

  updateCameras(dt) {
    const pl = this.player;
    const px = pl.x + pl.w / 2;
    const py = pl.y + pl.h / 2;
    const occluders = this.getVisionOccluders();

    for (const c of this.level.cameras) {
      if (c.disabled) {
        c.alert = 0;
        continue;
      }

      c.angle += c.dir * c.speed * dt;
      if (c.angle >= c.angleMax) {
        c.angle = c.angleMax;
        c.dir = -1;
      } else if (c.angle <= c.angleMin) {
        c.angle = c.angleMin;
        c.dir = 1;
      }

      const dx = px - c.x;
      const dy = py - c.y;
      const dist = Math.hypot(dx, dy);
      let seesPlayer = false;

      if (pl.invulnTimer <= 0 && dist <= c.range) {
        const ang = Math.atan2(dy, dx);
        if (Math.abs(normalizeAngle(ang - c.angle)) <= c.spread * 0.5) {
          if (hasLineOfSight(c.x, c.y, px, py, occluders)) {
            seesPlayer = true;
          }
        }
      }

      if (seesPlayer) {
        c.alert = Math.min(100, c.alert + c.alertSpeed * dt);
        if (this.elapsedTime - c.lastBlipAt > 0.22) {
          c.lastBlipAt = this.elapsedTime;
          this.audio.playAlertBlip();
        }
      } else {
        c.alert = Math.max(0, c.alert - 90 * dt);
      }

      if (c.alert >= 100) {
        this.handlePlayerCaught('Spotted by Security Camera!');
        return;
      }
    }
  }

  handlePlayerCaught(reason) {
    this.audio.playCaught();
    this.screenShake = 9;
    this.flashTimer = 0.25;
    this.player.lives -= 1;

    if (this.player.lives <= 0) {
      this.triggerGameOver(reason);
      return;
    }

    // Respawn at spawn/checkpoint
    this.player.x = this.player.spawnX;
    this.player.y = this.player.spawnY;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.invulnTimer = 1.4;
    this.player.standingPlatform = null;

    for (const g of this.level.guards) g.alert = 0;
    for (const c of this.level.cameras) c.alert = 0;

    this.addPopup(
      this.player.x + this.player.w / 2,
      this.player.y - 16,
      `LIFE LOST! (${this.player.lives} LEFT)`,
      '#ef4444'
    );
  }

  triggerWin() {
    this.audio.playWin();
    const pl = this.player;
    const coinRatio = pl.totalCoins > 0 ? pl.coinsCollected / pl.totalCoins : 1;

    // 3-star rating calculation
    let stars = 1;
    if (coinRatio >= 0.6 && pl.lives >= 2) stars = 2;
    if (coinRatio >= 0.85 && pl.lives === 3) stars = 3;

    const livesBonus = pl.lives * 250;
    const timeBonus =
      this.level.timeLimit > 0
        ? Math.round(this.timeRemaining * 12)
        : Math.max(0, Math.round((this.level.parTime - this.elapsedTime) * 10));
    const finalScore = pl.score + livesBonus + timeBonus;

    this.save.recordLevelWin(this.level.id, stars, finalScore, this.elapsedTime);

    // Populate Win Screen
    const banner = document.getElementById('win-banner');
    banner.textContent =
      this.level.id === this.levelDefs.length ? 'ALL MISSIONS COMPLETE!' : 'MISSION COMPLETE!';
    document.getElementById('win-level-title').textContent =
      `Level ${this.level.id}: ${this.level.name}`;

    const starEls = document.querySelectorAll('#win-stars .star');
    starEls.forEach((el, idx) => {
      el.classList.toggle('earned', idx < stars);
    });

    document.getElementById('win-stats').innerHTML = `
      <div class="stat-row"><span>Coins Collected</span><strong>${pl.coinsCollected} / ${pl.totalCoins}</strong></div>
      <div class="stat-row"><span>Lives Remaining</span><strong>${pl.lives} / 3 (+${livesBonus})</strong></div>
      <div class="stat-row"><span>Time Bonus</span><strong>+${timeBonus} (${this.formatTime(this.elapsedTime)})</strong></div>
      <div class="stat-row"><span>Total Score</span><strong>${finalScore}</strong></div>
    `;

    const hintEl = document.getElementById('win-star-hint');
    if (stars === 3) {
      hintEl.textContent = 'Perfect Stealth! All 3 stars earned!';
    } else if (stars === 2) {
      hintEl.textContent = 'Tip: Collect 85%+ coins with all 3 lives for 3 stars!';
    } else {
      hintEl.textContent = 'Tip: Collect 60%+ coins and lose at most 1 life for 2+ stars.';
    }

    const nextBtn = document.getElementById('btn-next-level');
    nextBtn.textContent =
      this.currentLevelIndex < this.levelDefs.length - 1 ? 'NEXT LEVEL ▶' : 'VIEW ALL MISSIONS';

    this.showScreen('win');
  }

  triggerGameOver(reason) {
    this.audio.playFail();
    document.getElementById('gameover-reason').textContent = reason;
    document.getElementById('gameover-stats').textContent =
      `Level ${this.level.id}: ${this.level.name} • Score: ${this.player.score}`;
    this.showScreen('gameover');
  }

  // --------------------------------------------------------------------------
  // Particles, Popups & Camera
  // --------------------------------------------------------------------------
  spawnSmokeBurst(x, y, color = '#ffffff', count = 14) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 45 + Math.random() * 110;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: 4 + Math.random() * 5,
        color,
        life: 0.42 + Math.random() * 0.2,
        maxLife: 0.62
      });
    }
  }

  spawnDust(x, y) {
    for (let i = 0; i < 6; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 18,
        y: y - 2,
        vx: (Math.random() - 0.5) * 80,
        vy: -20 - Math.random() * 45,
        r: 3 + Math.random() * 3,
        color: '#cbd5e1',
        life: 0.28,
        maxLife: 0.28
      });
    }
  }

  addPopup(x, y, text, color = '#ffffff') {
    this.popups.push({ x, y, text, color, life: 1.15, maxLife: 1.15 });
  }

  updateParticlesAndPopups(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.y -= 32 * dt;
      pop.life -= dt;
      if (pop.life <= 0) this.popups.splice(i, 1);
    }
  }

  updateCamera(lerp) {
    const targetX = this.player.x + this.player.w / 2 - LOGICAL_WIDTH / 2;
    const targetY = this.player.y + this.player.h / 2 - LOGICAL_HEIGHT * 0.55;
    const maxCamX = Math.max(0, this.level.width - LOGICAL_WIDTH);
    const maxCamY = Math.max(0, this.level.height - LOGICAL_HEIGHT);
    const clampedX = Math.max(0, Math.min(maxCamX, targetX));
    const clampedY = Math.max(0, Math.min(maxCamY, targetY));

    const factor = Math.min(1, lerp);
    this.camera.x += (clampedX - this.camera.x) * factor;
    this.camera.y += (clampedY - this.camera.y) * factor;
  }

  // --------------------------------------------------------------------------
  // HUD Updates
  // --------------------------------------------------------------------------
  formatTime(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  updateHUD() {
    if (!this.level || !this.player) return;
    const pl = this.player;

    this.dom.hudLevel.textContent = `L${this.level.id}: ${this.level.name}`;
    this.dom.hudScore.textContent = `SCORE ${pl.score}`;
    this.dom.hudCoins.textContent = `🪙 ${pl.coinsCollected}/${pl.totalCoins}`;

    const hearts = this.dom.hudLives.querySelectorAll('.heart');
    hearts.forEach((h, idx) => h.classList.toggle('lost', idx >= pl.lives));

    if (this.level.timeLimit > 0) {
      this.dom.hudTimer.textContent = `⏳ ${this.formatTime(this.timeRemaining)}`;
      this.dom.hudTimer.classList.toggle('urgent', this.timeRemaining <= 15);
    } else {
      this.dom.hudTimer.textContent = `⏱ ${this.formatTime(this.elapsedTime)}`;
      this.dom.hudTimer.classList.remove('urgent');
    }

    if (pl.keys.length > 0) {
      this.dom.hudKeys.classList.remove('hidden');
      this.dom.hudKeys.innerHTML = pl.keys
        .map((k) => {
          const col = k === 'gold' ? '#facc15' : k === 'cyan' ? '#22d3ee' : '#f43f5e';
          return `<span class="key-chip" style="background:${col}" title="${k} keycard"></span>`;
        })
        .join('');
    } else {
      this.dom.hudKeys.classList.add('hidden');
    }
  }

  // --------------------------------------------------------------------------
  // Cartoon Canvas Rendering
  // --------------------------------------------------------------------------
  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    if (!this.level) {
      this.renderMenuBackdrop(ctx);
      return;
    }

    const theme = this.level.theme;

    // Sky / Facility Gradient Background
    const grad = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    grad.addColorStop(0, theme.bgTop);
    grad.addColorStop(1, theme.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Subtle Parallax Grid & Wall Panels
    this.renderParallaxBackground(ctx, theme);

    ctx.save();
    const shakeX = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake : 0;
    const shakeY = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake : 0;
    ctx.translate(-Math.round(this.camera.x) + shakeX, -Math.round(this.camera.y) + shakeY);

    const occluders = this.getVisionOccluders();

    this.renderSigns(ctx);
    this.renderExit(ctx);
    this.renderCheckpoints(ctx);
    this.renderSwitches(ctx);
    this.renderPlatforms(ctx, theme);
    this.renderDoors(ctx);
    this.renderLasers(ctx);
    this.renderCollectibles(ctx);

    // Vision cones behind characters for crisp readability
    for (const g of this.level.guards) {
      this.renderGuardCone(ctx, g, occluders);
    }
    for (const c of this.level.cameras) {
      this.renderCameraCone(ctx, c, occluders);
    }

    // Characters & Devices
    for (const g of this.level.guards) {
      this.renderGuard(ctx, g);
    }
    for (const c of this.level.cameras) {
      this.renderCameraUnit(ctx, c);
    }
    this.renderPlayer(ctx);
    this.renderParticlesAndPopups(ctx);

    ctx.restore();

    if (this.flashTimer > 0) {
      ctx.fillStyle = `rgba(239, 68, 68, ${this.flashTimer * 1.3})`;
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    }
  }

  renderMenuBackdrop(ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    grad.addColorStop(0, '#172554');
    grad.addColorStop(1, '#090d16');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    const offset = (this.animTime * 24) % 48;
    for (let x = -offset; x < LOGICAL_WIDTH; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, LOGICAL_HEIGHT);
      ctx.stroke();
    }
    for (let y = 0; y < LOGICAL_HEIGHT; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(LOGICAL_WIDTH, y);
      ctx.stroke();
    }
  }

  renderParallaxBackground(ctx, theme) {
    const px = -(this.camera.x * 0.35) % 96;
    ctx.strokeStyle = theme.gridColor;
    ctx.lineWidth = 2;
    for (let x = px; x < LOGICAL_WIDTH; x += 96) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, LOGICAL_HEIGHT);
      ctx.stroke();
    }
    for (let y = 60; y < LOGICAL_HEIGHT; y += 96) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(LOGICAL_WIDTH, y);
      ctx.stroke();
    }

    // Decorative background windows
    const winStart = -(this.camera.x * 0.5) % 280;
    for (let x = winStart; x < LOGICAL_WIDTH + 280; x += 280) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.beginPath();
      ctx.roundRect(x + 40, 75, 130, 80, 10);
      ctx.fill();
      ctx.stroke();
    }
  }

  renderSigns(ctx) {
    for (const s of this.level.signs) {
      ctx.save();
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(s.x - 75, s.y, 150, 48, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 12px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(s.title, s.x, s.y + 19);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 11px Segoe UI, sans-serif';
      ctx.fillText(s.text, s.x, s.y + 37);
      ctx.restore();
    }
  }

  renderExit(ctx) {
    const ex = this.level.exit;
    ctx.save();
    // Door frame
    ctx.fillStyle = '#064e3b';
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(ex.x, ex.y, ex.w, ex.h, 8);
    ctx.fill();
    ctx.stroke();

    // Inner glow
    const pulse = 0.55 + 0.35 * Math.sin(this.animTime * 4);
    ctx.fillStyle = `rgba(52, 211, 153, ${pulse * 0.45})`;
    ctx.fillRect(ex.x + 6, ex.y + 8, ex.w - 12, ex.h - 12);

    // EXIT plaque
    ctx.fillStyle = '#22c55e';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(ex.x + 4, ex.y - 22, ex.w - 8, 18, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#052e16';
    ctx.font = '900 11px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('EXIT', ex.x + ex.w / 2, ex.y - 9);
    ctx.restore();
  }

  renderCheckpoints(ctx) {
    for (const cp of this.level.checkpoints) {
      ctx.save();
      ctx.fillStyle = '#334155';
      ctx.fillRect(cp.x + 6, cp.y, 5, cp.h);
      ctx.fillStyle = cp.activated ? '#22c55e' : '#94a3b8';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cp.x + 11, cp.y + 2);
      ctx.lineTo(cp.x + 34, cp.y + 11);
      ctx.lineTo(cp.x + 11, cp.y + 20);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  renderSwitches(ctx) {
    for (const sw of this.level.switches) {
      ctx.save();
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(sw.x, sw.y, sw.w, sw.h, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = sw.activated ? '#22c55e' : '#ef4444';
      ctx.fillRect(sw.x + 6, sw.y + 6, sw.w - 12, 12);

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 9px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(sw.activated ? 'OFF' : 'CAM', sw.x + sw.w / 2, sw.y - 5);
      ctx.restore();
    }
  }

  renderPlatforms(ctx, theme) {
    for (const p of this.level.platforms) {
      if (p.x + p.w < -40 || p.x > this.level.width + 40) continue;
      ctx.save();
      if (p.type === 'solid') {
        ctx.fillStyle = theme.wallColor;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.strokeRect(p.x, p.y, p.w, p.h);

        ctx.fillStyle = theme.wallTop;
        ctx.fillRect(p.x + 2, p.y + 2, Math.max(0, p.w - 4), 7);
      } else if (p.type === 'oneway') {
        ctx.fillStyle = '#475569';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(p.x, p.y, p.w, p.h, 5);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = theme.accent;
        ctx.fillRect(p.x + 4, p.y + 3, p.w - 8, 4);
      } else if (p.type === 'moving') {
        ctx.fillStyle = '#0284c7';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(p.x, p.y, p.w, p.h, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#bae6fd';
        ctx.fillRect(p.x + 8, p.y + 4, p.w - 16, 4);
      } else if (p.type === 'shifting') {
        if (p.active) {
          const blink = p.warning && Math.floor(this.animTime * 14) % 2 === 0;
          ctx.fillStyle = blink ? '#ef4444' : '#f59e0b';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.roundRect(p.x, p.y, p.w, p.h, 6);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.setLineDash([6, 5]);
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
          ctx.lineWidth = 2;
          ctx.strokeRect(p.x, p.y, p.w, p.h);
        }
      }
      ctx.restore();
    }
  }

  renderDoors(ctx) {
    for (const d of this.level.doors) {
      if (d.openProgress >= 1) continue;
      ctx.save();
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.fillRect(d.x, d.y, d.w, d.h * (1 - d.openProgress));
      ctx.strokeRect(d.x, d.y, d.w, d.h * (1 - d.openProgress));

      ctx.fillStyle = d.color;
      ctx.fillRect(d.x + 8, d.y + 10, d.w - 16, Math.max(4, d.h * (1 - d.openProgress) - 20));
      ctx.restore();
    }
  }

  renderLasers(ctx) {
    for (const l of this.level.lasers) {
      ctx.save();
      ctx.fillStyle = '#475569';
      ctx.fillRect(l.x - 4, l.y - 6, l.w + 8, 8);
      ctx.fillRect(l.x - 4, l.y + l.h - 2, l.w + 8, 8);
      if (l.active) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
        ctx.fillRect(l.x - 4, l.y, l.w + 8, l.h);
        ctx.fillStyle = '#f87171';
        ctx.fillRect(l.x + 2, l.y, l.w - 4, l.h);
      }
      ctx.restore();
    }
  }

  renderCollectibles(ctx) {
    for (const c of this.level.collectibles) {
      if (c.collected) continue;
      const bob = Math.sin(this.animTime * 4 + c.bobOffset) * 4;
      const y = c.y + bob;
      ctx.save();
      if (c.type === 'coin') {
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#713f12';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(c.x, y, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#fef08a';
        ctx.fillRect(c.x - 2, y - 5, 4, 10);
      } else if (c.type === 'intel') {
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(c.x - 11, y - 9, 22, 18, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#facc15';
        ctx.fillRect(c.x - 4, y - 13, 8, 4);
      } else if (c.type === 'key') {
        ctx.fillStyle = c.color;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(c.x - 12, y - 8, 24, 16, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(c.x - 7, y - 2, 14, 4);
      }
      ctx.restore();
    }
  }

  renderVisionPolygon(ctx, ox, oy, startAngle, endAngle, range, occluders, fillStyle, strokeStyle) {
    const steps = 18;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    for (let i = 0; i <= steps; i++) {
      const ang = startAngle + ((endAngle - startAngle) * i) / steps;
      const hit = castVisionRay(ox, oy, ang, range, occluders);
      ctx.lineTo(hit.x, hit.y);
    }
    ctx.closePath();
    ctx.fillStyle = fillStyle;
    ctx.fill();
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  renderGuardCone(ctx, g, occluders) {
    const gx = g.x + g.w / 2;
    const gy = g.y + 15;
    const baseAngle = g.facing === 1 ? 0 : Math.PI;
    const halfSpread = 0.34;

    let fill = 'rgba(250, 204, 21, 0.16)';
    let stroke = 'rgba(250, 204, 21, 0.35)';
    if (g.status === 'ok') {
      fill = 'rgba(34, 197, 94, 0.18)';
      stroke = 'rgba(34, 197, 94, 0.45)';
    } else if (g.alert > 0) {
      const ratio = g.alert / 100;
      fill = `rgba(239, 68, 68, ${0.18 + ratio * 0.28})`;
      stroke = 'rgba(239, 68, 68, 0.7)';
    }

    this.renderVisionPolygon(
      ctx,
      gx,
      gy,
      baseAngle - halfSpread,
      baseAngle + halfSpread,
      g.visionRange,
      occluders,
      fill,
      stroke
    );
  }

  renderCameraCone(ctx, c, occluders) {
    if (c.disabled) return;
    const ratio = c.alert / 100;
    const fill = `rgba(244, 63, 94, ${0.18 + ratio * 0.3})`;
    const stroke = 'rgba(244, 63, 94, 0.65)';
    this.renderVisionPolygon(
      ctx,
      c.x,
      c.y,
      c.angle - c.spread * 0.5,
      c.angle + c.spread * 0.5,
      c.range,
      occluders,
      fill,
      stroke
    );
  }

  renderCameraUnit(ctx, c) {
    ctx.save();
    ctx.translate(c.x, c.y);

    // Ceiling mount
    ctx.fillStyle = '#334155';
    ctx.fillRect(-6, -18, 12, 18);

    ctx.rotate(c.angle);
    ctx.fillStyle = c.disabled ? '#475569' : '#e2e8f0';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-10, -8, 24, 16, 4);
    ctx.fill();
    ctx.stroke();

    // Lens + status LED
    ctx.fillStyle = c.disabled ? '#64748b' : '#ef4444';
    ctx.beginPath();
    ctx.arc(13, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (c.alert > 0) {
      this.renderAlertMeter(ctx, c.x, c.y - 26, c.alert);
    }
  }

  renderCartoonCharacter(ctx, x, y, w, h, facing, disguiseId, walkAnim, isGuard = false) {
    const d = DISGUISES[disguiseId];
    const cx = x + w / 2;
    const step = Math.sin(walkAnim) * 4;

    ctx.save();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#0f172a';

    // Legs
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(cx - 9 + step * 0.5, y + h - 14, 7, 14, 3);
    ctx.roundRect(cx + 2 - step * 0.5, y + h - 14, 7, 14, 3);
    ctx.fill();
    ctx.stroke();

    // Torso
    ctx.fillStyle = d.primary;
    ctx.beginPath();
    ctx.roundRect(x + 3, y + 16, w - 6, h - 26, 7);
    ctx.fill();
    ctx.stroke();

    // Outfit details
    if (disguiseId === 'worker') {
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(x + 5, y + 25, w - 10, 4);
    } else if (disguiseId === 'scientist') {
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(cx - 2, y + 18, 4, 14);
    } else if (disguiseId === 'delivery') {
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(facing === 1 ? x + w - 8 : x - 3, y + 22, 11, 10);
      ctx.strokeRect(facing === 1 ? x + w - 8 : x - 3, y + 22, 11, 10);
    } else if (disguiseId === 'guard') {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(cx + facing * 4, y + 23, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Head
    ctx.fillStyle = isGuard ? '#eab308' : '#fed7aa';
    ctx.beginPath();
    ctx.arc(cx, y + 11, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Eyes
    ctx.fillStyle = '#0f172a';
    const eyeX = cx + facing * 4;
    ctx.beginPath();
    ctx.arc(eyeX - 2, y + 11, 1.8, 0, Math.PI * 2);
    ctx.arc(eyeX + 2.5, y + 11, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Hat / Glasses per disguise
    ctx.fillStyle = d.hat;
    if (disguiseId === 'guard') {
      ctx.beginPath();
      ctx.roundRect(cx - 10, y - 1, 20, 6, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(cx + (facing === 1 ? 2 : -12), y + 3, 10, 3);
    } else if (disguiseId === 'worker') {
      ctx.beginPath();
      ctx.arc(cx, y + 4, 10, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (disguiseId === 'scientist') {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(cx + facing * 2 - 5, y + 8, 10, 5);
      ctx.strokeRect(cx + facing * 2 - 5, y + 8, 10, 5);
    } else if (disguiseId === 'delivery') {
      ctx.beginPath();
      ctx.roundRect(cx - 9, y, 18, 6, 3);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  renderGuard(ctx, g) {
    // Draw guard sprite (always wears guard uniform, with badge showing required disguise)
    this.renderCartoonCharacter(ctx, g.x, g.y, g.w, g.h, g.facing, 'guard', g.walkAnim, true);

    // Floating Requirement Badge above guard
    const req = DISGUISES[g.requiredDisguise];
    const bx = g.x + g.w / 2;
    const by = g.y - 22;

    ctx.save();
    ctx.fillStyle = g.status === 'ok' ? '#14532d' : '#0f172a';
    ctx.strokeStyle = g.status === 'ok' ? '#4ade80' : req.primary;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(bx - 27, by - 11, 54, 20, 10);
    ctx.fill();
    ctx.stroke();

    // Swatch dot
    ctx.fillStyle = req.primary;
    ctx.beginPath();
    ctx.arc(bx - 16, by - 1, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 10px Segoe UI, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      g.status === 'ok' ? 'OK ✓' : `${req.key}:${req.short}`,
      bx - 8,
      by + 3
    );
    ctx.restore();

    if (g.alert > 0) {
      this.renderAlertMeter(ctx, bx, by - 22, g.alert);
    }
  }

  renderAlertMeter(ctx, x, y, alert) {
    ctx.save();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = alert > 65 ? '#ef4444' : '#facc15';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 11, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * alert) / 100);
    ctx.stroke();

    ctx.fillStyle = alert > 65 ? '#ef4444' : '#facc15';
    ctx.font = '900 13px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(alert > 55 ? '!' : '?', x, y + 4.5);
    ctx.restore();
  }

  renderPlayer(ctx) {
    const pl = this.player;
    if (pl.invulnTimer > 0 && Math.floor(this.animTime * 16) % 2 === 0) {
      ctx.save();
      ctx.globalAlpha = 0.45;
      this.renderCartoonCharacter(ctx, pl.x, pl.y, pl.w, pl.h, pl.facing, pl.disguise, pl.walkAnim, false);
      ctx.restore();
      return;
    }
    this.renderCartoonCharacter(ctx, pl.x, pl.y, pl.w, pl.h, pl.facing, pl.disguise, pl.walkAnim, false);
  }

  renderParticlesAndPopups(ctx) {
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const pop of this.popups) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
      ctx.font = '900 13px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3.5;
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.game = new DisguiseRunGame();
});
