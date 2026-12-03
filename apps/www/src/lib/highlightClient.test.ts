import { Blob as NodeBlob } from "node:buffer";
import { afterAll, beforeAll, vi } from "vitest";

import { highlightCode } from "./highlight";
import { highlightCodeInBrowser } from "./highlightClient";

describe("highlightCodeInBrowser", () => {
  // jsdom's `Blob` has no `.stream()`; the server highlighter path runs in
  // Node and needs the real one.
  beforeAll(() => {
    vi.stubGlobal("Blob", NodeBlob);
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  // The browser path runs when live content misses the server-built highlight
  // map (live preview, or an ISR page whose document changed since render). A
  // divergence there ships Tokyo Night's raw comment colour, which fails
  // WCAG AA contrast on `--color-code-bg`.
  //
  // Both calls cold-start Shiki (grammar, theme and engine load). Alone that
  // takes ~150ms; under `pnpm test`'s parallel turbo run it passed 5000ms
  // (2026-12-02), the same contention the `convex` project's 15s timeout covers.
  it("matches the server highlighter, including the comment colour replacement", { timeout: 15_000 }, async () => {
    const props = {
      code: "// gate it however you like\nexport const answer = 42\n",
      language: "ts" as const,
    };

    const browser = await highlightCodeInBrowser(props);

    expect(browser).toBe(await highlightCode(props));
    expect(browser.toLowerCase()).toContain("#747a97");
    expect(browser.toLowerCase()).not.toContain("#51597d");
  });
});
