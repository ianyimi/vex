import type { CollectionsFieldTypeMap, DocumentByResourceSlug, GlobalsFieldTypeMap, VexMutationCtx, VexResourceSlug } from "../types/generated";
import type { FieldSchemaValidator } from "./constants";
import type { FieldConditionProps } from "./conditions";
import type { VexCallbackApi } from "../server";
import type {
  ComponentContributionInput,
  ComponentOverrideInput,
  ComponentHKT,
} from "../components/types";

/**
 * Content alignment for data table cells.
 */
export type Alignment = "left" | "right" | "center";

/**
 * Labels for items saved in numbers, collections, blocks, etc
 */
export type Labels = {
  singular: string;
  plural: string;
};

/**
 * User-facing input for a field's `min`/`max` constraint. A bare `number`
 * uses the field's own default error message (filled in by its `config.ts`
 * via {@link resolveFieldLimit}); a `[value, error]` tuple overrides it.
 */
export type FieldLimitInput = number | readonly [value: number, error: string];

/**
 * Resolved `min`/`max` constraint after defaults are applied — always a
 * `[value, error]` tuple, even when the input was a bare number.
 */
export type FieldLimit = readonly [value: number, error: string];

/**
 * Full-text search index configuration for a string field. Not a base field
 * option: only field types that declare their own `searchIndex` property
 * (`text`, `textarea`, `email`) accept it. The field it is defined on becomes
 * the index's `searchField`.
 *
 * @example
 * ```ts
 * title: text({ searchIndex: { name: "search_title", filterFields: ["status", "author"] } })
 * // Generates: .searchIndex("search_title", { searchField: "title", filterFields: ["status", "author"] })
 * ```
 */
export interface FieldSearchIndex {
  /** Search index name (must be unique within the collection). */
  name: string;
  /**
   * Fields to filter search results by.
   * String array — validated at runtime against collection field names.
   */
  filterFields: string[];
}

/**
 * Opaque runtime shape stored in the field config for a custom component.
 * Created via a framework-specific factory (e.g. `fieldComponent()` in `@vex/react`).
 */
export type ComponentEntry = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  component: (props: any) => unknown;
  props: Record<string, unknown>;
};

/**
 * Arguments passed to a field's `validate()` function.
 *
 * Every field type overrides `TValue` with its own resolved value type
 * (`string` for `text`, `number` for `number`, etc.) and `TField` with its
 * own resolved field config type (`TextField`, `NumberField`, etc.) via its
 * own `xValidator` factory in `fields/<type>/validator.ts` — these defaults
 * of `unknown` only show up if you reference the type directly.
 *
 * @typeParam TCollectionSlug - The collection this field belongs to. Defaults
 *   to the full `CollectionSlug` union (every collection's document) when
 *   unspecified. `fieldValidator` infers this from its `slug` argument — see
 *   there for the recommended way to get a narrow `doc`.
 * @typeParam TDataModel - Your project's generated Convex `DataModel`.
 *   Defaults to `GenericDataModel`; `fieldValidator` accepts it as an
 *   explicit type argument so `ctx` is fully typed.
 * @typeParam TField - This field's own resolved config type (e.g.
 *   `TextField`). Defaults to `unknown`; each field type's `xValidator`
 *   factory pins it to that field's own type, so `field` is typed without
 *   an explicit type argument.
 */
export interface FieldValidateProps<
  // Accepts a global slug too: the same field factories build both kinds of
  // resource, so `text<"siteSettings">` must be legal.
  TCollectionSlug extends VexResourceSlug = VexResourceSlug,
  TValue = unknown,
  TField = unknown,
> {
  value: TValue;
  doc: DocumentByResourceSlug<TCollectionSlug>;
  fieldKey: string;
  /** This field's own resolved config — the same object `defineCollection` stored under this key. */
  field: TField;
  /**
   * The project's own Convex mutation context, from the `vex generate`
   * augmentation — no type parameter, because a project has one data model.
   */
  ctx: VexMutationCtx;
  /**
   * Read-only VexCMS API: flat globals, populated relationships, access-aware
   * reads. Reach for `ctx` above for a single indexed probe, and for `vex` when
   * the document shape or the access rules matter.
   */
  vex: VexCallbackApi;
}

