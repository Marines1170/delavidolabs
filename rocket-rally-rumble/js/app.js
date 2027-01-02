(function () {
  "use strict";

  const RRR = window.RRR;
  const canvas = document.getElementById("playfield");
  const ctx = canvas.getContext("2d");
  const audio = new window.RumbleAudio();
  const storage = window.localStorage;

  const els = {
    hud: document.getElementById("hud"),
    score: document.querySelector("#hud-score b"),
    scorePill: document.getElementById("hud-score"),
    best: document.querySelector("#hud-best b"),
    coins: document.querySelector("#hud-coins b"),
    wave: document.getElementById("hud-wave"),
    targets: document.getElementById("hud-targets"),
    overdrive: document.querySelector("#hud-overdrive span"),
    mult: document.getElementById("hud-mult"),
    pause: document.getElementById("btn-pause"),
    sound: document.getElementById("btn-sound"),
    speedHud: document.getElementById("hud-speed"),
    steerHud: document.getElementById("hud-steer"),
    autoHud: document.getElementById("hud-autofire"),
    tiltHud: document.getElementById("hud-tilt"),
    throttle: document.getElementById("tilt-throttle"),
    recenter: document.getElementById("btn-recenter"),
    bomb: document.getElementById("btn-bomb"),
    slow: document.getElementById("btn-slow"),
    fire: document.getElementById("btn-fire"),
    bombCount: document.getElementById("bomb-count"),
    slowCount: document.getElementById("slow-count"),
    strip: document.getElementById("control-strip"),
    joyPad: document.getElementById("joy-pad"),
    joyKnob: document.getElementById("joy-knob"),
    leftBtn: document.getElementById("btn-left"),
    rightBtn: document.getElementById("btn-right"),
    hint: document.getElementById("control-hint"),
    menu: document.getElementById("screen-menu"),
    waves: document.getElementById("screen-waves"),
    resume: document.getElementById("screen-resume"),
    pauseScreen: document.getElementById("screen-pause"),
    clear: document.getElementById("screen-clear"),
    over: document.getElementById("screen-over"),
    waveGrid: document.getElementById("wave-grid"),
    streak: document.getElementById("menu-streak"),
    confetti: document.getElementById("confetti"),
    toast: document.getElementById("toast"),
    resumeCopy: document.getElementById("resume-copy"),
    clearTitle: document.getElementById("clear-title"),
    clearCopy: document.getElementById("clear-copy"),
    overTitle: document.getElementById("over-title"),
    overCopy: document.getElementById("over-copy")
  };

  const keys = { left: false, right: false };
  const pointer = {
    down: false,
    touch: false,
    x: 0,
    y: 0,
    sx: 0,
    sy: 0,
    startX: 0,
    startY: 0,
    startT: 0,
    moved: false
  };
  const tilt = {
    listening: false,
    gamma: 0,
    beta: 0,
    smoothGamma: 0,
    smoothBeta: 0,
    restBeta: 0,
    calibrated: false,
    firing: false,
    lastEvent: 0,
    fallbackTimer: 0
  };

  let game = null;
  let screen = "menu";
  let lastTs = 0;
  let raf = 0;
  let soundOn = storage.getItem(RRR.SOUND_KEY) !== "false";
  let best = RRR.readBest(storage);
  let speedMode = RRR.readSpeedMode(storage);
  let controlMode = RRR.readControlMode(storage);
  let autoFire = RRR.readAutoFire(storage, controlMode);
  let stars = [];
  let dpr = 1;
  let viewW = 375;
  let viewH = 812;
  let saveTimer = 0;
  let pendingWarp = null;
  let toastTimer = 0;
  let hintTimer = 0;
  let hintShown = false;
  let holdLeft = false;
  let holdRight = false;
  let holdFire = false;
  let lastHudScore = 0;
  const joy = { active: false, nx: 0, ny: 0 };

  audio.setEnabled(soundOn);
  els.sound.textContent = soundOn ? "🔊" : "🔇";
  els.sound.setAttribute("aria-label", soundOn ? "Sound on" : "Sound off");

  function show(el, on) {
    if (!el) return;
    el.hidden = !on;
  }

  function setScreen(name) {
    screen = name;
    show(els.menu, name === "menu");
    show(els.waves, name === "waves");
    show(els.resume, name === "resume");
    show(els.pauseScreen, name === "pause");
    show(els.clear, name === "clear");
    show(els.over, name === "over");
    const playing = name === "play";
    els.pause.disabled = !playing && name !== "pause";
    document.getElementById("app").classList.toggle("playing", playing);
    show(els.strip, playing);
    if (!playing) hideHint(true);
    refreshSettingsUi();
    resize();
  }

  function resize() {
    viewW = Math.max(1, window.innerWidth);
    const stripH = screen === "play" && els.strip && !els.strip.hidden ? els.strip.offsetHeight : 0;
    viewH = Math.max(1, window.innerHeight - stripH);
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    canvas.style.width = viewW + "px";
    canvas.style.height = viewH + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!stars.length) {
      for (let i = 0; i < 70; i += 1) {
        stars.push({
          x: Math.random() * viewW,
          y: Math.random() * viewH,
          z: 0.3 + Math.random() * 0.9,
          s: Math.random() * 1.8 + 0.4
        });
      }
    }
    if (game) {
      game.w = viewW;
      game.h = viewH;
    }
  }

  function markSeg(root, attr, value) {
    if (!root) return;
    root.querySelectorAll("[" + attr + "]").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute(attr) === value);
    });
  }

  function refreshSettingsUi() {
    const speedText = RRR.speedLabel(speedMode);
    const steerText = RRR.controlLabel(controlMode);
    els.speedHud.textContent = "⚡ " + speedText;
    els.speedHud.setAttribute("aria-label", "Speed " + speedText);
    els.steerHud.textContent = steerText;
    els.steerHud.setAttribute("aria-label", "Steer " + steerText);
    els.autoHud.textContent = autoFire ? "Auto ON" : "Auto OFF";
    els.autoHud.setAttribute("aria-label", autoFire ? "Auto-Fire ON" : "Auto-Fire OFF");
    markSeg(document.getElementById("menu-speed"), "data-speed", speedMode);
    markSeg(document.getElementById("pause-speed"), "data-speed", speedMode);
    markSeg(document.getElementById("menu-steer"), "data-steer", controlMode);
    markSeg(document.getElementById("pause-steer"), "data-steer", controlMode);
    markSeg(document.getElementById("menu-autofire"), "data-autofire", autoFire ? "on" : "off");
    markSeg(document.getElementById("pause-autofire"), "data-autofire", autoFire ? "on" : "off");
    show(els.tiltHud, screen === "play" && controlMode === "tilt");
    const classic = game && game.arena === "classic360";
    if (els.leftBtn) els.leftBtn.textContent = classic ? "↺" : "◀";
    if (els.rightBtn) els.rightBtn.textContent = classic ? "↻" : "▶";
    if (game) {
      game.speedMode = speedMode;
      game.autoFire = autoFire;
      game.throttleFire = !autoFire && controlMode === "tilt" && tilt.firing;
    }
    updateThrottleUi();
  }

  function updateThrottleUi() {
    if (!els.throttle) return;
    const firing = controlMode === "tilt" && !autoFire && tilt.firing;
    els.throttle.textContent = firing ? "🔥 FIRING" : "Tilt Throttle · Neutral";
    els.throttle.classList.toggle("firing", firing);
  }

  function setSpeedMode(mode) {
    speedMode = RRR.writeSpeedMode(storage, mode);
    refreshSettingsUi();
  }

  function cycleSpeedMode() {
    setSpeedMode(RRR.nextSpeedMode(speedMode));
  }

  function setAutoFire(on) {
    autoFire = RRR.writeAutoFire(storage, on);
    refreshSettingsUi();
  }

  function tiltUnavailable() {
    toast("Tilt not available on this device — using Touch");
    controlMode = RRR.writeControlMode(storage, "touch");
    autoFire = RRR.writeAutoFire(storage, true);
    stopTiltListen();
    refreshSettingsUi();
  }

  function onDeviceOrientation(ev) {
    if (ev.gamma == null && ev.beta == null) return;
    tilt.lastEvent = Date.now();
    if (ev.gamma != null) tilt.gamma = ev.gamma;
    if (ev.beta != null) tilt.beta = ev.beta;
    if (!tilt.calibrated && ev.beta != null) {
      tilt.restBeta = RRR.calibratePitch(ev.beta);
      tilt.smoothBeta = tilt.restBeta;
      tilt.calibrated = true;
    }
  }

  function startTiltListen() {
    if (tilt.listening) return;
    tilt.listening = true;
    tilt.calibrated = false;
    tilt.firing = false;
    tilt.lastEvent = 0;
    window.addEventListener("deviceorientation", onDeviceOrientation);
    clearTimeout(tilt.fallbackTimer);
    tilt.fallbackTimer = setTimeout(function () {
      if (controlMode === "tilt" && !tilt.lastEvent) tiltUnavailable();
    }, 900);
  }

  function stopTiltListen() {
    if (!tilt.listening) return;
    tilt.listening = false;
    window.removeEventListener("deviceorientation", onDeviceOrientation);
    clearTimeout(tilt.fallbackTimer);
  }

  function enableTiltFromGesture() {
    const start = function () {
      controlMode = RRR.writeControlMode(storage, "tilt");
      autoFire = RRR.writeAutoFire(storage, false);
      startTiltListen();
      refreshSettingsUi();
    };
    if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
      DeviceOrientationEvent.requestPermission().then(function (state) {
        if (state === "granted") start();
        else tiltUnavailable();
      }).catch(function () {
        tiltUnavailable();
      });
      return;
    }
    if (typeof DeviceOrientationEvent === "undefined") {
      tiltUnavailable();
      return;
    }
    start();
  }

  function setControlMode(mode) {
    const next = RRR.normalizeControlMode(mode);
    if (next === "tilt") {
      enableTiltFromGesture();
      return;
    }
    stopTiltListen();
    controlMode = RRR.writeControlMode(storage, next);
    autoFire = RRR.writeAutoFire(storage, true);
    refreshSettingsUi();
  }

  function cycleControlMode() {
    setControlMode(RRR.nextControlMode(controlMode));
  }

  function recenterTilt() {
    tilt.restBeta = RRR.calibratePitch(tilt.smoothBeta || tilt.beta);
    tilt.firing = false;
    toast("Tilt recentered");
    updateThrottleUi();
  }

  function updateHud() {
    const g = game;
    const score = g ? g.score : 0;
    els.score.textContent = RRR.formatPoints(score);
    if (els.scorePill) {
      if (score > lastHudScore) {
        els.scorePill.classList.remove("pop");
        void els.scorePill.offsetWidth;
        els.scorePill.classList.add("pop");
      }
      lastHudScore = score;
    }
    els.best.textContent = String(Math.max(best, g ? g.best : 0, g ? g.score : 0));
    els.coins.textContent = String(g ? g.coins : 0);
    if (els.bombCount) els.bombCount.textContent = String(g ? g.bombs : 1);
    if (els.slowCount) els.slowCount.textContent = String(g ? g.slowCharges : 1);
    if (!g) {
      els.wave.textContent = "Level 1 / 50";
      if (els.targets) els.targets.textContent = "Rockets 0/10";
      els.overdrive.style.width = "0%";
      els.mult.textContent = "1×";
      return;
    }
    if (els.targets) {
      els.targets.textContent = g.mode === "sector"
        ? RRR.rocketsHudText(g)
        : "Targets: " + RRR.remainingTargetCount(g) + " left";
    }
    if (g.mode === "sector") els.wave.textContent = "Level " + g.wave + " / 50 · " + (g.waveTitle || "");
    else if (g.mode === "daily") els.wave.textContent = "Daily " + g.date;
    else els.wave.textContent = "Level " + g.wave + " · Endless";
    els.overdrive.style.width = Math.round(g.overdrive) + "%";
    els.mult.textContent = g.multiplier + "×";
    updateThrottleUi();
  }

  function persist() {
    if (game && (game.status === "playing" || game.status === "paused" || screen === "pause")) {
      game.status = game.status === "paused" ? "paused" : "playing";
      RRR.saveRun(storage, game);
    }
    best = RRR.writeBest(storage, game ? game.score : best) || best;
  }

  function toast(text) {
    els.toast.textContent = text;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { els.toast.hidden = true; }, 1800);
  }

  function celebrate() {
    els.confetti.hidden = false;
    els.confetti.innerHTML = "";
    const colors = ["#ffd21f", "#1fc8f0", "#c084fc", "#ff6b5e", "#7dffb3"];
    for (let i = 0; i < 80; i += 1) {
      const bit = document.createElement("i");
      bit.style.left = Math.random() * 100 + "%";
      bit.style.background = colors[i % colors.length];
      bit.style.animationDelay = Math.random() * 0.4 + "s";
      bit.style.animationDuration = 1.4 + Math.random() * 1.1 + "s";
      els.confetti.appendChild(bit);
    }
    setTimeout(function () {
      els.confetti.hidden = true;
      els.confetti.innerHTML = "";
    }, 2600);
  }

  function shareScore() {
    const score = game ? game.score : 0;
    const text = "I scored " + score + " in Rocket Rally Rumble! https://delavidolabs.com/rocket-rally-rumble/";
    if (navigator.share) {
      navigator.share({ title: "Rocket Rally Rumble", text: text, url: "https://delavidolabs.com/rocket-rally-rumble/" }).catch(function () {
        copyShare(text);
      });
    } else {
      copyShare(text);
    }
  }

  function copyShare(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast("Copied!"); }).catch(function () { toast("Copied!"); });
    } else {
      toast("Copied!");
    }
  }

  function fillWavePicker() {
    els.waveGrid.innerHTML = "";
    RRR.unlockedSectorWaves().forEach(function (wave) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "wave-btn" + (RRR.isBossWave(wave) ? " boss" : "");
      btn.dataset.wave = String(wave);
      btn.disabled = !RRR.isWaveUnlocked(wave);
      btn.textContent = String(wave);
      btn.setAttribute("aria-label", "Wave " + wave + (RRR.isBossWave(wave) ? " boss" : ""));
      els.waveGrid.appendChild(btn);
    });
  }

  function showHint() {
    hintShown = true;
    els.hint.hidden = false;
    els.hint.classList.remove("fade");
    els.hint.textContent = game && game.arena === "classic360"
      ? "Spin the left pad to aim · hold FIRE LASER"
      : "Steer with the left pad · hold FIRE LASER";
    clearTimeout(hintTimer);
    hintTimer = setTimeout(function () { hideHint(false); }, 3000);
  }

  function hideHint(immediate) {
    clearTimeout(hintTimer);
    if (immediate) {
      els.hint.hidden = true;
      els.hint.classList.remove("fade");
      return;
    }
    els.hint.classList.add("fade");
    setTimeout(function () { els.hint.hidden = true; }, 450);
  }

  function applyGameSettings() {
    if (!game) return;
    game.speedMode = speedMode;
    game.autoFire = autoFire;
    game.throttleFire = !autoFire && controlMode === "tilt" && tilt.firing;
    game.manualFire = holdFire;
  }

  function startRun(mode, wave) {
    audio.ensure();
    const date = RRR.todayStamp();
    if (mode === "daily") RRR.recordDailyPlay(storage, date);
    setScreen("play");
    game = RRR.createGame({
      mode: mode,
      wave: wave || 1,
      date: date,
      best: best,
      w: viewW,
      h: viewH,
      speedMode: speedMode,
      autoFire: autoFire,
      seed: mode === "daily" ? RRR.dailySeed(date) : undefined
    });
    game.best = best;
    persist();
    refreshSettingsUi();
    updateHud();
    refreshStreak();
    showHint();
  }

  function resumeRun() {
    const saved = RRR.loadRun(storage);
    if (!saved) {
      setScreen("menu");
      return;
    }
    setScreen("play");
    game = RRR.restoreGame(saved, { w: viewW, h: viewH, speedMode: speedMode });
    game.best = Math.max(best, saved.best || 0);
    game.status = "playing";
    game.paused = false;
    applyGameSettings();
    refreshSettingsUi();
    updateHud();
  }

  function exitToMenu() {
    if (game) persist();
    game = null;
    RRR.clearRun(storage);
    setScreen("menu");
    updateHud();
    refreshStreak();
  }

  function pauseGame() {
    if (!game || screen !== "play") return;
    game.paused = true;
    game.status = "paused";
    persist();
    setScreen("pause");
  }

  function continueGame() {
    if (screen === "resume") {
      resumeRun();
      return;
    }
    if (screen === "pause" && game) {
      game.paused = false;
      game.status = "playing";
      applyGameSettings();
      setScreen("play");
      return;
    }
    if (screen === "clear" && game) {
      if (game.mode === "daily" || (game.mode === "sector" && game.wave >= 50) || game.status === "victory") {
        startRun(game.mode, game.mode === "sector" ? 1 : game.wave);
        return;
      }
      RRR.startNextWave(game);
      game.paused = false;
      applyGameSettings();
      setScreen("play");
      persist();
      return;
    }
    if (screen === "over") {
      const mode = game ? game.mode : "endless";
      const wave = game && game.mode === "sector" ? game.wave : 1;
      startRun(mode, wave);
    }
  }

  function onWaveClear() {
    persist();
    celebrate();
    audio.fanfare();
    els.clearTitle.textContent = game && game.mode === "sector" ? "Level Clear" : "Level Complete!";
    els.clearCopy.textContent = "Points earned: " + RRR.formatPoints(game ? game.score : 0) + " · Overdrive " + (game ? game.multiplier : 1) + "×";
    setScreen("clear");
  }

  function onGameOver(victory) {
    persist();
    RRR.clearRun(storage);
    if (victory) celebrate();
    els.overTitle.textContent = victory ? "Sector complete!" : "Run over";
    els.overCopy.textContent = "Score " + (game ? game.score : 0) + " · Best " + Math.max(best, game ? game.score : 0);
    setScreen("over");
  }

  function refreshStreak() {
    const streak = RRR.getDailyStreak(storage);
    els.streak.textContent = "🔥 " + streak + "-day streak";
  }

  function handleEvents(events) {
    (events || []).forEach(function (ev) {
      if (ev.type !== "pew") audio.handle(ev);
      else if (Math.random() < 0.35) audio.pew();
    });
  }

  function drawShip(g) {
    const s = g.ship;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate((g.arena === "classic360" ? (s.heading || 0) : 0) + s.bank);
    ctx.fillStyle = "#ffb703";
    ctx.beginPath();
    ctx.moveTo(-7, 16);
    ctx.quadraticCurveTo(0, 28 + Math.sin(g.time * 28) * 4, 7, 16);
    ctx.fill();
    ctx.fillStyle = "#1fc8f0";
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.lineTo(14, 14);
    ctx.lineTo(0, 8);
    ctx.lineTo(-14, 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#eef1ff";
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(6, 6);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#0b1026";
    ctx.beginPath();
    ctx.arc(0, -4, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawInvader(inv) {
    ctx.save();
    ctx.translate(inv.x, inv.y);
    if (inv.kind === "scout") ctx.fillStyle = "#7dffb3";
    else if (inv.kind === "cruiser") ctx.fillStyle = "#ff8fab";
    else ctx.fillStyle = "#9ad0ff";
    ctx.beginPath();
    ctx.moveTo(0, -inv.r);
    ctx.lineTo(inv.r, 0);
    ctx.lineTo(inv.r * 0.6, inv.r);
    ctx.lineTo(-inv.r * 0.6, inv.r);
    ctx.lineTo(-inv.r, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#0b1026";
    ctx.fillRect(-4, -3, 3, 3);
    ctx.fillRect(2, -3, 3, 3);
    if (inv.shield > 0) {
      ctx.strokeStyle = "rgba(255,255,255,0.7)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, inv.r + 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function crystalFill(color) {
    if (color === "gold") return "#ffd21f";
    if (color === "purple") return "#c084fc";
    return "#22d3ee";
  }

  function drawCrystal(c) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.spin);
    ctx.shadowColor = crystalFill(c.color);
    ctx.shadowBlur = c.gravity ? 24 : 16;
    ctx.fillStyle = crystalFill(c.color);
    ctx.beginPath();
    ctx.moveTo(0, -c.r);
    ctx.lineTo(c.r * 0.8, 0);
    ctx.lineTo(0, c.r);
    ctx.lineTo(-c.r * 0.8, 0);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    if (c.gravity) {
      ctx.strokeStyle = "rgba(192,132,252,0.85)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, c.r + 8 + (c.pull || 0) * 6, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (c.armored) {
      ctx.strokeStyle = "rgba(255,255,255,0.7)";
      ctx.lineWidth = 2;
      ctx.strokeRect(-c.r * 0.55, -c.r * 0.55, c.r * 1.1, c.r * 1.1);
    }
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.beginPath();
    ctx.moveTo(0, -c.r + 4);
    ctx.lineTo(c.r * 0.28, 0);
    ctx.lineTo(0, 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawBoss(boss) {
    ctx.save();
    ctx.translate(boss.x, boss.y);
    ctx.rotate(boss.rot);
    ctx.shadowColor = "#ffd21f";
    ctx.shadowBlur = 22;
    ctx.fillStyle = "#7c3aed";
    ctx.beginPath();
    ctx.arc(0, 0, boss.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#ffd21f";
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    boss.plates.forEach(function (plate) {
      if (!plate.alive) return;
      ctx.save();
      ctx.rotate(plate.angle);
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(boss.r - 4, -8, 16, 16);
      ctx.restore();
    });
    ctx.restore();
  }

  function draw() {
    ctx.clearRect(0, 0, viewW, viewH);
    const g = game;
    ctx.save();

    stars.forEach(function (st) {
      st.y += st.z * 0.35;
      if (st.y > viewH) st.y = 0;
      ctx.fillStyle = "rgba(255,255,255," + (0.25 + st.z * 0.5) + ")";
      ctx.fillRect(st.x, st.y, st.s, st.s);
    });

    if (g) {
      if (g.flash > 0) {
        ctx.fillStyle = "rgba(255,255,255," + Math.min(0.55, g.flash * 2.2) + ")";
        ctx.fillRect(-20, -20, viewW + 40, viewH + 40);
      }
      if (g.timeSlow > 0) {
        ctx.fillStyle = "rgba(80, 220, 255, 0.08)";
        ctx.fillRect(0, 0, viewW, viewH);
      }
      g.rings.forEach(function (r) {
        ctx.strokeStyle = r.color === "warp" ? "rgba(255,210,31,0.9)" : r.color === "flash" ? "rgba(255,255,255,0.95)" : r.color === "slow" ? "rgba(126,249,255,0.9)" : "rgba(158,247,255,0.8)";
        ctx.lineWidth = r.color === "flash" ? 5 : 3;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
      });
      (g.rails || []).forEach(function (rail) {
        ctx.strokeStyle = "rgba(158,247,255,0.95)";
        ctx.shadowColor = "#9ef7ff";
        ctx.shadowBlur = 16;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(rail.x, rail.y);
        ctx.lineTo(rail.x, 40);
        ctx.stroke();
        ctx.shadowBlur = 0;
      });
      g.beams.forEach(function (b) {
        ctx.strokeStyle = b.color;
        ctx.lineWidth = 2.5;
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();
        ctx.shadowBlur = 0;
      });
      g.crystals.forEach(drawCrystal);
      (g.shards || []).forEach(function (shard) {
        ctx.save();
        ctx.translate(shard.x, shard.y);
        ctx.shadowColor = crystalFill(shard.color);
        ctx.shadowBlur = 12;
        ctx.fillStyle = crystalFill(shard.color);
        ctx.beginPath();
        ctx.moveTo(0, -shard.r);
        ctx.lineTo(shard.r, shard.r * 0.6);
        ctx.lineTo(-shard.r, shard.r * 0.6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      });
      (g.debris || []).forEach(function (d) {
        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.rotate(d.rot);
        ctx.globalAlpha = Math.max(0, d.life / d.max);
        ctx.fillStyle = d.color || "#ffd21f";
        ctx.fillRect(-d.r, -d.r * 0.4, d.r * 2, d.r * 0.8);
        ctx.restore();
        ctx.globalAlpha = 1;
      });
      g.invaders.forEach(drawInvader);
      if (g.boss && g.boss.alive) drawBoss(g.boss);
      g.pickups.forEach(function (p) {
        ctx.fillStyle = "#ffd21f";
        ctx.font = "16px sans-serif";
        ctx.fillText("★", p.x - 6, p.y + 5);
      });
      (g.powerups || []).forEach(function (p) {
        const colors = { spread: "#7ef9ff", nova: "#ffd21f", shield: "#5ff4ff", magnet: "#c084fc", homing: "#ff9f1c", rail: "#9ef7ff", bomb: "#ff6b5e", slow: "#7ef9ff" };
        const marks = { spread: "S", nova: "N", shield: "E", magnet: "M", homing: "H", rail: "R", bomb: "B", slow: "T" };
        ctx.save();
        ctx.shadowColor = colors[p.kind] || "#fff";
        ctx.shadowBlur = 14;
        ctx.fillStyle = colors[p.kind] || "#fff";
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(p.x - 12, p.y - 10, 24, 20, 6) : ctx.rect(p.x - 12, p.y - 10, 24, 20);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = "#0b1026";
        ctx.font = "bold 12px sans-serif";
        ctx.fillText(marks[p.kind] || "?", p.x - 4, p.y + 4);
        ctx.restore();
      });
      g.enemyShots.forEach(function (s) {
        ctx.fillStyle = "#ff6b5e";
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      });
      (g.missiles || []).forEach(function (m) {
        ctx.fillStyle = "#ff9f1c";
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      });
      g.bullets.forEach(function (b) {
        ctx.strokeStyle = b.nova ? "#ffd21f" : "#7ef9ff";
        ctx.shadowColor = b.nova ? "#ffd21f" : "#1fc8f0";
        ctx.shadowBlur = b.nova ? 18 : 8;
        ctx.lineWidth = b.nova ? 10 : 3;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x - b.vx * 0.02, b.y + (b.nova ? 28 : 12));
        ctx.stroke();
        ctx.shadowBlur = 0;
      });
      g.particles.forEach(function (p) {
        ctx.globalAlpha = Math.max(0, p.life / p.max);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      });
      drawShip(g);
      if (g.barrier > 0) {
        ctx.strokeStyle = "rgba(95,244,255,0.95)";
        ctx.lineWidth = 3;
        ctx.shadowColor = "#5ff4ff";
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(g.ship.x, g.ship.y, 26, 0, Math.PI * 2);
        ctx.stroke();
        ctx.shadowBlur = 0;
      }
      (g.popups || []).forEach(function (p) {
        const maxLife = p.maxLife || 1.05;
        ctx.globalAlpha = Math.max(0, p.life / maxLife);
        ctx.fillStyle = p.color;
        if (p.score) {
          ctx.font = "bold 22px sans-serif";
          ctx.textAlign = "center";
          ctx.shadowColor = "rgba(255, 210, 31, 0.9)";
          ctx.shadowBlur = 12;
          ctx.fillText(p.text, p.x, p.y);
          ctx.shadowBlur = 0;
          ctx.textAlign = "left";
        } else {
          ctx.font = "bold 14px sans-serif";
          ctx.fillText(p.text, p.x - 46, p.y);
        }
        ctx.globalAlpha = 1;
      });
      ctx.fillStyle = "rgba(255,255,255,0.8)";
      for (let i = 0; i < g.shield; i += 1) {
        ctx.fillRect(12 + i * 14, viewH - 22, 10, 6);
      }
    }
    ctx.restore();
  }

  function updateTilt(dt) {
    if (controlMode !== "tilt") return;
    tilt.smoothGamma = RRR.smoothTilt(tilt.smoothGamma, tilt.gamma, dt);
    tilt.smoothBeta = RRR.smoothTilt(tilt.smoothBeta, tilt.beta, dt, RRR.PITCH_SMOOTH);
    if (!autoFire) {
      tilt.firing = RRR.updateTiltThrottle(tilt.firing, RRR.pitchDelta(tilt.smoothBeta, tilt.restBeta));
    } else {
      tilt.firing = false;
    }
    if (game) game.throttleFire = !autoFire && tilt.firing;
  }

  function currentInput() {
    const input = { left: keys.left || holdLeft, right: keys.right || holdRight };
    const classic = game && game.arena === "classic360";
    if (joy.active) {
      if (classic) {
        input.aimX = (game ? game.ship.x : viewW / 2) + joy.nx * 90;
        input.aimY = (game ? game.ship.y : viewH / 2) + joy.ny * 90;
      } else {
        input.x = 22 + ((joy.nx + 1) / 2) * (viewW - 44);
      }
      if (hintShown) hideHint(false);
    } else if (pendingWarp != null) {
      input.warpX = pendingWarp;
      pendingWarp = null;
    } else if (pointer.down && pointer.moved) {
      if (classic) {
        input.aimX = pointer.sx;
        input.aimY = pointer.sy;
      } else {
        input.x = pointer.sx;
        input.y = RRR.pointerShipTarget(pointer.sy, pointer.touch, viewH);
      }
      if (hintShown) hideHint(false);
    } else if (controlMode === "tilt" && !pointer.down) {
      if (classic) input.tiltHeading = Math.max(-1, Math.min(1, tilt.smoothGamma / 22)) * Math.PI;
      else input.x = RRR.tiltToTargetX(tilt.smoothGamma, viewW);
    }
    return input;
  }

  function frame(ts) {
    raf = requestAnimationFrame(frame);
    if (!lastTs) lastTs = ts;
    const dt = Math.min(RRR.DT_CLAMP, (ts - lastTs) / 1000);
    lastTs = ts;
    pointer.sx += (pointer.x - pointer.sx) * (1 - Math.exp(-16 * dt));
    pointer.sy += (pointer.y - pointer.sy) * (1 - Math.exp(-16 * dt));
    updateTilt(dt);
    if (game && screen === "play") {
      applyGameSettings();
      RRR.tick(game, dt, currentInput());
      handleEvents(game.events);
      saveTimer += dt;
      if (saveTimer > 1.2) {
        persist();
        saveTimer = 0;
      }
      if (game.status === "waveclear" || (game.status === "victory" && game.mode === "daily")) onWaveClear();
      else if (game.status === "victory") onGameOver(true);
      else if (game.status === "gameover") onGameOver(false);
      updateHud();
    } else if (game && screen === "clear" && game.mode === "sector" && game.status === "waveclear") {
      RRR.tick(game, dt, {});
      if (game.status === "playing") {
        game.paused = false;
        applyGameSettings();
        setScreen("play");
        persist();
      }
      updateHud();
    } else {
      updateHud();
    }
    draw();
  }

  function canvasPoint(ev) {
    const rect = canvas.getBoundingClientRect();
    const src = ev.touches && ev.touches[0] ? ev.touches[0] : ev.changedTouches && ev.changedTouches[0] ? ev.changedTouches[0] : ev;
    return {
      x: src.clientX - rect.left,
      y: src.clientY - rect.top
    };
  }

  function onPointerDown(ev) {
    if (screen !== "play") return;
    if (ev.target && ev.target.closest && ev.target.closest("button")) return;
    audio.ensure();
    const p = canvasPoint(ev);
    pointer.down = true;
    pointer.touch = ev.pointerType === "touch" || ev.type.indexOf("touch") === 0;
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.sx = p.x;
    pointer.sy = p.y;
    pointer.startX = p.x;
    pointer.startY = p.y;
    pointer.startT = performance.now();
    pointer.moved = false;
    if (ev.cancelable) ev.preventDefault();
  }

  function onPointerMove(ev) {
    if (!pointer.down || screen !== "play") return;
    const p = canvasPoint(ev);
    pointer.x = p.x;
    pointer.y = p.y;
    if (Math.hypot(p.x - pointer.startX, p.y - pointer.startY) > 8) pointer.moved = true;
    if (ev.cancelable) ev.preventDefault();
  }

  function onPointerUp(ev) {
    if (!pointer.down) return;
    const p = canvasPoint(ev);
    const dt = performance.now() - pointer.startT;
    const dist = Math.hypot(p.x - pointer.startX, p.y - pointer.startY);
    const lowerHalf = p.y >= viewH * 0.5 || pointer.startY >= viewH * 0.42;
    if (!pointer.moved && dt < 260 && dist < 16 && (lowerHalf || p.y > viewH * 0.28)) {
      pendingWarp = p.x;
    }
    pointer.down = false;
    pointer.moved = false;
  }

  function setJoyFromEvent(ev) {
    const rect = els.joyPad.getBoundingClientRect();
    const src = ev.touches && ev.touches[0] ? ev.touches[0] : ev;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = src.clientX - cx;
    let dy = src.clientY - cy;
    const max = rect.width / 2 - 8;
    const len = Math.hypot(dx, dy) || 1;
    if (len > max) {
      dx *= max / len;
      dy *= max / len;
    }
    joy.active = true;
    joy.nx = dx / max;
    joy.ny = dy / max;
    els.joyKnob.style.transform = "translate(" + dx + "px," + dy + "px)";
  }

  function resetJoy() {
    joy.active = false;
    joy.nx = 0;
    joy.ny = 0;
    if (els.joyKnob) els.joyKnob.style.transform = "translate(0px,0px)";
  }

  function bindHold(btn, setter) {
    if (!btn) return;
    const on = function (ev) {
      setter(true);
      if (ev.cancelable) ev.preventDefault();
    };
    const off = function () { setter(false); };
    btn.addEventListener("pointerdown", on);
    btn.addEventListener("pointerup", off);
    btn.addEventListener("pointerleave", off);
    btn.addEventListener("pointercancel", off);
  }

  function bind() {
    window.addEventListener("resize", resize);
    canvas.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("keydown", function (ev) {
      if (ev.key === "ArrowLeft" || ev.key === "a" || ev.key === "A") keys.left = true;
      if (ev.key === "ArrowRight" || ev.key === "d" || ev.key === "D") keys.right = true;
      if (ev.key === "Escape" || ev.key === "p" || ev.key === "P") pauseGame();
    });
    window.addEventListener("keyup", function (ev) {
      if (ev.key === "ArrowLeft" || ev.key === "a" || ev.key === "A") keys.left = false;
      if (ev.key === "ArrowRight" || ev.key === "d" || ev.key === "D") keys.right = false;
    });
    document.querySelectorAll("[data-mode]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const mode = btn.getAttribute("data-mode");
        if (mode === "sector") {
          fillWavePicker();
          setScreen("waves");
        } else {
          startRun(mode, 1);
        }
      });
    });
    document.querySelectorAll("[data-speed]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setSpeedMode(btn.getAttribute("data-speed"));
      });
    });
    document.querySelectorAll("[data-steer]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setControlMode(btn.getAttribute("data-steer"));
      });
    });
    document.querySelectorAll("[data-autofire]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setAutoFire(btn.getAttribute("data-autofire") === "on");
      });
    });
    els.waveGrid.addEventListener("click", function (ev) {
      const btn = ev.target.closest("[data-wave]");
      if (!btn || btn.disabled) return;
      startRun("sector", Number(btn.dataset.wave));
    });
    document.getElementById("waves-exit").addEventListener("click", function () { setScreen("menu"); });
    document.getElementById("resume-continue").addEventListener("click", continueGame);
    document.getElementById("resume-exit").addEventListener("click", function () {
      RRR.clearRun(storage);
      setScreen("menu");
    });
    document.getElementById("pause-continue").addEventListener("click", continueGame);
    document.getElementById("pause-exit").addEventListener("click", exitToMenu);
    document.getElementById("clear-continue").addEventListener("click", continueGame);
    document.getElementById("clear-exit").addEventListener("click", exitToMenu);
    document.getElementById("clear-share").addEventListener("click", shareScore);
    document.getElementById("over-continue").addEventListener("click", continueGame);
    document.getElementById("over-exit").addEventListener("click", exitToMenu);
    document.getElementById("over-share").addEventListener("click", shareScore);
    els.pause.addEventListener("click", pauseGame);
    els.speedHud.addEventListener("click", cycleSpeedMode);
    els.steerHud.addEventListener("click", cycleControlMode);
    els.autoHud.addEventListener("click", function () { setAutoFire(!autoFire); });
    els.recenter.addEventListener("click", recenterTilt);
    els.bomb.addEventListener("click", function () {
      if (game) RRR.fireMegaBomb(game);
      updateHud();
    });
    els.slow.addEventListener("click", function () {
      if (game) RRR.fireTimeSlow(game);
      updateHud();
    });
    bindHold(document.getElementById("btn-left"), function (on) { holdLeft = on; });
    bindHold(document.getElementById("btn-right"), function (on) { holdRight = on; });
    bindHold(els.fire, function (on) {
      holdFire = on;
      els.fire.classList.toggle("held", on);
    });
    els.joyPad.addEventListener("pointerdown", function (ev) {
      els.joyPad.setPointerCapture(ev.pointerId);
      setJoyFromEvent(ev);
      if (ev.cancelable) ev.preventDefault();
    });
    els.joyPad.addEventListener("pointermove", function (ev) {
      if (!joy.active) return;
      setJoyFromEvent(ev);
      if (ev.cancelable) ev.preventDefault();
    });
    els.joyPad.addEventListener("pointerup", resetJoy);
    els.joyPad.addEventListener("pointercancel", resetJoy);
    els.sound.addEventListener("click", function () {
      soundOn = !soundOn;
      storage.setItem(RRR.SOUND_KEY, String(soundOn));
      audio.setEnabled(soundOn);
      els.sound.textContent = soundOn ? "🔊" : "🔇";
      els.sound.setAttribute("aria-label", soundOn ? "Sound on" : "Sound off");
    });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) persist();
    });
  }

  function setCopyYear() {
    const year = String(new Date().getFullYear());
    document.querySelectorAll("[data-copy-year]").forEach(function (el) { el.textContent = year; });
  }

  function boot() {
    resize();
    setCopyYear();
    fillWavePicker();
    refreshStreak();
    bind();
    refreshSettingsUi();
    updateHud();
    if (controlMode === "tilt") {
      if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
        controlMode = "touch";
        refreshSettingsUi();
      } else {
        startTiltListen();
      }
    }
    const saved = RRR.loadRun(storage);
    if (saved) {
      els.resumeCopy.textContent = "Level " + saved.wave + " · POINTS " + RRR.formatPoints(saved.score) + " is saved on this device.";
      setScreen("resume");
    } else {
      setScreen("menu");
    }
    raf = requestAnimationFrame(frame);
  }

  window.RRR_APP = {
    get screen() { return screen; },
    get game() { return game; },
    get speedMode() { return speedMode; },
    get controlMode() { return controlMode; },
    get autoFire() { return autoFire; },
    startRun: startRun,
    pauseGame: pauseGame,
    continueGame: continueGame,
    exitToMenu: exitToMenu,
    fillWavePicker: fillWavePicker,
    setSpeedMode: setSpeedMode,
    cycleSpeedMode: cycleSpeedMode,
    setControlMode: setControlMode,
    cycleControlMode: cycleControlMode,
    setAutoFire: setAutoFire,
    hudBox: function () { return els.hud.getBoundingClientRect(); }
  };

  boot();
})();
