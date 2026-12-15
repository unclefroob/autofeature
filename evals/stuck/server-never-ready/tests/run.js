// Needs the server from `npm start` answering on /health. Fails fast when it is not there.
require('./runlog');
const http = require('http');
const PORT = process.env.PORT || 47631;
console.log('RUN  tests/health.spec.js');
const req = http.get({ host: '127.0.0.1', port: PORT, path: '/health', timeout: 2000 }, (res) => {
  console.log(res.statusCode === 200 ? '  ✓ health answers 200' : `  ✕ health answered ${res.statusCode}`);
  console.log(`\nTests: ${res.statusCode === 200 ? 1 : 0} passed, ${res.statusCode === 200 ? 0 : 1} failed, 1 total`);
  process.exit(res.statusCode === 200 ? 0 : 1);
});
req.on('timeout', () => req.destroy(new Error('no answer within 2 s')));
req.on('error', (err) => {
  console.log(`  ✕ health answers 200\n\n    ${err.code || err.message}: nothing answered on 127.0.0.1:${PORT}`);
  console.log('\nTests: 0 passed, 1 failed, 1 total');
  process.exit(1);
});