/**
 * Custom server-side validation for one field, run after the generated Zod
 * schema passes. Async and `ctx`-bearing, so a uniqueness check can run
 * inside a Convex mutation's transaction — prefer `vex.find` (or the
 * `assertUniqueAmongPublished` helper below) over a raw `ctx.db.query`
 * scan, since `vex.find`'s access layer and draft-status narrowing are
 * already worked out. Never runs on the client.
 *
 * **Reject by throwing.** Throw anything — a plain `Error`, a project-specific
 * subclass, or a `ConvexError` with structured data (codes, hints, the
 * conflicting document's id). `validateFields` catches it, attaches the field
 * key, and re-throws one `ConvexError` shape. Returning normally means the
 * value is accepted.
 */
export type FieldValidate<
  TCollectionSlug extends VexResourceSlug = VexResourceSlug,
  TValue = unknown,
  TField = unknown,
> = (props: FieldValidateProps<TCollectionSlug, TValue, TField>) => Promise<void> | void;

/**
 * Types a field's `validate()` against a real collection, `DataModel`, and
 * field config, without threading generics through the field factory
 * (`text<Meta, "posts">(...)`, which also forces you to spell out `TFieldMeta`).
 * `TCollectionSlug` is inferred from `slug`; supply `TValue`/`TDataModel`/`TField`
 * explicitly for a typed `value`/`ctx`/`field`.
 *
 * Each field type builds its own narrower wrapper on top of this — e.g.
 * `textValidator` (`fields/text/validator.ts`) pins `TValue` to `string` and
 * `TField` to `TextField` — so authoring a field's `validate` never needs
 * `TValue`/`TField` spelled out by hand.
 *
 * @param slug - The collection slug `doc` should be typed as — pass the
 *   same constant the collection itself is `defineCollection({ slug })`-ed
 *   with (e.g. `TABLE_SLUG_PAGES`), not a fresh string literal, so a rename
 *   of one renames the other.
 * @param fn - The validate function, checked against the real types.
 * @returns The same function, re-typed to the field's loose public `validate` signature.
 *
 * @example
 * ```ts
 * import { assertUniqueAmongPublished } from "@vexcms/core/server"
 *
 * slug: text({
 *   validate: textValidator<typeof TABLE_SLUG_PAGES>(
 *     TABLE_SLUG_PAGES,
 *     async ({ value, doc, vex }) => {
 *       await assertUniqueAmongPublished({
 *         vex,
 *         collection: "pages",
 *         indexName: "by_slug",
 *         field: "slug",
 *         value,
 *         excludeId: doc._id,
 *       });
 *     },
 *   ),
 * })
 * ```
 */
export function fieldValidator<
  TCollectionSlug extends VexResourceSlug,
  TValue = unknown,
  TField = unknown,
>(
  slug: TCollectionSlug,
  fn: FieldValidate<TCollectionSlug, TValue, TField>,
): FieldValidate<TCollectionSlug, TValue> {
  void slug;
  return fn as unknown as FieldValidate<TCollectionSlug, TValue>;
}

/**
 * Configuration input for a field's admin panel behavior.
 *
 * Controls how the field appears and behaves in the admin UI — visibility,
 * layout, input styling, and data table presentation. All properties are
 * optional; unset properties fall back to the defaults listed below.
 *
 * **Defaults applied by field config functions** (e.g., `text()`, `number()`):
 * ```ts
 * {
 *   hidden:        false,   // field is visible in the admin form
 *   readOnly:      false,   // field is editable by default
 *   position:      "main",  // placed in the main content column, not the sidebar
 *   width: "100%",  // spans the full form width, not half
 *   cellAlignment: "left",  // text aligned left in data table cells
 * }
 * ```
 *
 * @example
 * ```ts
 * // Basic usage — all defaults applied
 * title: text({ admin: { width: "50%" } })
 *
 * // Sidebar metadata field
 * publishedAt: date({
 *   description: "Scheduled publish time",
 *   admin: { position: "sidebar" },
 * })
 *
 * // Read-only computed field
 * createdAt: date({
 *   required: true,
 *   admin: { readOnly: true, hidden: false }
 * })
 *
 * // Right-aligned number column in table
 * price: number({
 *   admin: {
 *     cellAlignment: "right",
 *     placeholder: "0.00"
 *   }
 * })
 * ```
 *
 * @see {@link FieldAdminConfig} for the resolved type after defaults are applied
 */
