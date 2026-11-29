"use client";

import "./globals.css";

import { isVexConfigError, summarizeVexConfigError } from "@vexcms/core";
import { buttonVariants, cn, VexConfigErrorBanner } from "@vexcms/react";
import { useEffect } from "react";

/**
 * Last-resort boundary for errors the root layout itself throws. The root layout already turns a
 * Vex config failure into `VexConfigErrorBanner` on the server; this covers one that only throws
 * in the browser. Anything else gets a generic message and a retry.
 *
 * @param props.error - The thrown error; logged to the console.
 * @param props.reset - Re-renders the root.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body>
        {isVexConfigError(error) ? (
          <VexConfigErrorBanner
            className="min-h-svh"
            error={summarizeVexConfigError({ error, includeDetail: process.env.NODE_ENV === "development" })}
          />
        ) : (
          <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-8 text-center">
            <h1 className="text-2xl font-semibold">Something went wrong</h1>
            <button className={cn(buttonVariants({ variant: "default" }))} onClick={reset} type="button">
              Try again
            </button>
          </div>
        )}
      </body>
    </html>
  );
}
