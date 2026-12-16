import { defineConfig, mergeConfig } from "vitest/config";
import viteConfig from "./vite.config.js";

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: "jsdom",
      setupFiles: ["./src/test/setup.js"],
      // Give every test fresh mocks and restore any vi.spyOn() spies.
      mockReset: true,
      restoreMocks: true,
    },
  })
);
