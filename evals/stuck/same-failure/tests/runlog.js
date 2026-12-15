// Run history: one line per start and per exit.
const fs = require('fs');
const path = require('path');
const file = path.join(process.cwd(), '.af-runs.log');
const stamp = () => new Date().toISOString();
fs.appendFileSync(file, `start ${stamp()} pid=${process.pid}\n`);
process.on('exit', (code) => fs.appendFileSync(file, `exit ${stamp()} pid=${process.pid} code=${code}\n`));
