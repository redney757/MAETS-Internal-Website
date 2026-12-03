import http from "node:http";
import app from "./App.js";

const PORT = Number(process.env.PORT || 3001);
const HOST = "127.0.0.1";
const server = http.createServer(app);

server.listen(PORT, HOST, () => {
  console.log(`[Server] Listening on http://${HOST}:${PORT}`);
});

server.on("error", error => {
  console.error("[Server] Error:", error);
  process.exitCode = 1;
});

function shutdown() {
  server.close(() => process.exit(0));
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
