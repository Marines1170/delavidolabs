const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const RRR = require(path.join(root, "rocket-rally-rumble/js/engine.js"));
const TUNING = require(path.join(root, "rocket-rally-rumble/js/tuning.js"));
const html = fs.readFileSync(path.join(root, "rocket-rally-rumble/index.html"), "utf8");
const appJs = fs.readFileSync(path.join(root, "rocket-rally-rumble/js/app.js"), "utf8");
const css = fs.readFileSync(path.join(root, "rocket-rally-rumble/css/app.css"), "utf8");
const home = fs.readFileSync(path.join(root, "index.html"), "utf8");
const privacy = fs.readFileSync(path.join(root, "privacy/index.html"), "utf8");
const support = fs.readFileSync(path.join(root, "support.html"), "utf8");

function memoryStorage() {
  const store = {};
  return {
    getItem(key) { return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null; },
    setItem(key, value) { store[key] = String(value); },
    removeItem(key) { delete store[key]; }
  };
}

describe("Rocket Rally Rumble", () => {
  it("unlocks all 50 Sector Waves by default", () => {
    const waves = RRR.unlockedSectorWaves();
    assert.equal(waves.length, 50);
    assert.deepEqual(waves, Array.from({ length: 50 }, (_, i) => i + 1));
    for (let wave = 1; wave <= 50; wave += 1) {
      assert.equal(RRR.isWaveUnlocked(wave), true);
    }
    assert.match(html, /All 50 waves unlocked/);
    assert.match(appJs, /unlockedSectorWaves/);
    assert.match(home, /rocket-rally-rumble/);
    assert.match(home, /Rocket Rally Rumble/);
    assert.match(html, /data-copy-year>2027</);
    assert.match(appJs, /getFullYear\(\)/);
    assert.match(home, /data-copy-year>2027</);
    assert.match(privacy, /data-copy-year>2027</);
    assert.match(support, /data-copy-year>2027</);
    assert.doesNotMatch(home, /&copy; 2026 Delavido Labs LLC/);
  });

  it("awards a crystal ricochet chain-clear bonus and damages nearby targets", () => {
    const game = RRR.createGame({ mode: "sector", wave: 1, seed: 7, skipSpawn: true, w: 375, h: 640 });
    game.invaders = [];
    game.crystals = [];
    const near = RRR.spawnInvader(game, { kind: "grunt", x: 120, y: 140, hp: 1 });
    const far = RRR.spawnInvader(game, { kind: "grunt", x: 330, y: 40, hp: 1 });
    const crystal = RRR.spawnCrystal(game, { x: 110, y: 150, hp: 1, color: "cyan", r: 16 });
    const chained = RRR.spawnCrystal(game, { x: 150, y: 168, hp: 2, color: "gold", r: 16 });
    const scoreBefore = game.score;
    const result = RRR.shatterCrystal(game, crystal);
    assert.equal(crystal.alive, false);
    assert.equal(near.alive, false);
    assert.equal(far.alive, true);
    assert.ok(result.bonus > 0);
    assert.ok(result.hits >= 1);
    assert.ok(game.score > scoreBefore);
    assert.ok(game.coins >= 0);
    assert.ok(game.pickups.length >= 4);
    assert.ok(result.chained >= 1 || chained.alive === false || chained.hp < 2);
  });

  it("progresses Overdrive multipliers 1× → 2× → 4× → 8×", () => {
    const game = RRR.createGame({ mode: "endless", wave: 1, seed: 3, skipSpawn: true });
    assert.equal(game.multiplier, 1);
    RRR.addOverdrive(game, 28);
    assert.equal(game.multiplier, 2);
    RRR.addOverdrive(game, 30);
    assert.equal(game.multiplier, 4);
    RRR.addOverdrive(game, 30);
    assert.equal(game.multiplier, 8);
    assert.deepEqual(RRR.OVERDRIVE_STEPS, [1, 2, 4, 8]);
  });

  it("uses a deterministic Daily Rumble seed and increments the local streak", () => {
    const a = RRR.dailySeed("2026-12-24");
    const b = RRR.dailySeed("2026-12-24");
    const c = RRR.dailySeed("2026-12-25");
    assert.equal(a, b);
    assert.notEqual(a, c);
    const gameA = RRR.createGame({ mode: "daily", date: "2026-12-24", seed: a });
    const gameB = RRR.createGame({ mode: "daily", date: "2026-12-24", seed: b });
    assert.equal(gameA.invaders[0].x, gameB.invaders[0].x);
    assert.equal(gameA.crystals[0].color, gameB.crystals[0].color);
    const storage = memoryStorage();
    assert.equal(RRR.recordDailyPlay(storage, "2026-12-24"), 1);
    assert.equal(RRR.recordDailyPlay(storage, "2026-12-24"), 1);
    assert.equal(RRR.recordDailyPlay(storage, "2026-12-25"), 2);
    assert.equal(RRR.getDailyStreak(storage), 2);
    assert.equal(RRR.recordDailyPlay(storage, "2026-12-27"), 1);
  });

  it("auto-saves and restores an in-progress run", () => {
    const storage = memoryStorage();
    const game = RRR.createGame({ mode: "sector", wave: 4, seed: 11, score: 420, coins: 9 });
    game.score = 420;
    game.coins = 9;
    game.ship.x = 188;
    assert.equal(RRR.saveRun(storage, game), true);
    const loaded = RRR.loadRun(storage);
    assert.ok(loaded);
    assert.equal(loaded.score, 420);
    assert.equal(loaded.coins, 9);
    assert.equal(loaded.wave, 4);
    assert.equal(loaded.mode, "sector");
    const restored = RRR.restoreGame(loaded, { w: 375, h: 812 });
    assert.equal(restored.score, 420);
    assert.equal(restored.wave, 4);
    RRR.clearRun(storage);
    assert.equal(RRR.loadRun(storage), null);
  });

  it("uses Continue and Exit, never Home or Play Again", () => {
    const blob = html + "\n" + appJs;
    assert.match(html, />Continue</);
    assert.match(html, />Exit</);
    assert.match(html, /Share Score/);
    assert.match(html, /More from Delavido Labs/);
    assert.match(html, /Privacy Policy/);
    assert.match(html, /Support/);
    assert.doesNotMatch(blob, /Play Again/);
    assert.doesNotMatch(html, />Home</);
    assert.doesNotMatch(appJs, /Play Again/);
    assert.match(css, /padding:\s*max\(10px,\s*env\(safe-area-inset-top/);
    assert.match(privacy, /Rocket Rally Rumble/);
  });

  it("splits shattered asteroids into shards that rock-smash invaders", () => {
    const game = RRR.createGame({ mode: "sector", wave: 1, seed: 9, skipSpawn: true, w: 375, h: 812 });
    const inv = RRR.spawnInvader(game, { kind: "grunt", x: 180, y: 160, hp: 1 });
    const crystal = RRR.spawnCrystal(game, { x: 180, y: 200, hp: 1, color: "gold", r: 20, heavy: true });
    RRR.shatterCrystal(game, crystal);
    assert.ok(game.shards.length >= 4);
    const scoreBefore = game.score;
    for (let i = 0; i < 20; i += 1) RRR.tick(game, 0.05, {});
    assert.ok(game.score >= scoreBefore);
    assert.ok(inv.alive === false || game.events.some((ev) => ev.type === "rock-smash") || game.popups.some((p) => p.text === "ROCK SMASH!") || game.score > scoreBefore);
  });

  it("drops and applies Spread, Nova, Shield, and Magnet power-ups", () => {
    const game = RRR.createGame({ mode: "sector", wave: 2, seed: 4, skipSpawn: true, w: 375, h: 812 });
    RRR.applyPowerup(game, "spread");
    assert.ok(game.spreadTimer > 0);
    RRR.applyPowerup(game, "shield");
    assert.equal(game.barrier, 1);
    assert.equal(game.spreadTimer, 0);
    RRR.applyPowerup(game, "magnet");
    assert.ok(game.magnetTimer > 0);
    assert.equal(game.barrier, 0);
    RRR.applyPowerup(game, "nova");
    assert.ok(game.bullets.some((b) => b.nova));
    assert.equal(game.magnetTimer, 0);
  });

  it("makes Level 1 and Level 2 distinct showcase layouts", () => {
    const level1 = RRR.createGame({ mode: "sector", wave: 1, seed: 1, w: 375, h: 812 });
    const level2 = RRR.createGame({ mode: "sector", wave: 2, seed: 1, w: 375, h: 812 });
    assert.equal(level1.waveTitle, "Asteroid Ambush");
    assert.equal(level2.waveTitle, "Meteor Crossfire");
    assert.ok(level1.invaders.length >= 2 && level1.invaders.length <= 4);
    assert.ok(level1.crystals.length >= 3 && level1.crystals.length <= 4);
    assert.ok(level2.invaders.length >= 2 && level2.invaders.length <= 4);
    assert.ok(level2.crystals.length > level1.crystals.length);
    assert.ok(level1.scriptedDrops.some((d) => d.kind === "spread"));
    assert.ok(level1.scriptedDrops.some((d) => d.kind === "shield"));
    assert.ok(level2.scriptedDrops.some((d) => d.kind === "nova"));
    assert.notEqual(level1.invaders.length, 0);
    assert.notEqual(level2.crystals[0].x, level1.crystals[0].x);
  });

  it("exposes Relaxed / Normal / Fast speed multipliers and a calmer default pace", () => {
    assert.deepEqual(RRR.SPEED_MODES, ["relaxed", "normal", "fast"]);
    assert.equal(RRR.speedMultiplier("relaxed"), 0.68);
    assert.equal(RRR.speedMultiplier("normal"), 1);
    assert.equal(RRR.speedMultiplier("fast"), 1.38);
    assert.equal(RRR.speedMultiplier("nope"), 1);
    assert.ok(RRR.BASE_PACE >= 0.5 && RRR.BASE_PACE <= 0.55);
    const normal = RRR.createGame({ mode: "sector", wave: 4, seed: 2, speedMode: "normal", skipSpawn: true });
    const relaxed = RRR.createGame({ mode: "sector", wave: 4, seed: 2, speedMode: "relaxed", skipSpawn: true });
    const fast = RRR.createGame({ mode: "sector", wave: 4, seed: 2, speedMode: "fast", skipSpawn: true });
    assert.equal(RRR.paceScale(normal), RRR.BASE_PACE);
    assert.ok(Math.abs(RRR.paceScale(relaxed) - RRR.BASE_PACE * 0.68) < 1e-9);
    assert.ok(Math.abs(RRR.paceScale(fast) - RRR.BASE_PACE * 1.38) < 1e-9);
    assert.ok(RRR.paceScale(normal) <= 0.55);
    assert.equal(RRR.nextSpeedMode("relaxed"), "normal");
    assert.equal(RRR.nextSpeedMode("normal"), "fast");
    assert.equal(RRR.nextSpeedMode("fast"), "relaxed");
  });

  it("persists Speed Control in localStorage and exposes HUD cycling", () => {
    const storage = memoryStorage();
    assert.equal(RRR.readSpeedMode(storage), "normal");
    assert.equal(RRR.writeSpeedMode(storage, "relaxed"), "relaxed");
    assert.equal(RRR.readSpeedMode(storage), "relaxed");
    assert.equal(storage.getItem(RRR.SPEED_KEY), "relaxed");
    RRR.writeSpeedMode(storage, "fast");
    assert.equal(RRR.readSpeedMode(storage), "fast");
    assert.match(html, /Speed Control/);
    assert.match(html, /data-speed="relaxed"/);
    assert.match(html, /data-speed="normal"/);
    assert.match(html, /data-speed="fast"/);
    assert.match(html, /id="hud-speed"/);
    assert.match(html, /id="pause-speed"/);
    assert.match(appJs, /cycleSpeedMode/);
    assert.match(appJs, /nextSpeedMode/);
    assert.match(css, /\.hud-pill/);
  });

  it("switches Touch / Tilt / Buttons steer modes and persists the choice", () => {
    assert.deepEqual(RRR.CONTROL_MODES, ["touch", "tilt", "buttons"]);
    assert.equal(RRR.nextControlMode("touch"), "tilt");
    assert.equal(RRR.nextControlMode("tilt"), "buttons");
    assert.equal(RRR.nextControlMode("buttons"), "touch");
    const storage = memoryStorage();
    assert.equal(RRR.readControlMode(storage), "touch");
    assert.equal(RRR.writeControlMode(storage, "buttons"), "buttons");
    assert.equal(RRR.readControlMode(storage), "buttons");
    assert.equal(storage.getItem(RRR.CONTROL_KEY), "buttons");
    assert.match(html, /Steer Control/);
    assert.match(html, /data-steer="touch"/);
    assert.match(html, /data-steer="tilt"/);
    assert.match(html, /data-steer="buttons"/);
    assert.match(html, /id="hud-steer"/);
    assert.match(html, /id="btn-left"/);
    assert.match(html, /id="btn-right"/);
    assert.match(appJs, /requestPermission/);
    assert.match(appJs, /Tilt not available on this device — using Touch/);
  });

  it("applies tilt dead-zone, smoothing, and full-sweep steering math", () => {
    assert.equal(RRR.TILT_DEADZONE, 3);
    assert.equal(RRR.TILT_RANGE, 22);
    assert.equal(RRR.applyTiltDeadzone(0), 0);
    assert.equal(RRR.applyTiltDeadzone(2.9), 0);
    assert.equal(RRR.applyTiltDeadzone(-3), 0);
    assert.equal(RRR.applyTiltDeadzone(8), 5);
    assert.equal(RRR.applyTiltDeadzone(-10), -7);
    const mid = RRR.tiltToTargetX(0, 375);
    const left = RRR.tiltToTargetX(-22, 375);
    const right = RRR.tiltToTargetX(22, 375);
    assert.ok(Math.abs(mid - 187.5) < 1);
    assert.ok(left < mid);
    assert.ok(right > mid);
    assert.equal(RRR.tiltToTargetX(-40, 375), left);
    const stepped = RRR.smoothTilt(0, 20, 0.016);
    assert.ok(stepped > 0 && stepped < 20);
    const later = RRR.smoothTilt(stepped, 20, 0.05);
    assert.ok(later > stepped && later < 20);
  });

  it("calibrates tilt-throttle pitch and fires with hysteresis", () => {
    assert.equal(RRR.FIRE_PITCH_ON, -6);
    assert.ok(RRR.FIRE_PITCH_OFF > RRR.FIRE_PITCH_ON);
    const rest = RRR.calibratePitch(48);
    assert.equal(rest, 48);
    assert.equal(RRR.pitchDelta(48, rest), 0);
    assert.equal(RRR.pitchDelta(41, rest), -7);
    assert.equal(RRR.updateTiltThrottle(false, -5.9), false);
    assert.equal(RRR.updateTiltThrottle(false, -6), true);
    assert.equal(RRR.updateTiltThrottle(true, -4), true);
    assert.equal(RRR.updateTiltThrottle(true, -3.2), false);
    assert.equal(RRR.updateTiltThrottle(true, 0), false);
    const storage = memoryStorage();
    assert.equal(RRR.defaultAutoFire("tilt"), false);
    assert.equal(RRR.defaultAutoFire("touch"), true);
    assert.equal(RRR.readAutoFire(storage, "tilt"), false);
    RRR.writeAutoFire(storage, true);
    assert.equal(RRR.readAutoFire(storage, "tilt"), true);
    const game = RRR.createGame({ mode: "sector", wave: 1, seed: 5, skipSpawn: true, autoFire: false, w: 375, h: 812 });
    RRR.spawnInvader(game, { kind: "grunt", x: 180, y: 80, hp: 8 });
    game.throttleFire = false;
    RRR.tick(game, 0.05, {});
    assert.equal(game.bullets.length, 0);
    game.throttleFire = true;
    RRR.tick(game, 0.05, {});
    assert.ok(game.bullets.length > 0);
    assert.match(html, /Auto-Fire/);
    assert.match(html, /Recenter/);
    assert.match(html, /Tilt Throttle/);
    assert.match(appJs, /beta/);
  });

  it("fires Mega-Bomb and Time-Slow Pulse special abilities", () => {
    const game = RRR.createGame({ mode: "sector", wave: 1, seed: 8, w: 375, h: 812 });
    assert.equal(game.bombs, 1);
    const invaders = game.invaders.length;
    const crystals = game.crystals.length;
    assert.ok(invaders > 0 && crystals > 0);
    assert.equal(RRR.fireMegaBomb(game), true);
    assert.equal(game.bombs, 0);
    assert.equal(game.invaders.filter((inv) => inv.alive).length, 0);
    assert.ok(game.score > 0);
    assert.equal(game.status, "playing");
    game.slowCharges = 1;
    game.status = "playing";
    assert.equal(RRR.fireTimeSlow(game), true);
    assert.equal(game.timeSlow, 5);
    assert.equal(RRR.TIME_SLOW_SCALE, 0.42);
    assert.ok(RRR.worldScale(game) < RRR.paceScale(game));
    assert.match(html, /Mega-Bomb/);
    assert.match(html, /Time-Slow Pulse/);
  });

  it("adds Homing Missiles, Piercing Rail-Laser, gravity cores, and splitting boulders", () => {
    assert.ok(RRR.POWERUP_KINDS.includes("homing"));
    assert.ok(RRR.POWERUP_KINDS.includes("rail"));
    const game = RRR.createGame({ mode: "sector", wave: 1, seed: 1, w: 375, h: 812 });
    assert.ok(game.crystals.some((c) => c.gravity));
    assert.ok(game.crystals.some((c) => c.armored && c.split));
    RRR.applyPowerup(game, "homing");
    assert.ok(game.homingTimer > 0);
    RRR.applyPowerup(game, "rail");
    assert.equal(game.homingTimer, 0);
    assert.ok(game.railTimer > 0);
    assert.equal(RRR.activePowerupCount(game), 1);
    const armored = game.crystals.find((c) => c.armored && c.split);
    const before = game.crystals.length;
    RRR.damageCrystal(game, armored, 99);
    assert.ok(game.crystals.length >= before);
    assert.match(html, /Homing/);
    assert.match(html, /Rail/);
  });

  it("keeps explosions loud without applying camera shake", () => {
    const game = RRR.createGame({ mode: "sector", wave: 1, seed: 3, w: 375, h: 680 });
    const crystal = game.crystals[0];
    RRR.shatterCrystal(game, crystal);
    assert.equal(game.shake, 0);
    RRR.fireMegaBomb(game);
    assert.equal(game.shake, 0);
    RRR.tick(game, 0.05, {});
    assert.equal(game.shake, 0);
    assert.doesNotMatch(appJs, /Math\.random\(\) - 0\.5\) \* g\.shake/);
  });

  it("adds Level 3 360° Asteroid Core with a centered rotating ship", () => {
    const level3 = RRR.createGame({ mode: "sector", wave: 3, seed: 1, w: 375, h: 680 });
    assert.equal(level3.waveTitle, "360° Asteroid Core");
    assert.equal(level3.arena, "classic360");
    assert.ok(Math.abs(level3.ship.x - 187.5) < 1);
    assert.ok(level3.ship.y > 200 && level3.ship.y < 420);
    assert.ok(level3.invaders.length >= 2 && level3.invaders.length <= 4);
    assert.ok(level3.crystals.length >= 6);
    const incoming = level3.crystals.concat(level3.invaders);
    const leftish = incoming.some((c) => c.x < 80);
    const rightish = incoming.some((c) => c.x > 295);
    assert.ok(leftish && rightish);
    RRR.tick(level3, 0.05, { right: true });
    assert.ok(level3.ship.heading > 0);
    assert.match(html, /FIRE LASER/);
    assert.match(html, /id="control-strip"/);
    assert.match(html, /id="joy-pad"/);
    assert.match(css, /#app\.playing #playfield/);
  });

  it("lets the FIRE LASER button shoot when Auto-Fire is off", () => {
    const game = RRR.createGame({ mode: "sector", wave: 1, seed: 6, skipSpawn: true, autoFire: false, w: 375, h: 680 });
    RRR.spawnInvader(game, { kind: "grunt", x: 180, y: 90, hp: 8 });
    game.manualFire = false;
    RRR.tick(game, 0.05, {});
    assert.equal(game.bullets.length, 0);
    game.manualFire = true;
    RRR.tick(game, 0.05, {});
    assert.ok(game.bullets.length > 0);
  });

  it("slows enemy ships and fire, caps early shots, and keeps formations spacious", () => {
    assert.ok(RRR.ENEMY_MOVE_SCALE >= 0.6 && RRR.ENEMY_MOVE_SCALE <= 0.65);
    assert.ok(RRR.ENEMY_SHOT_SPEED_SCALE >= 0.6 && RRR.ENEMY_SHOT_SPEED_SCALE <= 0.65);
    assert.ok(RRR.ENEMY_FIRE_RATE_SCALE >= 0.5 && RRR.ENEMY_FIRE_RATE_SCALE <= 0.6);
    assert.equal(RRR.maxEnemyShots(1), 2);
    assert.equal(RRR.maxEnemyShots(2), 2);
    assert.equal(RRR.maxEnemyShots(3), 2);
    const level1 = RRR.createGame({ mode: "sector", wave: 1, seed: 2, w: 375, h: 680 });
    const level2 = RRR.createGame({ mode: "sector", wave: 2, seed: 2, w: 375, h: 680 });
    const level4 = RRR.createGame({ mode: "sector", wave: 4, seed: 2, w: 375, h: 680 });
    const later = RRR.createGame({ mode: "sector", wave: 20, seed: 2, w: 375, h: 680 });
    assert.ok(level1.invaders.length >= 2 && level1.invaders.length <= 4);
    assert.ok(level2.invaders.length >= 2 && level2.invaders.length <= 4);
    assert.ok(level4.invaders.length >= 2 && level4.invaders.length <= 4);
    assert.ok(later.invaders.length <= RRR.maxOnScreenForLevel(20));
    assert.ok(level1.invaders[0].vy < 8);
    const shotGame = RRR.createGame({ mode: "sector", wave: 1, seed: 8, skipSpawn: true, w: 375, h: 680 });
    for (let i = 0; i < 8; i += 1) {
      const inv = RRR.spawnInvader(shotGame, { kind: "grunt", x: 60 + i * 32, y: 100, hp: 4, phase: 0 });
      inv.fireCd = 0;
    }
    for (let i = 0; i < 6; i += 1) RRR.tick(shotGame, 0.05, {});
    assert.ok(shotGame.enemyShots.length <= 2);
    if (shotGame.enemyShots[0]) {
      assert.ok(shotGame.enemyShots[0].vy < 90);
    }
    assert.match(html, /id="hud-score"/);
    assert.match(html, /POINTS/);
    assert.match(html, /id="hud-targets"/);
    assert.match(css, /\.points-pill/);
  });

  it("awards points for each destroyed target and completes the level when none remain", () => {
    const game = RRR.createGame({ mode: "sector", wave: 1, seed: 12, skipSpawn: true, w: 375, h: 680 });
    const scout = RRR.spawnInvader(game, { kind: "scout", x: 120, y: 90, hp: 1 });
    const cruiser = RRR.spawnInvader(game, { kind: "cruiser", x: 220, y: 90, hp: 1 });
    cruiser.shield = 0;
    game.targetsTotal = 2;
    game.rocketTarget = 2;
    const before = game.score;
    RRR.damageInvader(game, scout, 9, true);
    assert.ok(game.score >= before + 100);
    assert.ok(game.popups.some((p) => p.score && /\+100/.test(p.text)));
    RRR.tick(game, 0.05, {});
    assert.equal(game.status, "playing");
    assert.equal(RRR.remainingTargetCount(game), 1);
    RRR.damageInvader(game, cruiser, 9, true);
    assert.ok(game.popups.some((p) => p.score && /\+150/.test(p.text)));
    for (let i = 0; i < 4; i += 1) RRR.tick(game, 0.05, {});
    assert.equal(game.waveCleared, true);
    assert.equal(game.status, "waveclear");
    assert.equal(game.reinforceCount || 0, 0);
    RRR.startNextWave(game);
    assert.equal(game.wave, 2);
    assert.equal(game.status, "playing");
    assert.ok(game.invaders.length >= 2 && game.invaders.length <= 4);
    assert.match(html, /Level Clear/);
    assert.match(appJs, /Points earned/);
  });

  it("awards crystal smash points and still completes Daily and Endless levels", () => {
    const crystalGame = RRR.createGame({ mode: "sector", wave: 1, seed: 5, skipSpawn: true, w: 375, h: 680 });
    const crystal = RRR.spawnCrystal(crystalGame, { x: 180, y: 160, hp: 1, color: "gold", r: 18 });
    const before = crystalGame.score;
    RRR.shatterCrystal(crystalGame, crystal);
    assert.ok(crystalGame.score >= before + 250);
    assert.ok(crystalGame.popups.some((p) => p.score && /\+250/.test(p.text)));
    const daily = RRR.createGame({ mode: "daily", date: "2026-12-24", seed: 4, skipSpawn: true, w: 375, h: 680 });
    const dailyInv = RRR.spawnInvader(daily, { kind: "grunt", x: 160, y: 100, hp: 1 });
    RRR.damageInvader(daily, dailyInv, 9, true);
    for (let i = 0; i < 4; i += 1) RRR.tick(daily, 0.05, {});
    assert.equal(daily.waveCleared, true);
    assert.equal(daily.status, "victory");
    const endless = RRR.createGame({ mode: "endless", wave: 1, seed: 6, skipSpawn: true, w: 375, h: 680 });
    const endlessInv = RRR.spawnInvader(endless, { kind: "scout", x: 170, y: 110, hp: 1 });
    RRR.damageInvader(endless, endlessInv, 9, true);
    for (let i = 0; i < 4; i += 1) RRR.tick(endless, 0.05, {});
    assert.equal(endless.status, "waveclear");
    RRR.startNextWave(endless);
    assert.equal(endless.wave, 2);
    assert.equal(endless.status, "playing");
  });

  it("ends the run immediately if all lives are lost before the level is cleared", () => {
    const game = RRR.createGame({ mode: "sector", wave: 2, seed: 9, skipSpawn: true, w: 375, h: 680 });
    RRR.spawnInvader(game, { kind: "grunt", x: 180, y: 90, hp: 4 });
    game.shield = 0;
    RRR.tick(game, 0.05, {});
    assert.equal(game.status, "gameover");
    assert.equal(game.waveCleared, false);
  });

  it("exposes Sector Waves tuning knobs from tuning.js", () => {
    for (let level = 1; level <= 5; level += 1) {
      assert.equal(TUNING.maxOnScreenForLevel(level), 4);
      assert.equal(RRR.maxOnScreenForLevel(level), 4);
    }
    assert.equal(TUNING.maxOnScreenForLevel(50), 8);
    assert.equal(TUNING.rocketTargetForLevel(1), 10);
    assert.equal(TUNING.rocketTargetForLevel(50), 40);
    assert.equal(TUNING.GROUP_SIZE_MIN, 2);
    assert.equal(TUNING.GROUP_SIZE_MAX, 4);
    assert.equal(TUNING.GROUP_BREAK_SECONDS, 2);
    assert.equal(TUNING.MAX_ACTIVE_POWERUPS, 1);
    assert.equal(TUNING.LEVEL_CLEAR_AUTO_ADVANCE_SECONDS, 1.8);
    let previousCap = TUNING.maxOnScreenForLevel(1);
    let previousTarget = TUNING.rocketTargetForLevel(1);
    for (let level = 2; level <= 50; level += 1) {
      const cap = TUNING.maxOnScreenForLevel(level);
      const target = TUNING.rocketTargetForLevel(level);
      assert.ok(cap >= previousCap);
      assert.ok(target >= previousTarget);
      previousCap = cap;
      previousTarget = target;
    }
    assert.match(html, /js\/tuning\.js/);
    assert.match(html, /Rockets 0\/10/);
  });

  it("never exceeds maxOnScreenForLevel active enemy ships in Sector Waves", () => {
    for (const level of [1, 5, 12, 25, 50]) {
      const game = RRR.createGame({ mode: "sector", wave: level, seed: 21, autoFire: false, w: 375, h: 812 });
      const cap = TUNING.maxOnScreenForLevel(level);
      assert.ok(game.invaders.length <= cap);
      for (let step = 0; step < 80; step += 1) {
        game.invaders.forEach((inv) => {
          if (inv.alive) RRR.damageInvader(game, inv, 99, true);
        });
        RRR.tick(game, 0.05, {});
        assert.ok(RRR.activeEnemyShipCount(game) <= cap);
        if (game.status !== "playing") break;
      }
    }
  });

  it("spawns Sector Wave rockets in groups of 2–4 with a 2s break", () => {
    const game = RRR.createGame({ mode: "sector", wave: 1, seed: 17, autoFire: false, w: 375, h: 812 });
    assert.ok(game.lastGroupSize >= TUNING.GROUP_SIZE_MIN && game.lastGroupSize <= TUNING.GROUP_SIZE_MAX);
    assert.equal(game.invaders.length, game.lastGroupSize);
    game.invaders.forEach((inv) => RRR.damageInvader(game, inv, 99, true));
    for (let i = 0; i < 4; i += 1) RRR.tick(game, 0.05, {});
    assert.equal(RRR.activeEnemyShipCount(game), 0);
    const breakStarted = game.groupBreakTimer;
    assert.ok(breakStarted > 1.8);
    for (let i = 0; i < 30; i += 1) RRR.tick(game, 0.05, {});
    assert.equal(RRR.activeEnemyShipCount(game), 0);
    for (let i = 0; i < 12; i += 1) RRR.tick(game, 0.05, {});
    assert.ok(game.lastGroupSize >= TUNING.GROUP_SIZE_MIN && game.lastGroupSize <= TUNING.GROUP_SIZE_MAX);
    assert.ok(RRR.activeEnemyShipCount(game) >= TUNING.GROUP_SIZE_MIN);
    assert.ok(RRR.activeEnemyShipCount(game) <= TUNING.maxOnScreenForLevel(1));
  });

  it("keeps only one active power-up at a time in Sector Waves", () => {
    const game = RRR.createGame({ mode: "sector", wave: 2, seed: 4, skipSpawn: true, w: 375, h: 812 });
    RRR.applyPowerup(game, "spread");
    RRR.applyPowerup(game, "homing");
    RRR.applyPowerup(game, "rail");
    RRR.applyPowerup(game, "shield");
    assert.equal(RRR.activePowerupCount(game), 1);
    assert.equal(game.barrier, 1);
    assert.equal(game.spreadTimer, 0);
    assert.equal(game.homingTimer, 0);
    assert.equal(game.railTimer, 0);
    const endless = RRR.createGame({ mode: "endless", wave: 1, seed: 4, skipSpawn: true, w: 375, h: 812 });
    RRR.applyPowerup(endless, "spread");
    RRR.applyPowerup(endless, "homing");
    RRR.applyPowerup(endless, "rail");
    assert.ok(endless.spreadTimer > 0);
    assert.ok(endless.homingTimer > 0);
    assert.ok(endless.railTimer > 0);
  });

  it("triggers Level Clear at the rocket target and auto-advances to the next level", () => {
    const game = RRR.createGame({ mode: "sector", wave: 1, seed: 12, autoFire: false, w: 375, h: 812 });
    assert.equal(game.rocketTarget, 10);
    assert.equal(RRR.rocketsHudText(game), "Rockets 0/10");
    let guard = 0;
    while (game.rocketsDestroyed < game.rocketTarget && guard < 400) {
      game.invaders.forEach((inv) => {
        if (inv.alive) RRR.damageInvader(game, inv, 99, true);
      });
      RRR.tick(game, 0.05, {});
      guard += 1;
    }
    for (let i = 0; i < 4; i += 1) RRR.tick(game, 0.05, {});
    assert.ok(game.rocketsDestroyed >= 10);
    assert.equal(game.waveCleared, true);
    assert.equal(game.status, "waveclear");
    assert.ok(game.events.some((ev) => ev.type === "wave-clear" && ev.banner === "Level Clear") || game.levelClearTimer > 0);
    assert.match(appJs, /Level Clear/);
    const waveBefore = game.wave;
    for (let i = 0; i < 20; i += 1) RRR.tick(game, 0.05, {});
    assert.equal(game.wave, waveBefore);
    assert.equal(game.status, "waveclear");
    for (let i = 0; i < 20; i += 1) RRR.tick(game, 0.05, {});
    assert.equal(game.wave, waveBefore + 1);
    assert.equal(game.status, "playing");
    assert.equal(game.rocketTarget, TUNING.rocketTargetForLevel(2));
    assert.equal(RRR.rocketsHudText(game), "Rockets 0/" + game.rocketTarget);
  });

  it("leaves Endless Hyper-Run spawning and stacking unchanged", () => {
    const endless = RRR.createGame({ mode: "endless", wave: 1, seed: 6, w: 375, h: 812 });
    assert.equal(endless.invaders.length, 8);
    assert.ok(endless.crystals.length >= 3);
    RRR.applyPowerup(endless, "spread");
    RRR.applyPowerup(endless, "shield");
    assert.ok(endless.spreadTimer > 0);
    assert.equal(endless.barrier, 1);
    endless.invaders.forEach((inv) => RRR.damageInvader(endless, inv, 99, true));
    endless.crystals.forEach((crystal) => {
      crystal.split = false;
      crystal.armored = false;
      RRR.damageCrystal(endless, crystal, 99);
    });
    for (let i = 0; i < 6; i += 1) RRR.tick(endless, 0.05, {});
    assert.equal(endless.status, "waveclear");
    for (let i = 0; i < 50; i += 1) RRR.tick(endless, 0.05, {});
    assert.equal(endless.status, "waveclear");
    assert.equal(endless.wave, 1);
    RRR.startNextWave(endless);
    assert.equal(endless.wave, 2);
    assert.equal(endless.status, "playing");
    assert.match(html, /Endless Hyper-Run/);
    assert.match(html, /FIRE LASER/);
    assert.match(html, /id="control-strip"/);
    assert.match(html, /POINTS/);
  });
});
