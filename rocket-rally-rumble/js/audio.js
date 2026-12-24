(function (root) {
  "use strict";

  function RumbleAudio() {
    this.ctx = null;
    this.enabled = true;
    this.master = null;
  }

  RumbleAudio.prototype.ensure = function () {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return this.ctx;
    }
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.22;
    this.master.connect(this.ctx.destination);
    return this.ctx;
  };

  RumbleAudio.prototype.setEnabled = function (on) {
    this.enabled = !!on;
    if (this.master) this.master.gain.value = this.enabled ? 0.22 : 0;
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
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain || 0.18, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  };

  RumbleAudio.prototype.noise = function (dur, gain, hp) {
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
    filter.type = "highpass";
    filter.frequency.value = hp || 800;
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

  RumbleAudio.prototype.shatter = function () {
    this.tone(620, 0.16, "triangle", 0.16, 1240);
    this.tone(980, 0.18, "sine", 0.12, 1480);
    this.noise(0.12, 0.12, 1400);
  };

  RumbleAudio.prototype.boom = function () {
    this.tone(140, 0.28, "sawtooth", 0.22, 50);
    this.noise(0.22, 0.2, 200);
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
      if (event.hits) this.boom();
    } else if (event.type === "coin") this.coin();
    else if (event.type === "shield" || event.type === "hurt") this.thud();
    else if (event.type === "wave-clear" || event.type === "boss-down") this.fanfare();
    else if (event.type === "rock-smash") this.boom();
    else if (event.type === "powerup" || event.type === "power-drop") this.coin();
    else if (event.type === "nova") this.boom();
    else if (event.type === "shield-block") this.thud();
  };

  root.RumbleAudio = RumbleAudio;
})(typeof window !== "undefined" ? window : globalThis);
