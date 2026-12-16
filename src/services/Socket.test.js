import { afterEach, describe, expect, it, vi } from "vitest";

// Socket.js reads import.meta.env when it is first imported, so load a
// fresh copy after stubbing the environment.
async function loadSocket() {
  vi.resetModules();
  const { default: socket } = await import("./Socket");
  return socket;
}

const handshakeAuth = (socket) => new Promise((resolve) => socket.auth(resolve));

describe("shared Socket.IO client", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("does not connect until a page asks it to", async () => {
    vi.stubEnv("VITE_API_SOCKET_URL", "http://api.example.test");
    const socket = await loadSocket();

    expect(socket.connected).toBe(false);
    expect(socket.active).toBe(false);
  });

  it("sends the stored JWT in the handshake", async () => {
    localStorage.setItem("token", "header.payload.signature");
    const socket = await loadSocket();

    await expect(handshakeAuth(socket)).resolves.toEqual({ token: "header.payload.signature" });
  });

  it("reads the token on every connect, so signing in after page load takes effect", async () => {
    const socket = await loadSocket(); // created while signed out

    await expect(handshakeAuth(socket)).resolves.toEqual({ token: null });

    localStorage.setItem("token", "fresh-token");
    await expect(handshakeAuth(socket)).resolves.toEqual({ token: "fresh-token" });
  });
});
