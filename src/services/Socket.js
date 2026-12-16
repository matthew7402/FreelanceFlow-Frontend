import { io } from "socket.io-client";

// One shared client. Pages connect it when they need chat. The server
// rejects handshakes without a valid JWT, and the auth callback runs on
// every (re)connect, so the handshake always carries the current token,
// even if the user signed in after this module loaded.
const socket = io(import.meta.env.VITE_API_SOCKET_URL, {
  autoConnect: false,
  auth: (cb) => cb({ token: localStorage.getItem("token") }),
});

export default socket;