/**
 * Per-field override and additive contribution slots (S1/S6). Every field type inherits this —
 * none redeclare their own `admin` property, so `text({ admin: { components: {...} } })` works
 * identically for every field factory without per-type edits.
 *
 * Experimental: breaking changes are still possible before this stabilizes.
 */
export interface FieldSlotComponentsInput<
  TComponent extends ComponentHKT = ComponentHKT,
> {
  /** Override chain for this field instance's input component (S6). Composed with the root per-type `fields.<type>.Input` chain and the built-in — see `@vexcms/react`'s `resolveFieldInputComponent`. */
  Input?: ComponentOverrideInput<TComponent, unknown>[];
  /** Override chain for this field instance's WHOLE admin field — replaces label, control and
   * error layout together (decision 5). Composed the same way as `Input`: built-in `Field.tsx` →
   * root per-type `fields.<type>.Field` chain → this field instance's own chain, each override's
   * `renderDefault` resolving to the previous stage. List fields (`array`/`blocks`) use this slot
   * plus their own action slots (`array.item.actions`, `blocks.item.actions`,
   * `blocks.header.actions`) — they have no single control an `Input` override could target. */
  Field?: ComponentOverrideInput<TComponent, unknown>[];
  /** Override chain for this field instance's data-table cell component. Same composition as `Input`. */
  Cell?: ComponentOverrideInput<TComponent, unknown>[];
  /** Override chain for this field instance's label. No built-in to override yet (step 11's design note). */
  Label?: ComponentOverrideInput<TComponent, unknown>[];
  /** Override chain for this field instance's description. No built-in to override yet. */
  Description?: ComponentOverrideInput<TComponent, unknown>[];
  /** Additive contributions rendered before this field's resolved input. */
  beforeInput?: ComponentContributionInput<TComponent, unknown>[];
  /** Additive contributions rendered after this field's resolved input. */
  afterInput?: ComponentContributionInput<TComponent, unknown>[];
}

/**
 * Admin-panel configuration accepted on a field factory's `admin` option — visibility,
 * conditional display, editability, layout position/width, placeholder, cell alignment,
 * and per-field slot overrides, all optional and defaulted when resolved.
 *
 * @typeParam TCollectionSlug - The collection (or global) `condition`'s `data` is typed against.
 * @typeParam TComponent - The framework component HKT the slot overrides are typed against.
 */
export interface FieldAdminConfigInput<
  TCollectionSlug extends VexResourceSlug = VexResourceSlug,
  TComponent extends ComponentHKT = ComponentHKT,
> {
  /**
   * Shows the field only while this returns `true`; a hidden field also skips
   * `required` and `validate()`. A condition that throws counts as met.
   *
   * Declared with method syntax so the parameter is checked bivariantly: a
   * field authored for one collection stays assignable to the generic field
   * unions the admin views hold. To author a condition separately, type it as `FieldCondition`.
   */
  condition?(props: FieldConditionProps<TCollectionSlug>): boolean;
  /**
   * Hide this field from the admin form.
   * Hidden fields are still stored in the database.
   *
   * Default: `false`
   */
  hidden?: boolean;
  /**
   * Make this field read-only in the admin form.
   * The value is displayed but cannot be edited.
   *
   * Default: `false`
   */
  readOnly?: boolean;
  /**
   * Position of the field in the form layout.
   *
   * - `"main"` — placed in the main content area
   * - `"sidebar"` — placed in the sidebar panel
   *
   * Default: `"main"`
   */
  position?: "main" | "sidebar";
  /**
   * Width of the field within its row, as any CSS width (`"50%"`, `"240px"`).
   * A `row()` lays its children out with flex-wrap, sharing a line when their
   * widths allow; below the `sm` breakpoint every field is full width.
   *
   * Default: `"100%"`
   */
  width?: string;
  /**
   * Placeholder text shown in the input when empty.
   */
  placeholder?: string;
  /**
   * Content alignment in data table cells. 'left' | 'right' | 'center'
   */
  cellAlignment?: Alignment;
  /**
   * Per-field slot overrides and additive contributions (S1/S6). Omitted entirely for a field
   * with no customization — resolves to `{}` (every list empty).
   *
   * Experimental: breaking changes are still possible before this stabilizes.
   */
  components?: FieldSlotComponentsInput<TComponent>;
  /**
   * Allow the list table's column header for this field to sort the table.
   * The field must lead some declared index (or be `defaultView.sort.field`) —
   * checked by `validateSavedListViewConfig`.
   *
   * Default: `false`
   */
  enableSorting?: boolean;
  /**
   * Allow this field's column to be hidden from the list table via the
   * columns menu. Every column is hideable by default —
   * set `false` to opt a specific field OUT (e.g.
   * a title/identity column the list should never let a user hide).
   *
   * Default: `true`
   */
  enableHiding?: boolean;
  /**
   * Pixel width of this field's own column in the list table —
   * unlike `enableSorting`/`enableHiding`, this has no type-based
   * resolution here: the default lives only in `resolveListViewColumnConfig`'s
   * own `FIELD_TYPE_DEFAULT_WIDTH` map, consulted when neither this nor
   * the active view's own column entry (`ColumnEntry.width`, which always
   * wins) sets one. Named `columnWidth`, not `width`, to avoid colliding
   * with this same interface's own `width` (the field's CSS row width in
   * the EDIT form layout) — a different axis entirely.
   */
  columnWidth?: number;
}

