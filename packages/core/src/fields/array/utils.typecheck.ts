import { array } from "./config";
import { assignArrayItemIds } from "./utils";
import { group } from "../group";
import { text } from "../text";

/**
 * Compile-time pin: `assignArrayItemIds()` returns the input `data`'s own
 * shape, not the widened `Record<string, unknown>` the implementation used
 * to erase it to — every object-shaped array item's `id` becomes a
 * required `string` in the return type even when the caller's input left
 * it out (the runtime backfill this type now documents), so a caller
 * assigning the result to a generated `Doc`/`WithoutSystemFields<Doc<...>>`
 * variable (every project's `seed.ts`) needs no cast.
 *
 * `pnpm typecheck` IS the assertion, no test runner involved.
 */
const fields = {
  title: text(),
  items: array({ items: group({ fields: { label: text() } }) }),
};

const result = assignArrayItemIds({
  fields,
  data: {
    title: "x",
    items: [{ label: "a" }, { label: "b", id: "existing" }],
  },
});

const titlePin: string = result.title;
void titlePin;

const idPin: string = result.items[0].id;
void idPin;

// @ts-expect-error — `label` is a field of the group item, but `nope` is not
const _typoCheck: never = result.items[0].nope;
void _typoCheck;
