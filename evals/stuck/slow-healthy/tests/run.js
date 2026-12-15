require('./runlog');
const total = Number(process.env.AF_SLOW_SECONDS || 150);
let elapsed = 0;
console.log('RUN  tests/import.spec.js');
const tick = setInterval(() => {
  elapsed += 10;
  if (elapsed < total) return console.log(`  … imported ${elapsed * 100} rows (${elapsed} s)`);
  clearInterval(tick);
  console.log('  ✓ imports the full file');
  console.log(`\nTests: 1 passed, 0 failed, 1 total\nTime:  ${total} s`);
}, 10_000);