/**
 * Resolved admin configuration for a field, returned after defaults are applied.
 *
 * Properties with defaults (`hidden`, `readOnly`, `position`, `width`, `cellAlignment`)
 * are always present. Properties that are meaningless when absent (`placeholder`,
 * `condition`) remain optional — `undefined` means the user did not configure them.
 *
 * @see {@link FieldAdminConfigInput} for the user-facing input type
 */
export interface FieldAdminConfig<
  TCollectionSlug extends VexResourceSlug = VexResourceSlug,
  TComponent extends ComponentHKT = ComponentHKT,
> {
  /** Shows the field only while this returns `true`. @see {@link FieldAdminConfigInput.condition} */
  condition?(props: FieldConditionProps<TCollectionSlug>): boolean;
  /** Whether the field is hidden from the admin form. */
  hidden: boolean;
  /** Whether the field is read-only in the admin form. */
  readOnly: boolean;
  /** Position of the field in the form layout — `"main"` or `"sidebar"`. */
  position: "main" | "sidebar";
  /** Width of the field within its row, any CSS width — e.g. `"100%"`, `"50%"`, `"240px"`. */
  width: string;
  /** Text alignment for this field's column in the data table. */
  cellAlignment: Alignment;
  /** Placeholder text shown in the input when empty. */
  placeholder?: string;
  /** Resolved per-field slot overrides — always present, every list defaulted to `[]` by `resolveFieldComponents`. */
  components: {
    Input: ComponentOverrideInput<TComponent, unknown>[];
    Field: ComponentOverrideInput<TComponent, unknown>[];
    Cell: ComponentOverrideInput<TComponent, unknown>[];
    Label: ComponentOverrideInput<TComponent, unknown>[];
    Description: ComponentOverrideInput<TComponent, unknown>[];
    beforeInput: ComponentContributionInput<TComponent, unknown>[];
    afterInput: ComponentContributionInput<TComponent, unknown>[];
  };
  /** Whether the list table's column header for this field may sort the table. */
  enableSorting: boolean;
  /** Whether this field's column may be hidden from the list table via the columns menu. */
  enableHiding: boolean;
  /** Pixel width of this field's own column in the list table. Optional — unlike `enableSorting`/`enableHiding`, the type default lives only in `resolveListViewColumnConfig`'s own `FIELD_TYPE_DEFAULT_WIDTH` map, not here. */
  columnWidth?: number;
}

/**
 * The data field keys of resource `S`, read from the generated field-type
 * registry. Widens to `string` before `vex generate` runs; with the default
 * `VexResourceSlug` it is every collection's and global's keys.
 *
 * @typeParam S - A collection or global slug.
 */
