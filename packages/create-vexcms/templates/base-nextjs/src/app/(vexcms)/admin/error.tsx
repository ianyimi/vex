"use client"

import { isVexConfigError, summarizeVexConfigError } from "@vexcms/core"
import { buttonVariants, cn, VexConfigErrorBanner } from "@vexcms/react"
import { useEffect } from "react"

/**
 * Error boundary for every route under `/admin`. A Vex config error that got past the page's own
 * `loadVexConfigModule` check shows `VexConfigErrorBanner`; anything else shows a retry button. A
 * production server error arrives here as a digest only, so it falls through to the retry.
 *
 * @param props.error - The thrown error; logged to the console.
 * @param props.reset - Re-renders the failed segment.
 */
export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error(error)
  }, [error])

  if (isVexConfigError(error)) {
    return (
      <VexConfigErrorBanner
        error={summarizeVexConfigError({ error, includeDetail: process.env.NODE_ENV === "development" })}
      />
    )
  }

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-2xl font-semibold">Something went wrong</h1>
      <p className="max-w-[32rem] text-muted-foreground">The admin panel hit an error while rendering.</p>
      <button className={cn(buttonVariants({ variant: "default" }))} onClick={reset} type="button">
        Try again
      </button>
    </div>
  )
}
