(function (root) {
  "use strict";

  function RumbleAudio() {
    this.ctx = null;
    this.enabled = true;
    this.master = null;
    this.comp = null;
  }

  RumbleAudio.prototype.ensure = function () {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return this.ctx;
    }
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    this.ctx = new AC();
    this.comp = this.ctx.createDynamicsCompressor();
    this.comp.threshold.value = -18;
    this.comp.knee.value = 18;
    this.comp.ratio.value = 8;
    this.comp.attack.value = 0.003;
    this.comp.release.value = 0.18;
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.28;
    this.master.connect(this.comp);
    this.comp.connect(this.ctx.destination);
    return this.ctx;
  };

  RumbleAudio.prototype.setEnabled = function (on) {
    this.enabled = !!on;
    if (this.master) this.master.gain.value = this.enabled ? 0.28 : 0;
  };

  RumbleAudio.prototype.tone = function (freq, dur, type, gain, slide) {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type || "square";
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain || 0.18, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  };

  RumbleAudio.prototype.noise = function (dur, gain, hp, band) {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    if (band) {
      filter.type = "bandpass";
      filter.frequency.value = band;
      filter.Q.value = 0.85;
    } else {
      filter.type = "highpass";
      filter.frequency.value = hp || 800;
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain || 0.2, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t);
  };

  RumbleAudio.prototype.pew = function () {
    this.tone(880, 0.07, "square", 0.09, 420);
    this.tone(1320, 0.05, "sawtooth", 0.05, 660);
  };

  RumbleAudio.prototype.subBoom = function (scale) {
    const s = scale || 1;
    this.tone(130, 0.42 * s, "sine", 0.42 * Math.min(1.2, s), 28);
  };

  RumbleAudio.prototype.crystalChime = function () {
    this.tone(1240, 0.16, "triangle", 0.16, 1860);
    this.tone(1760, 0.2, "sine", 0.12, 2480);
    this.tone(2480, 0.14, "triangle", 0.08, 3120);
  };

  RumbleAudio.prototype.shatter = function () {
    this.subBoom(1);
    this.noise(0.22, 0.34, 200, 1400);
    this.crystalChime();
    this.tone(620, 0.16, "triangle", 0.16, 1240);
  };

  RumbleAudio.prototype.boom = function (scale) {
    const s = scale || 1;
    this.subBoom(s);
    this.noise(0.28 * s, 0.38 * Math.min(1.15, s), 180, 900);
    this.tone(140, 0.28, "sawtooth", 0.22, 50);
  };

  RumbleAudio.prototype.coin = function () {
    this.tone(1320, 0.08, "sine", 0.12, 1760);
    this.tone(1760, 0.1, "triangle", 0.08, 1980);
  };

  RumbleAudio.prototype.thud = function () {
    this.tone(90, 0.16, "square", 0.18, 40);
    this.noise(0.1, 0.12, 180);
  };

  RumbleAudio.prototype.fanfare = function () {
    if (!this.enabled) return;
    const notes = [392, 523, 659, 784, 1046];
    const self = this;
    notes.forEach(function (freq, i) {
      setTimeout(function () {
        self.tone(freq, 0.28, "sawtooth", 0.14);
        self.tone(freq * 1.5, 0.22, "triangle", 0.08);
      }, i * 110);
    });
    setTimeout(function () { self.applause(); }, 180);
  };

  RumbleAudio.prototype.applause = function () {
    if (!this.enabled) return;
    const self = this;
    for (let i = 0; i < 18; i += 1) {
      setTimeout(function () {
        self.noise(0.08, 0.16, 900 + Math.random() * 800);
      }, i * 70);
    }
  };

  RumbleAudio.prototype.handle = function (event) {
    if (!event) return;
    if (event.type === "pew") this.pew();
    else if (event.type === "shatter") {
      this.shatter();
      if (event.hits) this.boom(1.15);
    } else if (event.type === "coin") this.coin();
    else if (event.type === "shield" || event.type === "hurt") this.thud();
    else if (event.type === "wave-clear" || event.type === "boss-down") {
      this.fanfare();
      if (event.type === "boss-down") this.boom(1.6);
    } else if (event.type === "rock-smash") this.boom(1.05);
    else if (event.type === "powerup" || event.type === "power-drop") this.coin();
    else if (event.type === "nova" || event.type === "mega-bomb") this.boom(1.7);
    else if (event.type === "shield-block") this.thud();
    else if (event.type === "boom") this.boom(event.scale || 1);
    else if (event.type === "time-slow") this.tone(420, 0.28, "sine", 0.16, 180);
    else if (event.type === "rail") this.tone(240, 0.12, "sawtooth", 0.12, 90);
    else if (event.type === "split") this.shatter();
  };

  root.RumbleAudio = RumbleAudio;
})(typeof window !== "undefined" ? window : globalThis);
