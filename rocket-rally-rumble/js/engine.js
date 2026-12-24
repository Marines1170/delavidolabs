(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(root);
  else root.RRR = factory(root);
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  function loadTuning() {
    if (typeof module === "object" && module.exports && typeof require === "function") {
      try {
        return require("./tuning.js");
      } catch (err) {
        /* Browser builds load tuning.js onto the global first. */
      }
    }
    return (root && root.RRR_TUNING) || {};
  }

  const TUNING = loadTuning();

  const STORAGE_PREFIX = "rocketRallyRumble";
  const SAVE_KEY = STORAGE_PREFIX + ".run";
  const BEST_KEY = STORAGE_PREFIX + ".best";
  const SOUND_KEY = STORAGE_PREFIX + ".soundOn";
  const STREAK_KEY = STORAGE_PREFIX + ".dailyStreak";
  const STREAK_DATE_KEY = STORAGE_PREFIX + ".dailyStreakDate";
  const DAILY_DONE_KEY = STORAGE_PREFIX + ".dailyDone";
  const SPEED_KEY = STORAGE_PREFIX + ".speed";
  const CONTROL_KEY = STORAGE_PREFIX + ".steer";
  const AUTOFIRE_KEY = STORAGE_PREFIX + ".autoFire";

  const SECTOR_WAVES = 50;
  const LANES = 7;
  const WORLD_W = 375;
  const WORLD_H = 640;
  const SHIP_Y = 568;
  const SHIP_R = 16;
  const TOUCH_LIFT = 78;
  const TOUCH_DEADZONE = 1.8;
  const DRAG_FOLLOW = 10.4;
  const WARP_FOLLOW = 7.6;
  const DT_CLAMP = 0.05;
  const FIRE_INTERVAL = 0.085;
  const OVERDRIVE_STEPS = [1, 2, 4, 8];
  const OVERDRIVE_FILL = [0, 28, 58, 88];
  const RICOCHET_RADIUS = 128;
  const CHAIN_RADIUS = 98;
  const SHOCKWAVE_RADIUS = 148;
  const POWERUP_KINDS = ["spread", "nova", "shield", "magnet", "homing", "rail"];
  const SPEED_MODES = ["relaxed", "normal", "fast"];
  const SPEED_LABELS = { relaxed: "Relaxed", normal: "Normal", fast: "Fast" };
  const SPEED_MULTIPLIERS = { relaxed: 0.68, normal: 1, fast: 1.38 };
  const BASE_PACE = 0.52;
  const ENEMY_MOVE_SCALE = 0.62;
  const ENEMY_SHOT_SPEED_SCALE = 0.62;
  const ENEMY_FIRE_RATE_SCALE = 0.55;
  const SCORE_SCOUT = 100;
  const SCORE_GRUNT = 100;
  const SCORE_CRUISER = 150;
  const SCORE_CRYSTAL = 250;
  const SCORE_SMASH = 250;
  const SCORE_POPUP_LIFE = 0.9;
  const TIME_SLOW_SCALE = 0.42;
  const TIME_SLOW_DURATION = 5;
  const BOMB_MAX = 3;
  const SLOW_MAX = 3;
  const CONTROL_MODES = ["touch", "tilt", "buttons"];
  const CONTROL_LABELS = { touch: "Touch", tilt: "Tilt", buttons: "Buttons" };
  const TILT_DEADZONE = 3;
  const TILT_RANGE = 22;
  const TILT_SMOOTH = 8.2;
  const FIRE_PITCH_ON = -6;
  const FIRE_PITCH_OFF = -3.2;
  const PITCH_SMOOTH = 9.4;
  const WAVE_NAMES = {
    1: "Asteroid Ambush",
    2: "Meteor Crossfire",
    3: "360° Asteroid Core"
  };
  const UI_COPY = {
    continue: "Continue",
    exit: "Exit",
    share: "Share Score",
    more: "More from Delavido Labs",
    privacy: "Privacy Policy",
    support: "Support"
  };

  function clamp(n, a, b) {
    return Math.max(a, Math.min(b, n));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function normalizeSpeedMode(mode) {
    return SPEED_MODES.indexOf(mode) >= 0 ? mode : "normal";
  }

  function speedMultiplier(mode) {
    return SPEED_MULTIPLIERS[normalizeSpeedMode(mode)];
  }

  function speedLabel(mode) {
    return SPEED_LABELS[normalizeSpeedMode(mode)];
  }

  function nextSpeedMode(mode) {
    const i = SPEED_MODES.indexOf(normalizeSpeedMode(mode));
    return SPEED_MODES[(i + 1) % SPEED_MODES.length];
  }

  function readSpeedMode(storage) {
    if (!storage) return "normal";
    return normalizeSpeedMode(storage.getItem(SPEED_KEY));
  }

  function writeSpeedMode(storage, mode) {
    const next = normalizeSpeedMode(mode);
    if (storage) storage.setItem(SPEED_KEY, next);
    return next;
  }

  function paceScale(game) {
    const mode = game && game.speedMode ? game.speedMode : "normal";
    return BASE_PACE * speedMultiplier(mode);
  }

  function worldScale(game) {
    const slow = game && game.timeSlow > 0 ? TIME_SLOW_SCALE : 1;
    return paceScale(game) * slow;
  }

  function normalizeControlMode(mode) {
    return CONTROL_MODES.indexOf(mode) >= 0 ? mode : "touch";
  }

  function controlLabel(mode) {
    return CONTROL_LABELS[normalizeControlMode(mode)];
  }

  function nextControlMode(mode) {
    const i = CONTROL_MODES.indexOf(normalizeControlMode(mode));
    return CONTROL_MODES[(i + 1) % CONTROL_MODES.length];
  }

  function readControlMode(storage) {
    if (!storage) return "touch";
    return normalizeControlMode(storage.getItem(CONTROL_KEY));
  }

  function writeControlMode(storage, mode) {
    const next = normalizeControlMode(mode);
    if (storage) storage.setItem(CONTROL_KEY, next);
    return next;
  }

  function applyTiltDeadzone(gamma) {
    const g = Number(gamma);
    if (!Number.isFinite(g)) return 0;
    if (Math.abs(g) <= TILT_DEADZONE) return 0;
    return g > 0 ? g - TILT_DEADZONE : g + TILT_DEADZONE;
  }

  function tiltToTargetX(gamma, width, pad) {
    const w = width || WORLD_W;
    const p = pad == null ? 22 : pad;
    const usable = Math.max(1, TILT_RANGE - TILT_DEADZONE);
    const n = clamp(applyTiltDeadzone(gamma) / usable, -1, 1);
    return p + ((n + 1) / 2) * (w - p * 2);
  }

  function smoothTilt(current, target, dt, rate) {
    const from = Number.isFinite(current) ? current : target;
    const to = Number.isFinite(target) ? target : from;
    const r = rate == null ? TILT_SMOOTH : rate;
    return lerp(from, to, 1 - Math.exp(-r * (dt || 0.016)));
  }

  function defaultAutoFire(controlMode) {
    return normalizeControlMode(controlMode) !== "tilt";
  }

  function readAutoFire(storage, controlMode) {
    if (!storage) return defaultAutoFire(controlMode);
    const raw = storage.getItem(AUTOFIRE_KEY);
    if (raw == null) return defaultAutoFire(controlMode);
    return raw !== "false";
  }

  function writeAutoFire(storage, on) {
    if (storage) storage.setItem(AUTOFIRE_KEY, String(!!on));
    return !!on;
  }

  function calibratePitch(beta) {
    const n = Number(beta);
    return Number.isFinite(n) ? n : 0;
  }

  function pitchDelta(beta, restBeta) {
    return calibratePitch(beta) - calibratePitch(restBeta);
  }

  function updateTiltThrottle(firing, betaDelta) {
    const d = Number(betaDelta);
    if (!Number.isFinite(d)) return !!firing;
    if (!firing && d <= FIRE_PITCH_ON) return true;
    if (firing && d >= FIRE_PITCH_OFF) return false;
    return !!firing;
  }

  function dist(ax, ay, bx, by) {
    const dx = ax - bx;
    const dy = ay - by;
    return Math.hypot(dx, dy);
  }

  function hashString(text) {
    let h = 2166136261;
    const s = String(text);
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function rng() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function todayStamp(now) {
    const d = now instanceof Date ? now : new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function yesterdayStamp(dateStr) {
    const parts = String(dateStr).split("-").map(Number);
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  }

  function dailySeed(dateStr) {
    const stamp = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : todayStamp();
    return hashString("rrr-daily-" + stamp);
  }

  function unlockedSectorWaves() {
    const waves = [];
    for (let i = 1; i <= SECTOR_WAVES; i += 1) waves.push(i);
    return waves;
  }

  function isWaveUnlocked() {
    return true;
  }

  function laneX(index, width) {
    const w = width || WORLD_W;
    const pad = 28;
    const span = w - pad * 2;
    return pad + (span * (index + 0.5)) / LANES;
  }

  function nearestLaneX(x, width) {
    const w = width || WORLD_W;
    let best = laneX(0, w);
    let bestD = Math.abs(x - best);
    for (let i = 1; i < LANES; i += 1) {
      const lx = laneX(i, w);
      const d = Math.abs(x - lx);
      if (d < bestD) {
        best = lx;
        bestD = d;
      }
    }
    return best;
  }

  function overdriveMultiplier(fill) {
    let mult = 1;
    for (let i = 0; i < OVERDRIVE_STEPS.length; i += 1) {
      if (fill >= OVERDRIVE_FILL[i]) mult = OVERDRIVE_STEPS[i];
    }
    return mult;
  }

  function overdriveIndex(mult) {
    const i = OVERDRIVE_STEPS.indexOf(mult);
    return i < 0 ? 0 : i;
  }

  function addOverdrive(game, amount) {
    const before = game.multiplier;
    game.overdrive = clamp(game.overdrive + amount, 0, 100);
    game.multiplier = overdriveMultiplier(game.overdrive);
    if (game.multiplier > before) {
      game.events.push({ type: "overdrive", multiplier: game.multiplier });
    }
    return game.multiplier;
  }

  function decayOverdrive(game, dt) {
    if (game.overdrive <= 0) return;
    game.overdrive = Math.max(0, game.overdrive - dt * 3.4);
    game.multiplier = overdriveMultiplier(game.overdrive);
  }

  function nextId(game) {
    game._id += 1;
    return game._id;
  }

  function invaderPoints(kind) {
    if (kind === "cruiser") return SCORE_CRUISER;
    return SCORE_SCOUT;
  }

  function remainingTargetCount(game) {
    if (!game) return 0;
    let count = 0;
    (game.invaders || []).forEach(function (inv) {
      if (inv.alive) count += 1;
    });
    (game.crystals || []).forEach(function (crystal) {
      if (crystal.alive) count += 1;
    });
    if (game.boss && game.boss.alive) count += 1;
    return count;
  }

  function isSectorMode(game) {
    return !!(game && game.mode === "sector");
  }

  function maxOnScreenForLevel(level) {
    if (typeof TUNING.maxOnScreenForLevel === "function") return TUNING.maxOnScreenForLevel(level);
    return 4;
  }

  function rocketTargetForLevel(level) {
    if (typeof TUNING.rocketTargetForLevel === "function") return TUNING.rocketTargetForLevel(level);
    return 10;
  }

  function activeEnemyShipCount(game) {
    let count = 0;
    (game && game.invaders ? game.invaders : []).forEach(function (inv) {
      if (inv.alive) count += 1;
    });
    return count;
  }

  function rocketsHudText(game) {
    const destroyed = game && game.rocketsDestroyed ? game.rocketsDestroyed : 0;
    const target = game && game.rocketTarget ? game.rocketTarget : rocketTargetForLevel(game && game.wave);
    return "Rockets " + destroyed + "/" + target;
  }

  function pickGroupSize(game, room) {
    const min = TUNING.GROUP_SIZE_MIN || 2;
    const max = TUNING.GROUP_SIZE_MAX || 4;
    const span = Math.max(0, max - min);
    const rolled = min + Math.floor((game.rng ? game.rng() : 0.5) * (span + 1));
    return Math.max(0, Math.min(rolled, room, max));
  }

  function spawnSectorRocket(game, index, total) {
    const wave = game.wave;
    const cols = Math.max(1, total);
    const left = 52;
    const gapX = cols === 1 ? 0 : (game.w - 104) / (cols - 1);
    const kind = wave >= 4 && index === total - 1 ? "cruiser" : wave >= 3 && index === 0 ? "scout" : "grunt";
    return spawnInvader(game, {
      kind: kind,
      x: cols === 1 ? game.w / 2 : left + index * gapX,
      y: 88 + (index % 2) * 18,
      vy: 8 + wave * 0.18,
      phase: (game.rng ? game.rng() : 0.2) * Math.PI * 2
    });
  }

  function spawnSectorGroup(game) {
    if (!isSectorMode(game) || game.waveCleared) return 0;
    const cap = maxOnScreenForLevel(game.wave);
    const live = activeEnemyShipCount(game);
    const room = cap - live;
    if (room < (TUNING.GROUP_SIZE_MIN || 2)) return 0;
    if ((game.rocketsDestroyed || 0) >= (game.rocketTarget || rocketTargetForLevel(game.wave))) return 0;
    let size = pickGroupSize(game, room);
    if (size < (TUNING.GROUP_SIZE_MIN || 2)) size = Math.min(TUNING.GROUP_SIZE_MIN || 2, room);
    if (size <= 0) return 0;
    for (let i = 0; i < size; i += 1) spawnSectorRocket(game, i, size);
    game.groupActive = true;
    game.groupBreakTimer = 0;
    game.lastGroupSize = size;
    game.groupsSpawned = (game.groupsSpawned || 0) + 1;
    game.events.push({ type: "rocket-group", size: size, wave: game.wave });
    return size;
  }

  function noteSectorRocketDestroyed(game) {
    if (!isSectorMode(game)) return;
    game.rocketsDestroyed = (game.rocketsDestroyed || 0) + 1;
  }

  function updateSectorSpawns(game, dt) {
    if (!isSectorMode(game) || game.waveCleared || game.status !== "playing") return;
    const live = activeEnemyShipCount(game);
    if (live > 0) {
      game.groupActive = true;
      game.groupBreakTimer = 0;
      return;
    }
    if ((game.rocketsDestroyed || 0) >= (game.rocketTarget || 0)) return;
    if (game.groupActive) {
      game.groupActive = false;
      game.groupBreakTimer = TUNING.GROUP_BREAK_SECONDS || 2;
      game.events.push({ type: "group-break", seconds: game.groupBreakTimer });
      return;
    }
    game.groupBreakTimer = Math.max(0, (game.groupBreakTimer || 0) - dt);
    if (game.groupBreakTimer <= 0) spawnSectorGroup(game);
  }

  function activePowerupCount(game) {
    if (!game) return 0;
    let count = 0;
    if (game.spreadTimer > 0) count += 1;
    if (game.homingTimer > 0) count += 1;
    if (game.railTimer > 0) count += 1;
    if (game.magnetTimer > 0) count += 1;
    if (game.barrier > 0) count += 1;
    if (game.novaTimer > 0) count += 1;
    return count;
  }

  function clearSectorPowerups(game) {
    game.spreadTimer = 0;
    game.homingTimer = 0;
    game.railTimer = 0;
    game.magnetTimer = 0;
    game.barrier = 0;
    game.novaTimer = 0;
    game.activePowerup = null;
  }

  function sectorLevelCleared(game) {
    return isSectorMode(game) && (game.rocketTarget || 0) > 0 && (game.rocketsDestroyed || 0) >= game.rocketTarget;
  }

  function destroyedTargetCount(game) {
    const total = game && game.targetsTotal ? game.targetsTotal : 0;
    return Math.max(0, total - remainingTargetCount(game));
  }

  function maxEnemyShots(wave) {
    const level = Math.max(1, wave || 1);
    if (level <= 3) return 2;
    if (level <= 10) return 3;
    return 4;
  }

  function enemyFireDelay(game) {
    const base = 2.4 + (game && game.rng ? game.rng() : 0.5) * 1.6;
    return base / ENEMY_FIRE_RATE_SCALE;
  }

  function levelShipCount(wave) {
    if (isBossWave(wave)) return 6;
    if (wave <= 1) return 8;
    if (wave <= 4) return 10;
    return Math.min(14, 10 + Math.floor((wave - 4) / 5));
  }

  function formatPoints(score) {
    const n = Math.max(0, Math.round(Number(score) || 0));
    return n.toLocaleString("en-US");
  }

  function isBossWave(wave) {
    return wave > 0 && wave % 5 === 0;
  }

  function crystalColor(i) {
    return ["purple", "cyan", "gold"][i % 3];
  }

  function spawnInvader(game, spec) {
    const inv = {
      id: nextId(game),
      kind: spec.kind || "grunt",
      x: spec.x,
      y: spec.y,
      vx: (spec.vx || 0) * ENEMY_MOVE_SCALE,
      vy: (spec.vy || 18) * ENEMY_MOVE_SCALE,
      r: spec.kind === "cruiser" ? 18 : spec.kind === "scout" ? 12 : 14,
      hp: spec.hp || (spec.kind === "cruiser" ? 3 : 1),
      maxHp: spec.hp || (spec.kind === "cruiser" ? 3 : 1),
      shield: spec.kind === "cruiser" ? 1 : 0,
      alive: true,
      dive: spec.kind === "scout",
      phase: spec.phase || 0,
      homeX: spec.x,
      fireCd: (2.2 + (spec.phase || 0) * 0.35) / ENEMY_FIRE_RATE_SCALE
    };
    game.invaders.push(inv);
    return inv;
  }

  function spawnCrystal(game, spec) {
    const crystal = {
      id: nextId(game),
      x: spec.x,
      y: spec.y,
      vx: (spec.vx || 0) * ENEMY_MOVE_SCALE,
      vy: (spec.vy || 22) * ENEMY_MOVE_SCALE,
      r: spec.r || 18,
      hp: spec.hp || 2,
      maxHp: spec.hp || 2,
      color: spec.color || "cyan",
      spin: spec.spin || 0,
      spinSpeed: spec.spinSpeed || 2.4,
      alive: true,
      boss: !!spec.boss,
      heavy: !!spec.heavy,
      gravity: !!spec.gravity,
      armored: !!spec.armored,
      split: !!spec.split,
      pull: spec.gravity ? 0 : 0
    };
    game.crystals.push(crystal);
    return crystal;
  }

  function spawnBoss(game, wave) {
    const boss = {
      id: nextId(game),
      x: game.w / 2,
      y: 108,
      r: 46,
      hp: 18 + Math.floor(wave / 5) * 4,
      maxHp: 18 + Math.floor(wave / 5) * 4,
      rot: 0,
      alive: true,
      plates: [
        { angle: 0, hp: 4, alive: true },
        { angle: Math.PI / 2, hp: 4, alive: true },
        { angle: Math.PI, hp: 4, alive: true },
        { angle: (Math.PI * 3) / 2, hp: 4, alive: true }
      ]
    };
    game.boss = boss;
    return boss;
  }

  function waveName(wave) {
    if (WAVE_NAMES[wave]) return WAVE_NAMES[wave];
    if (isBossWave(wave)) return "Boss Core";
    return "Sector " + wave;
  }

  function spawnShowcaseLevel1(game) {
    const w = game.w;
    const cols = 4;
    const left = 52;
    const gapX = (w - 104) / (cols - 1);
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        spawnInvader(game, {
          kind: r === 0 ? "scout" : c === 1 || c === 2 ? "cruiser" : "grunt",
          x: left + c * gapX,
          y: 96 + r * 52,
          vy: 7,
          phase: c * 0.45 + r
        });
      }
    }
    spawnCrystal(game, { x: w * 0.5, y: 214, vx: 22, vy: 14, hp: 2, color: "gold", r: 22, heavy: true, gravity: true });
    spawnCrystal(game, { x: w * 0.22, y: 248, vx: -26, vy: 16, hp: 2, color: "cyan", r: 17 });
    spawnCrystal(game, { x: w * 0.78, y: 236, vx: 24, vy: -12, hp: 4, color: "purple", r: 19, armored: true, split: true });
    spawnCrystal(game, { x: w * 0.38, y: 286, vx: 16, vy: 18, hp: 2, color: "cyan", r: 15 });
    game.scriptedDrops = [
      { t: 2.4, kind: "spread", x: w * 0.32 },
      { t: 6.8, kind: "shield", x: w * 0.68 }
    ];
  }

  function spawnShowcaseLevel2(game) {
    const w = game.w;
    for (let i = 0; i < 6; i += 1) {
      const a = (Math.PI * 2 * i) / 6;
      spawnCrystal(game, {
        x: w * 0.5 + Math.cos(a) * 88,
        y: 228 + Math.sin(a) * 42,
        vx: Math.cos(a + 1.2) * 36,
        vy: Math.sin(a + 1.2) * 26,
        hp: 2,
        color: crystalColor(i),
        r: 15 + (i % 3) * 2,
        spinSpeed: 2.8
      });
    }
    spawnCrystal(game, { x: 54, y: 188, vx: 58, vy: 6, hp: 4, color: "gold", r: 24, heavy: true, gravity: true, armored: true, split: true });
    spawnCrystal(game, { x: w - 54, y: 268, vx: -56, vy: -8, hp: 4, color: "purple", r: 24, heavy: true, armored: true, split: true });
    for (let c = 0; c < 5; c += 1) {
      spawnInvader(game, { kind: "scout", x: 48 + c * ((w - 96) / 4), y: 92, vy: 8, phase: c * 0.4 });
      spawnInvader(game, { kind: c === 2 ? "cruiser" : "grunt", x: 48 + c * ((w - 96) / 4), y: 144, vy: 6, phase: c * 0.5 + 1 });
    }
    game.scriptedDrops = [
      { t: 3.2, kind: "nova", x: w * 0.5 },
      { t: 7.4, kind: "magnet", x: w * 0.4 }
    ];
  }

  function placeClassicShip(game) {
    game.arena = "classic360";
    game.ship.x = game.w / 2;
    game.ship.y = game.h * 0.46;
    game.ship.tx = game.ship.x;
    game.ship.ty = game.ship.y;
    game.ship.heading = 0;
    game.ship.bank = 0;
  }

  function spawnShowcaseLevel3(game) {
    const w = game.w;
    const h = game.h;
    placeClassicShip(game);
    for (let i = 0; i < 7; i += 1) {
      const a = (Math.PI * 2 * i) / 7;
      const edgeX = w * 0.5 + Math.cos(a) * (w * 0.5);
      const edgeY = h * 0.46 + Math.sin(a) * (h * 0.38);
      spawnCrystal(game, {
        x: clamp(edgeX, 18, w - 18),
        y: clamp(edgeY, 70, h - 150),
        vx: -Math.cos(a) * 26 + Math.sin(a) * 8,
        vy: -Math.sin(a) * 20,
        hp: i % 4 === 0 ? 4 : 2,
        color: crystalColor(i),
        r: 15 + (i % 3) * 3,
        heavy: i % 4 === 0,
        gravity: i === 0,
        armored: i % 4 === 0,
        split: i % 4 === 0,
        spinSpeed: 1.8
      });
    }
    for (let i = 0; i < 3; i += 1) {
      const a = (Math.PI * 2 * i) / 3 + 0.5;
      spawnInvader(game, {
        kind: i === 1 ? "cruiser" : i === 0 ? "scout" : "grunt",
        x: clamp(w * 0.5 + Math.cos(a) * (w * 0.38), 24, w - 24),
        y: clamp(h * 0.46 + Math.sin(a) * (h * 0.24), 80, h - 180),
        vy: 5,
        phase: i
      });
    }
    game.scriptedDrops = [
      { t: 2.8, kind: "homing", x: w * 0.5 },
      { t: 6.2, kind: "rail", x: w * 0.42 }
    ];
  }

  function spawnSectorCrystals(game, wave) {
    const rng = game.rng;
    if (wave === 1) {
      spawnCrystal(game, { x: game.w * 0.5, y: 214, vx: 22, vy: 14, hp: 2, color: "gold", r: 22, heavy: true, gravity: true });
      spawnCrystal(game, { x: game.w * 0.22, y: 248, vx: -26, vy: 16, hp: 2, color: "cyan", r: 17 });
      spawnCrystal(game, { x: game.w * 0.78, y: 236, vx: 24, vy: -12, hp: 4, color: "purple", r: 19, armored: true, split: true });
      game.scriptedDrops = [
        { t: 2.4, kind: "spread", x: game.w * 0.32 },
        { t: 6.8, kind: "shield", x: game.w * 0.68 }
      ];
      return;
    }
    if (wave === 2) {
      for (let i = 0; i < 4; i += 1) {
        const a = (Math.PI * 2 * i) / 4;
        spawnCrystal(game, {
          x: game.w * 0.5 + Math.cos(a) * 78,
          y: 228 + Math.sin(a) * 36,
          vx: Math.cos(a + 1.2) * 36,
          vy: Math.sin(a + 1.2) * 26,
          hp: 2,
          color: crystalColor(i),
          r: 15 + (i % 3) * 2,
          spinSpeed: 2.8
        });
      }
      spawnCrystal(game, { x: 54, y: 188, vx: 58, vy: 6, hp: 4, color: "gold", r: 24, heavy: true, gravity: true, armored: true, split: true });
      game.scriptedDrops = [
        { t: 3.2, kind: "nova", x: game.w * 0.5 },
        { t: 7.4, kind: "magnet", x: game.w * 0.4 }
      ];
      return;
    }
    if (wave === 3) {
      placeClassicShip(game);
      for (let i = 0; i < 7; i += 1) {
        const a = (Math.PI * 2 * i) / 7;
        const edgeX = game.w * 0.5 + Math.cos(a) * (game.w * 0.5);
        const edgeY = game.h * 0.46 + Math.sin(a) * (game.h * 0.38);
        spawnCrystal(game, {
          x: clamp(edgeX, 18, game.w - 18),
          y: clamp(edgeY, 70, game.h - 150),
          vx: -Math.cos(a) * 26 + Math.sin(a) * 8,
          vy: -Math.sin(a) * 20,
          hp: i % 4 === 0 ? 4 : 2,
          color: crystalColor(i),
          r: 15 + (i % 3) * 3,
          heavy: i % 4 === 0,
          gravity: i === 0,
          armored: i % 4 === 0,
          split: i % 4 === 0,
          spinSpeed: 1.8
        });
      }
      game.scriptedDrops = [
        { t: 2.8, kind: "homing", x: game.w * 0.5 },
        { t: 6.2, kind: "rail", x: game.w * 0.42 }
      ];
      return;
    }
    const crystalCount = isBossWave(wave) ? 3 : 2 + (wave % 2);
    for (let i = 0; i < crystalCount; i += 1) {
      spawnCrystal(game, {
        x: 56 + rng() * (game.w - 112),
        y: 168 + rng() * 120,
        vx: (rng() - 0.5) * 48,
        vy: 14 + rng() * 16,
        hp: 2 + (wave > 10 ? 1 : 0) + (i === 0 && wave >= 3 ? 2 : 0),
        color: crystalColor(i + wave),
        r: 16 + rng() * 5,
        gravity: i === 0 && wave >= 3,
        armored: i === 0 && wave >= 4,
        split: i === 0 && wave >= 4,
        heavy: i === 0 && wave >= 3
      });
    }
  }

  function spawnSectorWave(game, wave, boss) {
    spawnSectorCrystals(game, wave);
    if (boss) spawnBoss(game, wave);
    spawnSectorGroup(game);
  }

  function spawnWave(game) {
    const rng = game.rng;
    const wave = game.wave;
    game.invaders = [];
    game.crystals = [];
    game.enemyShots = [];
    game.shards = [];
    game.powerups = [];
    game.popups = [];
    game.boss = null;
    game.waveTime = 0;
    game.waveCleared = false;
    game.reinforceCount = 0;
    game.scriptedDrops = [];
    game.waveTitle = waveName(wave);
    game.arena = "lanes";
    const boss = isBossWave(wave);
    game.rocketsDestroyed = 0;
    game.rocketTarget = isSectorMode(game) ? rocketTargetForLevel(wave) : 0;
    game.groupActive = false;
    game.groupBreakTimer = 0;
    game.lastGroupSize = 0;
    game.groupsSpawned = 0;
    game.levelClearTimer = 0;
    game.activePowerup = null;
    if (isSectorMode(game)) {
      spawnSectorWave(game, wave, boss);
    } else if (wave === 1 && game.mode !== "daily") {
      spawnShowcaseLevel1(game);
    } else if (wave === 2 && game.mode !== "daily") {
      spawnShowcaseLevel2(game);
    } else if (wave === 3 && game.mode !== "daily") {
      spawnShowcaseLevel3(game);
    } else {
      const ships = levelShipCount(wave);
      const cols = ships <= 8 ? 4 : 5;
      const rows = Math.ceil(ships / cols);
      const left = 48;
      const gapX = (game.w - 96) / Math.max(1, cols - 1);
      let spawned = 0;
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols && spawned < ships; c += 1) {
          const kind = r === 0 && wave >= 3 ? "scout" : r === rows - 1 && wave >= 4 ? "cruiser" : "grunt";
          spawnInvader(game, {
            kind: kind,
            x: left + c * gapX,
            y: 88 + r * 48,
            vy: 8 + wave * 0.18,
            phase: rng() * Math.PI * 2
          });
          spawned += 1;
        }
      }
      const crystalCount = boss ? 3 : 3 + (wave % 2);
      for (let i = 0; i < crystalCount; i += 1) {
        spawnCrystal(game, {
          x: 56 + rng() * (game.w - 112),
          y: 168 + rng() * 120,
          vx: (rng() - 0.5) * 48,
          vy: 14 + rng() * 16,
          hp: 2 + (wave > 10 ? 1 : 0) + (i === 0 && wave >= 3 ? 2 : 0),
          color: crystalColor(i + wave),
          r: 16 + rng() * 5,
          gravity: i === 0 && wave >= 3,
          armored: i === 0 && wave >= 4,
          split: i === 0 && wave >= 4,
          heavy: i === 0 && wave >= 3
        });
      }
    }
    if (boss && !isSectorMode(game)) spawnBoss(game, wave);
    game.targetsTotal = remainingTargetCount(game);
    game.targetsLeft = game.targetsTotal;
    game.events.push({ type: "wave-start", wave: wave, boss: boss, title: game.waveTitle });
  }

  function createGame(options) {
    const opts = options || {};
    const mode = opts.mode || "sector";
    const wave = Math.max(1, opts.wave || 1);
    const date = opts.date || todayStamp();
    const seed = opts.seed != null ? opts.seed >>> 0 : mode === "daily" ? dailySeed(date) : hashString(mode + ":" + wave + ":" + (opts.nonce || Date.now()));
    const game = {
      mode: mode,
      wave: wave,
      date: date,
      seed: seed,
      rng: mulberry32(seed),
      w: opts.w || WORLD_W,
      h: opts.h || WORLD_H,
      status: "playing",
      score: opts.score || 0,
      coins: opts.coins || 0,
      best: opts.best || 0,
      shield: opts.shield == null ? 3 : opts.shield,
      overdrive: opts.overdrive || 0,
      multiplier: 1,
      combo: 0,
      comboTimer: 0,
      time: 0,
      waveTime: 0,
      targetsTotal: 0,
      targetsLeft: 0,
      fireCd: 0,
      shake: 0,
      hitStop: 0,
      barrier: 0,
      spreadTimer: 0,
      novaTimer: 0,
      magnetTimer: 0,
      homingTimer: 0,
      railTimer: 0,
      timeSlow: 0,
      bombs: opts.bombs == null ? 1 : opts.bombs,
      slowCharges: opts.slowCharges == null ? 1 : opts.slowCharges,
      slowMeter: 0,
      speedMode: normalizeSpeedMode(opts.speedMode),
      autoFire: opts.autoFire == null ? true : !!opts.autoFire,
      throttleFire: false,
      manualFire: false,
      arena: "lanes",
      flash: 0,
      scorePulse: 0,
      debris: [],
      missiles: [],
      rails: [],
      _id: 1,
      ship: {
        x: (opts.w || WORLD_W) / 2,
        y: (opts.h || WORLD_H) - 86,
        tx: (opts.w || WORLD_W) / 2,
        ty: (opts.h || WORLD_H) - 86,
        bank: 0,
        heading: 0,
        warp: 0,
        dragging: false
      },
      bullets: [],
      invaders: [],
      crystals: [],
      enemyShots: [],
      pickups: [],
      particles: [],
      beams: [],
      rings: [],
      shards: [],
      powerups: [],
      popups: [],
      scriptedDrops: [],
      waveTitle: "",
      boss: null,
      events: [],
      waveCleared: false,
      reinforceCount: 0,
      targetsTotal: 0,
      targetsLeft: 0,
      rocketsDestroyed: 0,
      rocketTarget: 0,
      groupActive: false,
      groupBreakTimer: 0,
      lastGroupSize: 0,
      groupsSpawned: 0,
      levelClearTimer: 0,
      activePowerup: null,
      paused: false
    };
    game.multiplier = overdriveMultiplier(game.overdrive);
    if (!opts.skipSpawn) spawnWave(game);
    return game;
  }

  function serializeGame(game) {
    return {
      mode: game.mode,
      wave: game.wave,
      date: game.date,
      seed: game.seed,
      score: game.score,
      coins: game.coins,
      best: game.best,
      shield: game.shield,
      overdrive: game.overdrive,
      multiplier: game.multiplier,
      shipX: game.ship.x,
      bombs: game.bombs,
      slowCharges: game.slowCharges,
      speedMode: game.speedMode,
      status: game.status
    };
  }

  function saveRun(storage, game) {
    if (!storage || !game) return false;
    if (game.status !== "playing" && game.status !== "paused") return false;
    storage.setItem(SAVE_KEY, JSON.stringify(serializeGame(game)));
    storage.setItem(BEST_KEY, String(Math.max(game.best || 0, game.score || 0)));
    return true;
  }

  function loadRun(storage) {
    if (!storage) return null;
    try {
      const raw = storage.getItem(SAVE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || (data.status !== "playing" && data.status !== "paused")) return null;
      return data;
    } catch (err) {
      return null;
    }
  }

  function clearRun(storage) {
    if (storage) storage.removeItem(SAVE_KEY);
  }

  function readBest(storage) {
    if (!storage) return 0;
    const n = Number(storage.getItem(BEST_KEY) || "0");
    return Number.isFinite(n) ? n : 0;
  }

  function writeBest(storage, score) {
    if (!storage) return;
    const best = Math.max(readBest(storage), score || 0);
    storage.setItem(BEST_KEY, String(best));
    return best;
  }

  function getDailyStreak(storage) {
    if (!storage) return 0;
    const n = Number(storage.getItem(STREAK_KEY) || "0");
    return Number.isFinite(n) ? n : 0;
  }

  function recordDailyPlay(storage, dateStr) {
    const stamp = dateStr || todayStamp();
    const last = storage.getItem(STREAK_DATE_KEY);
    let streak = getDailyStreak(storage);
    if (last === stamp) {
      storage.setItem(DAILY_DONE_KEY, stamp);
      return streak || 1;
    }
    if (last && last === yesterdayStamp(stamp)) streak += 1;
    else streak = 1;
    storage.setItem(STREAK_KEY, String(streak));
    storage.setItem(STREAK_DATE_KEY, stamp);
    storage.setItem(DAILY_DONE_KEY, stamp);
    return streak;
  }

  function awardScore(game, base) {
    const gained = Math.round(base * game.multiplier);
    game.score += gained;
    if (game.score > game.best) game.best = game.score;
    return gained;
  }

  function spawnPickup(game, x, y, value) {
    game.pickups.push({
      id: nextId(game),
      x: x,
      y: y,
      vx: (game.rng() - 0.5) * 90,
      vy: 160 + game.rng() * 80,
      r: 8,
      value: value || 1,
      life: 6,
      alive: true
    });
  }

  function spawnPowerup(game, x, y, kind) {
    game.powerups.push({
      id: nextId(game),
      x: x,
      y: y,
      vx: (game.rng() - 0.5) * 40,
      vy: 78,
      r: 13,
      kind: kind,
      life: 9,
      alive: true
    });
    game.events.push({ type: "power-drop", kind: kind, x: x, y: y });
  }

  function popup(game, x, y, text, color) {
    game.popups.push({ x: x, y: y, text: text, color: color || "#ffd21f", life: 1.05, maxLife: 1.05, banner: true });
  }

  function scorePopup(game, x, y, gained) {
    game.popups.push({
      x: x,
      y: y - 10,
      text: "+" + gained,
      color: "#ffe566",
      life: SCORE_POPUP_LIFE,
      maxLife: SCORE_POPUP_LIFE,
      score: true
    });
    game.scorePulse = 0.28;
  }

  function spawnDebris(game, x, y, color, n) {
    const count = n || 10;
    for (let i = 0; i < count; i += 1) {
      const a = game.rng() * Math.PI * 2;
      const s = 70 + game.rng() * 190;
      game.debris.push({
        x: x,
        y: y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        rot: game.rng() * Math.PI,
        spin: (game.rng() - 0.5) * 14,
        life: 0.55 + game.rng() * 0.45,
        max: 1,
        r: 3 + game.rng() * 5,
        color: color
      });
    }
  }

  function explodeAt(game, x, y, color, scale) {
    const s = scale || 1;
    game.flash = Math.max(game.flash, 0.12 * s);
    game.shake = 0;
    game.rings.push({ x: x, y: y, r: 6, max: 42 * s, life: 0.28, color: "flash" });
    game.rings.push({ x: x, y: y, r: 10, max: 78 * s, life: 0.38, color: color || "cyan" });
    game.rings.push({ x: x, y: y, r: 16, max: 118 * s, life: 0.5, color: "gold" });
    burst(game, x, y, "#ffffff", Math.round(10 * s));
    burst(game, x, y, color === "gold" ? "#ffd21f" : color === "purple" ? "#d28bff" : "#5ff4ff", Math.round(22 * s));
    spawnDebris(game, x, y, color === "gold" ? "#ffd21f" : "#c9d4ff", Math.round(8 * s));
    game.events.push({ type: "boom", x: x, y: y, scale: s });
  }

  function maybeDropPowerup(game, x, y, chance) {
    if (game.rng() > chance) return;
    const kind = POWERUP_KINDS[Math.floor(game.rng() * POWERUP_KINDS.length)];
    spawnPowerup(game, x, y, kind);
  }

  function applyPowerup(game, kind) {
    if (isSectorMode(game) && kind !== "bomb" && kind !== "slow" && (TUNING.MAX_ACTIVE_POWERUPS || 1) <= 1) {
      clearSectorPowerups(game);
      game.activePowerup = kind;
    }
    if (kind === "spread") {
      game.spreadTimer = 8;
      popup(game, game.ship.x, game.ship.y - 36, "SPREAD PLASMA", "#7ef9ff");
    } else if (kind === "nova") {
      game.novaTimer = 0.45;
      fireNova(game);
      popup(game, game.ship.x, game.ship.y - 36, "HEAVY NOVA", "#ffd21f");
    } else if (kind === "shield") {
      game.barrier = 1;
      game.rings.push({ x: game.ship.x, y: game.ship.y, r: 12, max: 54, life: 0.4, color: "shield" });
      popup(game, game.ship.x, game.ship.y - 36, "ENERGY SHIELD", "#5ff4ff");
    } else if (kind === "magnet") {
      game.magnetTimer = 2.4;
      game.pickups.forEach(function (p) {
        p.x = game.ship.x;
        p.y = game.ship.y;
      });
      game.powerups.forEach(function (p) {
        if (p.alive) {
          p.x = game.ship.x;
          p.y = game.ship.y;
        }
      });
      popup(game, game.ship.x, game.ship.y - 36, "MAGNET BURST", "#c084fc");
    } else if (kind === "homing") {
      game.homingTimer = 8;
      popup(game, game.ship.x, game.ship.y - 36, "HOMING MISSILES", "#ff9f1c");
    } else if (kind === "rail") {
      game.railTimer = 7;
      popup(game, game.ship.x, game.ship.y - 36, "RAIL LASER", "#9ef7ff");
    } else if (kind === "bomb") {
      game.bombs = Math.min(BOMB_MAX, (game.bombs || 0) + 1);
      popup(game, game.ship.x, game.ship.y - 36, "MEGA-BOMB +1", "#ff6b5e");
    } else if (kind === "slow") {
      game.slowCharges = Math.min(SLOW_MAX, (game.slowCharges || 0) + 1);
      popup(game, game.ship.x, game.ship.y - 36, "TIME-SLOW +1", "#7ef9ff");
    }
    game.events.push({ type: "powerup", kind: kind });
    addOverdrive(game, 8);
  }

  function spawnShards(game, crystal) {
    const count = crystal.heavy ? 6 : 4;
    for (let i = 0; i < count; i += 1) {
      const a = (Math.PI * 2 * i) / count + game.rng() * 0.4;
      const speed = 210 + game.rng() * 140;
      game.shards.push({
        id: nextId(game),
        x: crystal.x,
        y: crystal.y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        r: crystal.heavy ? 9 : 7,
        color: crystal.color,
        life: 1.55,
        alive: true
      });
    }
  }

  function burst(game, x, y, color, n) {
    for (let i = 0; i < n; i += 1) {
      const a = game.rng() * Math.PI * 2;
      const s = 40 + game.rng() * 160;
      game.particles.push({
        x: x,
        y: y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0.35 + game.rng() * 0.4,
        max: 0.7,
        color: color,
        r: 2 + game.rng() * 3
      });
    }
  }

  function damageInvader(game, inv, dmg, fromChain) {
    if (!inv || !inv.alive) return false;
    if (inv.shield > 0 && !fromChain) {
      inv.shield -= 1;
      game.events.push({ type: "shield", x: inv.x, y: inv.y });
      return false;
    }
    inv.hp -= dmg;
    if (inv.hp <= 0) {
      inv.alive = false;
      const gained = awardScore(game, invaderPoints(inv.kind));
      scorePopup(game, inv.x, inv.y, gained);
      game.combo += 1;
      game.comboTimer = 1.4;
      addOverdrive(game, fromChain ? 10 : 6);
      spawnPickup(game, inv.x, inv.y, 1);
      maybeDropPowerup(game, inv.x, inv.y, fromChain ? 0.12 : 0.08);
      maybeDropAbility(game, inv.x, inv.y);
      burst(game, inv.x, inv.y, "#7ef0ff", 16);
      explodeAt(game, inv.x, inv.y, "cyan", fromChain ? 0.85 : 0.62);
      game.hitStop = Math.max(game.hitStop, 0.035);
      game.slowMeter = (game.slowMeter || 0) + 1;
      if (game.slowMeter >= 8) {
        game.slowMeter = 0;
        game.slowCharges = Math.min(SLOW_MAX, (game.slowCharges || 0) + 1);
      }
      noteSectorRocketDestroyed(game);
      game.events.push({ type: "kill", x: inv.x, y: inv.y, gained: gained, chain: !!fromChain });
      return true;
    }
    return false;
  }

  function splitBoulder(game, crystal) {
    crystal.alive = false;
    explodeAt(game, crystal.x, crystal.y, crystal.color, 1.05);
    popup(game, crystal.x, crystal.y - 18, "SPLIT!", "#ffd21f");
    spawnCrystal(game, {
      x: crystal.x - 16,
      y: crystal.y,
      vx: -48,
      vy: 18,
      hp: 2,
      color: crystal.color,
      r: Math.max(12, crystal.r * 0.62),
      heavy: false
    });
    spawnCrystal(game, {
      x: crystal.x + 16,
      y: crystal.y,
      vx: 48,
      vy: 16,
      hp: 2,
      color: crystal.color,
      r: Math.max(12, crystal.r * 0.62),
      heavy: false
    });
    game.events.push({ type: "split", x: crystal.x, y: crystal.y });
  }

  function damageCrystal(game, crystal, dmg) {
    if (!crystal || !crystal.alive) return false;
    crystal.hp -= dmg;
    if (crystal.hp <= 0) {
      if (crystal.split && crystal.armored) {
        splitBoulder(game, crystal);
        return true;
      }
      shatterCrystal(game, crystal);
      return true;
    }
    return false;
  }

  function shatterCrystal(game, crystal, chained) {
    if (!crystal || !crystal.alive) return { bonus: 0, hits: 0, chained: 0 };
    crystal.alive = false;
    let hits = 0;
    let chainedCount = 0;
    game.shake = 0;
    game.hitStop = Math.max(game.hitStop, 0.06);
    game.rings.push({ x: crystal.x, y: crystal.y, r: 8, max: SHOCKWAVE_RADIUS, life: 0.38, color: crystal.color });
    explodeAt(game, crystal.x, crystal.y, crystal.color, crystal.heavy || crystal.gravity ? 1.45 : 1.15);
    spawnShards(game, crystal);
    maybeDropPowerup(game, crystal.x, crystal.y, 0.55);
    maybeDropAbility(game, crystal.x, crystal.y);

    game.invaders.forEach(function (inv) {
      if (!inv.alive) return;
      if (dist(inv.x, inv.y, crystal.x, crystal.y) <= RICOCHET_RADIUS) {
        game.beams.push({
          x1: crystal.x,
          y1: crystal.y,
          x2: inv.x,
          y2: inv.y,
          life: 0.22,
          color: "#9ef7ff"
        });
        damageInvader(game, inv, 3, true);
        hits += 1;
      }
    });

    game.crystals.forEach(function (other) {
      if (!other.alive || other.id === crystal.id) return;
      if (dist(other.x, other.y, crystal.x, crystal.y) <= CHAIN_RADIUS) {
        game.beams.push({
          x1: crystal.x,
          y1: crystal.y,
          x2: other.x,
          y2: other.y,
          life: 0.24,
          color: "#ffd21f"
        });
        chainedCount += 1;
        damageCrystal(game, other, other.hp);
      }
    });

    if (game.boss && game.boss.alive && dist(game.boss.x, game.boss.y, crystal.x, crystal.y) <= RICOCHET_RADIUS + 20) {
      damageBoss(game, 3, true);
      hits += 1;
    }

    const coinBurst = 4 + hits + chainedCount;
    for (let i = 0; i < coinBurst; i += 1) spawnPickup(game, crystal.x, crystal.y, 1);
    const bonus = awardScore(game, SCORE_CRYSTAL + hits * 40 + chainedCount * 60);
    scorePopup(game, crystal.x, crystal.y, SCORE_CRYSTAL);
    addOverdrive(game, 16 + hits * 3);
    game.combo += 1 + hits;
    game.comboTimer = 1.6;
    if (chainedCount > 0 || hits >= 3) {
      popup(game, crystal.x, crystal.y - 36, "CHAIN CLEAR! +" + Math.max(500, bonus), "#ffd21f");
    } else if (crystal.gravity) {
      popup(game, crystal.x, crystal.y - 36, "GRAVITY CORE!", "#c084fc");
    }
    game.events.push({
      type: "shatter",
      x: crystal.x,
      y: crystal.y,
      bonus: bonus,
      hits: hits,
      chained: chainedCount
    });
    return { bonus: bonus, hits: hits, chained: chainedCount };
  }

  function plateWorld(boss, plate) {
    return {
      x: boss.x + Math.cos(boss.rot + plate.angle) * (boss.r + 10),
      y: boss.y + Math.sin(boss.rot + plate.angle) * (boss.r + 10)
    };
  }

  function damageBoss(game, dmg, pierce) {
    const boss = game.boss;
    if (!boss || !boss.alive) return;
    const livePlates = boss.plates.filter(function (p) { return p.alive; });
    if (livePlates.length && !pierce) {
      const plate = livePlates[0];
      plate.hp -= dmg;
      game.events.push({ type: "shield", x: boss.x, y: boss.y });
      if (plate.hp <= 0) {
        plate.alive = false;
        awardScore(game, 90);
        addOverdrive(game, 8);
        burst(game, boss.x, boss.y, "#ffd21f", 12);
      }
      return;
    }
    boss.hp -= dmg;
    if (boss.hp <= 0) {
      boss.alive = false;
      const bossGain = awardScore(game, 800);
      scorePopup(game, boss.x, boss.y, bossGain);
      addOverdrive(game, 30);
      for (let i = 0; i < 18; i += 1) spawnPickup(game, boss.x, boss.y, 2);
      explodeAt(game, boss.x, boss.y, "gold", 2.2);
      explodeAt(game, boss.x - 28, boss.y - 12, "purple", 1.4);
      explodeAt(game, boss.x + 26, boss.y + 10, "cyan", 1.4);
      game.shake = 0;
      popup(game, boss.x, boss.y - 28, "BOSS FIREWORKS!", "#ffd21f");
      game.events.push({ type: "boss-down", x: boss.x, y: boss.y });
    }
  }

  function firePlasma(game) {
    const ship = game.ship;
    const boosted = game.spreadTimer > 0;
    const spread = boosted || game.multiplier >= 8 ? 4 : game.multiplier >= 4 ? 3 : 2;
    const offsets = spread === 2 ? [-7, 7] : spread === 3 ? [-12, 0, 12] : [-16, -6, 6, 16];
    const heading = game.arena === "classic360" ? (ship.heading || 0) : 0;
    offsets.forEach(function (ox, i) {
      const fan = spread === 2 ? 0 : (i - (spread - 1) / 2) * 0.1;
      const angle = heading + fan;
      const side = game.arena === "classic360" ? ox * 0.35 : ox;
      game.bullets.push({
        x: ship.x + Math.cos(heading) * side,
        y: ship.y + Math.sin(heading) * side - (game.arena === "classic360" ? 0 : 18),
        vx: Math.sin(angle) * 720,
        vy: -Math.cos(angle) * 720,
        r: 3.4,
        alive: true
      });
    });
    game.events.push({ type: "pew" });
  }

  function fireNova(game) {
    const ship = game.ship;
    const heading = game.arena === "classic360" ? (ship.heading || 0) : 0;
    game.bullets.push({
      x: ship.x + Math.sin(heading) * 22,
      y: ship.y - Math.cos(heading) * 22,
      vx: Math.sin(heading) * 640,
      vy: -Math.cos(heading) * 640,
      r: 16,
      nova: true,
      alive: true
    });
    game.shake = 0;
    game.events.push({ type: "nova" });
  }

  function nearestTarget(game, x, y) {
    let best = null;
    let bestD = 1e9;
    game.invaders.forEach(function (inv) {
      if (!inv.alive) return;
      const d = dist(x, y, inv.x, inv.y);
      if (d < bestD) {
        bestD = d;
        best = inv;
      }
    });
    game.crystals.forEach(function (c) {
      if (!c.alive) return;
      const d = dist(x, y, c.x, c.y);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    });
    if (game.boss && game.boss.alive) {
      const d = dist(x, y, game.boss.x, game.boss.y);
      if (d < bestD) best = game.boss;
    }
    return best;
  }

  function fireHoming(game) {
    const ship = game.ship;
    game.missiles.push({
      x: ship.x,
      y: ship.y - 18,
      vx: 0,
      vy: -280,
      r: 5,
      life: 2.4,
      alive: true
    });
    game.events.push({ type: "pew" });
  }

  function fireRail(game) {
    const ship = game.ship;
    game.rails.push({
      x: ship.x,
      y: ship.y - 20,
      life: 0.16,
      alive: true
    });
    game.crystals.forEach(function (c) {
      if (c.alive && Math.abs(c.x - ship.x) < c.r + 10) damageCrystal(game, c, 2);
    });
    game.invaders.forEach(function (inv) {
      if (inv.alive && Math.abs(inv.x - ship.x) < inv.r + 10) damageInvader(game, inv, 2, true);
    });
    if (game.boss && game.boss.alive && Math.abs(game.boss.x - ship.x) < game.boss.r + 8) {
      damageBoss(game, 2, true);
    }
    game.events.push({ type: "rail" });
  }

  function fireMegaBomb(game) {
    if (!game || game.bombs <= 0 || game.status !== "playing") return false;
    game.bombs -= 1;
    game.flash = 0.32;
    game.shake = 0;
    game.hitStop = 0.08;
    explodeAt(game, game.w / 2, game.h * 0.38, "gold", 2.4);
    game.enemyShots.forEach(function (s) { s.alive = false; });
    const crystals = game.crystals.slice();
    crystals.forEach(function (c) {
      if (c.alive) shatterCrystal(game, c);
    });
    let wiped = 0;
    game.invaders.forEach(function (inv) {
      if (!inv.alive) return;
      damageInvader(game, inv, 99, true);
      wiped += 1;
    });
    if (game.boss && game.boss.alive) damageBoss(game, 8, true);
    const bonus = awardScore(game, 300 + wiped * 40);
    popup(game, game.w / 2, game.h * 0.34, "NOVA WIPE! +" + Math.max(500, bonus), "#ffd21f");
    game.events.push({ type: "mega-bomb", wiped: wiped, bonus: bonus });
    return true;
  }

  function fireTimeSlow(game) {
    if (!game || game.slowCharges <= 0 || game.status !== "playing") return false;
    game.slowCharges -= 1;
    game.timeSlow = TIME_SLOW_DURATION;
    game.rings.push({ x: game.ship.x, y: game.ship.y, r: 18, max: 160, life: 0.45, color: "slow" });
    popup(game, game.ship.x, game.ship.y - 42, "TIME-SLOW PULSE", "#7ef9ff");
    game.events.push({ type: "time-slow" });
    return true;
  }

  function remainingThreats(game) {
    const invaders = game.invaders.some(function (inv) { return inv.alive; });
    const crystals = game.crystals.some(function (c) { return c.alive; });
    const boss = game.boss && game.boss.alive;
    return invaders || crystals || boss;
  }

  function finishWave(game) {
    if (game.waveCleared) return;
    game.waveCleared = true;
    const bonus = awardScore(game, 200 + game.wave * 12);
    game.targetsLeft = 0;
    game.levelClearTimer = isSectorMode(game) ? (TUNING.LEVEL_CLEAR_AUTO_ADVANCE_SECONDS || 1.8) : 0;
    game.events.push({
      type: "wave-clear",
      wave: game.wave,
      bonus: bonus,
      boss: isBossWave(game.wave),
      score: game.score,
      banner: isSectorMode(game) ? "Level Clear" : "Level Complete!"
    });
    if (game.mode === "sector" && game.wave >= SECTOR_WAVES) {
      game.status = "victory";
    } else if (game.mode === "daily") {
      game.status = "victory";
    } else {
      game.status = "waveclear";
    }
  }

  function gameOver(game) {
    game.status = "gameover";
    game.events.push({ type: "gameover" });
  }

  function applyInput(game, input, dt) {
    const ship = game.ship;
    const inp = input || {};
    if (game.arena === "classic360") {
      ship.x = game.w / 2;
      ship.y = game.h * 0.46;
      ship.tx = ship.x;
      ship.ty = ship.y;
      if (inp.aimX != null && inp.aimY != null) {
        ship.heading = Math.atan2(inp.aimX - ship.x, ship.y - inp.aimY);
      }
      if (inp.left) ship.heading -= 2.6 * dt;
      if (inp.right) ship.heading += 2.6 * dt;
      if (inp.tiltHeading != null) {
        const target = inp.tiltHeading;
        let delta = target - ship.heading;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        ship.heading += delta * (1 - Math.exp(-8 * dt));
      }
      ship.bank = 0;
      return;
    }
    if (inp.warpX != null) {
      ship.tx = nearestLaneX(clamp(inp.warpX, 22, game.w - 22), game.w);
      ship.warp = 0.42;
      ship.dragging = false;
      game.rings.push({ x: ship.tx, y: ship.y, r: 10, max: 28, life: 0.32, color: "warp" });
    }
    if (inp.x != null) {
      const nextX = clamp(inp.x, 22, game.w - 22);
      if (Math.abs(nextX - ship.tx) >= TOUCH_DEADZONE) ship.tx = nextX;
      ship.dragging = true;
    } else if (inp.warpX == null) {
      ship.dragging = false;
    }
    if (inp.y != null && ship.dragging) {
      ship.ty = clamp(inp.y, game.h * 0.58, game.h - 92);
    } else if (!ship.dragging && ship.warp <= 0) {
      ship.ty = game.h - 86;
    }
    if (inp.left) ship.tx = clamp(ship.tx - 320 * dt, 22, game.w - 22);
    if (inp.right) ship.tx = clamp(ship.tx + 320 * dt, 22, game.w - 22);
    const follow = ship.warp > 0 ? WARP_FOLLOW : DRAG_FOLLOW;
    const prev = ship.x;
    ship.x = lerp(ship.x, ship.tx, 1 - Math.exp(-follow * dt));
    ship.y = lerp(ship.y, ship.ty, 1 - Math.exp(-9.2 * dt));
    ship.bank = lerp(ship.bank, clamp((ship.x - prev) * 0.08, -0.42, 0.42), 1 - Math.exp(-10 * dt));
    if (ship.warp > 0) ship.warp -= dt;
  }

  function tick(game, dtRaw, input) {
    if (!game || game.paused) return game;
    if (game.status === "waveclear" && isSectorMode(game) && game.wave < SECTOR_WAVES) {
      const clearDt = clamp(dtRaw || 0, 0, DT_CLAMP);
      game.levelClearTimer = Math.max(0, (game.levelClearTimer || 0) - clearDt);
      if (game.levelClearTimer <= 0) startNextWave(game);
      return game;
    }
    if (game.status !== "playing") return game;
    const dt = clamp(dtRaw || 0, 0, DT_CLAMP);
    game.events = [];
    if (game.hitStop > 0) {
      game.hitStop -= dt;
      game.particles.forEach(function (p) {
        p.life -= dt * 0.35;
        p.x += p.vx * dt * 0.2;
        p.y += p.vy * dt * 0.2;
      });
      return game;
    }
    game.time += dt;
    game.waveTime += dt;
    game.shake = 0;
    if (game.comboTimer > 0) {
      game.comboTimer -= dt;
      if (game.comboTimer <= 0) game.combo = 0;
    }
    if (game.spreadTimer > 0) game.spreadTimer -= dt;
    if (game.magnetTimer > 0) game.magnetTimer -= dt;
    if (game.novaTimer > 0) game.novaTimer -= dt;
    if (game.homingTimer > 0) game.homingTimer -= dt;
    if (game.railTimer > 0) game.railTimer -= dt;
    if (game.timeSlow > 0) game.timeSlow = Math.max(0, game.timeSlow - dt);
    if (game.flash > 0) game.flash = Math.max(0, game.flash - dt);
    if (game.scorePulse > 0) game.scorePulse = Math.max(0, game.scorePulse - dt);
    decayOverdrive(game, dt);
    applyInput(game, input, dt);
    const wdt = dt * worldScale(game);

    if (game.scriptedDrops && game.scriptedDrops.length) {
      game.scriptedDrops = game.scriptedDrops.filter(function (drop) {
        if (game.waveTime >= drop.t) {
          spawnPowerup(game, drop.x, 120, drop.kind);
          return false;
        }
        return true;
      });
    }

    game.fireCd -= dt;
    const canFire = game.autoFire !== false || game.throttleFire || game.manualFire;
    if (game.fireCd <= 0 && canFire) {
      firePlasma(game);
      if (game.homingTimer > 0) fireHoming(game);
      if (game.railTimer > 0) fireRail(game);
      const rapid = game.spreadTimer > 0 || game.multiplier >= 4;
      game.fireCd = FIRE_INTERVAL / (rapid ? 1.45 : 1);
    } else if (game.fireCd <= 0) {
      game.fireCd = 0;
    }

    game.missiles.forEach(function (m) {
      if (!m.alive) return;
      m.life -= dt;
      const target = nearestTarget(game, m.x, m.y);
      if (target) {
        const dx = target.x - m.x;
        const dy = target.y - m.y;
        const len = Math.hypot(dx, dy) || 1;
        m.vx = lerp(m.vx, (dx / len) * 340, 1 - Math.exp(-7 * dt));
        m.vy = lerp(m.vy, (dy / len) * 340, 1 - Math.exp(-7 * dt));
      }
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.life <= 0 || m.y < -24 || m.x < -24 || m.x > game.w + 24) m.alive = false;
      game.invaders.forEach(function (inv) {
        if (!m.alive || !inv.alive) return;
        if (dist(m.x, m.y, inv.x, inv.y) < m.r + inv.r) {
          damageInvader(game, inv, 2, true);
          m.alive = false;
        }
      });
      game.crystals.forEach(function (c) {
        if (!m.alive || !c.alive) return;
        if (dist(m.x, m.y, c.x, c.y) < m.r + c.r) {
          damageCrystal(game, c, 2);
          m.alive = false;
        }
      });
    });

    game.bullets.forEach(function (b) {
      if (!b.alive) return;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < -24 || b.x < -24 || b.x > game.w + 24) b.alive = false;
    });

    const sway = Math.sin(game.time * 1.8 * worldScale(game)) * (22 + game.wave);
    game.invaders.forEach(function (inv) {
      if (!inv.alive) return;
      inv.phase += wdt;
      if (inv.dive) {
        inv.x = inv.homeX + Math.sin(inv.phase * 2.6) * 42;
        inv.y += (48 + game.wave * 1.6) * wdt * ENEMY_MOVE_SCALE;
      } else {
        inv.x = inv.homeX + sway * 0.35;
        inv.y += inv.vy * wdt;
      }
      game.crystals.forEach(function (c) {
        if (!c.alive) return;
        const d = dist(inv.x, inv.y, c.x, c.y);
        if (c.gravity && d < 118 && d > 4) {
          inv.x += ((c.x - inv.x) / d) * 54 * wdt;
          inv.y += ((c.y - inv.y) / d) * 28 * wdt;
          inv.homeX += ((c.x - inv.homeX) / d) * 22 * wdt;
        } else if (d < c.r + 34) {
          const dir = inv.x >= c.x ? 1 : -1;
          inv.x += dir * 70 * wdt;
          inv.homeX += dir * 28 * wdt;
          if (inv.dive) inv.y += 18 * wdt;
        } else if (d < c.r + 70 && inv.y < c.y + 8) {
          inv.x += (inv.x < game.w / 2 ? -1 : 1) * 36 * wdt;
        }
      });
      inv.x = clamp(inv.x, 18, game.w - 18);
      inv.fireCd -= wdt;
      const liveShots = game.enemyShots.filter(function (shot) { return shot.alive; }).length;
      if (inv.fireCd <= 0 && inv.y > 40 && inv.y < game.ship.y - 80 && liveShots < maxEnemyShots(game.wave)) {
        game.enemyShots.push({
          x: inv.x,
          y: inv.y + 10,
          vx: 0,
          vy: (140 + game.wave * 3) * paceScale(game) * ENEMY_SHOT_SPEED_SCALE,
          r: 4,
          alive: true
        });
        inv.fireCd = enemyFireDelay(game);
      } else if (inv.fireCd <= 0) {
        inv.fireCd = 0.35;
      }
      if (game.arena === "classic360") {
        if (inv.y < 64) inv.y = game.h - 150;
        if (inv.y > game.h - 150) inv.y = 64;
      } else if (isSectorMode(game) && inv.y > game.h + 18) {
        inv.alive = false;
      } else if (!isSectorMode(game) && inv.y > game.ship.y - 28) {
        inv.y = 82;
        inv.homeX = inv.x;
      }
      if (inv.alive && dist(inv.x, inv.y, game.ship.x, game.ship.y) < inv.r + SHIP_R) {
        inv.alive = false;
        noteSectorRocketDestroyed(game);
        hitShip(game);
      }
    });

    game.crystals.forEach(function (c) {
      if (!c.alive) return;
      c.x += c.vx * wdt;
      c.y += c.vy * wdt;
      c.spin += wdt * (c.spinSpeed || 2.4);
      if (c.gravity) c.pull = 0.55 + Math.sin(game.time * 4) * 0.25;
      if (game.arena === "classic360") {
        if (c.x < -c.r) c.x = game.w + c.r;
        if (c.x > game.w + c.r) c.x = -c.r;
        if (c.y < 56) c.y = game.h - 140;
        if (c.y > game.h - 140) c.y = 56;
      } else {
        if (c.x < c.r || c.x > game.w - c.r) c.vx *= -1;
        const floor = Math.min(game.h * 0.58, game.ship.y - 120);
        if (c.y < 78) {
          c.y = 78;
          c.vy = Math.abs(c.vy);
        }
        if (c.y > floor) {
          c.y = floor;
          c.vy = -Math.abs(c.vy);
        }
      }
    });

    game.shards.forEach(function (shard) {
      if (!shard.alive) return;
      shard.life -= dt;
      shard.x += shard.vx * dt;
      shard.y += shard.vy * dt;
      if (shard.life <= 0 || shard.x < -20 || shard.x > game.w + 20 || shard.y < -20 || shard.y > game.h + 20) {
        shard.alive = false;
        return;
      }
      game.invaders.forEach(function (inv) {
        if (!inv.alive || !shard.alive) return;
        if (dist(shard.x, shard.y, inv.x, inv.y) < shard.r + inv.r) {
          damageInvader(game, inv, 2, true);
          const gained = awardScore(game, SCORE_SMASH);
          scorePopup(game, inv.x, inv.y - 18, gained);
          popup(game, inv.x, inv.y - 34, "ROCK SMASH!", "#ffd21f");
          game.events.push({ type: "rock-smash", x: inv.x, y: inv.y, gained: gained });
          burst(game, inv.x, inv.y, "#ffd21f", 12);
          game.shake = 0;
          shard.alive = false;
        }
      });
      game.crystals.forEach(function (c) {
        if (!c.alive || !shard.alive) return;
        if (dist(shard.x, shard.y, c.x, c.y) < shard.r + c.r) {
          damageCrystal(game, c, 1);
          shard.alive = false;
        }
      });
    });

    if (game.boss && game.boss.alive) {
      game.boss.rot += wdt * 0.9;
      game.boss.x = game.w / 2 + Math.sin(game.time * 0.7 * worldScale(game)) * 70;
    }

    game.enemyShots.forEach(function (s) {
      if (!s.alive) return;
      s.x += s.vx * wdt;
      s.y += s.vy * (game.timeSlow > 0 ? TIME_SLOW_SCALE : 1) * dt;
      if (s.y > game.h + 10) s.alive = false;
      if (dist(s.x, s.y, game.ship.x, game.ship.y) < s.r + SHIP_R) {
        s.alive = false;
        hitShip(game);
      }
    });

    game.bullets.forEach(function (b) {
      if (!b.alive) return;
      for (let i = 0; i < game.crystals.length; i += 1) {
        const c = game.crystals[i];
        if (!c.alive) continue;
        if (dist(b.x, b.y, c.x, c.y) < c.r + b.r) {
          damageCrystal(game, c, b.nova ? 3 : 1);
          if (!b.nova) b.alive = false;
          if (!b.nova) break;
        }
      }
      if (!b.alive) return;
      for (let i = 0; i < game.invaders.length; i += 1) {
        const inv = game.invaders[i];
        if (!inv.alive) continue;
        if (dist(b.x, b.y, inv.x, inv.y) < inv.r + b.r) {
          damageInvader(game, inv, b.nova ? 4 : 1, !!b.nova);
          if (!b.nova) {
            b.alive = false;
            break;
          }
        }
      }
      if (!b.alive) return;
      if (game.boss && game.boss.alive) {
        const boss = game.boss;
        let hitPlate = false;
        boss.plates.forEach(function (plate) {
          if (!plate.alive || hitPlate) return;
          const p = plateWorld(boss, plate);
          if (dist(b.x, b.y, p.x, p.y) < 14) {
            b.alive = false;
            hitPlate = true;
            plate.hp -= 1;
            game.events.push({ type: "shield", x: p.x, y: p.y });
            if (plate.hp <= 0) {
              plate.alive = false;
              awardScore(game, 90);
              addOverdrive(game, 8);
            }
          }
        });
        if (!hitPlate && dist(b.x, b.y, boss.x, boss.y) < boss.r) {
          b.alive = false;
          const open = boss.plates.every(function (p) { return !p.alive; });
          damageBoss(game, open ? 2 : 1, open);
        }
      }
    });

    const vacuum = game.magnetTimer > 0 ? 520 : game.multiplier >= 8 ? 280 : game.multiplier >= 4 ? 220 : game.multiplier >= 2 ? 140 : 90;
    game.powerups.forEach(function (p) {
      if (!p.alive) return;
      p.life -= dt;
      p.y += p.vy * dt;
      p.x += p.vx * dt;
      const d = dist(p.x, p.y, game.ship.x, game.ship.y);
      if (game.magnetTimer > 0 || d < vacuum) {
        p.x = lerp(p.x, game.ship.x, 1 - Math.exp(-10 * dt));
        p.y = lerp(p.y, game.ship.y, 1 - Math.exp(-10 * dt));
      }
      if (d < 26) {
        p.alive = false;
        applyPowerup(game, p.kind);
      }
      if (p.life <= 0 || p.y > game.h + 24) p.alive = false;
    });
    game.pickups.forEach(function (p) {
      if (!p.alive) return;
      p.life -= dt;
      p.vy += 80 * dt;
      const d = dist(p.x, p.y, game.ship.x, game.ship.y);
      if (d < vacuum || game.multiplier >= 4 || game.magnetTimer > 0) {
        p.x = lerp(p.x, game.ship.x, 1 - Math.exp(-8 * dt));
        p.y = lerp(p.y, game.ship.y, 1 - Math.exp(-8 * dt));
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      if (d < 22) {
        p.alive = false;
        game.coins += p.value;
        awardScore(game, 15 * p.value);
        game.events.push({ type: "coin", x: p.x, y: p.y });
      }
      if (p.life <= 0 || p.y > game.h + 20) p.alive = false;
    });

    game.particles.forEach(function (p) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    });
    game.beams.forEach(function (b) { b.life -= dt; });
    game.rings.forEach(function (r) {
      r.life -= dt;
      r.r = lerp(r.r, r.max, 0.18);
    });
    game.popups.forEach(function (p) {
      p.life -= dt;
      p.y -= (p.score ? 42 : 28) * dt;
    });
    (game.debris || []).forEach(function (d) {
      d.life -= dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.rot += d.spin * dt;
      d.vy += 80 * dt;
    });
    (game.rails || []).forEach(function (r) {
      r.life -= dt;
      if (r.life <= 0) r.alive = false;
    });

    game.bullets = game.bullets.filter(function (b) { return b.alive; });
    game.invaders = game.invaders.filter(function (inv) { return inv.alive; });
    game.crystals = game.crystals.filter(function (c) { return c.alive; });
    game.enemyShots = game.enemyShots.filter(function (s) { return s.alive; });
    game.pickups = game.pickups.filter(function (p) { return p.alive; });
    game.particles = game.particles.filter(function (p) { return p.life > 0; });
    game.beams = game.beams.filter(function (b) { return b.life > 0; });
    game.rings = game.rings.filter(function (r) { return r.life > 0; });
    game.shards = game.shards.filter(function (s) { return s.alive; });
    game.powerups = game.powerups.filter(function (p) { return p.alive; });
    game.popups = game.popups.filter(function (p) { return p.life > 0; });
    game.missiles = (game.missiles || []).filter(function (m) { return m.alive; });
    game.debris = (game.debris || []).filter(function (d) { return d.life > 0; });
    game.rails = (game.rails || []).filter(function (r) { return r.alive; });

    game.targetsLeft = remainingTargetCount(game);
    if (game.shield <= 0) gameOver(game);
    else if (isSectorMode(game)) {
      if (sectorLevelCleared(game)) finishWave(game);
      else updateSectorSpawns(game, dt);
    } else if (!remainingThreats(game)) finishWave(game);
    return game;
  }

  function hitShip(game) {
    if (game.barrier > 0) {
      game.barrier = 0;
      game.shake = 0;
      game.hitStop = 0.05;
      game.rings.push({ x: game.ship.x, y: game.ship.y, r: 16, max: 90, life: 0.35, color: "shield" });
      game.invaders.forEach(function (inv) {
        if (!inv.alive) return;
        if (dist(inv.x, inv.y, game.ship.x, game.ship.y) < 120) {
          inv.y -= 36;
          inv.homeX += inv.x < game.ship.x ? -18 : 18;
        }
      });
      game.enemyShots.forEach(function (s) {
        if (dist(s.x, s.y, game.ship.x, game.ship.y) < 110) s.alive = false;
      });
      popup(game, game.ship.x, game.ship.y - 40, "SHIELD BLOCK", "#5ff4ff");
      game.events.push({ type: "shield-block" });
      burst(game, game.ship.x, game.ship.y, "#5ff4ff", 18);
      return;
    }
    game.shield -= 1;
    game.shake = 0;
    game.hitStop = 0.05;
    addOverdrive(game, -18);
    game.events.push({ type: "hurt" });
    burst(game, game.ship.x, game.ship.y, "#ff6b5e", 18);
  }

  function startNextWave(game) {
    game.wave += 1;
    game.status = "playing";
    game.waveCleared = false;
    if (game.wave % 2 === 1) game.bombs = Math.min(BOMB_MAX, (game.bombs || 0) + 1);
    spawnWave(game);
    return game;
  }

  function restoreGame(saved, extras) {
    const game = createGame({
      mode: saved.mode,
      wave: saved.wave,
      date: saved.date,
      seed: saved.seed,
      score: saved.score,
      coins: saved.coins,
      best: saved.best,
      shield: saved.shield,
      overdrive: saved.overdrive,
      bombs: saved.bombs,
      slowCharges: saved.slowCharges,
      speedMode: (extras && extras.speedMode) || saved.speedMode,
      w: extras && extras.w,
      h: extras && extras.h
    });
    if (saved.shipX) {
      game.ship.x = saved.shipX;
      game.ship.tx = saved.shipX;
    }
    return game;
  }

  function pointerShipTarget(pointerY, isTouch, height) {
    const h = height || WORLD_H;
    const y = isTouch ? pointerY - TOUCH_LIFT : pointerY;
    return clamp(y, h * 0.58, h - 92);
  }

  function maybeDropAbility(game, x, y) {
    if (game.rng() > 0.16) return;
    spawnPowerup(game, x, y, game.rng() < 0.5 ? "bomb" : "slow");
  }

  return {
    STORAGE_PREFIX: STORAGE_PREFIX,
    SAVE_KEY: SAVE_KEY,
    BEST_KEY: BEST_KEY,
    SOUND_KEY: SOUND_KEY,
    SPEED_KEY: SPEED_KEY,
    CONTROL_KEY: CONTROL_KEY,
    AUTOFIRE_KEY: AUTOFIRE_KEY,
    STREAK_KEY: STREAK_KEY,
    SECTOR_WAVES: SECTOR_WAVES,
    LANES: LANES,
    WORLD_W: WORLD_W,
    WORLD_H: WORLD_H,
    SHIP_Y: SHIP_Y,
    TOUCH_LIFT: TOUCH_LIFT,
    DT_CLAMP: DT_CLAMP,
    OVERDRIVE_STEPS: OVERDRIVE_STEPS,
    RICOCHET_RADIUS: RICOCHET_RADIUS,
    CHAIN_RADIUS: CHAIN_RADIUS,
    UI_COPY: UI_COPY,
    clamp: clamp,
    hashString: hashString,
    mulberry32: mulberry32,
    todayStamp: todayStamp,
    dailySeed: dailySeed,
    unlockedSectorWaves: unlockedSectorWaves,
    isWaveUnlocked: isWaveUnlocked,
    laneX: laneX,
    nearestLaneX: nearestLaneX,
    overdriveMultiplier: overdriveMultiplier,
    overdriveIndex: overdriveIndex,
    addOverdrive: addOverdrive,
    remainingTargetCount: remainingTargetCount,
    destroyedTargetCount: destroyedTargetCount,
    TUNING: TUNING,
    maxOnScreenForLevel: maxOnScreenForLevel,
    rocketTargetForLevel: rocketTargetForLevel,
    activeEnemyShipCount: activeEnemyShipCount,
    rocketsHudText: rocketsHudText,
    activePowerupCount: activePowerupCount,
    spawnSectorGroup: spawnSectorGroup,
    updateSectorSpawns: updateSectorSpawns,
    maxEnemyShots: maxEnemyShots,
    levelShipCount: levelShipCount,
    formatPoints: formatPoints,
    invaderPoints: invaderPoints,
    isBossWave: isBossWave,
    createGame: createGame,
    spawnWave: spawnWave,
    spawnInvader: spawnInvader,
    spawnCrystal: spawnCrystal,
    shatterCrystal: shatterCrystal,
    damageInvader: damageInvader,
    damageCrystal: damageCrystal,
    tick: tick,
    firePlasma: firePlasma,
    saveRun: saveRun,
    loadRun: loadRun,
    clearRun: clearRun,
    readBest: readBest,
    writeBest: writeBest,
    getDailyStreak: getDailyStreak,
    recordDailyPlay: recordDailyPlay,
    serializeGame: serializeGame,
    restoreGame: restoreGame,
    startNextWave: startNextWave,
    pointerShipTarget: pointerShipTarget,
    remainingThreats: remainingThreats,
    waveName: waveName,
    spawnPowerup: spawnPowerup,
    applyPowerup: applyPowerup,
    fireNova: fireNova,
    fireMegaBomb: fireMegaBomb,
    fireTimeSlow: fireTimeSlow,
    fireHoming: fireHoming,
    fireRail: fireRail,
    POWERUP_KINDS: POWERUP_KINDS,
    spawnShowcaseLevel3: spawnShowcaseLevel3,
    placeClassicShip: placeClassicShip,
    SPEED_MODES: SPEED_MODES,
    SPEED_LABELS: SPEED_LABELS,
    SPEED_MULTIPLIERS: SPEED_MULTIPLIERS,
    BASE_PACE: BASE_PACE,
    ENEMY_MOVE_SCALE: ENEMY_MOVE_SCALE,
    ENEMY_SHOT_SPEED_SCALE: ENEMY_SHOT_SPEED_SCALE,
    ENEMY_FIRE_RATE_SCALE: ENEMY_FIRE_RATE_SCALE,
    SCORE_SCOUT: SCORE_SCOUT,
    SCORE_GRUNT: SCORE_GRUNT,
    SCORE_CRUISER: SCORE_CRUISER,
    SCORE_CRYSTAL: SCORE_CRYSTAL,
    SCORE_SMASH: SCORE_SMASH,
    SCORE_POPUP_LIFE: SCORE_POPUP_LIFE,
    TIME_SLOW_SCALE: TIME_SLOW_SCALE,
    CONTROL_MODES: CONTROL_MODES,
    CONTROL_LABELS: CONTROL_LABELS,
    TILT_DEADZONE: TILT_DEADZONE,
    TILT_RANGE: TILT_RANGE,
    FIRE_PITCH_ON: FIRE_PITCH_ON,
    FIRE_PITCH_OFF: FIRE_PITCH_OFF,
    normalizeSpeedMode: normalizeSpeedMode,
    speedMultiplier: speedMultiplier,
    speedLabel: speedLabel,
    nextSpeedMode: nextSpeedMode,
    readSpeedMode: readSpeedMode,
    writeSpeedMode: writeSpeedMode,
    paceScale: paceScale,
    worldScale: worldScale,
    normalizeControlMode: normalizeControlMode,
    controlLabel: controlLabel,
    nextControlMode: nextControlMode,
    readControlMode: readControlMode,
    writeControlMode: writeControlMode,
    applyTiltDeadzone: applyTiltDeadzone,
    tiltToTargetX: tiltToTargetX,
    smoothTilt: smoothTilt,
    defaultAutoFire: defaultAutoFire,
    readAutoFire: readAutoFire,
    writeAutoFire: writeAutoFire,
    calibratePitch: calibratePitch,
    pitchDelta: pitchDelta,
    updateTiltThrottle: updateTiltThrottle,
    PITCH_SMOOTH: PITCH_SMOOTH
  };
});
