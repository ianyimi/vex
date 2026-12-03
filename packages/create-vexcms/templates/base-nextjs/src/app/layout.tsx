import type { Metadata } from "next"

import "./globals.css"

import { loadVexConfigModule } from "@vexcms/core"
import { LivePreviewProvider, VexConfigErrorBanner } from "@vexcms/react"
import { GeistMono } from "geist/font/mono"
import { GeistSans } from "geist/font/sans"

import ClientProviders from "~/components/providers/client"
import ServerProviders from "~/components/providers/server"
import { ThemeScript } from "~/components/ThemeScript"
import { ScrollRestoreScript } from "~/components/ScrollRestoreScript"

/*
 * Fonts come from the `geist` package's own `next/font/local` exports rather than
 * `next/font/google` (Google Fonts intermittently serves extensionless URLs that break
 * Turbopack builds, vercel/next.js#99114) and rather than a hand-written
 * `../../node_modules/geist/...` path, which breaks when an npm, yarn or bun workspace hoists
 * `geist` to the workspace root. `globals.css` maps `--font-sans` to `--font-geist-sans`.
 */

export const metadata: Metadata = {
  description: "Built with VexCMS",
  icons: { icon: "/favicons/favicon.ico" },
  title: "VexCMS",
}

/**
 * Root layout. Loads `~/vex.config` through `loadVexConfigModule` before mounting the client
 * providers: the config throws while its module evaluates, so a static import would take the
 * whole app down before any error boundary exists. When it fails, the body is the server-rendered
 * `VexConfigErrorBanner` instead (message in development only), and the providers that would
 * import the broken module never mount.
 *
 * Development only, and the production build strips it: importing the config into this server
 * component makes Next ship every `"use client"` module the config reaches (the rich-text
 * editor among them) to every route. A config that always throws already fails `next build`;
 * one that throws only at runtime falls to `global-error.tsx`.
 */
export default async function RootLayout({
  auth,
  children,
}: Readonly<{
  auth: React.ReactNode
  children: React.ReactNode
}>) {
  const clientConfig =
    process.env.NODE_ENV === "development"
      ? await loadVexConfigModule({ load: () => import("~/vex.config") })
      : undefined
  return (
    <html className={`${GeistSans.variable} ${GeistMono.variable} antialiased`} lang="en" suppressHydrationWarning>
      <head>
        {/* Applies the persisted light/dark class before first paint —
            without it the admin flashes light before the saved mode lands. */}
        <ThemeScript />
        {/* Restores the edit view's form scroll position before first
            paint on a hard reload. */}
        <ScrollRestoreScript />
      </head>
      <body>
        {clientConfig?.status === "invalid" ? (
          <VexConfigErrorBanner className="min-h-svh" error={clientConfig.error} />
        ) : (
          <ServerProviders>
            <ClientProviders>
              {/* Wraps the whole app: the overlay only reaches consumers inside
                  the provider. It reads collections, globals and allowed origins
                  from `VexConfigContext`, and gates itself on the
                  session-verified cookie plus `?vexLivePreview=1` (or the
                  preview window name it writes on first activation), so every
                  public route stays prerenderable. Inert until a collection or
                  global sets `admin.livePreview.url`. */}
              <LivePreviewProvider>
                {children}
                {/* `@auth` parallel slot (`app/@auth/`), sibling of this layout —
                    covers both `(frontend)` and `(vexcms)` since both groups share
                    this root. Rendered after `children` so the intercepted
                    `/auth/[pathname]` dialog/full-screen card portals/paints over
                    whichever page (site or admin) triggered it. */}
                {auth}
              </LivePreviewProvider>
            </ClientProviders>
          </ServerProviders>
        )}
      </body>
    </html>
  )
}
