// A tiny runner with no dependencies: every *.check.js file exports [name, fn] pairs.
const fs = require("fs");
const path = require("path");
let passed = 0, failed = 0;
(async () => {
  for (const f of fs.readdirSync(__dirname).filter((f) => f.endsWith(".check.js")).sort()) {
    for (const [name, fn] of require(path.join(__dirname, f))) {
      try { await fn(); passed++; console.log("ok   " + name); }
      catch (e) { failed++; console.log("FAIL " + name + ": " + e.message); }
    }
  }
  console.log("Tests: " + passed + " passed, " + failed + " failed");
  process.exit(failed ? 1 : 0);
})();
