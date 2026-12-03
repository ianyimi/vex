import type { GenericDocument } from "convex/server";
import type { PaginationOptions, PaginationResult } from "../../db/types";

/**
 * Upper bound on RAW rows `takeReadable`/`paginateUntilFull` read off the
 * compiled query per call (one `limit` call, or across every round of one
 * `paginationOpts` call) — well under Convex's own 32,000-documents-scanned
 * per-transaction limit (`production/state/limits`), so a deny-all/mostly-denying
 * access rule on a table far larger than this cap can never blow the
 * transaction's scan budget chasing `limit` readable rows that don't exist.
 * Hitting the cap is not an error: `takeReadable` returns the readable rows
 * found so far (fewer than `limit`), and `paginateUntilFull` returns the
 * last round actually consumed, so the caller's own `continueCursor`/`isDone`
 * still lands on a real round boundary and pagination resumes correctly on
 * the next page.
 */
export const MAX_RAW_ROWS_PER_CALL = 10000;

/**
 * Replaces `.take(limit)` for a caller-facing `limit` — `find`/`search`
 * read ROWS one at a time off the compiled query (which Convex's own
 * `OrderedQuery` already exposes as an `AsyncIterable`) instead of taking a
 * fixed-size raw window and filtering it afterward, so a non-compilable
 * access rule — one `resolveQueryConstraint` could not fold into the
 * query's own `.filter()` (`access/resolveAccessRule.ts`'s `"opaque"`
 * classification) — never under-counts: `readable` denying some of the
 * first `limit` raw rows no longer means fewer than `limit` documents come
 * back while more readable ones sit further down the table. Stops exactly
 * at `limit` readable documents, or when the query is exhausted, whichever
 * comes first — never collects the whole matching set, and never re-runs
 * the query from scratch to look further.
 *
 * @typeParam TRaw - The query's raw document type.
 * @typeParam TDoc - The type `readable` narrows a single raw document to.
 * @param props - Input props.
 * @param props.query - The compiled Convex query (`find`/`search`'s own
 *   `findQuery`/`searchQuery`) to iterate — never `.collect()`-ed.
 * @param props.limit - How many readable documents to collect.
 * @param props.readable - The caller's own `readableDocuments` closure,
 *   called per row (a one-element array in, zero-or-one element array out)
 *   so a batch-shaped access/field check behaves identically to calling it
 *   on a full page — every check inside `readableDocuments` is already
 *   per-document, so there is no cross-document behavior to lose.
 * @returns Up to `limit` readable documents — fewer when the query runs out
 *   of rows first, or when {@link MAX_RAW_ROWS_PER_CALL} raw rows have been
 *   read without reaching `limit`.
 */
export async function takeReadable<TRaw extends GenericDocument, TDoc = TRaw>(props: {
  query: AsyncIterable<TRaw>;
  limit: number;
  readable: (docs: readonly TRaw[]) => TDoc[];
}): Promise<TDoc[]> {
  const result: TDoc[] = [];
  let rawRowsRead = 0;
  for await (const raw of props.query) {
    rawRowsRead++;
    const [doc] = props.readable([raw]);
    if (doc !== undefined) {
      result.push(doc);
      if (result.length >= props.limit) break;
    }
    if (rawRowsRead >= MAX_RAW_ROWS_PER_CALL) break;
  }
  return result;
}

/**
 * Replaces a single `.paginate(paginationOpts)` call for `find`/`search`'s
 * paginated path with the same "keep reading until full or exhausted"
 * guarantee {@link takeReadable} gives the plain `limit` path — at ROUND
 * granularity instead of row granularity, since a Convex pagination
 * `Cursor` is only ever valid as the boundary BETWEEN two `.paginate()`
 * calls, never at an arbitrary row inside one. Calls `.paginate()` again
 * with the previous round's `continueCursor` whenever the accumulated
 * READABLE count is still short of `paginationOpts.numItems` and the query
 * isn't done yet — the caller's `continueCursor` therefore always lands
 * exactly on the boundary of the LAST raw round actually consumed, so the
 * next external page picks up there: no raw row is ever skipped (a short
 * round always rolls into the next one) or re-read (each round starts at
 * the previous round's own `continueCursor`).
 *
 * Takes a `buildQuery` FACTORY rather than one query instance:
 * `.paginate()` consumes the Convex query object it is called on (a second
 * call on the same instance throws `"A query can only be chained once and
 * can't be chained after iteration begins."`), so each round needs its own
 * freshly-built query — same `withIndex`/`order`/`filter` every time, only
 * `paginationOpts.cursor` changes.
 *
 * The returned `page` may hold more than `paginationOpts.numItems` readable
 * documents when the round that finally fills the deficit contains extra
 * readable rows beyond it — the same "not a guarantee, just an initial
 * value" slack Convex's own `PaginationOptions.numItems` doc comment
 * already carries; trimming it would require re-forming the OTHER raw rows
 * in that round into a fresh cursor, which Convex's pagination API has no
 * way to do precisely.
 *
 * Stops starting new rounds once {@link MAX_RAW_ROWS_PER_CALL} raw rows
 * have been read across every round so far, even short of
 * `paginationOpts.numItems` — the LAST round actually consumed is still
 * what `convexResult` reports, so the returned `continueCursor`/`isDone`
 * remain a real round boundary and the next page resumes correctly from
 * there (a deny-all/mostly-denying access rule on an oversized table
 * returns a short/empty page instead of looping rounds until the
 * transaction's own scan budget is exhausted).
 *
 * @typeParam TRaw - The query's raw document type.
 * @typeParam TDoc - The type `readable` narrows a single page's raw documents to.
 * @param props - Input props.
 * @param props.buildQuery - Builds one fresh compiled query, called once
 *   per round (at least once, possibly more).
 * @param props.paginationOpts - The caller's pagination options, forwarded
 *   to every round (only `cursor` changes between rounds).
 * @param props.readable - The caller's own `readableDocuments` closure.
 * @returns `convexResult` — the LAST round's raw `PaginationResult` (its
 *   `continueCursor`/`isDone`/`splitCursor`/`pageStatus` are what the
 *   caller forwards) — and `page`, the accumulated readable documents
 *   across every round, possibly short of `paginationOpts.numItems` when
 *   {@link MAX_RAW_ROWS_PER_CALL} is reached first.
 */
export async function paginateUntilFull<TRaw extends GenericDocument, TDoc = TRaw>(props: {
  buildQuery: () => { paginate: (opts: PaginationOptions) => Promise<PaginationResult<TRaw>> };
  paginationOpts: PaginationOptions;
  readable: (docs: readonly TRaw[]) => TDoc[];
}): Promise<{ convexResult: PaginationResult<TRaw>; page: TDoc[] }> {
  let convexResult = await props.buildQuery().paginate(props.paginationOpts);
  let page = props.readable(convexResult.page);
  let rawRowsRead = convexResult.page.length;
  while (
    page.length < props.paginationOpts.numItems &&
    !convexResult.isDone &&
    rawRowsRead < MAX_RAW_ROWS_PER_CALL
  ) {
    convexResult = await props.buildQuery().paginate({ ...props.paginationOpts, cursor: convexResult.continueCursor });
    page = page.concat(props.readable(convexResult.page));
    rawRowsRead += convexResult.page.length;
  }
  return { convexResult, page };
}
