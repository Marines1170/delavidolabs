#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
function loadPuppeteer() {
  try { return require("puppeteer-core"); } catch (err) { /* local audit install */ }
  return require("/tmp/abc-audit/node_modules/puppeteer-core");
}
const puppeteer = loadPuppeteer();

const ROOT = path.join(__dirname, "..");
const ARTIFACTS = "/opt/cursor/artifacts";
const PORT = 8766;
const BASE = `http://127.0.0.1:${PORT}/abc-rocket-quest/`;

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

function startServer() {
  const mime = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".svg": "image/svg+xml",
    ".webp": "image/webp",
    ".mp3": "audio/mpeg",
    ".woff": "font/woff",
    ".woff2": "font/woff2"
  };
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
    const relative = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
    let filePath = path.join(ROOT, relative);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
      filePath = path.join(filePath, "index.html");
    }
    if (!filePath.startsWith(ROOT)) {
      res.writeHead(403);
      res.end();
      return;
    }
    fs.readFile(filePath, (err, data) => {
      if (err) {
        res.writeHead(404);
        res.end("not found");
        return;
      }
      res.writeHead(200, { "content-type": mime[path.extname(filePath)] || "application/octet-stream" });
      res.end(data);
    });
  });
  return new Promise((resolve) => server.listen(PORT, "127.0.0.1", () => resolve(server)));
}

async function click(page, selector) {
  await page.waitForSelector(selector, { timeout: 4000 });
  await page.click(selector);
}

async function goHome(page, label) {
  const started = Date.now();
  const home = await page.$("[data-action='home']");
  assert(home, `${label}: Home button missing`);
  await home.click();
  await page.waitForFunction(() => window.ABC_APP && window.ABC_APP.state.screen === "home" && !window.ABC_APP.state.gate, { timeout: 500 });
  const elapsed = Date.now() - started;
  assert(elapsed <= 500, `${label}: Home took ${elapsed}ms`);
  const title = await page.$eval("h1", (el) => el.textContent);
  assert(title.includes("ABC Rocket Quest"), `${label}: Home screen did not render`);
}

async function setCase(page, letterCase) {
  const current = await page.evaluate(() => window.ABC_APP.state.letterCase);
  if (current === letterCase) return;
  const selector = letterCase === "lower" ? "[data-case='lower']" : "[data-case='upper']";
  await click(page, selector);
  const next = await page.evaluate(() => window.ABC_APP.state.letterCase);
  assert(next === letterCase, `case toggle failed, wanted ${letterCase} got ${next}`);
}

async function openLevel1(page) {
  await click(page, "[data-level='level1']");
}

async function openLevel2(page) {
  await click(page, "[data-level='level2']");
}

async function setCast(page, cast) {
  await click(page, `[data-cast='${cast}']`);
}

async function assertNoCaseToggle(page, label) {
  const count = await page.$$eval("[data-case]", (nodes) => nodes.length);
  assert(count === 0, `${label}: ABC/abc toggle should be hidden`);
}

async function assertCaseToggle(page, label) {
  const labels = await page.$$eval("[data-case]", (nodes) => nodes.map((n) => n.textContent.trim()));
  assert(labels.includes("ABC") && labels.includes("abc"), `${label}: ABC/abc toggle missing`);
  const legend = await page.$eval(".case-toggle-label", (el) => el.textContent);
  assert(/letter case/i.test(legend), `${label}: missing Letter case label`);
}

async function playFindRounds(page, rounds, label) {
  for (let round = 0; round < rounds; round += 1) {
    await page.waitForSelector("[data-find]");
    const glow = await page.$$eval("[data-find]", (nodes) => nodes.some((n) => /glow|hint|is-correct/.test(n.className)));
    assert(!glow, `${label}: card glowed before tap`);
    const info = await page.evaluate(() => ({
      target: window.ABC_APP.state.find.target,
      choices: window.ABC_APP.state.find.choices.slice()
    }));
    assert(info.choices.includes(info.target), `${label}: correct choice missing`);
    const wrong = info.choices.find((item) => item !== info.target);
    if (wrong) {
      await click(page, `[data-find="${wrong}"]`);
      const stillOpen = await page.evaluate(() => window.ABC_APP.state.find && !window.ABC_APP.state.find.won);
      assert(stillOpen, `${label}: wrong tap punished or ended the round`);
    }
    await click(page, `[data-find="${info.target}"]`);
    await page.waitForSelector("[data-action='win-next']", { timeout: 2000 });
    await click(page, "[data-action='win-next']");
  }
}

