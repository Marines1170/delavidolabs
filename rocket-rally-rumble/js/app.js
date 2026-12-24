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
    best: document.querySelector("#hud-best b"),
    coins: document.querySelector("#hud-coins b"),
    wave: document.getElementById("hud-wave"),
    overdrive: document.querySelector("#hud-overdrive span"),
    mult: document.getElementById("hud-mult"),
    pause: document.getElementById("btn-pause"),
    sound: document.getElementById("btn-sound"),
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
    startX: 0,
    startY: 0,
    startT: 0,
    moved: false
  };

  let game = null;
  let screen = "menu";
  let lastTs = 0;
  let raf = 0;
  let soundOn = storage.getItem(RRR.SOUND_KEY) !== "false";
  let best = RRR.readBest(storage);
  let stars = [];
  let dpr = 1;
  let viewW = 375;
  let viewH = 812;
  let saveTimer = 0;
  let pendingWarp = null;
  let toastTimer = 0;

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
  }

  function resize() {
    viewW = Math.max(1, window.innerWidth);
    viewH = Math.max(1, window.innerHeight);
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

  function worldToViewX(x) {
    return x;
  }

  function updateHud() {
    const g = game;
    els.score.textContent = String(g ? g.score : 0);
    els.best.textContent = String(Math.max(best, g ? g.best : 0, g ? g.score : 0));
    els.coins.textContent = String(g ? g.coins : 0);
    if (!g) {
      els.wave.textContent = "Wave 1 / 50";
      els.overdrive.style.width = "0%";
      els.mult.textContent = "1×";
      return;
    }
    if (g.mode === "sector") els.wave.textContent = (g.wave <= 2 ? "L" + g.wave + " " : "Wave " + g.wave + " / 50 · ") + (g.waveTitle || "");
    else if (g.mode === "daily") els.wave.textContent = "Daily " + g.date;
    else els.wave.textContent = "Wave " + g.wave + " · Endless";
    els.overdrive.style.width = Math.round(g.overdrive) + "%";
    els.mult.textContent = g.multiplier + "×";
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
    toastTimer = setTimeout(function () { els.toast.hidden = true; }, 1400);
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

  function startRun(mode, wave) {
    audio.ensure();
    const date = RRR.todayStamp();
    if (mode === "daily") RRR.recordDailyPlay(storage, date);
    game = RRR.createGame({
      mode: mode,
      wave: wave || 1,
      date: date,
      best: best,
      w: viewW,
      h: viewH,
      seed: mode === "daily" ? RRR.dailySeed(date) : undefined
    });
    game.best = best;
    setScreen("play");
    persist();
    updateHud();
    refreshStreak();
  }

  function resumeRun() {
    const saved = RRR.loadRun(storage);
    if (!saved) {
      setScreen("menu");
      return;
    }
    game = RRR.restoreGame(saved, { w: viewW, h: viewH });
    game.best = Math.max(best, saved.best || 0);
    game.status = "playing";
    game.paused = false;
    setScreen("play");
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
    els.clearTitle.textContent = game && RRR.isBossWave(game.wave) ? "Boss shattered!" : "Wave clear!";
    els.clearCopy.textContent = "Score " + (game ? game.score : 0) + " · Overdrive " + (game ? game.multiplier : 1) + "×";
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
    ctx.rotate(s.bank);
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
    ctx.shadowBlur = 16;
    ctx.fillStyle = crystalFill(c.color);
    ctx.beginPath();
    ctx.moveTo(0, -c.r);
    ctx.lineTo(c.r * 0.8, 0);
    ctx.lineTo(0, c.r);
    ctx.lineTo(-c.r * 0.8, 0);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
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
    const shakeX = g && g.shake ? (Math.random() - 0.5) * g.shake : 0;
    const shakeY = g && g.shake ? (Math.random() - 0.5) * g.shake : 0;
    ctx.save();
    ctx.translate(shakeX, shakeY);

    stars.forEach(function (st) {
      st.y += st.z * 0.35;
      if (st.y > viewH) st.y = 0;
      ctx.fillStyle = "rgba(255,255,255," + (0.25 + st.z * 0.5) + ")";
      ctx.fillRect(st.x, st.y, st.s, st.s);
    });

    if (g) {
      g.rings.forEach(function (r) {
        ctx.strokeStyle = r.color === "warp" ? "rgba(255,210,31,0.9)" : "rgba(158,247,255,0.8)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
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
      g.invaders.forEach(drawInvader);
      if (g.boss && g.boss.alive) drawBoss(g.boss);
      g.pickups.forEach(function (p) {
        ctx.fillStyle = "#ffd21f";
        ctx.font = "16px sans-serif";
        ctx.fillText("★", p.x - 6, p.y + 5);
      });
      (g.powerups || []).forEach(function (p) {
        const colors = { spread: "#7ef9ff", nova: "#ffd21f", shield: "#5ff4ff", magnet: "#c084fc" };
        const marks = { spread: "S", nova: "N", shield: "E", magnet: "M" };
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
        ctx.globalAlpha = Math.max(0, p.life / 0.85);
        ctx.fillStyle = p.color;
        ctx.font = "bold 13px sans-serif";
        ctx.fillText(p.text, p.x - 28, p.y);
        ctx.globalAlpha = 1;
      });
      ctx.fillStyle = "rgba(255,255,255,0.8)";
      for (let i = 0; i < g.shield; i += 1) {
        ctx.fillRect(12 + i * 14, viewH - 22, 10, 6);
      }
    }
    ctx.restore();
  }

  function currentInput() {
    const input = { left: keys.left, right: keys.right };
    if (pendingWarp != null) {
      input.warpX = pendingWarp;
      pendingWarp = null;
    } else if (pointer.down && pointer.moved) {
      input.x = pointer.x;
    }
    return input;
  }

  function frame(ts) {
    raf = requestAnimationFrame(frame);
    if (!lastTs) lastTs = ts;
    const dt = Math.min(RRR.DT_CLAMP, (ts - lastTs) / 1000);
    lastTs = ts;
    if (game && screen === "play") {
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
    audio.ensure();
    const p = canvasPoint(ev);
    pointer.down = true;
    pointer.touch = ev.pointerType === "touch" || ev.type.indexOf("touch") === 0;
    pointer.x = p.x;
    pointer.y = p.y;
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
    if (Math.hypot(p.x - pointer.startX, p.y - pointer.startY) > 10) pointer.moved = true;
    if (ev.cancelable) ev.preventDefault();
  }

  function onPointerUp(ev) {
    if (!pointer.down) return;
    const p = canvasPoint(ev);
    const dt = performance.now() - pointer.startT;
    const dist = Math.hypot(p.x - pointer.startX, p.y - pointer.startY);
    if (!pointer.moved && dt < 240 && dist < 14 && p.y > viewH * 0.28) {
      pendingWarp = p.x;
    }
    pointer.down = false;
    pointer.moved = false;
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

  function boot() {
    resize();
    fillWavePicker();
    refreshStreak();
    bind();
    updateHud();
    const saved = RRR.loadRun(storage);
    if (saved) {
      els.resumeCopy.textContent = "Wave " + saved.wave + " · Score " + saved.score + " is saved on this device.";
      setScreen("resume");
    } else {
      setScreen("menu");
    }
    raf = requestAnimationFrame(frame);
  }

  window.RRR_APP = {
    get screen() { return screen; },
    get game() { return game; },
    startRun: startRun,
    pauseGame: pauseGame,
    continueGame: continueGame,
    exitToMenu: exitToMenu,
    fillWavePicker: fillWavePicker,
    hudBox: function () { return els.hud.getBoundingClientRect(); }
  };

  boot();
})();
