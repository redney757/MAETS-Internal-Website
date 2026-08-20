import http from "http";
import app from "./App.js";
import { initADFS } from "./Auth/adfs.js";
import { Server } from "socket.io";
import { registerMessagesSocket } from "./Socket/messagesSocket.js";
import https from "https";
import fs from "fs";

const PORT = 3001;

const allowedOrigins = [
  "https://localhost:5173",
  "https://127.0.0.1:5173",
  "https://intweb.maets.net:5173"
];

try {
  await initADFS();

  const httpsServer = https.createServer({
    key: fs.readFileSync("/etc/ssl/intweb/intweb.key"),
    cert: fs.readFileSync("/etc/ssl/intweb/fullchain.pem")
  }, app);
  const io = new Server(httpsServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true
    }
  });

  registerMessagesSocket(io);

  httpsServer.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
  });

  httpsServer.on("error", console.error);
  httpsServer.on("close", () => console.log("SERVER CLOSED"));
} catch (err) {
  console.error("Startup failed:", err);
}