async function playSpellWord(page, label) {
  await page.waitForSelector("[data-spell]");
  const word = await page.evaluate(() => window.ABC_APP.state.spell.word.word);
  const letters = word.split("");
  for (let step = 0; step < letters.length; step += 1) {
    const state = await page.evaluate(() => ({
      step: window.ABC_APP.state.spell.step,
      won: window.ABC_APP.state.spell.won,
      needed: window.ABC_APP.state.spell.word.letters[window.ABC_APP.state.spell.step],
      choices: window.ABC_APP.state.spell.choices.slice(),
      feedback: window.ABC_APP.state.feedback
    }));
    assert(state.step === step, `${label}: expected step ${step}, got ${state.step}`);
    assert(!state.won, `${label}: premature win`);
    assert(state.choices.includes(state.needed), `${label}: needed letter ${state.needed} missing`);
    assert(!/You built it/.test(state.feedback), `${label}: premature You built it`);
    await click(page, `[data-spell="${state.needed}"]`);
  }
  const done = await page.evaluate(() => window.ABC_APP.state.spell.won);
  assert(done, `${label}: word ${word} did not complete`);
  await page.waitForSelector("[data-action='win-next']", { timeout: 2000 });
  await click(page, "[data-action='win-next']");
}

async function playReadRounds(page, rounds, label) {
  for (let i = 0; i < rounds; i += 1) {
    await page.waitForSelector("[data-read]");
    const target = await page.evaluate(() => window.ABC_APP.state.read.word.word);
    const choices = await page.$$eval("[data-read]", (nodes) => nodes.map((n) => n.getAttribute("data-read")));
    assert(choices.includes(target), `${label}: correct picture missing`);
    await click(page, `[data-read="${target}"]`);
    await page.waitForSelector("[data-action='win-next']", { timeout: 2000 });
    await click(page, "[data-action='win-next']");
  }
}

async function playMathRounds(page, rounds, label) {
  for (let i = 0; i < rounds; i += 1) {
    await page.waitForSelector("[data-math]");
    const math = await page.evaluate(() => ({
      left: window.ABC_APP.state.math.left,
      right: window.ABC_APP.state.math.right,
      answer: window.ABC_APP.state.math.answer,
      choices: window.ABC_APP.state.math.choices.slice()
    }));
    assert(math.answer === math.left + math.right, `${label}: math answer inaccurate`);
    assert(math.choices.map(Number).includes(math.answer), `${label}: math answer missing from choices`);
    await click(page, `[data-math="${math.answer}"]`);
    await page.waitForSelector("[data-action='win-next']", { timeout: 2000 });
    await click(page, "[data-action='win-next']");
  }
}

async function drawTrace(page) {
  const canvas = await page.$("#trace-canvas");
  assert(canvas, "trace canvas missing");
  const box = await canvas.boundingBox();
  assert(box, "trace canvas has no box");
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.7, { steps: 12 });
  await page.mouse.up();
}

