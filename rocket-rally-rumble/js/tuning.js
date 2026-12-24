(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.RRR_TUNING = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // ---------------------------------------------------------------------------
  // Rocket Rally Rumble — Sector Waves tuning
  //
  // All pacing / difficulty knobs for the 50 Sector Waves live in this file.
  // engine.js reads these values; Endless Hyper-Run ignores the Sector spawn
  // caps so that mode can keep its original nonstop chaos.
  // ---------------------------------------------------------------------------

  const SECTOR_LEVELS = 50;

  // Enemy rockets on screen at once. Levels 1–5 stay at 4 so the opening
  // sectors feel readable; the cap then rises smoothly to 8 by Level 50.
  const MAX_ON_SCREEN_EARLY = 4;
  const MAX_ON_SCREEN_LATE = 8;
  const MAX_ON_SCREEN_EARLY_LAST_LEVEL = 5;

  // Rockets the player must destroy to clear a Sector Wave.
  // Level 1 asks for 10; Level 50 asks for 40.
  const ROCKET_TARGET_FIRST = 10;
  const ROCKET_TARGET_LAST = 40;

  // Enemy rockets arrive in neat packs, then the player gets a clean breather.
  const GROUP_SIZE_MIN = 2;
  const GROUP_SIZE_MAX = 4;
  const GROUP_BREAK_SECONDS = 2.0;

  // Sector Waves keep the playfield readable: one timed power-up at a time.
  // Picking up a new drop replaces the active one instead of stacking overlays.
  const MAX_ACTIVE_POWERUPS = 1;

  // After the rocket target is hit, show "Level Clear" and auto-advance.
  const LEVEL_CLEAR_AUTO_ADVANCE_SECONDS = 1.8;

  function clampLevel(level) {
    const n = Math.floor(Number(level) || 1);
    if (n < 1) return 1;
    if (n > SECTOR_LEVELS) return SECTOR_LEVELS;
    return n;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  /**
   * Active enemy rocket cap for a Sector Wave.
   * Levels 1–5: 4. Then a smooth climb to 8 at Level 50.
   */
  function maxOnScreenForLevel(level) {
    const n = clampLevel(level);
    if (n <= MAX_ON_SCREEN_EARLY_LAST_LEVEL) return MAX_ON_SCREEN_EARLY;
    const span = SECTOR_LEVELS - MAX_ON_SCREEN_EARLY_LAST_LEVEL;
    const t = (n - MAX_ON_SCREEN_EARLY_LAST_LEVEL) / span;
    return Math.round(lerp(MAX_ON_SCREEN_EARLY, MAX_ON_SCREEN_LATE, t));
  }

  /**
   * Destroyed-rocket goal for a Sector Wave.
   * Level 1: 10. Level 50: 40. Intermediate levels rise smoothly.
   */
  function rocketTargetForLevel(level) {
    const n = clampLevel(level);
    const t = (n - 1) / (SECTOR_LEVELS - 1);
    return Math.round(lerp(ROCKET_TARGET_FIRST, ROCKET_TARGET_LAST, t));
  }

  return {
    SECTOR_LEVELS: SECTOR_LEVELS,
    MAX_ON_SCREEN_EARLY: MAX_ON_SCREEN_EARLY,
    MAX_ON_SCREEN_LATE: MAX_ON_SCREEN_LATE,
    ROCKET_TARGET_FIRST: ROCKET_TARGET_FIRST,
    ROCKET_TARGET_LAST: ROCKET_TARGET_LAST,
    GROUP_SIZE_MIN: GROUP_SIZE_MIN,
    GROUP_SIZE_MAX: GROUP_SIZE_MAX,
    GROUP_BREAK_SECONDS: GROUP_BREAK_SECONDS,
    MAX_ACTIVE_POWERUPS: MAX_ACTIVE_POWERUPS,
    LEVEL_CLEAR_AUTO_ADVANCE_SECONDS: LEVEL_CLEAR_AUTO_ADVANCE_SECONDS,
    maxOnScreenForLevel: maxOnScreenForLevel,
    rocketTargetForLevel: rocketTargetForLevel
  };
});
