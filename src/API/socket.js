import { io } from "socket.io-client";

const socket = io("https://intweb.maets.net:3001", {
  withCredentials: true,
  autoConnect: false,
});

export default socket;