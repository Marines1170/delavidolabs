const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const appJs = fs.readFileSync(path.join(root, "abc-rocket-quest/js/app.js"), "utf8");
const dataJs = fs.readFileSync(path.join(root, "abc-rocket-quest/js/data.js"), "utf8");
const css = fs.readFileSync(path.join(root, "abc-rocket-quest/css/app.css"), "utf8");
const html = fs.readFileSync(path.join(root, "abc-rocket-quest/index.html"), "utf8");
const privacy = fs.readFileSync(path.join(root, "privacy/index.html"), "utf8");
const home = fs.readFileSync(path.join(root, "index.html"), "utf8");
const support = fs.readFileSync(path.join(root, "support.html"), "utf8");

function loadData() {
  const context = { window: {} };
  vm.runInNewContext(dataJs, context);
  return context.window.ABC_DATA;
}

describe("ABC Rocket Quest phone audit", () => {
  it("keeps I as Igloo and X as Fox", () => {
    const data = loadData();
    const letterI = data.LETTERS.find((item) => item.letter === "I");
    const letterX = data.LETTERS.find((item) => item.letter === "X");
    assert.equal(letterI.word, "Igloo");
    assert.equal(letterX.word, "Fox");
    assert.equal(letterI.emoji, "🧊");
    assert.equal(letterX.emoji, "🦊");
    assert.doesNotMatch(dataJs, /Ice cream/);
    assert.doesNotMatch(dataJs, /Xylophone/);
  });

  it("does not glow or hint the correct answer before a tap", () => {
    assert.match(appJs, /data-testid="find-choices"/);
    assert.match(appJs, /class="choice-card"/);
    assert.doesNotMatch(appJs, /buddy-glow/);
    assert.doesNotMatch(appJs, /sparkle:.*target/);
    assert.match(css, /\.choice-card\{[^}]*border-color:#fff/);
    assert.match(css, /overflow:hidden/);
    assert.match(css, /object-fit:contain/);
  });

  it("hides the Build the Word answer above the blank until solved", () => {
    assert.match(appJs, /data-testid="blank-slot"/);
    assert.match(appJs, /spell\.won \? `<p class="word-label"/);
    assert.match(appJs, /data-testid="solved-word"/);
    const solvingBlock = appJs.slice(appJs.indexOf("function spellHtml"), appJs.indexOf("function readHtml"));
    assert.match(solvingBlock, /blank-slot/);
    assert.doesNotMatch(solvingBlock.split("spell.won ?")[0], /word-label/);
  });

  it("keeps the iPhone header inside the safe area", () => {
    assert.match(css, /padding-top:\s*max\(12px,\s*env\(safe-area-inset-top/);
    assert.doesNotMatch(css, /\.hud\{[^}]*margin-top:\s*-/);
    assert.doesNotMatch(css, /\.app-shell\{[^}]*margin-top:\s*-/);
  });

  it("uses one forward arrow after a win", () => {
    assert.match(appJs, /class="win-arrow"/);
    assert.match(appJs, /➜/);
    assert.match(appJs, /WIN_AUTO_MS/);
    assert.equal(loadData().WIN_AUTO_MS, 2800);
    assert.doesNotMatch(appJs, />Continue</);
    assert.doesNotMatch(appJs, />Exit</);
  });

  it("blocks external links behind a parent gate", () => {
    assert.match(appJs, /For Grown-Ups: What is/);
    assert.match(appJs, /data-gate-link/);
    assert.match(appJs, /openGate\(\{ type: "link"/);
    assert.match(appJs, /openGate\(\{ type: "parents" \}/);
    assert.doesNotMatch(html, /<a href="https:\/\/delavidolabs.com/);
  });

  it("supports lowercase mode", () => {
    assert.match(appJs, /data-case="lower"/);
    assert.match(appJs, /letterCase === "lower"/);
    assert.match(appJs, />abc</);
    assert.match(appJs, /Letter case/);
    assert.match(appJs, /function setLetterCase/);
  });

  it("hides letter case on number screens and keeps Home as an escape hatch", () => {
    assert.match(appJs, /function letterScreens/);
    assert.match(appJs, /data-action="home"/);
    assert.match(appJs, /🏠/);
    assert.match(appJs, /Tap any number to hear it!/);
    assert.match(appJs, /Tap any letter to hear it!/);
    assert.match(appJs, /count-emojis/);
    assert.match(appJs, /audioToken/);
    assert.match(css, /\.home-btn/);
    assert.match(css, /\.count-emojis/);
  });

  it("has more than 30 Level 2 words", () => {
    const data = loadData();
    assert.ok(data.WORDS.length >= 36, `expected 36+ words, got ${data.WORDS.length}`);
    ["PEN", "CAR", "MOON", "BEAR", "BOAT"].forEach((word) => {
      assert.ok(data.WORDS.some((item) => item.word === word), word);
    });
  });

  it("ships a non-empty word MP3 for every Level 2 word", () => {
    const data = loadData();
    const audioDir = path.join(root, "abc-rocket-quest/audio");
    data.WORDS.forEach((item) => {
      const file = path.join(audioDir, `word_${item.word.toLowerCase()}.mp3`);
      assert.equal(fs.existsSync(file), true, `missing ${file}`);
      const stat = fs.statSync(file);
      assert.ok(stat.size > 0, `${file} is empty`);
    });
  });

  it("includes tracing canvas, rocket parts, and parent progress storage", () => {
    assert.match(appJs, /trace-canvas/);
    assert.match(appJs, /pointerdown/);
    assert.match(css, /touch-action:\s*none/);
    assert.match(appJs, /Build Your Rocket/);
    assert.match(appJs, /rocket-hangar/);
    assert.ok(loadData().ROCKET_PARTS.nose.length >= 2);
    assert.match(appJs, /practicedLetters/);
    assert.match(appJs, /practicedWords/);
    assert.match(appJs, /Stored only on this device — never uploaded or shared/);
    assert.match(appJs, /Reset Progress/);
    assert.equal(loadData().STORAGE_PREFIX, "letterBuddies");
  });

  it("keeps email signup out of ABC Rocket Quest", () => {
    assert.doesNotMatch(appJs, /Get new levels first/);
    assert.doesNotMatch(html, /type="email"/);
    assert.doesNotMatch(appJs, /mailto:/);
  });

  it("keeps Level 1 and Level 2 unlocked by default", () => {
    assert.match(appJs, /data-level="level1"/);
    assert.match(appJs, /data-level="level2"/);
    assert.doesNotMatch(appJs, /data-level="level2"[^>]*disabled/);
    assert.doesNotMatch(appJs, /levelLocked|levelsLocked|unlockLevel/);
  });

  it("shows a 2027 copyright on studio and game pages", () => {
    [home, privacy, support].forEach((page) => {
      assert.match(page, /data-copy-year>2027</);
      assert.match(page, /getFullYear\(\)/);
      assert.doesNotMatch(page, /&copy; 2026 Delavido Labs LLC/);
    });
    assert.match(appJs, /getFullYear\(\)/);
    assert.match(appJs, /Delavido Labs LLC/);
    assert.match(dataJs, /support\.html/);
  });
});

function createMemoryStorage() {
  const store = {};
  return {
    getItem(key) { return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null; },
    setItem(key, value) { store[key] = String(value); },
    removeItem(key) { delete store[key]; }
  };
}

async function loadAbcApp(search, hash, options) {
  const opts = options || {};
  const localStorage = createMemoryStorage();
  const audioPlays = [];
  const speechLog = [];
  const root = {
    innerHTML: "",
    addEventListener() {}
  };
  const document = {
    getElementById(id) { return id === "root" ? root : null; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    createElement() {
      return {
        width: 0,
        height: 0,
        getContext() {
          return {
            fillRect() {},
            fillText() {},
            clearRect() {},
            getImageData() { return { data: [] }; },
            beginPath() {},
            arc() {},
            fill() {}
          };
        }
      };
    }
  };
  function FakeAudio(src) {
    this.src = src || "";
    this.currentTime = 0;
    audioPlays.push(String(this.src));
    this._pending = null;
    this.play = () => {
      if (!opts.holdPlay) return Promise.resolve();
      return new Promise((resolve, reject) => {
        this._pending = { resolve, reject };
      });
    };
    this.pause = () => {
      if (this._pending) {
        const err = new Error("The play() request was interrupted by a call to pause().");
        err.name = "AbortError";
        this._pending.reject(err);
        this._pending = null;
      }
    };
    this.removeAttribute = () => { this.src = ""; };
    this.load = () => {};
  }
  function FakeUtterance(text) {
    this.text = text;
  }
  const speechSynthesis = opts.speech ? {
    speak(utter) { speechLog.push(String(utter && utter.text || "")); },
    cancel() {}
  } : null;
  const windowObj = {
    document,
    localStorage,
    location: { search: search || "", hash: hash || "" },
    speechSynthesis,
    SpeechSynthesisUtterance: FakeUtterance,
    setTimeout,
    clearTimeout,
    requestAnimationFrame(fn) { return setTimeout(fn, 0); },
    Audio: FakeAudio,
    open() {}
  };
  windowObj.window = windowObj;
  const context = {
    window: windowObj,
    document,
    localStorage,
    fetch: () => Promise.resolve({ json: () => Promise.resolve({}) }),
    URLSearchParams,
    Audio: FakeAudio,
    SpeechSynthesisUtterance: FakeUtterance,
    console,
    setTimeout,
    clearTimeout,
    Promise,
    Math,
    Date
  };
  vm.runInNewContext(dataJs, context);
  vm.runInNewContext(appJs, context);
  for (let i = 0; i < 25; i += 1) {
    if (windowObj.ABC_APP && root.innerHTML) break;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.ok(windowObj.ABC_APP, "ABC_APP should boot");
  return { app: windowObj.ABC_APP, root, windowObj, audioPlays, speechLog };
}

function extractSpellChoices(markup) {
  return [...markup.matchAll(/data-spell="([A-Z])"/g)].map((match) => match[1]);
}

describe("Build the Word letter-by-letter", () => {
  it("starts FROG at letter 0, keeps F in the choices, and never celebrates early", async () => {
    const { app, root } = await loadAbcApp();
    app.startSpell("FROG");
    assert.equal(app.state.spell.word.word, "FROG");
    assert.equal(app.state.spell.step, 0);
    assert.equal(app.state.spell.won, false);
    assert.ok(app.state.spell.choices.includes("F"), `choices ${app.state.spell.choices} must include F`);
    assert.equal(new Set(app.state.spell.choices).size, app.state.spell.choices.length);
    assert.ok(app.state.spell.choices.length >= 3 && app.state.spell.choices.length <= 4);

    const startHtml = root.innerHTML;
    assert.match(startHtml, /Tap letter 1 of 4/);
    assert.match(startHtml, /data-active="yes"/);
    assert.match(startHtml, /Hear Word/);
    assert.match(startHtml, /🐸/);
    assert.doesNotMatch(startHtml, /You built it!/);
    assert.doesNotMatch(startHtml, /data-testid="solved-word"/);
    assert.doesNotMatch(startHtml, />FROG</);
    assert.doesNotMatch(startHtml, /buddy-glow/);
    assert.equal((startHtml.match(/data-testid="blank-slot"/g) || []).length, 4);
    assert.equal((startHtml.match(/data-testid="filled-slot"/g) || []).length, 0);
    assert.deepEqual(extractSpellChoices(startHtml).slice().sort(), Array.from(app.state.spell.choices).sort());
    assert.ok(extractSpellChoices(startHtml).includes("F"));
    const choiceButtons = [...startHtml.matchAll(/<button class="choice-card"[^>]*data-spell="[A-Z]"[^>]*>/g)].map((match) => match[0]);
    assert.equal(choiceButtons.length, app.state.spell.choices.length);
    choiceButtons.forEach((button) => {
      assert.equal(button.includes("glow"), false);
      assert.equal(button.includes("is-correct"), false);
      assert.equal(button.includes("hint"), false);
    });
  });

  it("fills FROG left to right and shows You built it only after the last letter", async () => {
    const { app, root } = await loadAbcApp();
    app.startSpell("FROG");
    const letters = ["F", "R", "O", "G"];

    app.tapSpell("J");
    assert.equal(app.state.spell.step, 0);
    assert.equal(app.state.spell.won, false);
    assert.match(root.innerHTML, /Almost! Try another letter/);
    assert.doesNotMatch(root.innerHTML, /You built it!/);

    for (let step = 0; step < letters.length; step += 1) {
      const needed = letters[step];
      assert.equal(app.state.spell.step, step);
      assert.ok(app.state.spell.choices.includes(needed), `step ${step} choices ${app.state.spell.choices} must include ${needed}`);
      assert.match(root.innerHTML, new RegExp(`Tap letter ${step + 1} of 4`));
      assert.doesNotMatch(root.innerHTML, /You built it!/);
      assert.doesNotMatch(root.innerHTML, /data-testid="solved-word"/);
      assert.equal((root.innerHTML.match(/data-testid="filled-slot"/g) || []).length, step);
      assert.equal((root.innerHTML.match(/data-testid="blank-slot"/g) || []).length, 4 - step);
      if (step > 0) {
        const filled = [...root.innerHTML.matchAll(/data-testid="filled-slot">([A-Za-z])</g)].map((match) => match[1]);
        assert.deepEqual(filled, letters.slice(0, step).map(String));
      }
      app.tapSpell(needed);
      if (step < letters.length - 1) {
        assert.equal(app.state.spell.won, false);
        assert.equal(app.state.spell.step, step + 1);
        assert.doesNotMatch(root.innerHTML, /You built it!/);
        assert.ok(app.state.spell.choices.includes(letters[step + 1]));
      }
    }

    assert.equal(app.state.spell.won, true);
    assert.equal(app.state.spell.step, 4);
    assert.match(root.innerHTML, /You built it!/);
    assert.match(root.innerHTML, /data-testid="solved-word">FROG</);
    assert.match(root.innerHTML, /class="win-arrow"/);
    assert.match(root.innerHTML, /➜/);
    assert.equal((root.innerHTML.match(/data-testid="filled-slot"/g) || []).length, 4);
    assert.equal((root.innerHTML.match(/data-testid="blank-slot"/g) || []).length, 0);
    assert.doesNotMatch(root.innerHTML, /Tap letter /);
  });

  it("always offers the needed letter for every word and every step", async () => {
    const { app } = await loadAbcApp();
    const words = app.DATA.WORDS;
    words.forEach((item) => {
      app.startSpell(item.word);
      assert.equal(app.state.spell.step, 0);
      assert.equal(app.state.spell.won, false);
      item.letters.forEach((letter, step) => {
        assert.equal(app.state.spell.step, step, item.word);
        assert.ok(
          app.state.spell.choices.includes(letter),
          `${item.word} step ${step} missing ${letter} in ${app.state.spell.choices}`
        );
        assert.equal(app.state.feedback.includes("You built it!"), false);
        app.tapSpell(letter);
      });
      assert.equal(app.state.spell.won, true, item.word);
      assert.equal(app.state.feedback, "You built it!");
    });
  });

  it("respects lowercase mode for filled slots and letter choices", async () => {
    const { app, root } = await loadAbcApp();
    app.state.letterCase = "lower";
    app.startSpell("FROG");
    assert.match(root.innerHTML, /aria-label="Letter f"/);
    assert.match(root.innerHTML, /class="choice-glyph">f</);
    app.tapSpell("F");
    assert.match(root.innerHTML, /data-testid="filled-slot">f</);
    assert.match(root.innerHTML, /Tap letter 2 of 4/);
    assert.doesNotMatch(root.innerHTML, /You built it!/);
    app.tapSpell("R");
    app.tapSpell("O");
    app.tapSpell("G");
    assert.match(root.innerHTML, /data-testid="solved-word">frog</);
    assert.match(root.innerHTML, /You built it!/);
  });

  it("clears a previous You built it message when the next word starts", async () => {
    const { app, root } = await loadAbcApp();
    app.startSpell("CAT");
    app.tapSpell("C");
    app.tapSpell("A");
    app.tapSpell("T");
    assert.match(root.innerHTML, /You built it!/);
    app.startSpell("FROG");
    assert.doesNotMatch(root.innerHTML, /You built it!/);
    assert.match(root.innerHTML, /Tap letter 1 of 4/);
    assert.ok(app.state.spell.choices.includes("F"));
  });
});

describe("Tap audio order and case toggle", () => {
  it("plays 1 then 2 then 3 with no off-by-one lag after rapid taps", async () => {
    const { app, audioPlays, speechLog } = await loadAbcApp("", "", { holdPlay: true, speech: true });
    app.state.cast = "numbers";
    app.state.screen = "tap";
    audioPlays.length = 0;
    app.audioLog.length = 0;
    app.tapBuddy("1");
    await new Promise((resolve) => setTimeout(resolve, 150));
    app.tapBuddy("2");
    await new Promise((resolve) => setTimeout(resolve, 150));
    app.tapBuddy("3");
    await new Promise((resolve) => setTimeout(resolve, 40));
    const played = Array.from(app.audioLog).filter((src) => /\/audio\/[0-9]+\.mp3$/.test(src));
    assert.deepEqual(played, ["./audio/1.mp3", "./audio/2.mp3", "./audio/3.mp3"]);
    assert.equal(played[played.length - 1], "./audio/3.mp3");
    assert.equal(app.state.tapLetter, "3");
    assert.deepEqual(Array.from(speechLog), [], `stale fallback speech leaked: ${speechLog.join(" | ")}`);
  });

  it("only changes letter case when ABC/abc is toggled", async () => {
    const { app, root } = await loadAbcApp();
    app.state.screen = "parade";
    app.state.cast = "letters";
    app.setLetterCase("lower");
    assert.equal(app.state.letterCase, "lower");
    assert.equal(app.state.screen, "parade");
    assert.match(root.innerHTML, /Tap any letter to hear it!/);
    assert.match(root.innerHTML, /Letter case/);
    assert.match(root.innerHTML, /data-parade-tap="A"/);
    assert.match(root.innerHTML, />a</);
    app.setLetterCase("upper");
    assert.equal(app.state.letterCase, "upper");
    assert.equal(app.state.screen, "parade");
  });

  it("hides ABC/abc on 123 Parade and shows seven countable flowers", async () => {
    const { app, root } = await loadAbcApp();
    app.state.cast = "numbers";
    app.startParade();
    app.tapParade("7");
    assert.equal(app.state.screen, "parade");
    assert.doesNotMatch(root.innerHTML, /data-case="lower"/);
    assert.doesNotMatch(root.innerHTML, />abc</);
    assert.match(root.innerHTML, /Tap any number to hear it!/);
    assert.match(root.innerHTML, /data-testid="count-emojis"/);
    assert.match(root.innerHTML, /data-count="7"/);
    assert.equal((root.innerHTML.match(/class="count-emoji"/g) || []).length, 7);
    assert.match(root.innerHTML, /🌸/);
    app.goHome();
    assert.equal(app.state.screen, "home");
    assert.match(root.innerHTML, /ABC Rocket Quest/);
  });
});

describe("Parent Gate URL entry", () => {
  function assertGateOnHome(app, markup) {
    assert.equal(app.state.screen, "home");
    assert.ok(app.state.gate, "Parent Gate should be active");
    assert.equal(app.state.gate.action.type, "parents");
    assert.match(markup, /data-testid="parent-gate"/);
    assert.match(markup, /For Grown-Ups: What is/);
    assert.match(markup, /ABC Rocket Quest/);
    assert.doesNotMatch(markup, /data-testid="parent-progress"/);
    assert.doesNotMatch(markup, /Parent Progress/);
  }

  it("opens ?screen=parents on home with the Parent Gate, not Parent Progress", async () => {
    const { app, root } = await loadAbcApp("?screen=parents");
    assertGateOnHome(app, root.innerHTML);

    app.submitGate(String(app.state.gate.answer + 1));
    assertGateOnHome(app, root.innerHTML);
    assert.match(root.innerHTML, /Please try the grown-up question again/);

    app.submitGate(String(app.state.gate.answer));
    assert.equal(app.state.gate, null);
    assert.equal(app.state.screen, "parents");
    assert.match(root.innerHTML, /data-testid="parent-progress"/);
    assert.match(root.innerHTML, /Parent Progress/);
    assert.doesNotMatch(root.innerHTML, /data-testid="parent-gate"/);
  });

  it("returns to home when the Parent Gate from ?screen=parents is cancelled", async () => {
    const { app, root } = await loadAbcApp("?screen=parents");
    assertGateOnHome(app, root.innerHTML);
    app.closeGate();
    assert.equal(app.state.gate, null);
    assert.equal(app.state.screen, "home");
    assert.match(root.innerHTML, /ABC Rocket Quest/);
    assert.doesNotMatch(root.innerHTML, /data-testid="parent-gate"/);
    assert.doesNotMatch(root.innerHTML, /data-testid="parent-progress"/);
    assert.doesNotMatch(root.innerHTML, /Parent Progress/);
  });

  it("opens #parents behind the Parent Gate the same way as ?screen=parents", async () => {
    const { app, root } = await loadAbcApp("", "#parents");
    assertGateOnHome(app, root.innerHTML);
    app.submitGate(String(app.state.gate.answer));
    assert.equal(app.state.screen, "parents");
    assert.match(root.innerHTML, /Parent Progress/);
  });
});

describe("Delavido Labs site", () => {
  it("adds adult signup with the required wording and mailto flow", () => {
    assert.match(home, /Get new levels first\./);
    assert.match(home, />Join</);
    assert.match(home, /Opens your email app to confirm — see/);
    assert.match(home, /href="\.\/privacy\/"/);
    assert.match(home, /mailto:support@delavidolabs.com\?subject=Get%20new%20levels%20first%20\(Delavido%20Labs\)/);
  });

  it("updates the privacy policy for ABC Rocket Quest and email updates", () => {
    assert.match(privacy, /ABC Rocket Quest/);
    assert.match(privacy, /Trivia Tumble/);
    assert.match(privacy, /Rocket Row Rally/);
    assert.match(privacy, /zero personal information/);
    assert.match(privacy, /zero ads/);
    assert.match(privacy, /zero third-party tracking/);
    assert.match(privacy, /zero email signups/);
    assert.match(privacy, /localStorage/);
    assert.match(privacy, /Email Updates \/ New Levels List/);
    assert.match(privacy, /Get new levels first/);
    assert.match(privacy, /never added to any mailing list/);
    assert.match(privacy, /unsubscribe anytime/i);
    assert.match(privacy, /support@delavidolabs.com/);
  });
});