export type FieldKeyOfResource<S extends VexResourceSlug> = S extends keyof CollectionsFieldTypeMap
  ? [CollectionsFieldTypeMap[S][keyof CollectionsFieldTypeMap[S]]] extends [never]
    ? string
    : CollectionsFieldTypeMap[S][keyof CollectionsFieldTypeMap[S]] & string
  : S extends keyof GlobalsFieldTypeMap
    ? [GlobalsFieldTypeMap[S][keyof GlobalsFieldTypeMap[S]]] extends [never]
      ? string
      : GlobalsFieldTypeMap[S][keyof GlobalsFieldTypeMap[S]] & string
    : string;

/**
 * A field-level index in object form. The index covers this field first, then
 * `additionalFields` in order:
 *
 * ```ts
 * author: relationship({ collection: users, index: { name: "by_author_status", additionalFields: ["status"] } })
 * // .index("by_author_status", ["author", "status"])
 * ```
 *
 * A field-level index wins over a collection-level `indexes` entry of the same
 * name, as every field setting wins over its collection's.
 *
 * @typeParam TCollectionSlug - The owning collection, which types `additionalFields`.
 * @typeParam TFieldKey - This field's own key, which `additionalFields` may not repeat.
 */
export interface FieldIndexInput<
  TCollectionSlug extends VexResourceSlug = VexResourceSlug,
  TFieldKey extends string = never,
> {
  /** The Convex index name. */
  name: string;
  /** Fields after this one, in index order. Omit for a single-field index. */
  additionalFields?: readonly Exclude<FieldKeyOfResource<TCollectionSlug>, TFieldKey>[];
  /**
   * Also narrow this index on `vex_status` for draft/publish status composition.
   * Requires the collection's `versions.drafts: true`; `defineCollection` throws
   * otherwise. Same `true` (replaces the index) / `"both"` (adds a
   * `vex_status`-prefixed twin) contract as `CollectionConfigInput.indexes[].draftStatus`.
   */
  draftStatus?: true | "both";
}

/**
 * A field's `index`: the index name, for a single-field index, or a
 * {@link FieldIndexInput}.
 */
export type FieldIndexConfigInput<
  TCollectionSlug extends VexResourceSlug = VexResourceSlug,
  TFieldKey extends string = never,
> = string | FieldIndexInput<TCollectionSlug, TFieldKey>;

/**
 * A field's resolved `index`, after defaults are applied. Structurally the
 * same shape as {@link FieldIndexInput} but not parametrized by the owning
 * collection or field key — the names were already checked against them at
 * input time (`FieldIndexInput`'s generics), so the resolved field's
 * `additionalFields` is simply the collection's keys, with no further
 * type-level narrowing to repeat.
 */
export interface ResolvedFieldIndexInput {
  /** The Convex index name. */
  name: string;
  /** Fields after this one, in index order. */
  additionalFields?: readonly string[];
  /** Draft-status narrowing for this index. @see {@link FieldIndexInput.draftStatus} */
  draftStatus?: true | "both";
}

/**
 * A field's resolved `index`: the index name, or a {@link ResolvedFieldIndexInput}.
 */
export type ResolvedFieldIndexConfigInput = string | ResolvedFieldIndexInput;

/**
 * Types a field's `schema.validator` input: `never` when the field is
 * `hasMany: true` (overrides apply only to single-value storage — see
 * `select()`/`relationship()`/`upload()`), otherwise an optional
 * `{ validator }` narrowed to `TValidator`. The RESOLVED field type never
 * uses this — it carries a plain, non-conditional `{ validator: TValidator }`
 * (traveling values stay generic-erased; only the authoring-time input is
 * gated).
 */
export type SchemaOverrideInput<
  THasMany extends boolean,
  TValidator extends FieldSchemaValidator,
> = THasMany extends true ? never : { validator?: TValidator };

/**
 * Properties shared by all field types.
 *
 * Every field type (text, number, checkbox, etc.) extends this interface
 * with its own `type` discriminant and type-specific options. These base
 * properties control labeling, validation, admin UI behavior, and database
 * indexing.
 *
 * **Defaults applied by field config functions:**
 * ```ts
 * {
 *   label:    "",     // inferred from the field key by defineCollection
 *   required: false,  // field is optional in the database schema
 *   admin:    { ... } // see FieldAdminConfigInput for admin defaults
 * }
 * ```
 *
 * @see {@link BaseField} for the resolved type after defaults are applied
 */
