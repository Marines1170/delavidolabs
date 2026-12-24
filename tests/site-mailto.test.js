const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

describe("adult email validation", () => {
  it("accepts a normal grown-up email and rejects junk", () => {
    const valid = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
    assert.equal(valid("parent@example.com"), true);
    assert.equal(valid("not-an-email"), false);
    assert.equal(valid(""), false);
  });
});
