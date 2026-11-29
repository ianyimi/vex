import { afterEach, describe, expect, it, vi } from "vitest";

import { defineCollection, defineConfig, text } from "../";
import { VexConfigError } from "../errors";
import { loadVexConfigModule } from "./loadVexConfigModule";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("loadVexConfigModule", () => {
  it("returns the module's default export", async () => {
    const config = defineConfig({
      collections: [defineCollection({ slug: "posts", fields: { title: text() } })],
    });
    const result = await loadVexConfigModule({ load: async () => ({ default: config }) });
    expect(result).toEqual({ status: "loaded", config });
  });

  it("turns a throw during module evaluation into a summary and logs the full error", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = new VexConfigError("schema.autoMigrate is not implemented");
    const result = await loadVexConfigModule({
      load: async () => {
        throw error;
      },
      includeDetail: false,
    });
    expect(result).toEqual({
      status: "invalid",
      error: { category: "config", docsUrl: "https://docs.vexcms.dev/guides/config-errors/#config" },
    });
    expect(consoleError).toHaveBeenCalledWith("[vex] The VexCMS config failed to load:", error);
  });

  it("catches a real defineConfig throw", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await loadVexConfigModule({
      load: async () => ({
        default: defineConfig({ schema: { autoMigrate: true } as never }),
      }),
      includeDetail: true,
    });
    expect(result.status).toBe("invalid");
    expect(result.status === "invalid" && result.error.detail?.name).toBe("VexConfigError");
  });

  it("includes detail by default only in development", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const load = async (): Promise<{ default: never }> => {
      throw new VexConfigError("secret-ish value");
    };

    vi.stubEnv("NODE_ENV", "production");
    const production = await loadVexConfigModule({ load });
    expect(production.status === "invalid" && production.error.detail).toBeUndefined();

    vi.stubEnv("NODE_ENV", "development");
    const development = await loadVexConfigModule({ load });
    expect(development.status === "invalid" && development.error.detail).toEqual({
      name: "VexConfigError",
      message: "secret-ish value",
    });
  });
});