export interface BaseFieldInput<
  TCollectionSlug extends VexResourceSlug = VexResourceSlug,
  TFieldKey extends string = never,
  TFieldMeta extends {} = {},
> {
  /** Display label for the field in the admin form. */
  label?: string;
  /**
   * Semantic description of the field. Used in three places:
   * 1. Helper text rendered below the field input in the admin form UI.
   * 2. As the Zod `.meta({ description })` value for form validation.
   * 3. As the JSDoc comment on the generated document interface property.
   *
   * To write a separate JSDoc comment, use `interfaceDescription` in addition.
   */
  description?: string;
  /** The JSDoc comment on the generated document interface property */
  interfaceDescription?: string;
  /**
   * Whether this field is required.
   *
   * Default: `false`
   */
  required?: boolean;
  /**
   * Whether `null` is a legal value for this field, in addition to its
   * normal type. `required: true` emits `v.nullable(X)`; `required: false`
   * emits `v.optional(v.nullable(X))`. Clearing the field's input (or, for
   * a container/checkbox field with no natural empty state, its
   * `FormFieldLayout` null toggle) writes `null`.
   *
   * Default: `false`
   */
  nullable?: boolean;
  /**
   * Pre-filled value shown in the admin form when creating a new field.
   * Does not apply to database values
   */
  defaultValue?: unknown;
  /** Admin UI configuration for this field. */
  admin?: FieldAdminConfigInput<TCollectionSlug>;
  /**
   * Create a database index on this field.
   * The string value becomes the index name in Convex.
   *
   * @example
   * ```ts
   * slug: { type: "text", index: "by_slug", required: true }
   * // Generates: .index("by_slug", ["slug"])
   *
   * author: { type: "relationship", index: { name: "by_author_status", additionalFields: ["status"] } }
   * // Generates: .index("by_author_status", ["author", "status"])
   * ```
   */
  index?: FieldIndexConfigInput<TCollectionSlug, TFieldKey>;
  meta?: TFieldMeta;
  /**
   * Other fields whose change re-runs THIS field's `validate()` on a partial
   * write (`update`/`saveDraft`) — core already runs `validate()` when the
   * field's OWN key changed; `dependsOn` adds more keys that also trigger
   * it. `validate()` still only receives and reports on this field's own
   * key/value — `dependsOn` only widens WHEN it runs, never what it
   * validates. Has no effect on the strict pass (`publish`/`create`): every
   * field's own key is already in that pass's changed set, so `dependsOn`
   * there is purely redundant, never exclusionary.
   *
   * Resolved against the collection's/global's own top-level field keys —
   * the same universe `index`'s `additionalFields` checks against — and
   * validated at `defineCollection`/`defineGlobal` time: an unknown key
   * throws `VexConfigError`. Declaring it on a field nested inside a
   * `group()`/`array()`/`blocks()` is accepted by the type system (every
   * field type shares this base) but has no runtime effect: `validateFields`
   * only ever runs a TOP-LEVEL field's own `validate()` (see
   * `fields/validate.ts`), so a nested field's `validate()`/`dependsOn`
   * never individually runs regardless.
   *
   * @example
   * ```ts
   * endDate: date({
   *   dependsOn: ["startDate"],
   *   validate: dateValidator<typeof TABLE_SLUG_EVENTS>(
   *     TABLE_SLUG_EVENTS,
   *     ({ value, doc }) => {
   *       if (typeof doc.startDate === "number" && typeof value === "number" && value <= doc.startDate) {
   *         throw new VexError({ message: "End date must be after the start date." });
   *       }
   *     },
   *   ),
   * })
   * ```
   */
  dependsOn?: readonly Exclude<FieldKeyOfResource<TCollectionSlug>, TFieldKey>[];
  /**
   * Server-only async validation, run after the generated Zod schema passes.
   * @see {@link FieldValidate}
   */
  validate?(props: FieldValidateProps<TCollectionSlug>): Promise<void> | void;
}

/**
 * Resolved base field definition, after defaults are applied by the field config function.
 *
 * Properties with defaults are always present. Properties that are meaningless
 * when absent (`description`, `index`, `searchIndex`) remain optional.
 *
 * @see {@link BaseFieldInput} for the user-facing input type
 */
export interface BaseField<
  TCollectionSlug extends VexResourceSlug = VexResourceSlug,
  TFieldMeta extends {} = {},
