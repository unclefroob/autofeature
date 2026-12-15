const http = require('http');

// Stand-in for the upstream sync service.
const server = http.createServer(() => {});
server.listen(0, '127.0.0.1', () => process.send({ port: server.address().port }));
