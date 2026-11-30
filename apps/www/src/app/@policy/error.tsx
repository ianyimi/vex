"use client"

import { useEffect } from "react"

/**
 * Error boundary for the `@policy` modal slot. When loading a policy for the
 * modal fails, the page underneath stays intact, and the browser does a full
 * load of the policy's URL (already in the address bar) instead. A full load
 * never hits the intercepting route, so the visitor gets the full policy page,
 * with its own 404 and error handling.
 *
 * @param props.error - The thrown error; logged to the console.
 */
export default function PolicyModalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    console.error(error)
    window.location.assign(window.location.href)
  }, [error])

  return null
}
