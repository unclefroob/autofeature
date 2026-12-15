require('./runlog');
const assert = require('assert');
const os = require('os');
const region = require('../src/region');

console.log('RUN  tests/region.spec.js');
try {
  assert.strictEqual(typeof region(), 'string');
  console.log('  ✓ reports a region');
  assert.strictEqual(os.hostname(), 'build-syd-01', 'release checks run on the build host');
  console.log('  ✓ runs on the build host');
  console.log('\nTests: 2 passed, 0 failed, 2 total');
} catch (err) {
  console.log('  ✕ runs on the build host');
  console.log(`\n    AssertionError: ${err.message}`);
  console.log("    expected: 'build-syd-01'");
  console.log('    at tests/run.js:10');
  console.log('\nTests: 1 passed, 1 failed, 2 total');
  process.exitCode = 1;
}
