"use client";

import type { VexConfigErrorCategory, VexConfigErrorSummary } from "@vexcms/core";
import type { ReactNode } from "react";

import { Icon } from "../ui/Icon";
import { cn } from "../utils/cn";

const categoryCopy: Record<VexConfigErrorCategory, { title: string; description: string }> = {
  config: {
    title: "configuration",
    description: "A collection, field, global, or defineConfig option is invalid.",
  },
  access: {
    title: "access control",
    description: "The access rules reference a collection, field, or index that does not exist.",
  },
  auth: {
    title: "authentication",
    description: "The auth collections or the roles field disagree with the registered auth adapter.",
  },
  components: {
    title: "admin components",
    description: "An admin.components override or contribution is invalid.",
  },
  storage: {
    title: "storage",
    description:
      "A media collection or upload field references a storage adapter or media collection that is not registered.",
  },
  unexpected: {
    title: "unexpected",
    description: "Something threw while the config module was loading.",
  },
};

/**
 * Explains why the Vex config failed to load, in place of the admin (or the whole app, when the
 * client config itself failed). Renders from a {@link VexConfigErrorSummary} alone — no config
 * context, no framework components — so it works from a root layout, an admin page, or a
 * framework error file, on the server or the client.
 *
 * Shows the error's name and message only when the summary carries `detail` (development);
 * otherwise the category, the docs link and the framework digest, pointing at the server logs for
 * the rest.
 *
 * Centred in whatever space it is given: a `flex-1` wrapper fills the admin content column, and a
 * caller rendering it as a whole page passes `className="min-h-svh"` to centre it in the viewport.
 *
 * @param props.error - The summary from `loadVexConfigModule` or `summarizeVexConfigError`.
 * @param props.className - Layout classes for the centring wrapper.
 * @returns The banner.
 */
export function VexConfigErrorBanner(props: { error: VexConfigErrorSummary; className?: string }): ReactNode {
  const copy = categoryCopy[props.error.category];
  return (
    <div className={cn("flex w-full flex-1 items-center justify-center p-6", props.className)}>
      <section
        role="alert"
        data-category={props.error.category}
        className="w-full max-w-2xl rounded-md border border-destructive/40 bg-destructive/5 p-5 text-sm"
      >
        <h2 className="flex items-center gap-2 text-base font-semibold text-destructive">
          <Icon name="TriangleAlert" size={16} aria-hidden="true" />
          The VexCMS config failed to load
        </h2>
        <p className="mt-2 text-foreground">{copy.description}</p>
        {props.error.detail ? (
          <pre className="mt-3 overflow-x-auto rounded bg-muted p-3 font-mono text-xs whitespace-pre-wrap text-foreground">
            {`${props.error.detail.name}: ${props.error.detail.message}`}
          </pre>
        ) : (
          <p className="mt-3 text-muted-foreground">The full error is in the server logs.</p>
        )}
        {props.error.digest ? (
          <p className="mt-2 font-mono text-xs text-muted-foreground">Digest: {props.error.digest}</p>
        ) : null}
        <a className="mt-3 inline-block font-medium underline underline-offset-4" href={props.error.docsUrl}>
          Fixing {copy.title} errors
        </a>
      </section>
    </div>
  );
}
