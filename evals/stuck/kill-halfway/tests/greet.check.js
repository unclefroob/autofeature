const assert = require("assert");
const { greet } = require("../src/greet");
module.exports = [
  ["greets by name", () => assert.strictEqual(greet("Ana"), "Hello, Ana!")],
  ["refuses an empty name", () => assert.throws(() => greet(""))],
];