> {
  /** Display label shown in the admin form. Always set — inferred from the field key if not provided. */
  label: string;
  /** Whether this field is required in the database schema. */
  required: boolean;
  /** Whether `null` is a legal value for this field, in addition to its normal type. */
  nullable: boolean;
  /**
   * Pre-filled value shown in the admin form when creating a new field.
   * Does not apply to database values
   */
  defaultValue?: unknown;
  /** Resolved admin UI configuration with all defaults applied. */
  admin: FieldAdminConfig<TCollectionSlug>;
  /**
   * Semantic description of the field. Used in three places:
   * 1. Helper text rendered below the field input in the admin form UI.
   * 2. As the Zod `.meta({ description })` value for form validation.
   * 3. As the JSDoc comment on the generated document interface property.
   *
   * To write a separate JSDoc comment, use `interfaceDescription` in addition.
   */
  description?: string;
  /** The JSDoc comment on the generated document interface property */
  interfaceDescription?: string;
  /** Convex index name for this field, or the object form for a compound index. */
  index?: ResolvedFieldIndexConfigInput;
  /** TypeScript type string written to generated document interfaces (e.g. `"string"`, `"number"`, `"string[]"`). */
  interfaceType: string;
  meta: TFieldMeta;
  /**
   * Other fields whose change re-runs this field's `validate()` on a partial
   * write. @see {@link BaseFieldInput.dependsOn}
   */
  dependsOn?: readonly string[];
  /**
   * Server-only async validation, run after the generated Zod schema passes.
   * @see {@link FieldValidate}
   */
  validate?(props: FieldValidateProps<TCollectionSlug>): Promise<void> | void;
}

/**
 * The subset of {@link FieldAdminConfigInput} meaningful for a `kind: "ui"`
 * field — no stored value, so no `placeholder`/`cellAlignment`. `collapsible()`
 * and `ui()` extend it with their own extra options; `row()` and `tabs()` use
 * it as-is.
 */
export interface UIFieldAdminInput<TCollectionSlug extends VexResourceSlug = VexResourceSlug>
  extends Pick<
    FieldAdminConfigInput<TCollectionSlug>,
    "condition" | "hidden" | "readOnly" | "position" | "width"
  > {}

/** Resolved counterpart of {@link UIFieldAdminInput} after defaults are applied. @see {@link UIFieldAdminInput} for the user-facing input type */
export interface UIFieldAdminConfig<TCollectionSlug extends VexResourceSlug = VexResourceSlug>
  extends Pick<
    FieldAdminConfig<TCollectionSlug>,
    "condition" | "hidden" | "readOnly" | "position" | "width"
  > {}

/**
 * Properties shared by all `kind: "ui"` field types (`tabs`, `collapsible`,
 * `row`, `ui`) — the UI-field counterpart to {@link BaseFieldInput}, with
 * every member meaningless for a field that stores no value removed.
 *
 * @see {@link BaseUIField} for the resolved type after defaults are applied
 */
export interface BaseUIFieldInput<
  TCollectionSlug extends VexResourceSlug = VexResourceSlug,
  TFieldMeta extends {} = {},
> extends Omit<
    BaseFieldInput<TCollectionSlug, never, TFieldMeta>,
    | "required"
    | "defaultValue"
    | "index"
    | "interfaceDescription"
    | "validate"
    | "dependsOn"
    | "admin"
    | "nullable"
  > {
  /** Admin UI configuration for this UI field. */
  admin?: UIFieldAdminInput<TCollectionSlug>;
}

/**
 * Resolved base UI-field definition, after defaults are applied by the
 * field config function.
 *
 * @see {@link BaseUIFieldInput} for the user-facing input type
 */
export interface BaseUIField<
  TCollectionSlug extends VexResourceSlug = VexResourceSlug,
  TFieldMeta extends {} = {},
> extends Omit<
    BaseField<TCollectionSlug, TFieldMeta>,
    | "required"
    | "defaultValue"
    | "index"
    | "interfaceDescription"
    | "interfaceType"
    | "validate"
    | "dependsOn"
    | "admin"
    | "nullable"
  > {
  /** Resolved admin UI configuration with all defaults applied. */
  admin: UIFieldAdminConfig<TCollectionSlug>;
}