(async () => {
  fs.mkdirSync(ARTIFACTS, { recursive: true });
  const server = await startServer();
  const browser = await puppeteer.launch({
    executablePath: "/usr/bin/google-chrome",
    headless: "new",
    args: ["--no-sandbox", "--disable-gpu", "--autoplay-policy=no-user-gesture-required"]
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 375, height: 812, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

  const pageErrors = [];
  const consoleErrors = [];
  const failedRequests = [];
  page.on("pageerror", (err) => pageErrors.push(String(err && err.message || err)));
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("requestfailed", (req) => failedRequests.push(`${req.failure() && req.failure().errorText} ${req.url()}`));
  page.on("response", (res) => {
    if (res.status() >= 400) failedRequests.push(`${res.status()} ${res.url()}`);
  });

  await page.evaluateOnNewDocument(() => {
    window.__speechLog = [];
    const OrigAudio = window.Audio;
    window.Audio = function (src) {
      const audio = new OrigAudio(src);
      audio.play = function () {
        return new Promise((resolve, reject) => {
          audio.__pending = { resolve, reject };
          OrigAudio.prototype.play.call(audio).then(resolve, reject);
        });
      };
      const origPause = audio.pause.bind(audio);
      audio.pause = function () {
        origPause();
        if (audio.__pending) {
          const err = new Error("The play() request was interrupted by a call to pause().");
          err.name = "AbortError";
          audio.__pending.reject(err);
          audio.__pending = null;
        }
      };
      return audio;
    };
    window.Audio.prototype = OrigAudio.prototype;
    if (window.speechSynthesis) {
      const origSpeak = window.speechSynthesis.speak.bind(window.speechSynthesis);
      window.speechSynthesis.speak = function (utter) {
        window.__speechLog.push(utter && utter.text);
        return origSpeak(utter);
      };
    }
  });

  try {
    await page.goto(BASE, { waitUntil: "networkidle0" });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: "networkidle0" });
    await page.waitForSelector("[data-screen='tap']");

    // Home case toggle
    for (let i = 0; i < 4; i += 1) {
      await setCase(page, i % 2 === 0 ? "lower" : "upper");
      const screen = await page.evaluate(() => window.ABC_APP.state.screen);
      assert(screen === "home", "Home case toggle navigated away");
    }
    await assertCaseToggle(page, "Home");

    // Audio lag: 1 then 2 then 3
    await setCast(page, "numbers");
    await click(page, "[data-screen='tap']");
    await page.evaluate(() => {
      window.ABC_APP.audioLog.length = 0;
      window.__speechLog = [];
    });
    await click(page, "[data-tap='1']");
    await new Promise((r) => setTimeout(r, 150));
    await click(page, "[data-tap='2']");
    await new Promise((r) => setTimeout(r, 150));
    await click(page, "[data-tap='3']");
    await new Promise((r) => setTimeout(r, 80));
    const audioCheck = await page.evaluate(() => ({
      log: window.ABC_APP.audioLog.filter((src) => /\/audio\/[0-9]+\.mp3$/.test(src)),
      speech: window.__speechLog.slice(),
      tap: window.ABC_APP.state.tapLetter
    }));
    assert(JSON.stringify(audioCheck.log) === JSON.stringify(["./audio/1.mp3", "./audio/2.mp3", "./audio/3.mp3"]), `audio order ${audioCheck.log}`);
    assert(audioCheck.tap === "3", "latest tap is not 3");
    assert(audioCheck.speech.length === 0, `stale speech fallback: ${audioCheck.speech.join(" | ")}`);
    await goHome(page, "Tap & Talk numbers mid-audio");

    // Level 1 ABC Parade both cases
    await openLevel1(page);
    await setCast(page, "letters");
    for (const letterCase of ["upper", "lower"]) {
      await setCase(page, letterCase);
      await click(page, "[data-screen='parade']");
      await assertCaseToggle(page, `ABC Parade ${letterCase}`);
      const prompt = await page.$eval("[data-testid='mode-prompt']", (el) => el.textContent);
      assert(prompt === "Tap any letter to hear it!", "ABC Parade prompt missing");
      if (letterCase === "lower") {
        const glyphs = await page.$$eval("[data-parade-tap]", (nodes) => nodes.map((n) => n.getAttribute("data-parade-tap")));
        assert(glyphs.includes("A") && glyphs.includes("Z"), "ABC Parade cards missing");
        const shown = await page.$eval("[data-parade-tap='A'] .choice-glyph", (el) => el.textContent);
        assert(shown === "a", `lowercase A card showed ${shown}`);
        await page.screenshot({ path: path.join(ARTIFACTS, "abc_lowercase_parade_375x812.png") });
      }
      await click(page, "[data-parade-tap='A']");
      await click(page, "[data-parade-tap='M']");
      await click(page, "[data-parade-tap='Z']");
      for (const letter of ["B", "C", "D", "E", "F"]) {
        await click(page, `[data-parade-tap='${letter}']`);
      }
      await click(page, "[data-action='parade-toggle']");
      await new Promise((r) => setTimeout(r, 200));
      await goHome(page, `ABC Parade ${letterCase} mid-speech`);
    }

    // 123 Parade
    await setCast(page, "numbers");
    await click(page, "[data-screen='parade']");
    await assertNoCaseToggle(page, "123 Parade");
    const numPrompt = await page.$eval("[data-testid='mode-prompt']", (el) => el.textContent);
    assert(numPrompt === "Tap any number to hear it!", "123 Parade prompt missing");
    await click(page, "[data-parade-tap='1']");
    await click(page, "[data-parade-tap='7']");
    const flowers = await page.$$eval("[data-testid='count-emojis'] .count-emoji", (nodes) => nodes.length);
    assert(flowers === 7, `expected 7 flowers, got ${flowers}`);
    const flowerText = await page.$eval("[data-testid='count-emojis']", (el) => el.textContent);
    assert(flowerText.includes("🌸"), "seven flowers emoji missing");
    await page.screenshot({ path: path.join(ARTIFACTS, "abc_123_seven_flowers_375x812.png") });
    await click(page, "[data-parade-tap='20']");
    for (const n of ["2", "3", "4", "5", "6"]) await click(page, `[data-parade-tap='${n}']`);
    await goHome(page, "123 Parade");

    // Find the Letter both cases
    await setCast(page, "letters");
    for (const letterCase of ["upper", "lower"]) {
      await setCase(page, letterCase);
      await click(page, "[data-screen='find']");
      await assertCaseToggle(page, `Find the Letter ${letterCase}`);
      if (letterCase === "lower") {
        const glyph = await page.$eval("[data-find] .choice-glyph", (el) => el.textContent);
        assert(glyph === glyph.toLowerCase(), `Find the Letter lowercase glyph ${glyph}`);
      }
      await playFindRounds(page, 2, `Find the Letter ${letterCase}`);
      await goHome(page, `Find the Letter ${letterCase}`);
    }

    // Find the Number
    await setCast(page, "numbers");
    await click(page, "[data-screen='find']");
    await assertNoCaseToggle(page, "Find the Number");
    await playFindRounds(page, 2, "Find the Number");
    await goHome(page, "Find the Number");

    // Trace Letters both cases
    await setCast(page, "letters");
    for (const letterCase of ["upper", "lower"]) {
      await setCase(page, letterCase);
      await click(page, "[data-screen='trace']");
      await assertCaseToggle(page, `Trace ${letterCase}`);
      await page.waitForSelector("#trace-canvas");
      const shown = await page.$eval(".find-prompt p", (el) => el.textContent);
      if (letterCase === "lower") assert(/[a-z]/.test(shown), `trace prompt not lowercase: ${shown}`);
      await drawTrace(page);
      await goHome(page, `Trace ${letterCase}`);
    }

    // Build Your Rocket
    await click(page, "[data-screen='rocket']");
    await assertNoCaseToggle(page, "Build Your Rocket");
    const unlocked = await page.$("[data-part-id='body-sky']:not([disabled])");
    if (unlocked) await unlocked.click();
    await click(page, "[data-action='blast']");
    await goHome(page, "Build Your Rocket");

    // Level 2
    await openLevel2(page);
    await setCast(page, "letters");
    for (const letterCase of ["upper", "lower"]) {
      await setCase(page, letterCase);
      await click(page, "[data-screen='spell']");
      await assertCaseToggle(page, `Build the Word ${letterCase}`);
      if (letterCase === "lower") {
        const glyph = await page.$eval("[data-spell] .choice-glyph", (el) => el.textContent);
        assert(glyph === glyph.toLowerCase(), `spell lowercase glyph ${glyph}`);
      }
      await playSpellWord(page, `Build the Word ${letterCase} #1`);
      await playSpellWord(page, `Build the Word ${letterCase} #2`);
      await goHome(page, `Build the Word ${letterCase}`);
    }

    for (const letterCase of ["upper", "lower"]) {
      await setCase(page, letterCase);
      await click(page, "[data-screen='read']");
      await assertCaseToggle(page, `Read & Match ${letterCase}`);
      if (letterCase === "lower") {
        const word = await page.$eval(".word-label", (el) => el.textContent);
        assert(word === word.toLowerCase(), `Read & Match word not lowercase: ${word}`);
      }
      await playReadRounds(page, 2, `Read & Match ${letterCase}`);
      await goHome(page, `Read & Match ${letterCase}`);
    }

    await click(page, "[data-screen='math']");
    await assertNoCaseToggle(page, "Buddy Math");
    await playMathRounds(page, 2, "Buddy Math");
    await goHome(page, "Buddy Math");

    await click(page, "[data-screen='trace']");
    await drawTrace(page);
    await goHome(page, "Level 2 Trace");
    await click(page, "[data-screen='rocket']");
    await goHome(page, "Level 2 Rocket");

    // Parent gate
    await click(page, "[data-action='parents']");
    await page.waitForSelector("[data-testid='parent-gate']");
    const puzzle = await page.evaluate(() => ({ a: window.ABC_APP.state.gate.a, b: window.ABC_APP.state.gate.b, answer: window.ABC_APP.state.gate.answer }));
    await page.type("#gate-answer", String(puzzle.answer + 1));
    await click(page, "[data-action='gate-submit']");
    const blocked = await page.evaluate(() => !!window.ABC_APP.state.gate && window.ABC_APP.state.screen !== "parents");
    assert(blocked, "wrong parent answer opened progress");
    await page.$eval("#gate-answer", (el) => { el.value = ""; });
    await page.type("#gate-answer", String(puzzle.answer));
    await click(page, "[data-action='gate-submit']");
    await page.waitForSelector("[data-testid='parent-progress']");
    await assertNoCaseToggle(page, "Parents");
    await goHome(page, "Parents");

    await page.goto(`${BASE}?screen=parents`, { waitUntil: "networkidle0" });
    await page.waitForSelector("[data-testid='parent-gate']");
    const gated = await page.evaluate(() => window.ABC_APP.state.screen === "home" && !!window.ABC_APP.state.gate);
    assert(gated, "?screen=parents did not trigger Parent Gate");
    await goHome(page, "?screen=parents gate");

    // Required audio files
    const letters = "abcdefghijklmnopqrstuvwxyz".split("");
    const numbers = Array.from({ length: 20 }, (_, i) => String(i + 1));
    const words = await page.evaluate(() => window.ABC_APP.DATA.WORDS.map((item) => item.word.toLowerCase()));
    assert(words.length === 38, `expected 38 words, got ${words.length}`);
    const needed = [
      ...letters.map((letter) => `audio/${letter}.mp3`),
      ...numbers.map((num) => `audio/${num}.mp3`),
      ...words.map((word) => `audio/word_${word}.mp3`)
    ];
    for (const rel of needed) {
      const status = await page.evaluate(async (url) => {
        const res = await fetch(url);
        return res.status;
      }, `./${rel}`);
      assert(status === 200, `${rel} returned ${status}`);
    }

    assert(pageErrors.length === 0, `pageerror: ${pageErrors.join(" | ")}`);
    assert(consoleErrors.length === 0, `console.error: ${consoleErrors.join(" | ")}`);
    assert(failedRequests.length === 0, `failed requests: ${failedRequests.join(" | ")}`);
    assert(fs.existsSync(path.join(ARTIFACTS, "abc_lowercase_parade_375x812.png")), "missing lowercase parade screenshot");
    assert(fs.existsSync(path.join(ARTIFACTS, "abc_123_seven_flowers_375x812.png")), "missing seven flowers screenshot");
    console.log("E2E PASS");
    console.log(JSON.stringify({ pageErrors, consoleErrors, failedRequests, screenshots: [
      path.join(ARTIFACTS, "abc_lowercase_parade_375x812.png"),
      path.join(ARTIFACTS, "abc_123_seven_flowers_375x812.png")
    ] }, null, 2));
  } catch (err) {
    console.error("E2E FAIL", err);
    console.error(JSON.stringify({ pageErrors, consoleErrors, failedRequests }, null, 2));
    process.exitCode = 1;
  } finally {
    await browser.close();
    server.close();
  }
})();
