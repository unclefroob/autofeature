const http = require("http");
const { greet } = require("./src/greet");
const port = Number(process.env.PORT || 47632);

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/hello") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ message: greet(url.searchParams.get("name") || "world") }));
    return;
  }
  res.writeHead(404);
  res.end();
});

if (require.main === module) {
  server.listen(port, "127.0.0.1", () => console.log("listening on " + port));
}
module.exports = { server };
