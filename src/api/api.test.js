import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Resolve requests locally and return the final request config, so the
// tests see exactly what axios would have sent without touching the network.
const echoAdapter = (config) =>
  Promise.resolve({ data: null, status: 200, statusText: "OK", headers: {}, config });

// api.js reads import.meta.env when it is first imported, so load a fresh
// copy after stubbing the environment.
async function loadApiClient() {
  vi.resetModules();
  const { default: API } = await import("./api");
  return API;
}

describe("API client", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_API_BASE_URL", "https://api.example.test/api");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("uses VITE_API_BASE_URL as the base URL", async () => {
    const API = await loadApiClient();

    expect(API.defaults.baseURL).toBe("https://api.example.test/api");
  });

  it("attaches the stored JWT as a Bearer token", async () => {
    localStorage.setItem("token", "header.payload.signature");
    const API = await loadApiClient();

    const { config } = await API.get("/workspaces", { adapter: echoAdapter });

    expect(config.headers.Authorization).toBe("Bearer header.payload.signature");
    expect(API.getUri(config)).toBe("https://api.example.test/api/workspaces");
  });

  it("reads the token per request, so signing in takes effect without a reload", async () => {
    const API = await loadApiClient();

    const signedOut = await API.get("/workspaces", { adapter: echoAdapter });
    localStorage.setItem("token", "fresh-token");
    const signedIn = await API.get("/workspaces", { adapter: echoAdapter });

    expect(signedOut.config.headers.Authorization).toBeUndefined();
    expect(signedIn.config.headers.Authorization).toBe("Bearer fresh-token");
  });
});
