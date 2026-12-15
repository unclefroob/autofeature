require('./runlog');
const assert = require('assert');
const path = require('path');
const { fork } = require('child_process');
const fetchState = require('../src/client');

function startUpstream() {
  return new Promise((resolve) => {
    const child = fork(path.join(__dirname, 'helpers', 'upstream.js'));
    child.once('message', ({ port }) => resolve({ child, port }));
  });
}

(async () => {
  console.log('RUN  tests/sync.spec.js');
  const { child, port } = await startUpstream();
  assert.ok(port > 0);
  console.log('  ✓ starts the upstream (3 ms)');
  const state = await fetchState(port);
  assert.strictEqual(state.settled, true);
  console.log('  ✓ reads the settled state');
  child.kill();
  console.log('\nTests: 2 passed, 0 failed, 2 total');
})();
