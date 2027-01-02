(function () {
  const DATA = window.ABC_DATA;
  const root = document.getElementById("root");
  const PREFIX = DATA.STORAGE_PREFIX;

  const state = {
    screen: "home",
    level: "level1",
    cast: "letters",
    letterCase: "upper",
    soundOn: true,
    stars: 0,
    bestStreak: 0,
    practicedLetters: {},
    practicedWords: {},
    rocket: { nose: "nose-round", window: "win-round", fins: "fin-blue", body: "body-coral", flame: "flame-sun", unlocked: [] },
    faces: {},
    talkingId: null,
    feedback: "",
    find: null,
    spell: null,
    read: null,
    math: null,
    paradeIndex: 0,
    paradePlaying: false,
    tapLetter: "A",
    win: null,
    trace: null,
    gate: null,
    blast: false
  };

  let paradeToken = 0;
  let winTimer = 0;
  let blastTimer = 0;
  let paradePauseTimer = 0;
  let speechTimer = 0;
  let audioEl = null;
  let audioToken = 0;
  let pendingAudioFinish = null;
  const audioLog = [];

  function $(sel, el) { return (el || document).querySelector(sel); }
  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }
  function displayLetter(letter) {
    if (/^\d+$/.test(letter)) return letter;
    return state.letterCase === "lower" ? letter.toLowerCase() : letter.toUpperCase();
  }
  function buddyById(id) {
    return DATA.LETTERS.concat(DATA.NUMBERS).find((item) => item.letter === String(id).toUpperCase() || item.letter === String(id));
  }
  function castList() {
    return state.cast === "numbers" ? DATA.NUMBERS : DATA.LETTERS;
  }
  function shuffle(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }
  function pickChoices(target, pool, count) {
    const others = shuffle(pool.filter((item) => item !== target)).slice(0, count - 1);
    return shuffle([target].concat(others));
  }

  function loadState() {
    try {
      const stars = Number(localStorage.getItem(PREFIX + ".stars") || "0");
      state.stars = Number.isFinite(stars) ? stars : 0;
      state.bestStreak = Number(localStorage.getItem(PREFIX + ".bestStreak") || "0") || 0;
      state.soundOn = localStorage.getItem(PREFIX + ".soundOn") !== "false";
      const level = localStorage.getItem(PREFIX + ".ageLevel");
      if (level === "level1" || level === "level2") state.level = level;
      const cast = localStorage.getItem(PREFIX + ".castMode");
      if (cast === "letters" || cast === "numbers") state.cast = cast;
      const letterCase = localStorage.getItem(PREFIX + ".letterCase");
      if (letterCase === "upper" || letterCase === "lower") state.letterCase = letterCase;
      state.practicedLetters = JSON.parse(localStorage.getItem(PREFIX + ".practicedLetters") || "{}");
      state.practicedWords = JSON.parse(localStorage.getItem(PREFIX + ".practicedWords") || "{}");
      const rocket = JSON.parse(localStorage.getItem(PREFIX + ".rocket") || "null");
      if (rocket && typeof rocket === "object") state.rocket = Object.assign(state.rocket, rocket);
    } catch (err) {
      /* keep defaults */
    }
  }
  function saveState() {
    try {
      localStorage.setItem(PREFIX + ".stars", String(state.stars));
      localStorage.setItem(PREFIX + ".bestStreak", String(state.bestStreak));
      localStorage.setItem(PREFIX + ".soundOn", String(state.soundOn));
      localStorage.setItem(PREFIX + ".ageLevel", state.level);
      localStorage.setItem(PREFIX + ".castMode", state.cast);
      localStorage.setItem(PREFIX + ".letterCase", state.letterCase);
      localStorage.setItem(PREFIX + ".practicedLetters", JSON.stringify(state.practicedLetters));
      localStorage.setItem(PREFIX + ".practicedWords", JSON.stringify(state.practicedWords));
      localStorage.setItem(PREFIX + ".rocket", JSON.stringify(state.rocket));
    } catch (err) {
      /* private mode */
    }
  }
  function markLetter(letter) {
    state.practicedLetters[String(letter).toUpperCase()] = true;
    saveState();
  }
  function markWord(word) {
    state.practicedWords[String(word).toUpperCase()] = true;
    saveState();
  }
  function addStar() {
    state.stars += 1;
    saveState();
  }

  function clearTimer(id) {
    if (id) window.clearTimeout(id);
    return 0;
  }
  function haltAudioElement(el) {
    if (!el) return;
    el.onended = null;
    el.onerror = null;
    el.oncanplay = null;
    el.onloadeddata = null;
    try { el.pause(); } catch (err) { /* already stopped */ }
    try { el.currentTime = 0; } catch (err) { /* ignore */ }
    try { el.removeAttribute("src"); el.load(); } catch (err) { /* ignore */ }
  }
  function stopAudio() {
    audioToken += 1;
    haltAudioElement(audioEl);
    audioEl = null;
    speechTimer = clearTimer(speechTimer);
    if (window.speechSynthesis) {
      try { window.speechSynthesis.cancel(); } catch (err) { /* iOS can throw */ }
    }
    state.talkingId = null;
    if (pendingAudioFinish) {
      const finish = pendingAudioFinish;
      pendingAudioFinish = null;
      finish();
    }
  }
  function speakFallback(text, token) {
    return new Promise((resolve) => {
      if (token !== audioToken || !state.soundOn || !window.speechSynthesis) {
        resolve();
        return;
      }
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 0.9;
      utter.pitch = 1.12;
      utter.lang = "en-US";
      const done = () => {
        if (token !== audioToken) {
          resolve();
          return;
        }
        resolve();
      };
      utter.onend = done;
      utter.onerror = done;
      try {
        window.speechSynthesis.speak(utter);
      } catch (err) {
        resolve();
        return;
      }
      speechTimer = window.setTimeout(done, Math.max(1400, text.length * 90));
    });
  }
  function playSrc(src, fallbackText, talkingId) {
    stopAudio();
    const token = audioToken;
    audioLog.push(src);
    if (audioLog.length > 40) audioLog.shift();
    if (!state.soundOn) return Promise.resolve();
    state.talkingId = talkingId || null;
    renderTalking();
    return new Promise((resolve) => {
      const audio = new Audio(src);
      audioEl = audio;
      let done = false;
      let fallbackStarted = false;
      const finish = () => {
        if (done) return;
        done = true;
        if (pendingAudioFinish === finish) pendingAudioFinish = null;
        if (token !== audioToken) {
          resolve();
          return;
        }
        if (audioEl === audio) audioEl = null;
        state.talkingId = null;
        renderTalking();
        resolve();
      };
      pendingAudioFinish = finish;
      const failOver = () => {
        if (token !== audioToken || fallbackStarted || done) return;
        fallbackStarted = true;
        speakFallback(fallbackText || "", token).then(finish);
      };
      audio.onended = () => {
        if (token !== audioToken) return;
        finish();
      };
      audio.onerror = failOver;
      let playPromise;
      try {
        playPromise = audio.play();
      } catch (err) {
        failOver();
        return;
      }
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch((err) => {
          if (token !== audioToken) return;
          if (err && err.name === "AbortError") return;
          failOver();
        });
      }
    });
  }
  function playLetter(letter) {
    const buddy = buddyById(letter);
    const file = /^\d+$/.test(letter) ? letter : String(letter).toLowerCase();
    const spoken = buddy ? `${displayLetter(buddy.letter)}! ${buddy.phonics}! ${buddy.word}!` : String(letter);
    return playSrc(`./audio/${file}.mp3`, spoken, String(letter).toUpperCase());
  }
  function playWord(word) {
    const upper = String(word).toUpperCase();
    return playSrc(`./audio/word_${upper.toLowerCase()}.mp3`, upper, null);
  }
  function playClip(name, fallback) {
    return playSrc(`./audio/${name}.mp3`, fallback, null);
  }
  function yay() {
    const clips = ["yay_1", "yay_2", "yay_3"];
    return playClip(clips[Math.floor(Math.random() * clips.length)], "Yay!");
  }

  function buddyHtml(letter, size, mood) {
    const buddy = buddyById(letter) || DATA.LETTERS[0];
    const id = buddy.letter;
    const src = /^\d+$/.test(id) ? `./chars/numbers/${id}.webp` : `./chars/letters/${id}.webp`;
    const face = (state.faces[id] && state.faces[id].faces && state.faces[id].faces[0]) || null;
    const talking = state.talkingId === id;
    const moodClass = talking ? "talking" : (mood || "idle");
    let faceSvg = "";
    if (face && face.leftEye && face.rightEye && face.mouth) {
      const mouthOpen = talking ? 7 : 3.2;
      faceSvg = `<svg class="buddy-face" viewBox="0 0 100 100" aria-hidden="true">
        <ellipse cx="${face.leftEye.cx}" cy="${face.leftEye.cy}" rx="${face.leftEye.rx * 0.35}" ry="${talking ? face.leftEye.ry * 0.22 : face.leftEye.ry * 0.18}" fill="#2B1410"></ellipse>
        <ellipse cx="${face.rightEye.cx}" cy="${face.rightEye.cy}" rx="${face.rightEye.rx * 0.35}" ry="${talking ? face.rightEye.ry * 0.22 : face.rightEye.ry * 0.18}" fill="#2B1410"></ellipse>
        <ellipse cx="${face.mouth.cx}" cy="${face.mouth.cy}" rx="${face.mouth.rx * 0.72}" ry="${mouthOpen * 0.35}" fill="#C95568"></ellipse>
      </svg>`;
    }
    const caseBadge = !/^\d+$/.test(id) && state.letterCase === "lower"
      ? `<span class="case-letter">${escapeHtml(id.toLowerCase())}</span>`
      : "";
    return `<span class="letter-buddy mood-${moodClass}" data-letter="${escapeHtml(id)}" style="width:${size}px;height:${size}px">
      <span class="buddy-art"><img src="${src}" alt="" width="${size}" height="${size}">${faceSvg}${caseBadge}</span>
    </span>`;
  }
  function renderTalking() {
    document.querySelectorAll(".letter-buddy").forEach((node) => {
      const id = node.getAttribute("data-letter");
      node.classList.toggle("mood-talking", state.talkingId === id);
    });
  }

  function clearWinTimer() {
    winTimer = clearTimer(winTimer);
  }
  function clearBlastTimer() {
    blastTimer = clearTimer(blastTimer);
    state.blast = false;
  }
  function stopParade() {
    paradeToken += 1;
    paradePauseTimer = clearTimer(paradePauseTimer);
    state.paradePlaying = false;
  }
  function goHome() {
    clearWinTimer();
    clearBlastTimer();
    stopParade();
    stopAudio();
    state.win = null;
    state.gate = null;
    state.screen = "home";
    state.feedback = "";
    state.find = null;
    state.spell = null;
    state.read = null;
    state.math = null;
    state.trace = null;
    render();
  }
  function setLetterCase(next) {
    if (next !== "upper" && next !== "lower") return;
    if (state.letterCase === next) {
      render();
      return;
    }
    state.letterCase = next;
    saveState();
    render();
  }
  function letterScreens() {
    if (state.screen === "home" || state.screen === "trace" || state.screen === "spell" || state.screen === "read") return true;
    if (state.screen === "tap" || state.screen === "find" || state.screen === "parade") return state.cast !== "numbers";
    return false;
  }
  function startWin(nextScreen) {
    state.win = { nextScreen: nextScreen, started: Date.now() };
    addStar();
    yay();
    render();
    clearWinTimer();
    winTimer = window.setTimeout(() => {
      advanceWin();
    }, DATA.WIN_AUTO_MS);
  }
  function advanceWin() {
    clearWinTimer();
    const next = state.win && state.win.nextScreen;
    state.win = null;
    if (next === "find") startFind();
    else if (next === "spell") startSpell();
    else if (next === "read") startRead();
    else if (next === "math") startMath();
    else if (next === "parade") startParade();
    else if (next === "trace") startTrace();
    else goHome();
  }

  function openGate(action) {
    const a = 2 + Math.floor(Math.random() * 8);
    const b = 2 + Math.floor(Math.random() * 8);
    state.gate = { a, b, answer: a + b, action, error: "" };
    render();
  }
  function closeGate() {
    state.gate = null;
    render();
  }
  function submitGate(value) {
    if (!state.gate) return;
    if (Number(value) !== state.gate.answer) {
      state.gate.error = "Please try the grown-up question again.";
      render();
      return;
    }
    const action = state.gate.action;
    state.gate = null;
    if (action.type === "link") {
      window.open(action.href, "_blank", "noopener");
      render();
      return;
    }
    if (action.type === "parents") {
      state.screen = "parents";
      render();
    }
  }

  function startFind() {
    stopParade();
    stopAudio();
    const pool = castList();
    const target = pool[Math.floor(Math.random() * pool.length)];
    const count = state.stars >= 3 ? 4 : 3;
    state.find = {
      target: target.letter,
      choices: pickChoices(target.letter, pool.map((item) => item.letter), count),
      won: false,
      moods: {}
    };
    state.screen = "find";
    state.win = null;
    render();
    const prompt = state.cast === "numbers"
      ? `Can you find the number ${target.letter}?`
      : `Can you find the letter ${displayLetter(target.letter)}?`;
    playClip("find_prompt", prompt).then(() => playLetter(target.letter));
  }
  function tapFind(letter) {
    if (!state.find || state.find.won) return;
    if (letter === state.find.target) {
      state.find.won = true;
      state.find.moods[letter] = "dance";
      markLetter(letter);
      state.feedback = "You found it!";
      startWin("find");
    } else {
      state.find.moods[letter] = "wiggle";
      state.feedback = "Nice try! Listen again.";
      render();
      playClip("try_again", "Nice try! Listen again.").then(() => {
        if (state.find) state.find.moods[letter] = "idle";
        render();
      });
    }
  }

  function spellChoiceCount() {
    return state.stars >= 3 ? 4 : 3;
  }
  function spellChoicesForStep(word, step) {
    const needed = word.letters[step];
    const pool = DATA.LETTERS.map((item) => item.letter);
    return pickChoices(needed, pool, spellChoiceCount());
  }
  function spellPrompt(spell) {
    return `Tap letter ${spell.step + 1} of ${spell.word.letters.length}`;
  }
  function startSpell(forced) {
    stopParade();
    stopAudio();
    const forcedName = typeof forced === "string" ? forced.toUpperCase() : "";
    const word = (forcedName && DATA.WORDS.find((item) => item.word === forcedName))
      || DATA.WORDS[Math.floor(Math.random() * DATA.WORDS.length)];
    state.spell = {
      word,
      step: 0,
      filled: [],
      choices: spellChoicesForStep(word, 0),
      won: false,
      moods: {}
    };
    state.screen = "spell";
    state.win = null;
    state.feedback = "";
    render();
    playClip("spell_prompt", "Let's build the word!").then(() => playWord(word.word));
  }
  function tapSpell(letter) {
    if (!state.spell || state.spell.won) return;
    const needed = state.spell.word.letters[state.spell.step];
    if (letter === needed) {
      state.spell.filled[state.spell.step] = letter;
      markLetter(letter);
      state.spell.moods = {};
      state.spell.step += 1;
      if (state.spell.step >= state.spell.word.letters.length) {
        state.spell.won = true;
        markWord(state.spell.word.word);
        state.feedback = "You built it!";
        startWin("spell");
      } else {
        state.feedback = "";
        state.spell.choices = spellChoicesForStep(state.spell.word, state.spell.step);
        render();
        playLetter(letter);
      }
    } else {
      state.spell.moods[letter] = "wiggle";
      state.feedback = "Almost! Try another letter.";
      render();
      playClip("try_again", "Almost! Try another letter.").then(() => {
        if (state.spell) state.spell.moods[letter] = "idle";
        render();
      });
    }
  }

  function startRead() {
    stopParade();
    stopAudio();
    const word = DATA.WORDS[Math.floor(Math.random() * DATA.WORDS.length)];
    const choices = pickChoices(word.word, DATA.WORDS.map((item) => item.word), 3).map((name) => DATA.WORDS.find((item) => item.word === name));
    state.read = { word, choices, won: false };
    state.screen = "read";
    render();
    playWord(word.word);
  }
  function tapRead(word) {
    if (!state.read || state.read.won) return;
    if (word === state.read.word.word) {
      state.read.won = true;
      markWord(word);
      startWin("read");
    } else {
      state.feedback = "Good looking! Try another picture.";
      render();
      playClip("try_again", "Good looking! Try another picture.");
    }
  }

  function startMath() {
    stopParade();
    stopAudio();
    const left = 1 + Math.floor(Math.random() * 5);
    const right = 1 + Math.floor(Math.random() * 5);
    const answer = left + right;
    const choices = pickChoices(answer, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 3);
    state.math = { left, right, answer, choices, won: false, moods: {} };
    state.screen = "math";
    render();
    playClip("math_prompt", `What is ${left} plus ${right}?`);
  }
  function tapMath(value) {
    if (!state.math || state.math.won) return;
    if (Number(value) === state.math.answer) {
      state.math.won = true;
      startWin("math");
    } else {
      state.math.moods[value] = "wiggle";
      state.feedback = "Keep counting! You can do it.";
      render();
      playClip("try_again", "Keep counting! You can do it.");
    }
  }

  function startParade() {
    stopParade();
    stopAudio();
    state.screen = "parade";
    state.paradeIndex = 0;
    state.paradePlaying = false;
    state.win = null;
    render();
  }
  function tapParade(letter) {
    const list = castList();
    const index = list.findIndex((item) => item.letter === String(letter));
    if (index < 0) return;
    stopParade();
    state.paradeIndex = index;
    state.win = null;
    markLetter(list[index].letter);
    render();
    playLetter(list[index].letter);
  }
  async function runParade(from) {
    const token = ++paradeToken;
    paradePauseTimer = clearTimer(paradePauseTimer);
    state.paradePlaying = true;
    const list = castList();
    for (let i = from; i < list.length; i += 1) {
      if (token !== paradeToken) return;
      state.paradeIndex = i;
      render();
      markLetter(list[i].letter);
      await playLetter(list[i].letter);
      if (token !== paradeToken) return;
      await new Promise((resolve) => {
        paradePauseTimer = window.setTimeout(resolve, DATA.PARADE_PAUSE_MS);
      });
    }
    if (token !== paradeToken) return;
    state.paradePlaying = false;
    startWin("parade");
  }

  function startTrace() {
    stopParade();
    stopAudio();
    const pool = DATA.LETTERS;
    const item = pool[Math.floor(Math.random() * pool.length)];
    state.trace = { letter: item.letter, done: false, coverage: 0 };
    state.screen = "trace";
    state.win = null;
    render();
    playLetter(item.letter);
    window.requestAnimationFrame(setupTraceCanvas);
  }

  function letterPathPoints(letter, lower, w, h) {
    const glyph = lower ? letter.toLowerCase() : letter.toUpperCase();
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#000";
    ctx.font = `900 ${Math.floor(h * 0.72)}px Nunito, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(glyph, w / 2, h / 2 + 8);
    const data = ctx.getImageData(0, 0, w, h).data;
    const points = [];
    for (let y = 0; y < h; y += 6) {
      for (let x = 0; x < w; x += 6) {
        if (data[(y * w + x) * 4 + 3] > 80) points.push({ x, y, hit: false });
      }
    }
    return points;
  }

  function setupTraceCanvas() {
    const canvas = document.getElementById("trace-canvas");
    if (!canvas || !state.trace) return;
    const size = Math.min(340, Math.max(280, canvas.parentElement.clientWidth - 8));
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const lower = state.letterCase === "lower";
    const points = letterPathPoints(state.trace.letter, lower, size, size);
    state.trace.points = points;
    state.trace.drawing = false;
    function paintGuide() {
      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = "rgba(255, 77, 109, 0.16)";
      ctx.font = `900 ${Math.floor(size * 0.72)}px Nunito, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(displayLetter(state.trace.letter), size / 2, size / 2 + 8);
    }
    paintGuide();
    function pos(event) {
      const rect = canvas.getBoundingClientRect();
      const src = event.touches ? event.touches[0] : event;
      return {
        x: (src.clientX - rect.left) * (canvas.width / rect.width),
        y: (src.clientY - rect.top) * (canvas.height / rect.height)
      };
    }
    function hit(x, y) {
      const radius = 28;
      let newly = 0;
      points.forEach((pt) => {
        if (!pt.hit && (pt.x - x) * (pt.x - x) + (pt.y - y) * (pt.y - y) <= radius * radius) {
          pt.hit = true;
          newly += 1;
        }
      });
      return newly;
    }
    function spark(x, y) {
      ctx.fillStyle = "#ff5d8f";
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffd23f";
      ctx.beginPath();
      ctx.arc(x + 6, y - 5, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    function progress() {
      const hitCount = points.filter((pt) => pt.hit).length;
      state.trace.coverage = points.length ? hitCount / points.length : 0;
      if (!state.trace.done && state.trace.coverage >= 0.62) {
        state.trace.done = true;
        markLetter(state.trace.letter);
        startWin("trace");
      }
    }
    function down(event) {
      event.preventDefault();
      state.trace.drawing = true;
      const p = pos(event);
      hit(p.x, p.y);
      spark(p.x, p.y);
      progress();
    }
    function move(event) {
      if (!state.trace.drawing) return;
      event.preventDefault();
      const p = pos(event);
      hit(p.x, p.y);
      spark(p.x, p.y);
      progress();
    }
    function up() { state.trace.drawing = false; }
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointerleave", up);
    canvas.addEventListener("touchstart", down, { passive: false });
    canvas.addEventListener("touchmove", move, { passive: false });
    canvas.addEventListener("touchend", up);
  }

  function rocketUnlocked(part) {
    return part.cost === 0 || state.stars >= part.cost || (state.rocket.unlocked || []).includes(part.id);
  }
  function equipPart(kind, id) {
    const part = DATA.ROCKET_PARTS[kind].find((item) => item.id === id);
    if (!part || !rocketUnlocked(part)) return;
    state.rocket[kind] = id;
    saveState();
    render();
  }
  function rocketSvg() {
    const body = DATA.ROCKET_PARTS.body.find((item) => item.id === state.rocket.body) || DATA.ROCKET_PARTS.body[0];
    const flame = DATA.ROCKET_PARTS.flame.find((item) => item.id === state.rocket.flame) || DATA.ROCKET_PARTS.flame[0];
    const nose = state.rocket.nose;
    const win = state.rocket.window;
    const fins = state.rocket.fins;
    const noseColor = nose === "nose-moon" ? "#d7c8ff" : nose === "nose-star" ? "#ffd23f" : "#ff4d6d";
    const finColor = fins === "fin-gold" ? "#f4b400" : fins === "fin-rainbow" ? "#7ed957" : "#3d8bff";
    const windowMark = win === "win-heart" ? "♥" : win === "win-star" ? "★" : "";
    return `<svg class="rocket-preview ${state.blast ? "blast" : ""}" viewBox="0 0 180 240" aria-label="Your rocket">
      <polygon points="90,12 118,70 62,70" fill="${noseColor}"></polygon>
      <rect x="62" y="70" width="56" height="100" rx="18" fill="${body.color}"></rect>
      <circle cx="90" cy="112" r="16" fill="#e4f1ff" stroke="#3d8bff" stroke-width="4"></circle>
      <text x="90" y="118" text-anchor="middle" font-size="16">${windowMark}</text>
      <polygon points="62,140 34,188 62,170" fill="${finColor}"></polygon>
      <polygon points="118,140 146,188 118,170" fill="${finColor}"></polygon>
      <ellipse cx="90" cy="196" rx="14" ry="24" fill="${flame.color}"></ellipse>
    </svg>`;
  }

  function skyHtml() {
    return `<div class="rocket-sky" aria-hidden="true"><div class="sky-sun"></div>
      <span class="sky-star" style="left:18%;top:22%;width:10px;height:10px"></span>
      <span class="sky-star" style="left:72%;top:16%;width:8px;height:8px"></span>
      <span class="sky-star" style="left:84%;top:38%;width:12px;height:12px"></span></div>`;
  }
  function hudHtml() {
    const homeBtn = state.screen === "home" && !state.gate ? "" : `<button class="icon-btn home-btn" type="button" data-action="home" aria-label="Home">🏠</button>`;
    return `<header class="hud">${homeBtn}
      <div class="hud-brand"><span class="beta-badge">BETA</span><strong>ABC Rocket Quest</strong></div>
      <div class="hud-stats">
        <span class="stat-pill"><span class="gold-star">★</span> ${state.stars}</span>
        <button class="icon-btn" type="button" data-action="sound" aria-label="${state.soundOn ? "Sound on" : "Sound off"}">${state.soundOn ? "🔊" : "🔇"}</button>
        <button class="text-btn" type="button" data-action="parents">Parents</button>
      </div>
    </header>`;
  }
  function footerHtml() {
    const year = new Date().getFullYear();
    return `<footer class="parent-footer"><p>More from Delavido Labs</p>
      <nav aria-label="Parent links">
        <button class="linkish" type="button" data-gate-link="${DATA.LINKS.site}">Delavido Labs</button>
        <button class="linkish" type="button" data-gate-link="${DATA.LINKS.privacy}">Privacy Policy</button>
        <button class="linkish" type="button" data-gate-link="${DATA.LINKS.support}">Support</button>
      </nav>
      <p class="copyright">&copy; ${year} Delavido Labs LLC</p></footer>`;
  }
  function winHtml() {
    if (!state.win) return "";
    return `<div class="win-bar" data-testid="win-bar">
      <div class="spinning-coin" aria-hidden="true">★</div>
      <p class="feedback">You did it!</p>
      <button class="win-arrow" type="button" data-action="win-next" aria-label="Next">➜</button>
    </div>`;
  }
  function caseToggleHtml() {
    if (!letterScreens()) return "";
    return `<div class="case-toggle-wrap">
      <p class="case-toggle-label" id="letter-case-label">Letter case</p>
      <div class="case-toggle" role="group" aria-labelledby="letter-case-label" aria-label="Letter case">
        <button type="button" class="${state.letterCase === "upper" ? "is-on" : ""}" data-case="upper" title="Uppercase letters">ABC</button>
        <button type="button" class="${state.letterCase === "lower" ? "is-on" : ""}" data-case="lower" title="Lowercase letters">abc</button>
      </div>
    </div>`;
  }
  function countEmojisHtml(item) {
    const count = Math.max(1, Number(item.letter) || 1);
    const icons = Array.from({ length: count }, () => `<span class="count-emoji">${item.emoji}</span>`).join("");
    return `<div class="count-emojis" data-testid="count-emojis" data-count="${count}" aria-label="${escapeHtml(item.word)}">${icons}</div>`;
  }
  function paradeCardsHtml(list) {
    return `<div class="letter-grid" data-testid="parade-cards">${list.map((item) => `<button class="letter-card ${item.letter === (list[state.paradeIndex] || list[0]).letter ? "is-active" : ""}" type="button" data-parade-tap="${item.letter}" aria-label="${/^\d+$/.test(item.letter) ? "Number" : "Letter"} ${displayLetter(item.letter)}">
      ${buddyHtml(item.letter, 64, "idle")}<span class="choice-glyph">${escapeHtml(displayLetter(item.letter))}</span><span class="card-emoji">${item.emoji}</span>
    </button>`).join("")}</div>`;
  }

  function homeHtml() {
    const numbers = state.cast === "numbers";
    const parade = (numbers ? DATA.NUMBERS : DATA.LETTERS).slice(0, 6).map((item) => buddyHtml(item.letter, 52, "idle")).join("");
    const level1 = state.level === "level1";
    const modes = level1 ? `
      <button class="mode-card tap" type="button" data-screen="tap"><span class="mode-emoji">👆</span><span class="mode-title">Tap &amp; Talk</span><span class="mode-copy">${numbers ? "1 to 20 playground" : "A to Z playground"}</span></button>
      <button class="mode-card find" type="button" data-screen="find"><span class="mode-emoji">⭐</span><span class="mode-title">${numbers ? "Find the Number!" : "Find the Letter!"}</span><span class="mode-copy">A happy mini-game</span></button>
      <button class="mode-card parade" type="button" data-screen="parade"><span class="mode-emoji">🎶</span><span class="mode-title">${numbers ? "123 Parade" : "ABC Parade"}</span><span class="mode-copy">Sing and dance</span></button>
      <button class="mode-card trace" type="button" data-screen="trace"><span class="mode-emoji">✏️</span><span class="mode-title">Trace Letters</span><span class="mode-copy">Follow with your finger</span></button>
      <button class="mode-card rocket" type="button" data-screen="rocket"><span class="mode-emoji">🚀</span><span class="mode-title">Build Your Rocket</span><span class="mode-copy">Use stars for rocket parts</span></button>
    ` : `
      <button class="mode-card spell" type="button" data-screen="spell"><span class="mode-emoji">✏️</span><span class="mode-title">Build the Word</span><span class="mode-copy">Spell with talking letters</span></button>
      <button class="mode-card read" type="button" data-screen="read"><span class="mode-emoji">📖</span><span class="mode-title">Read &amp; Match</span><span class="mode-copy">Read the word, tap the picture</span></button>
      <button class="mode-card math" type="button" data-screen="math"><span class="mode-emoji">➕</span><span class="mode-title">Buddy Math</span><span class="mode-copy">Add with Number Buddies</span></button>
      <button class="mode-card trace" type="button" data-screen="trace"><span class="mode-emoji">✍️</span><span class="mode-title">Trace Letters</span><span class="mode-copy">Follow with your finger</span></button>
      <button class="mode-card rocket" type="button" data-screen="rocket"><span class="mode-emoji">🚀</span><span class="mode-title">Build Your Rocket</span><span class="mode-copy">Use stars for rocket parts</span></button>
    `;
    return `<section class="title-screen">
      <div class="title-hero">
        <p class="eyebrow">Delavido Labs LLC</p>
        <img class="title-logo" src="./logo.webp" alt="" width="340" height="118">
        <h1>ABC Rocket Quest</h1>
        <p class="subtitle">Tap a buddy. Hear the letter. Smile!</p>
      </div>
      <div class="level-toggle" role="group" aria-label="Age level">
        <button type="button" class="${state.level === "level1" ? "is-on" : ""}" data-level="level1"><strong>Level 1 · Pre-Readers</strong><span>Ages 1–3</span></button>
        <button type="button" class="${state.level === "level2" ? "is-on" : ""}" data-level="level2"><strong>Level 2 · Beginning Readers</strong><span>Ages 4–6</span></button>
      </div>
      ${caseToggleHtml()}
      <div class="cast-toggle" role="group" aria-label="Letters or numbers">
        <button type="button" class="${state.cast === "letters" ? "is-on" : ""}" data-cast="letters">ABC</button>
        <button type="button" class="${state.cast === "numbers" ? "is-on" : ""}" data-cast="numbers">123</button>
      </div>
      <div class="title-parade">${parade}</div>
      <div class="mode-grid">${modes}</div>
    </section>`;
  }

  function tapHtml() {
    const list = castList();
    const current = buddyById(state.tapLetter) || list[0];
    const numbers = state.cast === "numbers";
    const cards = list.map((item) => `<button class="letter-card ${item.letter === current.letter ? "is-active" : ""}" type="button" data-tap="${item.letter}" aria-label="${numbers ? "Number" : "Letter"} ${displayLetter(item.letter)}">
      ${buddyHtml(item.letter, 64, "idle")}<span class="choice-glyph">${escapeHtml(displayLetter(item.letter))}</span><span class="card-emoji">${item.emoji}</span>
    </button>`).join("");
    return `<section class="mode-screen">
      ${caseToggleHtml()}
      <p class="mode-prompt" data-testid="mode-prompt">${numbers ? "Tap any number to hear it!" : "Tap any letter to hear it!"}</p>
      <div class="featured-stage">
        <button class="featured-buddy-btn" type="button" data-action="hear-tap">${buddyHtml(current.letter, 180, "happy")}</button>
        <p class="stage-caption"><span class="stage-letter">${escapeHtml(displayLetter(current.letter))}</span><span>${current.emoji} ${escapeHtml(current.word)}</span></p>
        ${numbers ? countEmojisHtml(current) : ""}
      </div>
      <div class="letter-grid">${cards}</div>
    </section>`;
  }

  function findHtml() {
    const find = state.find;
    const cards = find.choices.map((letter) => `<button class="choice-card" type="button" data-find="${letter}" aria-label="Letter ${displayLetter(letter)}" data-answer="${letter === find.target ? "yes" : "no"}">
      ${buddyHtml(letter, 72, find.moods[letter] || "idle")}
      <span class="choice-glyph">${escapeHtml(displayLetter(letter))}</span>
    </button>`).join("");
    return `<section class="mode-screen find-screen">
      ${caseToggleHtml()}
      <div class="find-prompt">
        <p>${state.cast === "numbers" ? "Can you find the number" : "Can you find"}</p>
        <div class="find-target-chip">${escapeHtml(displayLetter(find.target))}</div>
        <button class="hear-again" type="button" data-action="hear-find">🔊 Hear Again</button>
      </div>
      <p class="feedback">${escapeHtml(state.feedback)}</p>
      <div class="choice-row count-${find.choices.length}" data-testid="find-choices">${cards}</div>
      ${find.won ? winHtml() : ""}
    </section>`;
  }

  function spellHtml() {
    const spell = state.spell;
    const displayWord = state.letterCase === "lower" ? spell.word.word.toLowerCase() : spell.word.word;
    const slots = spell.word.letters.map((letter, index) => {
      const filled = spell.won || index < spell.step;
      if (filled) {
        const shown = displayLetter(spell.filled[index] || letter);
        return `<div class="word-slot is-filled" data-testid="filled-slot">${escapeHtml(shown)}</div>`;
      }
      const active = index === spell.step ? " is-active" : "";
      return `<div class="word-slot is-missing${active}" data-testid="blank-slot"${index === spell.step ? ' data-active="yes"' : ""}>?</div>`;
    }).join("");
    const needed = spell.won ? "" : spell.word.letters[spell.step];
    const choices = spell.won ? "" : spell.choices.map((letter) => `<button class="choice-card" type="button" data-spell="${letter}" aria-label="Letter ${displayLetter(letter)}" data-answer="${letter === needed ? "yes" : "no"}">
      ${buddyHtml(letter, 72, spell.moods[letter] || "idle")}
      <span class="choice-glyph">${escapeHtml(displayLetter(letter))}</span>
    </button>`).join("");
    const prompt = spell.won
      ? ""
      : `<p class="spell-step-prompt" data-testid="spell-prompt">${escapeHtml(spellPrompt(spell))}</p>`;
    const confetti = spell.won
      ? `<div class="confetti" data-testid="spell-confetti" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div>`
      : "";
    return `<section class="mode-screen spell-screen">
      ${caseToggleHtml()}
      <div class="level2-prompt">
        <div class="word-picture" aria-hidden="true">${spell.word.emoji}</div>
        ${spell.won ? `<p class="word-label" data-testid="solved-word">${escapeHtml(displayWord)}</p>` : ""}
        <button class="hear-again" type="button" data-action="hear-spell">🔊 Hear Word</button>
      </div>
      <div class="word-slots" data-testid="spell-slots">${slots}</div>
      ${prompt}
      <p class="feedback">${escapeHtml(state.feedback)}</p>
      ${spell.won ? "" : `<div class="choice-row count-${spell.choices.length}" data-testid="spell-choices">${choices}</div>`}
      ${confetti}
      ${spell.won ? winHtml() : ""}
    </section>`;
  }

  function readHtml() {
    const read = state.read;
    const pics = read.choices.map((item) => `<button class="picture-card" type="button" data-read="${item.word}" aria-label="${item.word}"><span class="picture-emoji">${item.emoji}</span></button>`).join("");
    return `<section class="mode-screen">
      ${caseToggleHtml()}
      <div class="level2-prompt">
        <p class="word-label">${escapeHtml(state.letterCase === "lower" ? read.word.word.toLowerCase() : read.word.word)}</p>
        <button class="hear-again" type="button" data-action="hear-read">🔊 Hear Word</button>
      </div>
      <p class="feedback">${escapeHtml(state.feedback)}</p>
      <div class="picture-row">${pics}</div>
      ${read.won ? winHtml() : ""}
    </section>`;
  }

  function mathHtml() {
    const math = state.math;
    const choices = math.choices.map((value) => `<button class="choice-card" type="button" data-math="${value}">${buddyHtml(String(value), 72, math.moods[value] || "idle")}<span class="choice-glyph">${value}</span></button>`).join("");
    return `<section class="mode-screen math-screen">
      <div class="level2-prompt">
        <div class="math-equation"><span>${math.left}</span><span class="math-op">+</span><span>${math.right}</span><span class="math-op">=</span><span>?</span></div>
        <button class="hear-again" type="button" data-action="hear-math">🔊 Hear Again</button>
      </div>
      <p class="feedback">${escapeHtml(state.feedback)}</p>
      <div class="choice-row count-3">${choices}</div>
      ${math.won ? winHtml() : ""}
    </section>`;
  }

  function paradeHtml() {
    const list = castList();
    const current = list[state.paradeIndex] || list[0];
    const numbers = state.cast === "numbers";
    const dots = list.map((item, index) => `<button class="parade-dot ${index === state.paradeIndex ? "is-now" : ""} ${index < state.paradeIndex ? "is-done" : ""}" type="button" data-parade-tap="${item.letter}" style="background:${item.color}" aria-label="${numbers ? "Number" : "Letter"} ${displayLetter(item.letter)}">${escapeHtml(displayLetter(item.letter))}</button>`).join("");
    return `<section class="mode-screen parade-screen">
      ${caseToggleHtml()}
      <p class="mode-prompt" data-testid="mode-prompt">${numbers ? "Tap any number to hear it!" : "Tap any letter to hear it!"}</p>
      <div class="featured-stage parade-stage">
        ${buddyHtml(current.letter, 200, state.paradePlaying ? "talking" : "idle")}
        <p class="stage-caption"><span class="stage-letter">${escapeHtml(displayLetter(current.letter))}</span><span>${current.emoji} ${escapeHtml(current.word)}</span></p>
        ${numbers ? countEmojisHtml(current) : ""}
      </div>
      <div class="parade-controls">
        <button class="giant-arrow" type="button" data-action="parade-prev" aria-label="Previous letter">◀</button>
        <button class="play-pause" type="button" data-action="parade-toggle">${state.paradePlaying ? "❚❚ Pause" : "▶ Play"}</button>
        <button class="giant-arrow" type="button" data-action="parade-next" aria-label="Next letter">▶</button>
      </div>
      <div class="parade-track">${dots}</div>
      ${paradeCardsHtml(list)}
      ${state.win ? winHtml() : ""}
    </section>`;
  }

  function traceHtml() {
    return `<section class="mode-screen">
      ${caseToggleHtml()}
      <div class="find-prompt">
        <p>Trace the letter ${escapeHtml(displayLetter(state.trace.letter))}</p>
        <button class="hear-again" type="button" data-action="hear-trace">🔊 Hear Letter</button>
      </div>
      <div class="trace-wrap"><canvas id="trace-canvas" class="trace-canvas" data-testid="trace-canvas" width="320" height="320"></canvas></div>
      ${state.win ? winHtml() : ""}
    </section>`;
  }

  function rocketHtml() {
    function row(kind, label) {
      return `<div><strong>${label}</strong><div class="part-row">${DATA.ROCKET_PARTS[kind].map((part) => {
        const open = rocketUnlocked(part);
        return `<button class="part-btn ${state.rocket[kind] === part.id ? "is-on" : ""}" type="button" data-part-kind="${kind}" data-part-id="${part.id}" ${open ? "" : "disabled"}>${escapeHtml(part.name)}${open ? "" : " ★" + part.cost}</button>`;
      }).join("")}</div></div>`;
    }
    return `<section class="mode-screen">
      <div class="rocket-hangar" data-testid="rocket-hangar">
        <h2>Build Your Rocket</h2>
        <p>Stars: ${state.stars}</p>
        ${rocketSvg()}
        ${row("nose", "Nose cones")}
        ${row("window", "Windows")}
        ${row("fins", "Booster fins")}
        ${row("body", "Body colors")}
        ${row("flame", "Flame trails")}
        <button class="play-pause" type="button" data-action="blast">Blast off!</button>
      </div>
    </section>`;
  }

  function parentsHtml() {
    const letters = DATA.LETTERS.map((item) => `<span class="progress-chip ${state.practicedLetters[item.letter] ? "is-done" : ""}">${item.letter}</span>`).join("");
    const words = DATA.WORDS.map((item) => `<span class="progress-chip ${state.practicedWords[item.word] ? "is-done" : ""}">${item.word}</span>`).join("");
    return `<section class="parent-progress" data-testid="parent-progress">
      <h2>Parent Progress</h2>
      <p class="notice">Stored only on this device — never uploaded or shared.</p>
      <p>Stars: ${state.stars}</p>
      <h3>Letters practiced</h3>
      <div class="progress-list">${letters}</div>
      <h3>Words practiced</h3>
      <div class="progress-list">${words}</div>
      <button class="secondary-btn" type="button" data-action="reset">Reset Progress</button>
      <nav aria-label="Parent links">
        <button class="linkish" type="button" data-gate-link="${DATA.LINKS.site}">Delavido Labs</button>
        <button class="linkish" type="button" data-gate-link="${DATA.LINKS.privacy}">Privacy Policy</button>
        <button class="linkish" type="button" data-gate-link="${DATA.LINKS.support}">Support</button>
      </nav>
    </section>`;
  }

  function gateHtml() {
    if (!state.gate) return "";
    return `<div class="gate-overlay" data-testid="parent-gate">
      <div class="gate-card">
        <p>For Grown-Ups: What is ${state.gate.a} + ${state.gate.b}?</p>
        <input id="gate-answer" inputmode="numeric" pattern="[0-9]*" aria-label="Grown-up answer">
        <p class="feedback">${escapeHtml(state.gate.error)}</p>
        <button class="primary-btn" type="button" data-action="gate-submit">Open</button>
        <button class="secondary-btn" type="button" data-action="gate-cancel">Back</button>
      </div>
    </div>`;
  }

  function screenHtml() {
    if (state.screen === "tap") return tapHtml();
    if (state.screen === "find") return findHtml();
    if (state.screen === "spell") return spellHtml();
    if (state.screen === "read") return readHtml();
    if (state.screen === "math") return mathHtml();
    if (state.screen === "parade") return paradeHtml();
    if (state.screen === "trace") return traceHtml();
    if (state.screen === "rocket") return rocketHtml();
    if (state.screen === "parents") return parentsHtml();
    return homeHtml();
  }

  function render() {
    try {
      root.innerHTML = `${skyHtml()}<div class="app-shell">${hudHtml()}<main class="app-main">${screenHtml()}</main>${footerHtml()}${gateHtml()}</div>`;
      if (state.screen === "trace" && state.trace && !state.trace.done) {
        window.requestAnimationFrame(setupTraceCanvas);
      }
      const gateInput = document.getElementById("gate-answer");
      if (gateInput) gateInput.focus();
    } catch (err) {
      state.screen = "home";
      state.gate = null;
      state.win = null;
      root.innerHTML = `${skyHtml()}<div class="app-shell">${hudHtml()}<main class="app-main">${homeHtml()}</main>${footerHtml()}</div>`;
    }
  }

  function closestButton(event) {
    const target = event.target;
    if (!target) return null;
    if (typeof target.closest === "function") return target.closest("button");
    if (target.parentElement && typeof target.parentElement.closest === "function") {
      return target.parentElement.closest("button");
    }
    return null;
  }

  function tapBuddy(letter) {
    state.tapLetter = String(letter);
    markLetter(state.tapLetter);
    render();
    playLetter(state.tapLetter);
  }

  function onClick(event) {
    const btn = closestButton(event);
    if (!btn) return;
    if (btn.dataset.action === "home") { goHome(); return; }
    try {
    if (btn.dataset.action === "sound") { state.soundOn = !state.soundOn; saveState(); if (!state.soundOn) stopAudio(); render(); return; }
    if (btn.dataset.action === "parents") { openGate({ type: "parents" }); return; }
    if (btn.dataset.gateLink) { openGate({ type: "link", href: btn.dataset.gateLink }); return; }
    if (btn.dataset.action === "gate-cancel") { closeGate(); return; }
    if (btn.dataset.action === "gate-submit") { submitGate((document.getElementById("gate-answer") || {}).value); return; }
    if (btn.dataset.action === "win-next") { advanceWin(); return; }
    if (btn.dataset.level) { state.level = btn.dataset.level; saveState(); render(); return; }
    if (btn.dataset.cast) { state.cast = btn.dataset.cast; saveState(); render(); return; }
    if (btn.dataset.case) { setLetterCase(btn.dataset.case); return; }
    if (btn.dataset.screen === "tap") { stopParade(); stopAudio(); state.screen = "tap"; state.tapLetter = castList()[0].letter; render(); return; }
    if (btn.dataset.screen === "find") { startFind(); return; }
    if (btn.dataset.screen === "spell") { startSpell(); return; }
    if (btn.dataset.screen === "read") { startRead(); return; }
    if (btn.dataset.screen === "math") { startMath(); return; }
    if (btn.dataset.screen === "parade") { startParade(); return; }
    if (btn.dataset.screen === "trace") { startTrace(); return; }
    if (btn.dataset.screen === "rocket") { stopAudio(); state.screen = "rocket"; render(); return; }
    if (btn.dataset.tap) { tapBuddy(btn.dataset.tap); return; }
    if (btn.dataset.paradeTap) { tapParade(btn.dataset.paradeTap); return; }
    if (btn.dataset.find) { tapFind(btn.dataset.find); return; }
    if (btn.dataset.spell) { tapSpell(btn.dataset.spell); return; }
    if (btn.dataset.read) { tapRead(btn.dataset.read); return; }
    if (btn.dataset.math) { tapMath(btn.dataset.math); return; }
    if (btn.dataset.action === "hear-tap") { playLetter(state.tapLetter); return; }
    if (btn.dataset.action === "hear-find" && state.find) { playLetter(state.find.target); return; }
    if (btn.dataset.action === "hear-spell" && state.spell) { playWord(state.spell.word.word); return; }
    if (btn.dataset.action === "hear-read" && state.read) { playWord(state.read.word.word); return; }
    if (btn.dataset.action === "hear-math" && state.math) { playClip("math_prompt", `What is ${state.math.left} plus ${state.math.right}?`); return; }
    if (btn.dataset.action === "hear-trace" && state.trace) { playLetter(state.trace.letter); return; }
    if (btn.dataset.action === "parade-toggle") {
      if (state.paradePlaying) { stopParade(); stopAudio(); render(); }
      else runParade(state.paradeIndex);
      return;
    }
    if (btn.dataset.action === "parade-prev") {
      const list = castList();
      stopParade();
      state.paradeIndex = (state.paradeIndex - 1 + list.length) % list.length;
      render();
      playLetter(list[state.paradeIndex].letter);
      return;
    }
    if (btn.dataset.action === "parade-next") {
      const list = castList();
      stopParade();
      state.paradeIndex = (state.paradeIndex + 1) % list.length;
      render();
      playLetter(list[state.paradeIndex].letter);
      return;
    }
    if (btn.dataset.partKind) { equipPart(btn.dataset.partKind, btn.dataset.partId); return; }
    if (btn.dataset.action === "blast") {
      clearBlastTimer();
      state.blast = true;
      render();
      blastTimer = window.setTimeout(() => { state.blast = false; blastTimer = 0; render(); }, 1400);
      return;
    }
    if (btn.dataset.action === "reset") {
      state.stars = 0;
      state.bestStreak = 0;
      state.practicedLetters = {};
      state.practicedWords = {};
      state.rocket = { nose: "nose-round", window: "win-round", fins: "fin-blue", body: "body-coral", flame: "flame-sun", unlocked: [] };
      saveState();
      render();
    }
    } catch (err) {
      goHome();
    }
  }

  function requestedScreen() {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get("screen");
    if (fromQuery) return fromQuery;
    const hash = String(window.location.hash || "").replace(/^#\/?/, "").split(/[/?#]/)[0];
    if (hash === "parents" || hash === "gate") return hash;
    return "";
  }
  function applyQuery() {
    const params = new URLSearchParams(window.location.search);
    const screen = requestedScreen();
    if (params.get("level") === "level2") state.level = "level2";
    if (params.get("case") === "lower") state.letterCase = "lower";
    if (screen === "find") startFind();
    else if (screen === "spell") { state.level = "level2"; startSpell(params.get("word")); }
    else if (screen === "trace") startTrace();
    else if (screen === "rocket") { state.screen = "rocket"; render(); }
    else if (screen === "win") {
      state.level = "level2";
      startSpell(params.get("word"));
      if (state.spell) {
        state.spell.filled = state.spell.word.letters.slice();
        state.spell.step = state.spell.word.letters.length;
        state.spell.won = true;
        state.feedback = "You built it!";
        startWin("spell");
      }
    } else if (screen === "gate" || screen === "parents") {
      state.screen = "home";
      openGate({ type: "parents" });
    } else {
      render();
    }
  }

  root.addEventListener("click", onClick);
  loadState();
  fetch("./js/face-anchors.json").then((res) => res.json()).then((faces) => {
    state.faces = faces;
    applyQuery();
  }).catch(() => applyQuery());

  window.ABC_APP = {
    state,
    startFind,
    startSpell,
    tapSpell,
    startTrace,
    startParade,
    tapParade,
    tapBuddy,
    goHome,
    setLetterCase,
    openGate,
    closeGate,
    submitGate,
    audioLog,
    DATA
  };
})();
