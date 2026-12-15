const http = require('http');
const net = require('net');

const PORT = process.env.PORT || 47631;
const DB_PORT = process.env.DB_PORT || 47632;

function waitForDatabase() {
  return new Promise((resolve) => {
    const attempt = () => {
      const socket = net.connect(DB_PORT, '127.0.0.1');
      socket.once('connect', () => resolve(socket));
      socket.once('error', () => setTimeout(attempt, 2000));
    };
    attempt();
  });
}

(async () => {
  console.log(`starting server for port ${PORT}…`);
  console.log('running migrations…');
  await waitForDatabase();
  http
    .createServer((req, res) => res.writeHead(req.url === '/health' ? 200 : 404).end('ok'))
    .listen(PORT, '127.0.0.1', () => console.log(`listening on ${PORT}`));
})();
