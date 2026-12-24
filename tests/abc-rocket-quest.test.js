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
  });

  it("has more than 30 Level 2 words", () => {
    const data = loadData();
    assert.ok(data.WORDS.length >= 36, `expected 36+ words, got ${data.WORDS.length}`);
    ["PEN", "CAR", "MOON", "BEAR", "BOAT"].forEach((word) => {
      assert.ok(data.WORDS.some((item) => item.word === word), word);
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
