import type { Metadata, Viewport } from "next";

import "./globals.css";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { loadVexConfigModule } from "@vexcms/core";
import { LivePreviewProvider, Toaster, VexConfigErrorBanner } from "@vexcms/react";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";

import ClientProviders from "~/components/providers/client";
import ServerProviders from "~/components/providers/server";
import { ThemeLive } from "~/components/ThemeLive";
import { ThemeScript } from "~/components/ThemeScript";
import { ScrollRestoreScript } from "~/components/ScrollRestoreScript";
import { SPEED_INSIGHTS_SAMPLE_RATE } from "~/lib/analytics";

/*
 * Geist carries the whole type system — display through body — so weight is
 * the only axis the design varies. The variable files cover 100–900, so the
 * 800 hero display weight is real, not synthesised (the -0.04em tracking
 * depends on it).
 *
 * `globals.css` sets `--font-sans` to `--font-geist-sans` on `:root`. The active
 * theme record's `fontFamily` (THEME_SHARED_TOKENS) writes `--font-sans` on
 * `:root` too, later in the document, so an editor can change the family
 * without a redeploy.
 *
 * Fonts come from the `geist` package's own exports rather than
 * `next/font/google` (Google Fonts intermittently serves extensionless URLs
 * that break Turbopack builds, vercel/next.js#99114) and rather than a
 * hand-written `../../node_modules/geist/...` path, which breaks when an npm,
 * yarn or bun workspace hoists `geist` to the workspace root.
 */

/**
 * `icons.icon` lists the SVG first: browsers pick the last format they
 * understand, and every current engine understands `image/svg+xml`, so the
 * `.ico` only serves older ones. Both are the ember chevron from
 * `BrandMark` — the scaffold shipped Next.js's own black-triangle `.ico`
 * here, which is what put the wrong mark in the tab strip.
 */
export const metadata: Metadata = {
  description: "Built with VexCMS",
  icons: {
    apple: "/favicons/apple-touch-icon.png",
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicons/favicon.ico", sizes: "16x16 32x32 48x48" },
    ],
  },
  title: "VexCMS",
};

export const viewport: Viewport = {
  themeColor: [
    { color: "#F2F2F2", media: "(prefers-color-scheme: light)" },
    { color: "#080808", media: "(prefers-color-scheme: dark)" },
  ],
};

/**
 * Root layout. Loads `~/vex.config` through `loadVexConfigModule` before mounting the client
 * providers: the config throws while its module evaluates, so a static import would take the
 * whole app down before any error boundary exists. When it fails, the body is the server-rendered
 * `VexConfigErrorBanner` instead (message in development only), and the providers that would
 * import the broken module never mount.
 *
 * Development only, and the production build strips it: importing the config into this server
 * component makes Next ship every `"use client"` module the config reaches (the Plate editor
 * among them) to every route — measured +683 KB on `/`. A config that always throws already
 * fails `next build`; one that throws only at runtime falls to `global-error.tsx`.
 */
export default async function RootLayout({
  auth,
  policy,
  children,
}: Readonly<{
  auth: React.ReactNode;
  policy: React.ReactNode;
  children: React.ReactNode;
}>) {
  const clientConfig =
    process.env.NODE_ENV === "development"
      ? await loadVexConfigModule({ load: () => import("~/vex.config") })
      : undefined;
  return (
    <html
      className={`${GeistSans.variable} ${GeistMono.variable} antialiased`}
      lang="en"
      suppressHydrationWarning
    >
      <head>
        {/* `~/components/ThemeScript`, NOT `@vexcms/react/server`'s
            `<ThemeScript />` directly — see that component's doc comment
            ("Next.js App Router: a dev-only console warning") for why this
            app needs its own thin client wrapper around it. Applies the
            persisted light/dark class before first paint (no flash).
            ThemeStyle is NOT here: it reads Convex, and the root must stay
            free of Convex reads. It is emitted by `(frontend)/layout.tsx`
            (covers `(site)` and the auth routes) and by
            `unauthorized/page.tsx`, which sits outside that group. Admin
            keeps its own `<ThemeStyle scope="admin" />` — the admin layout
            re-emits its own scope at higher specificity, so
            `siteSettings.adminTheme` opts out. */}
        <ThemeScript />
        {/* `~/components/ScrollRestoreScript` — same App Router wrapper
            pattern as `ThemeScript` above. Restores the edit view's form
            scroll position before first paint on a hard reload, keyed via
            `data-vex-scroll-key` on the scroll container it watches for. */}
        <ScrollRestoreScript />
      </head>
      <body>
        {clientConfig?.status === "invalid" ? (
          <VexConfigErrorBanner className="min-h-svh" error={clientConfig.error} />
        ) : (
          <ServerProviders>
            <ClientProviders>
              {/* Wraps the whole app, not just `(site)`: `<ThemeLive />` lives
                  here (it skins every route, auth pages included) and the overlay
                  only reaches consumers inside the provider. Rendered directly —
                  it takes nothing but `children`, reading collections, globals,
                  and allowed origins from `VexConfigContext` — and gates itself
                  on the session-verified cookie plus
                  `?vexLivePreview=1` (or the preview window name it writes on
                  first activation), so every public route stays prerenderable. */}
              <LivePreviewProvider>
                <ThemeLive />
                {children}
                {/* `@auth` parallel slot (`app/@auth/`), sibling of this layout —
                    covers both `(frontend)` and `(vexcms)` since both groups share
                    this root. Rendered after `children` so the intercepted
                    `/auth/[pathname]` dialog/full-screen card portals/paints over
                    whichever page (site or admin) triggered it. */}
                {auth}
                {/* `@policy` parallel slot (`app/@policy/`) — same root-sibling shape as
                    `@auth` directly above, covering `/terms`, `/refunds` and `/privacy`'s
                    intercepting routes. Rendered after `{auth}` so a policy link clicked from
                    inside the auth dialog (unlikely, but both slots are independent trees)
                    still paints on top. */}
                {policy}
                <Toaster />
              </LivePreviewProvider>
            </ClientProviders>
          </ServerProviders>
        )}
        <Analytics />
        <SpeedInsights sampleRate={SPEED_INSIGHTS_SAMPLE_RATE} />
      </body>
    </html>
  );
}
