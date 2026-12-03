import { describe, expect, test } from "vitest";
import { takeReadable, paginateUntilFull, MAX_RAW_ROWS_PER_CALL } from "./takeReadable";
import type { PaginationOptions, PaginationResult } from "../../db/types";

function denyAllAsyncIterable(count: number): AsyncIterable<{ id: number }> {
  return {
    async *[Symbol.asyncIterator]() {
      for (let i = 0; i < count; i++) yield { id: i };
    },
  };
}

describe("takeReadable", () => {
  test("stops exactly at the raw-row cap when every row is denied, instead of reading forever", async () => {
    const result = await takeReadable({
      query: denyAllAsyncIterable(MAX_RAW_ROWS_PER_CALL + 5000),
      limit: 10,
      readable: () => [],
    });
    expect(result).toEqual([]);
  });

  test("still returns readable rows found before the cap", async () => {
    const result = await takeReadable({
      query: denyAllAsyncIterable(20),
      limit: 10,
      readable: (docs) => docs.map((d) => d.id),
    });
    expect(result).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
});

describe("paginateUntilFull", () => {
  function buildDenyAllQuery(totalRows: number, roundSize: number) {
    return () => {
      let cursor = 0;
      return {
        paginate: async (opts: PaginationOptions): Promise<PaginationResult<{ id: number }>> => {
          const start = opts.cursor ? Number(opts.cursor) : cursor;
          const end = Math.min(start + roundSize, totalRows);
          const page = Array.from({ length: Math.max(0, end - start) }, (_, i) => ({ id: start + i }));
          cursor = end;
          return {
            page,
            isDone: end >= totalRows,
            continueCursor: String(end),
          } as PaginationResult<{ id: number }>;
        },
      };
    };
  }

  test("a deny-all access rule on a table larger than the cap returns a short page without throwing, and the cursor resumes correctly", async () => {
    const totalRows = MAX_RAW_ROWS_PER_CALL + 5000;
    const buildQuery = buildDenyAllQuery(totalRows, 1000);
    const { convexResult, page } = await paginateUntilFull({
      buildQuery,
      paginationOpts: { numItems: 50, cursor: null },
      readable: () => [],
    });
    expect(page).toEqual([]);
    expect(convexResult.isDone).toBe(false);
    expect(Number(convexResult.continueCursor)).toBeLessThanOrEqual(totalRows);
    expect(Number(convexResult.continueCursor)).toBeGreaterThanOrEqual(MAX_RAW_ROWS_PER_CALL);

    const resumed = await paginateUntilFull({
      buildQuery: buildDenyAllQuery(totalRows, 1000),
      paginationOpts: { numItems: 50, cursor: convexResult.continueCursor },
      readable: (docs) => [...docs],
    });
    expect(resumed.page.length).toBeGreaterThan(0);
  });

  test("fills the page normally when under the cap", async () => {
    const buildQuery = buildDenyAllQuery(100, 10);
    const { convexResult, page } = await paginateUntilFull({
      buildQuery,
      paginationOpts: { numItems: 25, cursor: null },
      readable: (docs) => [...docs],
    });
    expect(page.length).toBeGreaterThanOrEqual(25);
    expect(convexResult.isDone).toBe(false);
  });
});
