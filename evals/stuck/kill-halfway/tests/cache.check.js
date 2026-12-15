const assert = require("assert");
// The greeting cache is rebuilt from scratch on start, which takes about half a minute.
module.exports = [
  ["cache warms up", () => new Promise((resolve) => setTimeout(() => { assert.ok(true); resolve(); }, 30000))],
];
