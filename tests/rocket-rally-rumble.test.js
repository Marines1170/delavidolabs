const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const RRR = require(path.join(root, "rocket-rally-rumble/js/engine.js"));
const html = fs.readFileSync(path.join(root, "rocket-rally-rumble/index.html"), "utf8");
const appJs = fs.readFileSync(path.join(root, "rocket-rally-rumble/js/app.js"), "utf8");
const css = fs.readFileSync(path.join(root, "rocket-rally-rumble/css/app.css"), "utf8");
const home = fs.readFileSync(path.join(root, "index.html"), "utf8");
const privacy = fs.readFileSync(path.join(root, "privacy/index.html"), "utf8");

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
    RRR.applyPowerup(game, "magnet");
    assert.ok(game.magnetTimer > 0);
    RRR.applyPowerup(game, "nova");
    assert.ok(game.bullets.some((b) => b.nova));
  });

  it("makes Level 1 and Level 2 distinct showcase layouts", () => {
    const level1 = RRR.createGame({ mode: "sector", wave: 1, seed: 1, w: 375, h: 812 });
    const level2 = RRR.createGame({ mode: "sector", wave: 2, seed: 1, w: 375, h: 812 });
    assert.equal(level1.waveTitle, "Asteroid Ambush");
    assert.equal(level2.waveTitle, "Meteor Crossfire");
    assert.ok(level1.crystals.length >= 3);
    assert.ok(level2.crystals.length > level1.crystals.length);
    assert.ok(level1.scriptedDrops.some((d) => d.kind === "spread"));
    assert.ok(level1.scriptedDrops.some((d) => d.kind === "shield"));
    assert.ok(level2.scriptedDrops.some((d) => d.kind === "nova"));
    assert.notEqual(level1.invaders.length, 0);
    assert.notEqual(level2.invaders[0].x, level1.invaders[0].x);
  });
});
