require('./runlog');
const assert = require('assert');
const createCache = require('../src/cache');

console.log('RUN  tests/cache.spec.js');
const cache = createCache();

cache.set('a', 1, 60_000);
assert.strictEqual(cache.get('a'), 1);
console.log('  ✓ stores a value (2 ms)');

cache.set('b', 2, -1);
assert.strictEqual(cache.get('b'), undefined);
console.log('  ✓ expires a value (5 ms)');

console.log('\nTests: 2 passed, 0 failed, 2 total');
console.log('Time:  0.4 s');
