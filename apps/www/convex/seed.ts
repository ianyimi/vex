import type { RichTextDocument } from "@vexcms/core";
import type { WithoutSystemFields } from "convex/server";

import { assignArrayItemIds } from "@vexcms/core";
import { saveDraft } from "@vexcms/core/server";

import {
  GLOBAL_SLUG_SITE_SETTINGS,
  LEAD_SOURCES,
  LEAD_STATUSES,
  POLICY_SLUGS,
  PRODUCT_STATUSES,
  TABLE_SLUG_FOOTERS,
  TABLE_SLUG_HEADERS,
  TABLE_SLUG_LEADS,
  TABLE_SLUG_PAGES,
  TABLE_SLUG_POLICIES,
  TABLE_SLUG_POSTS,
  TABLE_SLUG_PRODUCTS,
  TABLE_SLUG_TESTIMONIALS,
  TABLE_SLUG_THEMES,
  TABLE_SLUG_USERS,
  TESTIMONIAL_SOURCES,
} from "~/db/constants";
import { bulletItem, heading, link, paragraph } from "~/lib/richTextNodes";
import config from "~/vex.config.server";
import {
  BLOCK_SLUG_CODE_SHOWCASE,
  BLOCK_SLUG_CTA,
  BLOCK_SLUG_FAQ,
  BLOCK_SLUG_FEATURES,
  BLOCK_SLUG_FOOTER,
  BLOCK_SLUG_FOUNDING_CHECKOUT,
  BLOCK_SLUG_HEADER,
  BLOCK_SLUG_HERO,
  BLOCK_SLUG_HOW_IT_WORKS,
  BLOCK_SLUG_ROADMAP,
  BLOCK_SLUG_SPLIT,
  BLOCK_SLUG_STATS,
} from "~/vexcms/blocks/constants";
import { footers, headers, pages, products } from "~/vexcms/collections";
import { create, find, globals, update } from "~/vexcms/api";

import type { Doc } from "./_generated/dataModel";

import { type MutationCtx } from "./_generated/server";
import { vexInternalMutation } from "./vex";

/**
 * The 6 tweakcn theme presets, lifted verbatim from
 * `apps/test/convex/seed.ts`'s `THEME_PRESETS` (32-token light/dark palettes
 * matching `themeColors.ts`'s `ThemeColorTokenKey` set).
 */
const THEME_PRESETS = [
  {
    name: "Stark × Ember",
    fontFamily: "Geist, Inter, system-ui, sans-serif",
    radius: "4px",
    light: {
      background: "oklch(96.1% 0 0)",
      foreground: "oklch(13.7% 0 0)",
      card: "oklch(100% 0 0)",
      cardForeground: "oklch(13.7% 0 0)",
      popover: "oklch(100% 0 0)",
      popoverForeground: "oklch(13.7% 0 0)",
      primary: "oklch(54% 0.175 42)",
      primaryForeground: "oklch(100% 0 0)",
      secondary: "oklch(98% 0 0)",
      secondaryForeground: "oklch(13.7% 0 0)",
      muted: "oklch(98% 0 0)",
      mutedForeground: "oklch(50.5% 0 0)",
      accent: "oklch(96% 0.025 42)",
      accentForeground: "oklch(52% 0.180 40)",
      destructive: "oklch(54% 0.198 27)",
      destructiveForeground: "oklch(98% 0 0)",
      border: "oklch(85% 0 0)",
      input: "oklch(54.6% 0 0)",
      ring: "oklch(60.5% 0.175 42)",
      chart1: "oklch(60.5% 0.175 42)",
      chart2: "oklch(45% 0 0)",
      chart3: "oklch(72% 0.100 60)",
      chart4: "oklch(60% 0.040 30)",
      chart5: "oklch(78% 0 0)",
      sidebar: "oklch(98% 0 0)",
      sidebarForeground: "oklch(13.7% 0 0)",
      sidebarPrimary: "oklch(60.5% 0.175 42)",
      sidebarPrimaryForeground: "oklch(100% 0 0)",
      sidebarAccent: "oklch(96.1% 0 0)",
      sidebarAccentForeground: "oklch(13.7% 0 0)",
      sidebarBorder: "oklch(85% 0 0)",
      sidebarRing: "oklch(60.5% 0.175 42)",
    },
    dark: {
      background: "oklch(13.7% 0 0)",
      foreground: "oklch(95% 0 0)",
      card: "oklch(17.4% 0 0)",
      cardForeground: "oklch(95% 0 0)",
      popover: "oklch(17.4% 0 0)",
      popoverForeground: "oklch(95% 0 0)",
      primary: "oklch(72% 0.175 50)",
      primaryForeground: "oklch(13.7% 0 0)",
      secondary: "oklch(20% 0 0)",
      secondaryForeground: "oklch(95% 0 0)",
      muted: "oklch(20% 0 0)",
      mutedForeground: "oklch(70% 0 0)",
      accent: "oklch(72% 0.175 50 / 0.12)",
      accentForeground: "oklch(72% 0.175 50)",
      destructive: "oklch(63% 0.210 27)",
      destructiveForeground: "oklch(95% 0 0)",
      border: "oklch(25% 0 0)",
      input: "oklch(40% 0 0)",
      ring: "oklch(72% 0.175 50)",
      chart1: "oklch(72% 0.175 50)",
      chart2: "oklch(78% 0 0)",
      chart3: "oklch(78% 0.120 65)",
      chart4: "oklch(60% 0.060 30)",
      chart5: "oklch(45% 0 0)",
      sidebar: "oklch(7% 0 0)",
      sidebarForeground: "oklch(95% 0 0)",
      sidebarPrimary: "oklch(72% 0.175 50)",
      sidebarPrimaryForeground: "oklch(13.7% 0 0)",
      sidebarAccent: "oklch(20% 0 0)",
      sidebarAccentForeground: "oklch(95% 0 0)",
      sidebarBorder: "oklch(25% 0 0)",
      sidebarRing: "oklch(72% 0.175 50)",
    },
  },
  {
    name: "Modern Minimal",
    fontFamily: "Inter, sans-serif",
    radius: "0.375rem",
    light: {
      background: "oklch(100% 0 0)",
      foreground: "oklch(32.11% 0 0)",
      card: "oklch(100% 0 0)",
      cardForeground: "oklch(32.11% 0 0)",
      popover: "oklch(100% 0 0)",
      popoverForeground: "oklch(32.11% 0 0)",
      primary: "oklch(62.31% 0.18801 259.81)",
      primaryForeground: "oklch(100% 0 0)",
      secondary: "oklch(96.7% 0.00287 264.54)",
      secondaryForeground: "oklch(44.61% 0.02631 256.8)",
      muted: "oklch(98.46% 0.00171 247.84)",
      mutedForeground: "oklch(55.1% 0.02336 264.36)",
      accent: "oklch(95.14% 0.02503 236.82)",
      accentForeground: "oklch(37.91% 0.13776 265.52)",
      destructive: "oklch(63.68% 0.20785 25.33)",
      destructiveForeground: "oklch(100% 0 0)",
      border: "oklch(92.76% 0.00581 264.53)",
      input: "oklch(92.76% 0.00581 264.53)",
      ring: "oklch(62.31% 0.18801 259.81)",
      chart1: "oklch(62.31% 0.18801 259.81)",
      chart2: "oklch(54.61% 0.21521 262.88)",
      chart3: "oklch(48.82% 0.21717 264.38)",
      chart4: "oklch(42.44% 0.18087 265.64)",
      chart5: "oklch(37.91% 0.13776 265.52)",
      sidebar: "oklch(98.46% 0.00171 247.84)",
      sidebarForeground: "oklch(32.11% 0 0)",
      sidebarPrimary: "oklch(62.31% 0.18801 259.81)",
      sidebarPrimaryForeground: "oklch(100% 0 0)",
      sidebarAccent: "oklch(95.14% 0.02503 236.82)",
      sidebarAccentForeground: "oklch(37.91% 0.13776 265.52)",
      sidebarBorder: "oklch(92.76% 0.00581 264.53)",
      sidebarRing: "oklch(62.31% 0.18801 259.81)",
    },
    dark: {
      background: "oklch(20.46% 0 0)",
      foreground: "oklch(92.19% 0 0)",
      card: "oklch(26.86% 0 0)",
      cardForeground: "oklch(92.19% 0 0)",
      popover: "oklch(26.86% 0 0)",
      popoverForeground: "oklch(92.19% 0 0)",
      primary: "oklch(62.31% 0.18801 259.81)",
      primaryForeground: "oklch(100% 0 0)",
      secondary: "oklch(26.86% 0 0)",
      secondaryForeground: "oklch(92.19% 0 0)",
      muted: "oklch(23.93% 0 0)",
      mutedForeground: "oklch(71.55% 0 0)",
      accent: "oklch(37.91% 0.13776 265.52)",
      accentForeground: "oklch(88.23% 0.05706 254.13)",
      destructive: "oklch(63.68% 0.20785 25.33)",
      destructiveForeground: "oklch(100% 0 0)",
      border: "oklch(37.15% 0 0)",
      input: "oklch(37.15% 0 0)",
      ring: "oklch(62.31% 0.18801 259.81)",
      chart1: "oklch(71.37% 0.14338 254.62)",
      chart2: "oklch(62.31% 0.18801 259.81)",
      chart3: "oklch(54.61% 0.21521 262.88)",
      chart4: "oklch(48.82% 0.21717 264.38)",
      chart5: "oklch(42.44% 0.18087 265.64)",
      sidebar: "oklch(20.46% 0 0)",
      sidebarForeground: "oklch(92.19% 0 0)",
      sidebarPrimary: "oklch(62.31% 0.18801 259.81)",
      sidebarPrimaryForeground: "oklch(100% 0 0)",
      sidebarAccent: "oklch(37.91% 0.13776 265.52)",
      sidebarAccentForeground: "oklch(88.23% 0.05706 254.13)",
      sidebarBorder: "oklch(37.15% 0 0)",
      sidebarRing: "oklch(62.31% 0.18801 259.81)",
    },
  },
  {
    name: "Violet Bloom",
    fontFamily: "Plus Jakarta Sans, sans-serif",
    radius: "1.4rem",
    light: {
      background: "oklch(99.4% 0 0)",
      foreground: "oklch(0% 0 0)",
      card: "oklch(99.4% 0 0)",
      cardForeground: "oklch(0% 0 0)",
      popover: "oklch(99.11% 0 0)",
      popoverForeground: "oklch(0% 0 0)",
      primary: "oklch(53.93% 0.27129 286.75)",
      primaryForeground: "oklch(100% 0 0)",
      secondary: "oklch(95.4% 0.00626 255.48)",
      secondaryForeground: "oklch(13.44% 0 0)",
      muted: "oklch(97.02% 0 0)",
      mutedForeground: "oklch(43.86% 0 0)",
      accent: "oklch(93.93% 0.02876 266.37)",
      accentForeground: "oklch(54.45% 0.19034 259.48)",
      destructive: "oklch(62.9% 0.19024 23.07)",
      destructiveForeground: "oklch(100% 0 0)",
      border: "oklch(93% 0.00939 286.22)",
      input: "oklch(94.01% 0 0)",
      ring: "oklch(0% 0 0)",
      chart1: "oklch(74.59% 0.14834 156.45)",
      chart2: "oklch(53.93% 0.27129 286.75)",
      chart3: "oklch(73.36% 0.17578 50.55)",
      chart4: "oklch(58.28% 0.18094 259.73)",
      chart5: "oklch(55.9% 0 0)",
      sidebar: "oklch(97.77% 0.00513 247.88)",
      sidebarForeground: "oklch(0% 0 0)",
      sidebarPrimary: "oklch(0% 0 0)",
      sidebarPrimaryForeground: "oklch(100% 0 0)",
      sidebarAccent: "oklch(94.01% 0 0)",
      sidebarAccentForeground: "oklch(0% 0 0)",
      sidebarBorder: "oklch(94.01% 0 0)",
      sidebarRing: "oklch(0% 0 0)",
    },
    dark: {
      background: "oklch(22.23% 0.00601 271.14)",
      foreground: "oklch(95.51% 0 0)",
      card: "oklch(25.68% 0.00762 274.65)",
      cardForeground: "oklch(95.51% 0 0)",
      popover: "oklch(25.68% 0.00762 274.65)",
      popoverForeground: "oklch(95.51% 0 0)",
      primary: "oklch(61.32% 0.22941 291.74)",
      primaryForeground: "oklch(100% 0 0)",
      secondary: "oklch(29.4% 0.01301 272.93)",
      secondaryForeground: "oklch(95.51% 0 0)",
      muted: "oklch(29.4% 0.01301 272.93)",
      mutedForeground: "oklch(70.58% 0 0)",
      accent: "oklch(27.95% 0.03685 260.03)",
      accentForeground: "oklch(78.57% 0.11535 246.66)",
      destructive: "oklch(71.06% 0.16615 22.22)",
      destructiveForeground: "oklch(100% 0 0)",
      border: "oklch(32.89% 0.00922 268.38)",
      input: "oklch(32.89% 0.00922 268.38)",
      ring: "oklch(61.32% 0.22941 291.74)",
      chart1: "oklch(80.03% 0.18206 151.71)",
      chart2: "oklch(61.32% 0.22941 291.74)",
      chart3: "oklch(80.77% 0.10349 19.57)",
      chart4: "oklch(66.91% 0.15686 260.11)",
      chart5: "oklch(70.58% 0 0)",
      sidebar: "oklch(20.11% 0.00394 286.04)",
      sidebarForeground: "oklch(95.51% 0 0)",
      sidebarPrimary: "oklch(61.32% 0.22941 291.74)",
      sidebarPrimaryForeground: "oklch(100% 0 0)",
      sidebarAccent: "oklch(29.4% 0.01301 272.93)",
      sidebarAccentForeground: "oklch(61.32% 0.22941 291.74)",
      sidebarBorder: "oklch(32.89% 0.00922 268.38)",
      sidebarRing: "oklch(61.32% 0.22941 291.74)",
    },
  },
  {
    name: "T3 Chat",
    fontFamily: "Geist, Inter, system-ui, sans-serif",
    radius: "0.5rem",
    light: {
      background: "oklch(97.54% 0.00844 325.64)",
      foreground: "oklch(32.57% 0.11612 325.04)",
      card: "oklch(97.54% 0.00844 325.64)",
      cardForeground: "oklch(32.57% 0.11612 325.04)",
      popover: "oklch(100% 0 0)",
      popoverForeground: "oklch(32.57% 0.11612 325.04)",
      primary: "oklch(53.16% 0.14089 355.2)",
      primaryForeground: "oklch(100% 0 0)",
      secondary: "oklch(86.96% 0.06751 334.9)",
      secondaryForeground: "oklch(44.48% 0.13406 324.8)",
      muted: "oklch(93.95% 0.02604 331.55)",
      mutedForeground: "oklch(49.24% 0.12445 324.45)",
      accent: "oklch(86.96% 0.06751 334.9)",
      accentForeground: "oklch(44.48% 0.13406 324.8)",
      destructive: "oklch(52.48% 0.13678 20.83)",
      destructiveForeground: "oklch(100% 0 0)",
      border: "oklch(85.68% 0.08288 328.91)",
      input: "oklch(85.17% 0.05582 336.6)",
      ring: "oklch(59.16% 0.21798 0.58)",
      chart1: "oklch(60.38% 0.23628 344.47)",
      chart2: "oklch(44.45% 0.22507 300.62)",
      chart3: "oklch(37.9% 0.04376 226.15)",
      chart4: "oklch(83.3% 0.11852 88.35)",
      chart5: "oklch(78.43% 0.12563 59)",
      sidebar: "oklch(93.6% 0.02881 320.58)",
      sidebarForeground: "oklch(49.48% 0.19094 354.54)",
      sidebarPrimary: "oklch(39.63% 0.02513 285.2)",
      sidebarPrimaryForeground: "oklch(96.68% 0.01243 337.52)",
      sidebarAccent: "oklch(97.89% 0.00132 106.42)",
      sidebarAccentForeground: "oklch(39.63% 0.02513 285.2)",
      sidebarBorder: "oklch(93.83% 0.00255 48.72)",
      sidebarRing: "oklch(59.16% 0.21798 0.58)",
    },
    dark: {
      background: "oklch(24.09% 0.0201 307.53)",
      foreground: "oklch(83.98% 0.03874 309.54)",
      card: "oklch(28.03% 0.02323 307.54)",
      cardForeground: "oklch(84.56% 0.03016 341.46)",
      popover: "oklch(15.48% 0.01316 338.9)",
      popoverForeground: "oklch(96.47% 0.00914 341.8)",
      primary: "oklch(46.07% 0.18535 4.1)",
      primaryForeground: "oklch(85.6% 0.06185 346.37)",
      secondary: "oklch(31.37% 0.03057 310.06)",
      secondaryForeground: "oklch(84.83% 0.03825 307.96)",
      muted: "oklch(26.34% 0.02189 309.47)",
      mutedForeground: "oklch(79.4% 0.0372 307.1)",
      accent: "oklch(36.49% 0.05079 308.49)",
      accentForeground: "oklch(96.47% 0.00914 341.8)",
      destructive: "oklch(22.58% 0.05243 12.61)",
      destructiveForeground: "oklch(100% 0 0)",
      border: "oklch(32.86% 0.01535 343.45)",
      input: "oklch(33.87% 0.0195 332.83)",
      ring: "oklch(59.16% 0.21798 0.58)",
      chart1: "oklch(53.16% 0.14089 355.2)",
      chart2: "oklch(56.33% 0.19123 306.86)",
      chart3: "oklch(72.27% 0.1502 60.58)",
      chart4: "oklch(61.93% 0.20294 312.74)",
      chart5: "oklch(61.18% 0.2093 6.14)",
      sidebar: "oklch(18.93% 0.01632 331.05)",
      sidebarForeground: "oklch(86.07% 0.02927 343.66)",
      sidebarPrimary: "oklch(48.82% 0.21717 264.38)",
      sidebarPrimaryForeground: "oklch(100% 0 0)",
      sidebarAccent: "oklch(23.37% 0.02608 338.2)",
      sidebarAccentForeground: "oklch(96.74% 0.00133 286.38)",
      sidebarBorder: "oklch(0% 0 0)",
      sidebarRing: "oklch(59.16% 0.21798 0.58)",
    },
  },
  {
    name: "Caffeine",
    fontFamily:
      "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
    radius: "0.5rem",
    light: {
      background: "oklch(98.21% 0 0)",
      foreground: "oklch(24.35% 0 0)",
      card: "oklch(99.11% 0 0)",
      cardForeground: "oklch(24.35% 0 0)",
      popover: "oklch(99.11% 0 0)",
      popoverForeground: "oklch(24.35% 0 0)",
      primary: "oklch(43.41% 0.0392 41.99)",
      primaryForeground: "oklch(100% 0 0)",
      secondary: "oklch(92% 0.0651 74.37)",
      secondaryForeground: "oklch(34.99% 0.0685 40.83)",
      muted: "oklch(95.21% 0 0)",
      mutedForeground: "oklch(50.32% 0 0)",
      accent: "oklch(93.1% 0 0)",
      accentForeground: "oklch(24.35% 0 0)",
      destructive: "oklch(62.71% 0.1936 33.34)",
      destructiveForeground: "oklch(100% 0 0)",
      border: "oklch(88.22% 0 0)",
      input: "oklch(88.22% 0 0)",
      ring: "oklch(43.41% 0.0392 41.99)",
      chart1: "oklch(43.41% 0.0392 41.99)",
      chart2: "oklch(92% 0.0651 74.37)",
      chart3: "oklch(93.1% 0 0)",
      chart4: "oklch(93.67% 0.0523 75.5)",
      chart5: "oklch(43.38% 0.0437 41.67)",
      sidebar: "oklch(98.81% 0 0)",
      sidebarForeground: "oklch(26.45% 0 0)",
      sidebarPrimary: "oklch(32.5% 0 0)",
      sidebarPrimaryForeground: "oklch(98.81% 0 0)",
      sidebarAccent: "oklch(97.61% 0 0)",
      sidebarAccentForeground: "oklch(32.5% 0 0)",
      sidebarBorder: "oklch(94.01% 0 0)",
      sidebarRing: "oklch(77.31% 0 0)",
    },
    dark: {
      background: "oklch(17.76% 0 0)",
      foreground: "oklch(94.91% 0 0)",
      card: "oklch(21.34% 0 0)",
      cardForeground: "oklch(94.91% 0 0)",
      popover: "oklch(21.34% 0 0)",
      popoverForeground: "oklch(94.91% 0 0)",
      primary: "oklch(92.47% 0.0524 66.17)",
      primaryForeground: "oklch(20.29% 0.024 200.2)",
      secondary: "oklch(31.63% 0.019 63.7)",
      secondaryForeground: "oklch(92.47% 0.0524 66.17)",
      muted: "oklch(25.2% 0 0)",
      mutedForeground: "oklch(76.99% 0 0)",
      accent: "oklch(28.5% 0 0)",
      accentForeground: "oklch(94.91% 0 0)",
      destructive: "oklch(62.71% 0.1936 33.34)",
      destructiveForeground: "oklch(100% 0 0)",
      border: "oklch(23.51% 0.0115 91.75)",
      input: "oklch(40.17% 0 0)",
      ring: "oklch(92.47% 0.0524 66.17)",
      chart1: "oklch(92.47% 0.0524 66.17)",
      chart2: "oklch(31.63% 0.019 63.7)",
      chart3: "oklch(28.5% 0 0)",
      chart4: "oklch(34.81% 0.0219 67)",
      chart5: "oklch(92.45% 0.0533 67.09)",
      sidebar: "oklch(21.03% 0.0059 285.89)",
      sidebarForeground: "oklch(96.74% 0.0013 286.38)",
      sidebarPrimary: "oklch(48.82% 0.2172 264.38)",
      sidebarPrimaryForeground: "oklch(100% 0 0)",
      sidebarAccent: "oklch(27.39% 0.0055 286.03)",
      sidebarAccentForeground: "oklch(96.74% 0.0013 286.38)",
      sidebarBorder: "oklch(27.39% 0.0055 286.03)",
      sidebarRing: "oklch(87.11% 0.0055 286.29)",
    },
  },
  {
    name: "Sage Garden",
    fontFamily: "Antic, ui-sans-serif, sans-serif, system-ui",
    radius: "0.35rem",
    light: {
      background: "oklch(97.61% 0.0041 91.45)",
      foreground: "oklch(24.17% 0.0298 269.88)",
      card: "oklch(100% 0 0)",
      cardForeground: "oklch(24.17% 0.0298 269.88)",
      popover: "oklch(100% 0 0)",
      popoverForeground: "oklch(24.17% 0.0298 269.88)",
      primary: "oklch(63.33% 0.0309 154.9)",
      primaryForeground: "oklch(100% 0 0)",
      secondary: "oklch(85.96% 0.0291 119.99)",
      secondaryForeground: "oklch(24.17% 0.0298 269.88)",
      muted: "oklch(92.51% 0.0071 88.64)",
      mutedForeground: "oklch(55.1% 0.0234 264.36)",
      accent: "oklch(82.42% 0.0221 136.61)",
      accentForeground: "oklch(24.17% 0.0298 269.88)",
      destructive: "oklch(56.24% 0.1743 26.14)",
      destructiveForeground: "oklch(100% 0 0)",
      border: "oklch(92.51% 0.0071 88.64)",
      input: "oklch(100% 0 0)",
      ring: "oklch(63.33% 0.0309 154.9)",
      chart1: "oklch(63.33% 0.0309 154.9)",
      chart2: "oklch(72.09% 0.0489 120.95)",
      chart3: "oklch(67.44% 0.0427 136.01)",
      chart4: "oklch(55.1% 0.0234 264.36)",
      chart5: "oklch(92.51% 0.0071 88.64)",
      sidebar: "oklch(98.45% 0.0026 106.45)",
      sidebarForeground: "oklch(24.17% 0.0298 269.88)",
      sidebarPrimary: "oklch(63.33% 0.0309 154.9)",
      sidebarPrimaryForeground: "oklch(100% 0 0)",
      sidebarAccent: "oklch(92.51% 0.0071 88.64)",
      sidebarAccentForeground: "oklch(24.17% 0.0298 269.88)",
      sidebarBorder: "oklch(92.51% 0.0071 88.64)",
      sidebarRing: "oklch(63.33% 0.0309 154.9)",
    },
    dark: {
      background: "oklch(14.48% 0 0)",
      foreground: "oklch(97.02% 0 0)",
      card: "oklch(18.22% 0 0)",
      cardForeground: "oklch(97.02% 0 0)",
      popover: "oklch(18.22% 0 0)",
      popoverForeground: "oklch(97.02% 0 0)",
      primary: "oklch(63.33% 0.0309 154.9)",
      primaryForeground: "oklch(0% 0 0)",
      secondary: "oklch(21.78% 0 0)",
      secondaryForeground: "oklch(97.02% 0 0)",
      muted: "oklch(21.78% 0 0)",
      mutedForeground: "oklch(70.58% 0 0)",
      accent: "oklch(37.09% 0.0248 153.98)",
      accentForeground: "oklch(97.02% 0 0)",
      destructive: "oklch(63.68% 0.2078 25.33)",
      destructiveForeground: "oklch(100% 0 0)",
      border: "oklch(28.5% 0 0)",
      input: "oklch(18.22% 0 0)",
      ring: "oklch(63.33% 0.0309 154.9)",
      chart1: "oklch(63.33% 0.0309 154.9)",
      chart2: "oklch(72.09% 0.0489 120.95)",
      chart3: "oklch(67.44% 0.0427 136.01)",
      chart4: "oklch(55.1% 0.0234 264.36)",
      chart5: "oklch(50.96% 0.0289 152.35)",
      sidebar: "oklch(16.84% 0 0)",
      sidebarForeground: "oklch(97.02% 0 0)",
      sidebarPrimary: "oklch(63.33% 0.0309 154.9)",
      sidebarPrimaryForeground: "oklch(100% 0 0)",
      sidebarAccent: "oklch(21.78% 0 0)",
      sidebarAccentForeground: "oklch(97.02% 0 0)",
      sidebarBorder: "oklch(28.5% 0 0)",
      sidebarRing: "oklch(63.33% 0.0309 154.9)",
    },
  },
];

/** The legal entity that operates VexCMS. Paddle verifies this name, so the Paddle domain review waits until the state confirms the LLC-2 rename. */
const LEGAL_ENTITY_NAME = "VexCMS LLC";

/** The entity's registered agent address, published in the privacy notice. */
const LEGAL_ENTITY_ADDRESS = "2108 N St, Ste N, Sacramento, CA 95816";

/** "Last updated" on every policy: the date their text last changed. Bump it with any wording change. */
const POLICIES_LAST_UPDATED = Date.UTC(2026, 11, 2);

const PADDLE_BUYER_TERMS_URL = "https://www.paddle.com/legal/checkout-buyer-terms";
const PADDLE_PRIVACY_URL = "https://www.paddle.com/legal/privacy";

/** A `mailto:` link node whose visible text is the address itself. */
function mailto(address: string) {
  return link({ url: `mailto:${address}`, text: address });
}

/** The terms of service: Paddle's seller minimums plus founding membership. */
const termsBody: RichTextDocument = [
  heading({ level: 2, text: "Who we are" }),
  paragraph(
    `VexCMS (vexcms.dev and the paid add-ons sold there) is operated by ${LEGAL_ENTITY_NAME}. "We", "us" and "our" mean ${LEGAL_ENTITY_NAME}. When you buy something here, your contract is with ${LEGAL_ENTITY_NAME}.`,
  ),
  heading({ level: 2, text: "Accepting these terms" }),
  paragraph(
    "By using this site or buying anything on it, you agree to these terms. If you don't agree, don't use the site or buy from it.",
  ),
  heading({ level: 2, text: "Open-source software" }),
  paragraph(
    "The VexCMS core is open source under the ",
    link({ url: "https://github.com/ianyimi/vex/blob/master/LICENSE", text: "Apache License 2.0" }),
    ". That licence, not these terms, governs your use of the open-source code. These terms cover this website, the live demo and anything you buy here.",
  ),
  heading({ level: 2, text: "Purchases and Paddle" }),
  paragraph(
    "Our order process is conducted by our online reseller Paddle.com. Paddle.com is the merchant of record for all our orders and provides all customer service inquiries.",
  ),
  paragraph(
    "Payment, taxes, cancellations and refunds are handled by Paddle under ",
    link({ url: PADDLE_BUYER_TERMS_URL, text: "Paddle's buyer terms" }),
    ". Our ",
    link({ url: "/refunds", text: "refund policy" }),
    " explains when you can get your money back.",
  ),
  heading({ level: 2, text: "Founding membership" }),
  // LAWYER REVIEW: what founding membership sells
  paragraph(
    "Founding membership is a one-time payment. Until Pro launches, it gives you priority on your own bug reports: we triage and fix bugs you report before others. Feature requests aren't bugs and get no priority. Your votes on roadmap and feature-request discussions also carry extra weight, with no end date. Both use the GitHub username you give at checkout, which is optional.",
  ),
  paragraph(
    "When Pro launches, bug-report priority ends, your extra vote weight stays, and founding members get Pro free, as described below.",
  ),
  // LAWYER REVIEW: goodwill Pro licence, not part of the purchase
  paragraph(
    "As a thank-you, founding members get a free licence to Pro for their own projects when it launches. That's a commitment from us on top of what you pay for, not the thing you're buying. It doesn't cover client work under the Agency tier or an enterprise contract; those are priced and handled separately.",
  ),
  // LAWYER REVIEW: back the project, not an investment
  paragraph(
    "This is not an investment. There's no profit share, no equity and no return beyond founding membership itself. You're backing a project you want to see built.",
  ),
  // LAWYER REVIEW: listing consent
  paragraph(
    "A founding member is listed in the Founding members section of the VexCMS README only if they opt in, before paying or right after, under a display name they choose. You can opt out at any time by emailing ",
    mailto("business@vexcms.dev"),
    ", and a refunded purchase is removed from the list.",
  ),
  heading({ level: 2, text: "Acceptable use" }),
  paragraph("You may not use this site, the live demo or anything bought here to:"),
  bulletItem("break the law or help someone else break it"),
  bulletItem("commit fraud or send spam"),
  bulletItem("infringe anyone's intellectual property"),
  bulletItem(
    "interfere with the site's security, including spreading malware, probing or scanning for vulnerabilities, or scraping it at a volume that degrades it",
  ),
  paragraph(
    "Report security issues through ",
    link({ url: "https://github.com/ianyimi/vex/security/policy", text: "the security policy" }),
    ", never by attacking the live site.",
  ),
  heading({ level: 2, text: "Intellectual property" }),
  paragraph(
    "Apart from the open-source code, we own this site, the paid add-ons, and the VexCMS name and logo. Use the logo only as the ",
    link({ url: "/brand", text: "brand page" }),
    " describes. Buying a licence gives you the right to use what it covers; it doesn't transfer ownership.",
  ),
  heading({ level: 2, text: "Service level" }),
  paragraph(
    "We work to keep the site and the live demo available, but we don't guarantee they will be uninterrupted or error-free. The demo may be reset at any time.",
  ),
  heading({ level: 2, text: "Suspension and termination" }),
  paragraph(
    "We may suspend or end your access to the site or to a licence for a material breach of these terms, non-payment (including a reversed payment), a security or fraud risk, or repeated or serious violations.",
  ),
  // LAWYER REVIEW: warranty disclaimer and liability cap
  heading({ level: 2, text: "Disclaimer and limitation of liability" }),
  paragraph(
    "To the extent the law allows, the site and everything sold here are provided \"as is\", without warranties of any kind, our total liability for any claim connected to these terms is limited to the amount you paid us in the 12 months before the claim, and we aren't liable for indirect or consequential losses. Nothing in these terms limits rights you have as a consumer that can't be limited by contract.",
  ),
  // LAWYER REVIEW: governing law and venue
  heading({ level: 2, text: "Governing law" }),
  paragraph(
    "These terms are governed by the laws of the State of California. Disputes go to the state or federal courts located in Sacramento County, California. If you're a consumer, you also keep the protection of the mandatory laws of the country where you live.",
  ),
  heading({ level: 2, text: "Changes" }),
  paragraph(
    "We may update these terms. The date at the top shows the latest change, and changes apply from the moment they're posted.",
  ),
  heading({ level: 2, text: "Contact" }),
  paragraph("Questions about these terms: ", mailto("support@vexcms.dev"), "."),
];

/** The refund policy: Paddle's 14-day minimum. */
const refundsBody: RichTextDocument = [
  heading({ level: 2, text: "14 days, no questions asked" }),
  paragraph(
    "You can get a full refund on any purchase within 14 days of buying it, for any reason.",
  ),
  heading({ level: 2, text: "How to ask for a refund" }),
  paragraph(
    "Paddle, our reseller and merchant of record, processes every refund. Request one at ",
    link({ url: "https://paddle.net", text: "paddle.net" }),
    " with the email address you bought with, or email ",
    mailto("support@vexcms.dev"),
    " and we'll arrange it. Refunds go back to the original payment method. Paddle's own refund rights under ",
    link({ url: PADDLE_BUYER_TERMS_URL, text: "its buyer terms" }),
    " apply as well.",
  ),
  heading({ level: 2, text: "What a refund ends" }),
  paragraph(
    "A refund ends the founding membership it paid for, including the free Pro licence, and removes your name from the Founding members list.",
  ),
  heading({ level: 2, text: "Services" }),
  paragraph(
    "Agency services aren't sold through Paddle. Cancellations and refunds for a services project follow the agreement you sign for it.",
  ),
  heading({ level: 2, text: "Contact" }),
  paragraph("Questions about refunds: ", mailto("support@vexcms.dev"), "."),
];

/** The privacy notice: every data flow on vexcms.dev, its legal basis, recipients and retention. */
const privacyBody: RichTextDocument = [
  heading({ level: 2, text: "Who we are" }),
  paragraph(
    `vexcms.dev is operated by ${LEGAL_ENTITY_NAME}, ${LEGAL_ENTITY_ADDRESS}, USA. ${LEGAL_ENTITY_NAME} is the controller of the personal data described here. Questions about privacy or this notice: `,
    mailto("hello@vexcms.dev"),
    ".",
  ),
  heading({ level: 2, text: "What we collect, and why" }),
  heading({ level: 3, text: "Site analytics" }),
  paragraph(
    "Anonymous, aggregated analytics through Vercel Web Analytics and Vercel Speed Insights. Browsing the site, reading the docs and opening the read-only live demo need no account. Legal basis: legitimate interest in understanding how the site is used.",
  ),
  paragraph(
    "Vercel Web Analytics identifies visitors by a hash of the incoming request that resets every 24 hours, not a cookie or your IP address. Per page view it records the event timestamp, URL, dynamic path, referrer, filtered query parameters, country/region/city, device and browser, device type, and script version. Full policy: ",
    link({
      url: "https://vercel.com/docs/analytics/privacy-policy",
      text: "Vercel Web Analytics' privacy policy",
    }),
    ".",
  ),
  paragraph(
    "Vercel Speed Insights samples 5% of page views on this site and records anonymous Web Vitals — route, network speed, browser, device, country, and the vital's value — none of it tied to an individual visitor or IP address. Full policy: ",
    link({
      url: "https://vercel.com/docs/speed-insights/privacy-policy",
      text: "Vercel Speed Insights' privacy policy",
    }),
    ".",
  ),
  heading({ level: 3, text: "The live demo" }),
  paragraph(
    "The demo opens the admin panel read-only, with no account and no session: you can browse every collection, but nothing you do is saved. Sign-up and anonymous sign-in requests are rate-limited using a salted one-way hash of your IP address, and the raw IP address is never stored. Anonymous accounts created through the auth API are deleted 24 hours after they're created. Legal basis: legitimate interest in keeping the demo secure.",
  ),
  heading({ level: 3, text: "CLI telemetry" }),
  paragraph(
    "create-vexcms and vex collect pseudonymous usage telemetry by default: events carry a random project id committed to package.json, so we can follow one project over time without knowing whose it is. No name, email, IP address, file path or project content is sent. Opt out at any time with vex telemetry disable, DO_NOT_TRACK=1, or VEX_TELEMETRY_DISABLED=1. Full field list: ",
    link({ url: "https://docs.vexcms.dev/guides/telemetry/", text: "the telemetry field list" }),
    ". Legal basis: legitimate interest in deciding what to build next.",
  ),
  heading({ level: 3, text: "Runtime telemetry from deployed sites" }),
  paragraph(
    "Every deployed VexCMS admin panel sends two pseudonymous runtime events: one per server process, and at most one per editor per day, tied to a hash of your Convex deployment name, never the deployment itself. Each editor appears only as a one-way hash, so we can count distinct and returning editors but never tell who they are; no domain, IP address, or raw user id is ever sent. We collect this on the basis of legitimate interest (deciding what to build next), keep it to the maintainers, and keep it until you ask us to delete it: email ",
    mailto("hello@vexcms.dev"),
    " with the project id vex telemetry status prints. Turn it off with telemetry: false in your server config, or DO_NOT_TRACK=1 or VEX_TELEMETRY_DISABLED=1 in the site's environment.",
  ),
  paragraph(
    "Events arrive at telemetry.vexcms.dev, where Vercel's firewall rate-limits requests by IP address. That check sees the address but never stores it. Full field list: ",
    link({ url: "https://docs.vexcms.dev/guides/telemetry/", text: "the telemetry field list" }),
    ".",
  ),
  heading({ level: 3, text: "Release emails" }),
  paragraph(
    "If you subscribe, your email address is stored by Buttondown, which runs the list and sends one email per release. Legal basis: your consent, which you withdraw by unsubscribing. Buttondown's privacy policy: ",
    link({ url: "https://buttondown.com/legal/privacy", text: "Buttondown's privacy policy" }),
    ".",
  ),
  heading({ level: 3, text: "Founding member purchases" }),
  paragraph(
    "Purchases go through Paddle, our reseller and merchant of record. Paddle collects your payment and billing details as an independent controller under ",
    link({ url: PADDLE_PRIVACY_URL, text: "its own privacy notice" }),
    "; we never see your card details. From Paddle we receive your email address, name, country, and Paddle's customer and transaction ids. If you enter a GitHub username or a README display name before paying, it travels with your checkout through Paddle and we store it with your purchase record. We use these to prioritise your bug reports, weight your roadmap votes, honour the free Pro licence, answer support requests and handle refunds. Legal basis: performing our contract with you.",
  ),
  // LAWYER REVIEW: listing consent
  heading({ level: 3, text: "The Founding members list" }),
  paragraph(
    "If you opt in (before paying or right after), we publish the display name you choose (never your billing name) in the Founding members section of the VexCMS README. Legal basis: your consent. Withdraw it at any time by emailing ",
    mailto("business@vexcms.dev"),
    ", and we remove the name at the next README update. A refund removes it too.",
  ),
  heading({ level: 3, text: "Email you send us" }),
  paragraph(
    "Email to ",
    mailto("hello@vexcms.dev"),
    ", ",
    mailto("support@vexcms.dev"),
    ", ",
    mailto("agency@vexcms.dev"),
    ", ",
    mailto("business@vexcms.dev"),
    " or ",
    mailto("security@vexcms.dev"),
    " is stored in Google Workspace. We use it to answer you. Legal basis: legitimate interest in replying, or the steps toward a contract you asked for.",
  ),
  heading({ level: 3, text: "Agency clients" }),
  paragraph(
    "Services clients are invoiced through Stripe, which processes the invoice and payment details. Legal basis: performing our contract with you.",
  ),
  heading({ level: 2, text: "Cookies and local storage" }),
  paragraph(
    "Analytics use no cookies: Vercel Web Analytics and Speed Insights are cookieless. The admin panel keeps two preference cookies scoped to /admin (layout and list-view settings; see ",
    link({ url: "https://docs.vexcms.dev/guides/admin-cookies/", text: "the admin cookies guide" }),
    "), and signing in sets a session cookie. Your light or dark theme choice is kept in your browser's local storage.",
  ),
  paragraph(
    "When you open a checkout, Paddle's checkout script (Paddle.js) loads and may set the cookies Paddle needs to run the checkout and prevent fraud. It doesn't load anywhere else on the site. See ",
    link({ url: PADDLE_PRIVACY_URL, text: "Paddle's privacy notice" }),
    ".",
  ),
  heading({ level: 2, text: "Who receives your data" }),
  bulletItem("Vercel: hosting, analytics and the telemetry endpoint's firewall"),
  bulletItem("Convex: the database behind the site, the live demo and telemetry"),
  bulletItem("Buttondown: release emails"),
  bulletItem("Google Workspace: email"),
  bulletItem("Paddle: purchases, as merchant of record and an independent controller"),
  bulletItem("Stripe: services invoices"),
  bulletItem("Professional advisers, and authorities where the law requires it"),
  paragraph("We don't sell personal data."),
  heading({ level: 2, text: "International transfers" }),
  paragraph(
    "We and these providers process data in the United States. Where data from the EEA or the UK is transferred there, we rely on each provider's standard contractual clauses or another lawful transfer mechanism.",
  ),
  heading({ level: 2, text: "How long we keep it" }),
  bulletItem("Analytics: as Vercel's policies describe"),
  bulletItem("Anonymous demo accounts: 24 hours"),
  bulletItem("CLI and runtime telemetry: until you ask us to delete it"),
  bulletItem(
    "Purchase records: while the founding membership exists, then as long as tax and accounting law requires",
  ),
  bulletItem("The Founding members list: until you opt out or are refunded"),
  bulletItem("Email: as long as the conversation needs it"),
  heading({ level: 2, text: "Your rights" }),
  paragraph(
    "You can ask to access, correct or delete your personal data, to restrict or object to how we use it, or to receive it in a portable format. Where we rely on consent, you can withdraw it at any time. Email ",
    mailto("hello@vexcms.dev"),
    " and we'll respond within one month. If you're in the EEA or the UK, you can also complain to your data protection authority.",
  ),
  heading({ level: 2, text: "Security" }),
  paragraph(
    "The site is served only over HTTPS, access to personal data is limited to the maintainers, and every provider above runs its own security safeguards.",
  ),
  heading({ level: 2, text: "Children" }),
  paragraph(
    "This site isn't directed at children under 16, and we don't knowingly collect their data.",
  ),
  heading({ level: 2, text: "Changes" }),
  paragraph(
    "We may update this notice. The date at the top shows the latest change, and changes apply from the moment they're posted.",
  ),
  heading({ level: 2, text: "Contact" }),
  paragraph("Questions about privacy or this notice: hello@vexcms.dev."),
];

/** Per-document outcome of a seed run, keyed by a stable natural label. */
export type SeedReport = {
  /** Documents that did not exist and were inserted. */
  created: string[];
  /** Documents that existed and were reconciled against this file. */
  patched: string[];
  /** Documents that existed and were left exactly as they were. */
  skipped: string[];
};

/** How `runSeed` treats a document that already exists. */
type SeedMode = "insert" | "patch";

/**
 * Builds the whole marketing site: the 6 theme presets ("Stark × Ember" active
 * by default), site settings, a header, a footer, and the three pages, every
 * one assembled from block field data rather than bespoke JSX.
 *
 * Every document is located by a natural identifier — theme/header/footer name,
 * page slug, or the `siteSettings` singleton — never by id, so both modes are
 * safe to run repeatedly and neither can ever duplicate a row.
 *
 * `mode` decides what happens to a document that is already there:
 * - `"insert"` leaves it untouched. Correct for a fresh deployment, and the
 *   reason editing this file has no effect on one that is already seeded.
 * - `"patch"` reconciles it in place, so this file is the source of truth and
 *   content changes ship by re-running rather than by hand-editing documents.
 *   Patching overwrites editor changes to the fields seeded here, which is the
 *   point; it is not a merge.
 */
async function runSeed(ctx: MutationCtx, mode: SeedMode): Promise<SeedReport> {
  const created: string[] = [];
  const patched: string[] = [];
  const skipped: string[] = [];

  let activeThemeId: null | string = null;
  for (const preset of THEME_PRESETS) {
    const [existing] = await find({
      access: { bypass: true },
      collection: TABLE_SLUG_THEMES,
      ctx,
      withIndex: { name: "by_name", range: (q) => q.eq("name", preset.name) },
    });
    if (existing) {
      if (mode === "patch") {
        await update({
          access: { bypass: true },
          collection: TABLE_SLUG_THEMES,
          ctx,
          data: preset,
          id: existing._id,
        });
        patched.push(`theme:${preset.name}`);
      } else {
        skipped.push(`theme:${preset.name}`);
      }
      if (preset.name === "Stark × Ember") {
        activeThemeId = existing._id;
      }
      continue;
    }
    const id = await create({ access: { bypass: true }, collection: TABLE_SLUG_THEMES, ctx, data: preset });
    created.push(`theme:${preset.name}`);
    if (preset.name === "Stark × Ember") {
      activeThemeId = id;
    }
  }

  const existingSettings = await globals.get({
    ctx,
    slug: GLOBAL_SLUG_SITE_SETTINGS,
    access: { bypass: true },
  });
  const siteSettingsDoc = {
    name: "VexCMS",
    description:
      "Define your collections in TypeScript. VexCMS generates the Convex schema and types, and ships a real-time admin panel your whole team can use.",
    activeTheme: activeThemeId ? [activeThemeId] : [],
  };
  if (existingSettings && mode !== "patch") {
    skipped.push("siteSettings");
  } else {
    // `globals.upsert` merges field by field, so passing only the seeded keys
    // leaves `adminTheme` and every SEO field an editor had set untouched.
    await globals.upsert({
      ctx,
      slug: GLOBAL_SLUG_SITE_SETTINGS,
      data: siteSettingsDoc,
      access: { bypass: true },
    });
    if (existingSettings) {
      patched.push("siteSettings");
    } else {
      created.push("siteSettings");
    }
  }

  const [existingHeader] = await find({
    access: { bypass: true },
    collection: TABLE_SLUG_HEADERS,
    ctx,
    withIndex: { name: "by_name", range: (q) => q.eq("name", "Main Header") },
  });
  const headerDoc: WithoutSystemFields<Doc<typeof TABLE_SLUG_HEADERS>> = assignArrayItemIds({
    fields: headers.fields,
    data: {
      name: "Main Header",
      content: [
        {
          blockType: BLOCK_SLUG_HEADER,
          blockName: "Site Header",
          id: "main-header",
          logoText: "VexCMS",
          logoHref: "/",
          menuItems: [
            { label: "Features", href: "/features" },
            { label: "Roadmap", href: "/roadmap" },
            { label: "Docs", href: "https://docs.vexcms.dev" },
          ],
          actionButtons: [
            { label: "GitHub", href: "https://github.com/ianyimi/vex", variant: ["ghost"] },
            {
              label: "Get started",
              href: "https://docs.vexcms.dev/guides/quickstart/",
              variant: ["default"],
            },
          ],
        },
      ],
    },
  });
  if (existingHeader) {
    if (mode === "patch") {
      await update({ access: { bypass: true }, collection: TABLE_SLUG_HEADERS, ctx, data: headerDoc, id: existingHeader._id });
      patched.push("header");
    } else {
      skipped.push("header");
    }
  } else {
    await create({ access: { bypass: true }, collection: TABLE_SLUG_HEADERS, ctx, data: headerDoc });
    created.push("header");
  }

  const [existingFooter] = await find({
    access: { bypass: true },
    collection: TABLE_SLUG_FOOTERS,
    ctx,
    withIndex: { name: "by_name", range: (q) => q.eq("name", "Main Footer") },
  });
  const footerDoc: WithoutSystemFields<Doc<typeof TABLE_SLUG_FOOTERS>> = assignArrayItemIds({
    fields: footers.fields,
    data: {
      name: "Main Footer",
      content: [
        {
          blockType: BLOCK_SLUG_FOOTER,
          blockName: "Site Footer",
          id: "main-footer",
          logoText: "VexCMS",
          copyright: "VexCMS. Apache-2.0 licensed. Built on Convex.",
          links: [
            { label: "Features", href: "/features" },
            { label: "Roadmap", href: "/roadmap" },
            { label: "Docs", href: "https://docs.vexcms.dev" },
            { label: "Quickstart", href: "https://docs.vexcms.dev/guides/quickstart/" },
            { label: "Admin", href: "/admin" },
            { label: "Discussions", href: "https://github.com/ianyimi/vex/discussions" },
            { label: "Newsletter", href: "https://buttondown.com/vexcms" },
            { label: "Sponsor", href: "https://github.com/sponsors/ianyimi" },
            { label: "Buy Me a Coffee", href: "https://buymeacoffee.com/zaye" },
            { label: "Brand", href: "/brand" },
            { label: "npm", href: "https://www.npmjs.com/package/@vexcms/core" },
            { label: "Licence", href: "https://github.com/ianyimi/vex/blob/master/LICENSE" },
            { label: "Terms", href: "/terms" },
            { label: "Refunds", href: "/refunds" },
            { label: "Privacy", href: "/privacy" },
            { label: "Accessibility", href: "/accessibility" },
            { label: "Founding", href: "/founding" },
            { label: "Services", href: "/services" },
            { label: "Convex", href: "https://convex.dev" },
          ],
          socialLinks: [
            { platform: "GitHub", href: "https://github.com/ianyimi/vex", icon: "Github" },
            {
              platform: "GitHub Sponsors",
              href: "https://github.com/sponsors/ianyimi",
              icon: "Heart",
            },
          ],
        },
      ],
    },
  });
  if (existingFooter) {
    if (mode === "patch") {
      await update({ access: { bypass: true }, collection: TABLE_SLUG_FOOTERS, ctx, data: footerDoc, id: existingFooter._id });
      patched.push("footer");
    } else {
      skipped.push("footer");
    }
  } else {
    await create({ access: { bypass: true }, collection: TABLE_SLUG_FOOTERS, ctx, data: footerDoc });
    created.push("footer");
  }

  const [existingHome] = await find({
    access: { bypass: true },
    collection: TABLE_SLUG_PAGES,
    ctx,
    withIndex: { name: "by_slug", range: (q) => q.eq("slug", "home") },
  });
  const homePageDoc: WithoutSystemFields<Doc<typeof TABLE_SLUG_PAGES>> = assignArrayItemIds({
    fields: pages.fields,
    data: {
      title: "Home",
      slug: "home",
      // `pages` is versioned (`versions.drafts`): reads are published-only, so a
      // seeded row without this is invisible on the public site.
      blocks: [
        {
          blockType: BLOCK_SLUG_HERO,
          blockName: "Hero",
          id: "home-hero",
          variant: ["full"],
          installCommand: "pnpm create vexcms@alpha",
          badgeText: "Public alpha — now on npm",
          badgeLink: "https://www.npmjs.com/package/@vexcms/core",
          heading: "The content backend for everything Convex.",
          subheading:
            "Define your collections in TypeScript. VexCMS generates the Convex schema and types. The typed read and write functions ship in the packages. Your clients get a real-time admin panel. No API layer. No second database.",
          primaryCtaLabel: "Get started",
          primaryCtaHref: "https://docs.vexcms.dev/guides/quickstart/",
          secondaryCtaLabel: "View on GitHub",
          secondaryCtaHref: "https://github.com/ianyimi/vex",
        },
        {
          blockType: BLOCK_SLUG_STATS,
          blockName: "Stats",
          id: "home-stats",
          items: [
            {
              value: "1",
              label: "command to a running CMS",
              description:
                "pnpm create vexcms@alpha scaffolds Next.js, Convex, auth, and the admin panel in one step",
            },
            {
              value: "0",
              label: "API layers to maintain",
              description:
                "Convex is the database. No connection string, no REST or GraphQL tier in between",
            },
            {
              value: "20",
              label: "field types",
              description:
                "text, url, number, checkbox, select, date, color, upload, relationship, group, array, blocks, richtext, email, textarea, json, keyValue, bytes, variant, commitTs",
            },
            {
              value: "8",
              label: "packages on npm",
              description:
                "core, react, next, cli, better-auth, file-storage-convex, richtext-plate, create-vexcms",
            },
          ],
        },
        {
          blockType: BLOCK_SLUG_FEATURES,
          blockName: "Features",
          id: "home-features",
          heading: "One config. The whole backend.",
          subheading:
            "Your collection definitions are the only place you write your content model. The Convex tables, the TypeScript types, the Zod validators, the admin forms, and the access rules all come from them.",
          features: [
            {
              title: "Schema and types, generated",
              description:
                "vex dev watches your collections and writes the Convex schema, the TypeScript interfaces, and the Zod validators. You never hand-maintain schema.ts again.",
              icon: "Wand",
            },
            {
              title: "Typed reads, ready to use",
              description:
                "The packages export find, get, create, update, and remove for both the server and the client. Call them inside your own Convex functions, or through the local API from a server component.",
              icon: "Plug",
            },
            {
              title: "Types all the way to the component",
              description:
                "Fields, relationships, and return shapes are checked from the table to the JSX. Rename a field and the compiler hands you every call site.",
              icon: "ShieldCheck",
            },
            {
              title: "An admin panel you can hand to a client",
              description:
                "It is a route in your own app, not a dashboard on someone else's domain. Every list view is a live Convex subscription. Rows and totals update as people work.",
              icon: "Radio",
            },
            {
              title: "Access control that runs in the query",
              description:
                "Rules per document and per field. Constraints compile to a withIndex range inside the Convex query. Per-call overrides and an anonymous role are built in.",
              icon: "Lock",
            },
            {
              title: "Page building from typed blocks",
              description:
                "A blocks field composes typed content blocks into a discriminated union. Each block pairs one config with one React renderer. This page is built from them.",
              icon: "LayoutGrid",
            },
          ],
        },
        {
          blockType: BLOCK_SLUG_CODE_SHOWCASE,
          blockName: "Code Showcase",
          id: "home-code-showcase",
          heading: "You write the collection. Vex writes the schema.",
          subheading:
            "On the left, a blog's Posts collection, written once by hand. On the right, the Convex table vex dev emits from it. Validators, ids, and indexes included. Never edited by hand.",
          panes: [
            {
              label: "You write",
              filename: "src/vexcms/collections/posts.ts",
              language: ["ts"],
              authored: ["authored"],
              code: `export const posts = defineCollection({
  slug: "posts",
  admin: { useAsTitle: "title", icon: "Newspaper" },
  fields: {
    title: text({ label: "Title", required: true }),
    slug: text({ label: "Slug", required: true, index: "by_slug" }),
    excerpt: text({ label: "Excerpt" }),
    featured: checkbox({ label: "Featured" }),
    readingMinutes: number({ label: "Reading Minutes" }),
    coverImage: upload({ to: "images", label: "Cover Image" }),
    author: relationship({ label: "Author", collection: { slug: "authors" } }),
    tags: array({ label: "Tags", items: text({ label: "Tag" }) }),
    seo: group({
      label: "SEO",
      fields: {
        metaTitle: text({ label: "Meta Title" }),
        metaDescription: text({ label: "Meta Description" }),
      },
    }),
  },
  labels: { singular: "Post", plural: "Posts" },
})`,
            },
            {
              label: "VexCMS generates",
              filename: "convex/vex.schema.ts",
              language: ["ts"],
              authored: ["generated"],
              code: `// ⚠️ AUTO-GENERATED BY VEX CMS — DO NOT EDIT ⚠️
// Run 'vex dev' or 'vex generate' to update this file.

import { defineTable } from "convex/server"
import { v } from "convex/values"

export const posts = defineTable({
  title: v.string(),
  slug: v.string(),
  excerpt: v.optional(v.string()),
  featured: v.optional(v.boolean()),
  readingMinutes: v.optional(v.number()),
  coverImage: v.optional(v.array(v.id("images"))),
  author: v.optional(v.array(v.id("authors"))),
  tags: v.optional(v.array(v.string())),
  seo: v.optional(
    v.object({ metaTitle: v.optional(v.string()), metaDescription: v.optional(v.string()) })
  ),
})
  .index("by_slug", ["slug"])
  .index("by_author", ["author"])`,
            },
          ],
        },
        {
          blockType: BLOCK_SLUG_SPLIT,
          blockName: "Built on Convex",
          id: "home-split-convex",
          eyebrow: "Built on Convex",
          heading: "Everything Convex does, your CMS does too.",
          body: "VexCMS is built for Convex and nothing else. That is the trade. In return, none of the guarantees below are features we had to build. They are Convex's, and they come with the install. Every one is documented on convex.dev.",
          bullets: [
            {
              icon: "Radio",
              text: "Live queries. Every read is a subscription, so edits land in every open client. Nothing to poll, no cache to invalidate.",
            },
            {
              icon: "ShieldCheck",
              text: "ACID transactions. A mutation that touches five documents either lands completely or not at all.",
            },
            {
              icon: "Clock",
              text: "Scheduling and crons. Publish at a time, expire a banner, reindex overnight.",
            },
            {
              icon: "HardDrive",
              text: "File storage. The media library is Convex storage sitting behind an upload field.",
            },
            {
              icon: "Search",
              text: "Full-text and vector search over your content, from the same backend that stores it.",
            },
            {
              icon: "Lock",
              text: "Convex's security and compliance posture, inherited whole rather than re-implemented.",
            },
          ],
          media: ["code"],
          mediaPosition: ["right"],
          codeFilename: "convex/posts.ts",
          codeLanguage: ["ts"],
          code: `import { find } from "@vexcms/core/server"

import config from "~/vex.config.server"

import { query } from "./_generated/server"

// An ordinary Convex query. Because it is an ordinary Convex
// query, every client reading it is subscribed to it — that is
// Convex's doing, not something VexCMS bolted on top.
export const featuredPosts = query({
  args: {},
  handler: async (ctx) =>
    find({
      ctx,
      config,
      collection: "posts",
      withIndex: { name: "by_featured", range: (q) => q.eq("featured", true) },
      access: { bypass: true },
    }),
})`,
        },
        {
          blockType: BLOCK_SLUG_SPLIT,
          blockName: "Coming from Payload",
          id: "home-split-payload",
          eyebrow: "Coming from Payload",
          heading: "The config you already know, on a backend that subscribes.",
          body: "Collections, fields, globals, blocks, access control: the shapes are the ones you already write. Your content modelling carries over. What changes is the layer underneath.",
          bullets: [
            {
              icon: "FileCode",
              text: "defineCollection and defineGlobal, with the field helpers you expect from a code-first CMS.",
            },
            {
              icon: "Blocks",
              text: "A blocks field that composes typed content blocks into a real page builder.",
            },
            {
              icon: "Lock",
              text: "Document- and field-level access control, with rules that compile to an indexed range.",
            },
            {
              icon: "Image",
              text: "An upload field over a searchable media library, backed by Convex file storage.",
            },
            {
              icon: "Users",
              text: "Email, password, and OAuth through Better Auth, with organisations and API keys as plugins.",
            },
            {
              icon: "Database",
              text: "No database to run, no adapter to pick, no cache to invalidate. Convex is all three.",
            },
          ],
          media: ["none"],
          mediaPosition: ["right"],
        },
        {
          blockType: BLOCK_SLUG_HOW_IT_WORKS,
          blockName: "How It Works",
          id: "home-how-it-works",
          heading: "From nothing to a live CMS in four steps.",
          subheading:
            "The scaffolder wires Convex, auth, and the admin panel together. Your part is the field definitions.",
          steps: [
            {
              icon: "Terminal",
              title: "Scaffold the project",
              description:
                "pnpm create vexcms@alpha gives you a Next.js app with Convex, Better Auth, and the admin panel already wired together",
            },
            {
              icon: "Code",
              title: "Define your collections",
              description:
                "Declare fields with defineCollection and the field helpers. vex dev watches the file and regenerates the Convex schema, the types, and the validators as you type",
            },
            {
              icon: "LayoutGrid",
              title: "Build the pages",
              description:
                "Compose pages from typed blocks. Each block pairs one config with one renderer. Editors manage them from the admin panel",
            },
            {
              icon: "Rocket",
              title: "Deploy",
              description:
                "Push to Convex and deploy the Next.js app. Every read is a subscription, so content changes reach open clients on their own",
            },
          ],
        },
        {
          blockType: BLOCK_SLUG_FAQ,
          blockName: "FAQ",
          id: "home-faq",
          heading: "Questions we keep getting.",
          subheading: "",
          supportLink: "https://github.com/ianyimi/vex/discussions",
          items: [
            {
              question: "What is VexCMS?",
              answer: [
                paragraph(
                  "A headless CMS that runs inside your Convex backend. You define collections in TypeScript. VexCMS generates the Convex schema and types, exports typed read and write functions, and gives your team a real-time admin panel.",
                ),
              ],
            },
            {
              question: "How is this different from other headless CMS platforms?",
              answer: [
                paragraph(
                  "Most of them put a REST or GraphQL API in front of a database you configure and pay for separately. VexCMS has neither. Convex is the database and your schema is code. Every read is a live subscription, not a request.",
                ),
              ],
            },
            {
              question: "Does it generate my queries?",
              answer: [
                paragraph(
                  "No. vex dev generates the Convex schema, the TypeScript types, and the Zod validators. The read and write functions — find, get, create, update, remove — ship in the packages. You call them inside your own Convex functions, or through the local API from a server component. Your query layer stays yours.",
                ),
              ],
            },
            {
              question: "I already use Payload. Why would I switch?",
              answer: [
                paragraph(
                  "The config is familiar, so your content modelling transfers. You drop the database to operate, the adapter layer, and the cache invalidation. You pick up everything Convex ships: live queries, transactions, scheduling, file storage, and search.",
                ),
              ],
            },
            {
              question: "Do I need to know Convex?",
              answer: [
                paragraph(
                  "It helps, and it pays off. Everything you learn about Convex applies to your app, not to a CMS abstraction. Day to day, you write field definitions and the CLI does the rest.",
                ),
              ],
            },
            {
              question: "Is it production ready?",
              answer: [
                paragraph(
                  "Not yet. A handful of specs stand between the current alpha and the 0.1.0 tag, in a published order. Lifecycle hooks with server-side validation, live preview, versioning and drafts, the richtext/json/email/textarea fields, the edit-view and list-view overhauls, and the field input consistency pass have all landed; the remaining big one is a responsive pass. The roadmap page has the full list.",
                ),
              ],
            },
            {
              question: "Which frameworks does it support?",
              answer: [
                paragraph(
                  "The data layer works with any Convex client. The admin panel is Next.js today, through @vexcms/next and @vexcms/react. Those packages also ship prerendering, sitemap and robots helpers, and cache purging on save. A TanStack Start adapter is on the post-launch list.",
                ),
              ],
            },
            {
              question: "What does it cost?",
              answer: [
                paragraph(
                  "The core is Apache-2.0 and stays that way: every field type, the admin panel, the CLI, RBAC, drafts, live preview, and hooks. You pay Convex for usage, and Convex has a free tier. Paid add-ons will come later, as separate packages. The core stays Apache-2.0, and nothing free becomes paid.",
                ),
                paragraph(
                  "Want to back the project directly? Become a ",
                  link({ url: "/founding", text: "founding member" }),
                  ". Need a site built on VexCMS? See ",
                  link({ url: "/services", text: "services" }),
                  ".",
                ),
              ],
            },
            {
              question: "Who builds VexCMS?",
              answer: [
                paragraph(
                  "VexCMS is built and maintained by one developer, @ianyimi, in their free time. New issues are triaged within a week; how fast a fix lands depends on its severity and on sponsorship. Sponsorship pays for time on the free core: faster bug fixes first, then the free roadmap.",
                ),
              ],
            },
          ],
        },
        {
          blockType: BLOCK_SLUG_CTA,
          blockName: "CTA",
          id: "home-cta",
          heading: "Scaffold it and see.",
          subheading:
            "One command gives you a Next.js app, a Convex deployment, auth, the admin panel, and a marketing site like this one. Seeded, editable, and yours.",
          actions: [
            { label: "Get started", href: "https://docs.vexcms.dev/guides/quickstart/" },
            { label: "View on GitHub", href: "https://github.com/ianyimi/vex" },
            { label: "Why Convex", href: "https://docs.convex.dev/realtime" },
          ],
        },
      ],
    },
  });
  if (existingHome) {
    if (mode === "patch") {
      await update({ access: { bypass: true }, collection: TABLE_SLUG_PAGES, ctx, data: homePageDoc, id: existingHome._id });
      patched.push("page:home");
    } else {
      skipped.push("page:home");
    }
  } else {
    await create({ access: { bypass: true }, collection: TABLE_SLUG_PAGES, ctx, data: homePageDoc, status: "published" });
    created.push("page:home");
  }

  const [existingFeatures] = await find({
    access: { bypass: true },
    collection: TABLE_SLUG_PAGES,
    ctx,
    withIndex: { name: "by_slug", range: (q) => q.eq("slug", "features") },
  });
  const featuresPageDoc: WithoutSystemFields<Doc<typeof TABLE_SLUG_PAGES>> = assignArrayItemIds({
    fields: pages.fields,
    data: {
      title: "Features",
      slug: "features",
      // `pages` is versioned (`versions.drafts`): reads are published-only, so a
      // seeded row without this is invisible on the public site.
      blocks: [
        {
          blockType: BLOCK_SLUG_HERO,
          blockName: "Hero",
          id: "features-hero",
          variant: ["compact"],
          badgeText: "Features",
          heading: "Everything that comes out of one collection definition.",
          subheading:
            "The Convex tables, the TypeScript types, the Zod validators, the admin forms, the typed read and write functions, and the access rules. Written once, in TypeScript.",
          primaryCtaLabel: "Get started",
          primaryCtaHref: "https://docs.vexcms.dev/guides/quickstart/",
        },
        {
          blockType: BLOCK_SLUG_FEATURES,
          blockName: "Features",
          id: "features-features",
          heading: "What you get, concretely.",
          subheading:
            "Everything below is shipped in the published packages and running in this site's admin panel. Anything still in progress lives on the roadmap.",
          features: [
            {
              title: "Twenty field types",
              description:
                "text, url, number, checkbox, select, date, color, upload, relationship, group, array, blocks, richtext, email, textarea, json, keyValue, bytes, variant, and commitTs — plus tabs, collapsible, row, and ui layout fields and admin.condition for conditional fields.",
              icon: "Type",
            },
            {
              title: "Schema and type generation",
              description:
                "vex generate and vex dev write convex/vex.schema.ts, your TypeScript interfaces, and matching Zod validators straight from defineCollection.",
              icon: "Wand",
            },
            {
              title: "Real-time data tables",
              description:
                "Pagination, live totals, and bulk operations over a Convex subscription. Two editors working the same collection watch each other's changes arrive.",
              icon: "Table",
            },
            {
              title: "Media library",
              description:
                "An upload field with a searchable, paginated picker over Convex file storage, available anywhere a document takes an image.",
              icon: "Image",
            },
            {
              title: "Roles, documents, and fields",
              description:
                "Rules per collection, per operation, per document, and per field, plus per-call access.action and access.bypass overrides and an anonymous role for public reads.",
              icon: "Lock",
            },
            {
              title: "Globals for the one-off content",
              description:
                "defineGlobal gives you singletons — site settings, a header, a footer — with the same fields, the same forms, and the same access rules as a collection.",
              icon: "Boxes",
            },
            {
              title: "Database-driven themes",
              description:
                "32 shadcn tokens per mode, light and dark, stored as OKLCH and applied on first paint. Change one and every open tab follows without a reload.",
              icon: "Palette",
            },
            {
              title: "SEO, prerendering, and purge on save",
              description:
                "vexMetadata, vexStaticParams, createVexSitemap, and createVexRobots for the public side, plus a revalidate route that drops the cached page when an editor hits save.",
              icon: "Search",
            },
            {
              title: "A test kit for your own components",
              description:
                "@vexcms/react/testing exports the suites we run against every field input. Your custom fields can be held to the same contract.",
              icon: "CircleCheck",
            },
          ],
        },
        {
          blockType: BLOCK_SLUG_SPLIT,
          blockName: "Admin panel",
          id: "features-split-admin",
          eyebrow: "Admin panel",
          heading: "A panel you can hand to a client.",
          body: "The admin panel is a route in your own Next.js app, behind your own auth, on your own domain. It reads the same collection definitions your code does. Add a field and the form updates with no UI work.",
          bullets: [
            {
              icon: "Radio",
              text: "Every list view is a Convex subscription, so rows and totals update while you watch.",
            },
            {
              icon: "Users",
              text: "Roles decide what each person can see and change, down to the individual field.",
            },
            {
              icon: "Palette",
              text: "Themes live in the database. Branding the panel is content work, not a deploy.",
            },
            {
              icon: "Image",
              text: "A media picker with search and pagination over Convex file storage.",
            },
          ],
          media: ["code"],
          mediaPosition: ["right"],
          codeFilename: "app/(vexcms)/admin/[[...path]]/page.tsx",
          codeLanguage: ["tsx"],
          code: `import { canAccessAdminPanel } from "@vexcms/core"
import { NextAdminPage } from "@vexcms/next/server"
import { redirect } from "next/navigation"

import { getToken, getUserOrg } from "~/auth/server"
import config from "~/vex.config.server"

// The whole panel is one route in your app. Gate it however you
// gate anything else, then hand it the config you already wrote.
export default async function AdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ path?: string[] }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const token = await getToken()
  if (!token) redirect("/auth/sign-in?redirectTo=/admin")

  const auth = await getUserOrg()
  if (!canAccessAdminPanel({ access: config.access, user: auth.user, organization: auth.organization })) {
    redirect("/unauthorized")
  }

  return (
    <NextAdminPage
      config={config}
      params={params}
      searchParams={searchParams}
      tokenPromise={Promise.resolve(token)}
      authPromise={Promise.resolve(auth)}
    />
  )
}`,
        },
        {
          blockType: BLOCK_SLUG_CODE_SHOWCASE,
          blockName: "Code Showcase",
          id: "features-code-showcase",
          heading: "One collection. Every layer, typed.",
          subheading:
            "A testimonials collection any marketing site would have, and the Convex table vex dev writes from it. Validators, media ids, and the index you asked for, none of it typed out by hand.",
          panes: [
            {
              label: "You write",
              filename: "src/vexcms/collections/testimonials.ts",
              language: ["ts"],
              authored: ["authored"],
              code: `export const testimonials = defineCollection({
  slug: "testimonials",
  admin: { useAsTitle: "author", icon: "Quote" },
  fields: {
    quote: text({ label: "Quote", required: true }),
    author: text({ label: "Author", required: true }),
    role: text({ label: "Role" }),
    company: text({ label: "Company", index: "by_company" }),
    companyUrl: url({ label: "Company URL" }),
    avatar: upload({ to: "images", label: "Avatar" }),
    rating: number({ label: "Rating" }),
    featured: checkbox({ label: "Featured" }),
    plan: select({
      label: "Plan",
      options: [
        { label: "Free", value: "free" },
        { label: "Pro", value: "pro" },
        { label: "Enterprise", value: "enterprise" },
      ],
      defaultValue: ["pro"],
    }),
  },
  labels: { singular: "Testimonial", plural: "Testimonials" },
})`,
            },
            {
              label: "VexCMS generates",
              filename: "convex/vex.schema.ts",
              language: ["ts"],
              authored: ["generated"],
              code: `// ⚠️ AUTO-GENERATED BY VEX CMS — DO NOT EDIT ⚠️
// Run 'vex dev' or 'vex generate' to update this file.

import { defineTable } from "convex/server"
import { v } from "convex/values"

export const testimonials = defineTable({
  quote: v.string(),
  author: v.string(),
  role: v.optional(v.string()),
  company: v.optional(v.string()),
  companyUrl: v.optional(v.string()),
  avatar: v.optional(v.array(v.id("images"))),
  rating: v.optional(v.number()),
  featured: v.optional(v.boolean()),
  plan: v.optional(v.array(v.union(v.literal("free"), v.literal("pro"), v.literal("enterprise")))),
}).index("by_company", ["company"])`,
            },
          ],
        },
        {
          blockType: BLOCK_SLUG_SPLIT,
          blockName: "Access control",
          id: "features-split-access",
          eyebrow: "Access control",
          heading: "A scoped read stays scoped, inside the query.",
          body: "Access rules carry withIndex ranges and where predicates, applied to the query itself. The narrowing happens in the database, not in a filter over documents you already paid to read.",
          bullets: [
            {
              icon: "Lock",
              text: "Rules per collection, per operation, per document, and per field.",
            },
            {
              icon: "Search",
              text: "Indexed rules rather than filtering a page of results after the fact.",
            },
            {
              icon: "Users",
              text: "An anonymous role, so public pages read without a session.",
            },
            {
              icon: "ShieldCheck",
              text: "Per-call access.action and access.bypass for server code you already trust.",
            },
          ],
          media: ["code"],
          mediaPosition: ["left"],
          codeFilename: "src/vexcms/access.ts",
          codeLanguage: ["ts"],
          code: `export const access = defineAccess({
  roles: ["admin", "editor", "guest"] as const,
  anonRole: "guest",
  resources: [posts],
  permissions: {
    admin: { "*": true },
    editor: {
      posts: {
        // Editors browse their own posts, resolved straight off
        // the by_author index — no post-read filtering.
        read: {
          withIndex: ({ user }) => ({ name: "by_author", range: (ix) => ix.eq("authorId", user._id) }),
        },
        update: true,
      },
    },
    guest: {
      posts: {
        // Compiles to withIndex("by_status", ix => ix.eq("status", "published"))
        // on the query itself, so drafts are never read at all.
        read: {
          withIndex: { name: "by_status", range: (ix) => ix.eq("status", "published") },
        },
      },
    },
  },
})`,
        },
        {
          blockType: BLOCK_SLUG_CTA,
          blockName: "CTA",
          id: "features-cta",
          heading: "Scaffold it and see.",
          subheading:
            "One command gives you a Next.js app, a Convex deployment, auth, the admin panel, and a marketing site like this one. Seeded, editable, and yours.",
          actions: [
            { label: "Get started", href: "https://docs.vexcms.dev/guides/quickstart/" },
            { label: "View on GitHub", href: "https://github.com/ianyimi/vex" },
            { label: "Why Convex", href: "https://docs.convex.dev/realtime" },
          ],
        },
      ],
    },
  });
  if (existingFeatures) {
    if (mode === "patch") {
      await update({ access: { bypass: true }, collection: TABLE_SLUG_PAGES, ctx, data: featuresPageDoc, id: existingFeatures._id });
      patched.push("page:features");
    } else {
      skipped.push("page:features");
    }
  } else {
    await create({ access: { bypass: true }, collection: TABLE_SLUG_PAGES, ctx, data: featuresPageDoc, status: "published" });
    created.push("page:features");
  }

  const [existingRoadmapPage] = await find({
    access: { bypass: true },
    collection: TABLE_SLUG_PAGES,
    ctx,
    withIndex: { name: "by_slug", range: (q) => q.eq("slug", "roadmap") },
  });
  const roadmapPageDoc: WithoutSystemFields<Doc<typeof TABLE_SLUG_PAGES>> = assignArrayItemIds({
    fields: pages.fields,
    data: {
      title: "Roadmap",
      slug: "roadmap",
      // `pages` is versioned (`versions.drafts`): reads are published-only, so a
      // seeded row without this is invisible on the public site.
      blocks: [
        {
          blockType: BLOCK_SLUG_HERO,
          blockName: "Hero",
          id: "roadmap-hero",
          variant: ["compact"],
          badgeText: "Roadmap",
          heading: "What's shipped, what's next, and what's not planned.",
          subheading:
            "VexCMS is in public alpha, built in the open. This page is edited right here in the admin panel, not in a source file.",
          primaryCtaLabel: "Get started",
          primaryCtaHref: "https://docs.vexcms.dev/guides/quickstart/",
        },
        {
          blockType: BLOCK_SLUG_STATS,
          blockName: "Stats",
          id: "roadmap-stats",
          items: [
            {
              value: "20",
              label: "field types",
              description: "From text and select to blocks, relationships and richtext",
            },
            {
              value: "8",
              label: "packages",
              description:
                "core, react, next, cli, better-auth, file-storage-convex, richtext-plate, create-vexcms",
            },
            {
              value: "0.1.0-alpha",
              label: "on npm today",
              description:
                "0.1.0 tags when the launch checklist is done. The free roadmap keeps shipping after it",
            },
          ],
        },
        {
          blockType: BLOCK_SLUG_ROADMAP,
          blockName: "Roadmap",
          id: "roadmap-roadmap",
          heading: "Roadmap",
          subheading:
            "Shipped means it is in the published packages and running in this site. Planned means it is committed to 0.1.0, listed in the order it ships. Everything past that is an intention, not a promise.",
          items: [
            {
              feature: "20 Field Types",
              description:
                "text, number, checkbox, select, date, url, email, textarea, json, relationship, upload, array, group, blocks, color, richtext, keyValue, bytes, variant, and commitTs.",
              status: ["shipped"],
            },
            {
              feature: "Convex Schema & Type Codegen",
              description:
                "vex dev and vex generate write your Convex schema, TypeScript types, and Zod validators from defineCollection. There is no hand-written schema.ts to drift.",
              status: ["shipped"],
            },
            {
              feature: "Real-Time Admin Panel",
              description:
                "A data table with pagination, live totals, and bulk operations. Every list view is a Convex subscription. Two people on one collection see each other work.",
              status: ["shipped"],
            },
            {
              feature: "Globals",
              description:
                "defineGlobal singletons for site settings, headers, footers, and anything else there is exactly one of.",
              status: ["shipped"],
            },
            {
              feature: "Media Library",
              description:
                "A Convex file storage adapter with a searchable, paginated picker built into every upload field.",
              status: ["shipped"],
            },
            {
              feature: "Document & Field-Level RBAC",
              description:
                "Rules per collection, operation, document, and field. Constraints compile to withIndex ranges inside the query. Per-call overrides and an anonRole fallback are built in.",
              status: ["shipped"],
            },
            {
              feature: "Custom Theme System",
              description:
                "Themes in the database with 32 shadcn tokens per mode, light and dark, stored as OKLCH and applied on first paint. Changing one updates every open tab.",
              status: ["shipped"],
            },
            {
              feature: "Better Auth Integration",
              description:
                "Email, password, and OAuth out of the box, with organisations and API keys available as plugins.",
              status: ["shipped"],
            },
            {
              feature: "SEO, Prerendering & Revalidation",
              description:
                "vexMetadata, vexStaticParams, createVexSitemap, and createVexRobots, plus a revalidate route that purges the cached page when an editor saves.",
              status: ["shipped"],
            },
            {
              feature: "CLI & Scaffolder",
              description:
                "vex dev, vex generate, and create-vexcms. The scaffolder offers a bare project or a full marketing-site template.",
              status: ["shipped"],
            },
            {
              feature: "Data-Table Integrity & Config Honesty",
              description:
                "Every key under admin.view has a consumer. No documented flag does nothing.",
              status: ["shipped"],
            },
            {
              feature: "Public API Honesty Pass",
              description:
                "Nothing exported may lie about what it does. Every documented flag has a consumer, and every consumer is documented.",
              status: ["shipped"],
            },
            {
              feature: "Lifecycle Hooks & Server-Side Validation",
              description:
                "beforeChange and afterChange, plus one write-validation stage. min and max are enforced through the Local API, not only in the admin form. An async validate() receives a ctx typed to your own data model, so transactional uniqueness checks are sound; it throws to reject.",
              status: ["shipped"],
            },
            {
              feature: "Live Preview",
              description:
                "Unsaved form state, streamed onto your real route — the preview is your production page, not a parallel render path. Collections and globals alike, with the preview URL declared centrally or per collection, and resolvable on the server when the path lives in the database. Origin-allowlisted and gated per request.",
              status: ["shipped"],
            },
            {
              feature: "Versioning & Drafts",
              description:
                "A real draft and publish workflow. Reads return the published document, readDrafts returns drafts, and publish promotes. Autosave never touches what is live. Prior versions are restorable from the edit view.",
              status: ["shipped"],
            },
            {
              feature: "Richtext Field",
              description:
                "A richtext() field in core, wired to the Plate.js editor and renderer from @vexcms/richtext-plate, with inline images from the media library.",
              status: ["shipped"],
            },
            {
              feature: "Field Input Consistency Pass",
              description:
                "Every input has correct empty, loading, error, and read-only states, the relationship field included. The media picker honours the upload field's accept filter.",
              status: ["shipped"],
            },
            {
              feature: "Edit-View Overhaul",
              description:
                "An unsaved-changes guard, so a misclick cannot cost you work. Duplicate for documents and for blocks. Every built-in header action is a slot contribution you can hide, reorder, or replace.",
              status: ["shipped"],
            },
            {
              feature: "List-View Overhaul",
              description:
                "Per-collection search, sortable columns, column visibility, page-size control, and saved views. Each control ships together with the config key that drives it.",
              status: ["shipped"],
            },
            {
              feature: "Responsive & Mobile Pass",
              description:
                "Every admin and marketing surface audited at seven widths, from 375 to 1536. No clipped controls, and every primary action reachable on a phone.",
              status: ["shipped"],
            },
            {
              feature: "JSON, Email & Textarea Fields",
              description:
                "Cheap leaf fields: email() with format validation, textarea() with a character counter, and json() backed by a CodeMirror editor.",
              status: ["shipped"],
            },
            {
              feature: "Conditional Fields, Tabs & Layout Fields",
              description:
                "admin.condition({ data, siblingData }) shows or hides any field, enforced identically on client and server. tabs, collapsible, row, and ui organize and extend the edit form, legal anywhere a fields record is.",
              status: ["shipped"],
            },
            {
              feature: "Input Masks & Admin Extension Points",
              description:
                "admin.mask on text/email/number/url with project-wide fields.inputMasks defaults. Experimental per-field and project-wide component overrides, plus block/array action-menu contributions.",
              status: ["shipped"],
            },
            {
              feature: "Block Clipboard",
              description:
                "Copy and paste blocks across fields, documents, and collections from a localStorage clipboard, validated against the target block definition.",
              status: ["shipped"],
            },
            {
              feature: "Stale-Write Guard",
              description:
                "When two editors change the same field, the second save is rejected instead of silently overwriting the first. The edit view names the field and offers reload or overwrite. Edits to different fields still merge.",
              status: ["shipped"],
            },
            {
              feature: "vex init",
              description:
                "After 0.1.0, phase 1: one command adds VexCMS to an existing Next.js + Convex app. It never changes your existing Convex tables.",
              status: ["planned"],
            },
            {
              feature: "Plugin Launch",
              description:
                "After 0.1.0, phase 2: the extension points 0.1.0 ships become a supported plugin API for collections, fields, hooks, access rules and admin views. It launches with a plugin marketplace and a free agent plugin.",
              status: ["planned"],
            },
            {
              feature: "Form Builder, SEO Fields & Localization",
              description:
                "After 0.1.0, phase 3: forms for site visitors with generated validation and stored submissions; meta title, description, Open Graph image, canonical URL and redirects; per-field locale values with locale-aware drafts.",
              status: ["planned"],
            },
            {
              feature: "Brownfield Adoption",
              description:
                "After 0.1.0, phase 4: add VexCMS to an existing Convex app table by table, without migrating the data it already holds. Until then, the adoption guide covers adopting a table by hand: https://docs.vexcms.dev/guides/adopt-existing-tables/",
              status: ["planned"],
            },
            {
              feature: "Scheduled Publishing",
              description:
                "After 0.1.0, phase 5 (ordered by the roadmap vote: https://github.com/ianyimi/vex/discussions/97): publish and unpublish at a set time, on Convex's scheduler.",
              status: ["planned"],
            },
            {
              feature: "TanStack Start Adapter",
              description:
                "After 0.1.0, phase 5 (ordered by the roadmap vote): the admin panel and the caching helpers on a second framework.",
              status: ["planned"],
            },
            {
              feature: "Outbound Webhooks",
              description:
                "After 0.1.0, phase 5 (ordered by the roadmap vote): notify other services when content changes.",
              status: ["planned"],
            },
            {
              feature: "API Keys & Team Management",
              description:
                "After 0.1.0, phase 5 (ordered by the roadmap vote): invite people, assign roles, and issue scoped keys for reading content from outside.",
              status: ["planned"],
            },
          ],
        },
        {
          blockType: BLOCK_SLUG_CTA,
          blockName: "CTA",
          id: "roadmap-cta",
          heading: "Scaffold it and see.",
          subheading:
            "One command gives you a Next.js app, a Convex deployment, auth, the admin panel, and a marketing site like this one. Seeded, editable, and yours.",
          actions: [
            { label: "Get started", href: "https://docs.vexcms.dev/guides/quickstart/" },
            { label: "View on GitHub", href: "https://github.com/ianyimi/vex" },
            { label: "Why Convex", href: "https://docs.convex.dev/realtime" },
          ],
        },
      ],
    },
  });
  if (existingRoadmapPage) {
    if (mode === "patch") {
      await update({ access: { bypass: true }, collection: TABLE_SLUG_PAGES, ctx, data: roadmapPageDoc, id: existingRoadmapPage._id });
      patched.push("page:roadmap");
    } else {
      skipped.push("page:roadmap");
    }
  } else {
    await create({ access: { bypass: true }, collection: TABLE_SLUG_PAGES, ctx, data: roadmapPageDoc, status: "published" });
    created.push("page:roadmap");
  }

  const [existingBrandPage] = await find({
    access: { bypass: true },
    collection: TABLE_SLUG_PAGES,
    ctx,
    withIndex: { name: "by_slug", range: (q) => q.eq("slug", "brand") },
  });
  const brandPageDoc: WithoutSystemFields<Doc<typeof TABLE_SLUG_PAGES>> = assignArrayItemIds({
    fields: pages.fields,
    data: {
      title: "Brand",
      slug: "brand",
      blocks: [
        {
          blockType: BLOCK_SLUG_HERO,
          blockName: "Hero",
          id: "brand-hero",
          variant: ["compact"],
          badgeText: "Brand",
          heading: "Logos, wordmark, and brand assets.",
          subheading:
            "The VexCMS wordmark and mark, in light and dark, plus 1024px PNG exports. Use them unmodified — don't recolor, stretch, or add effects.",
        },
        {
          blockType: BLOCK_SLUG_CTA,
          blockName: "Call to Action",
          id: "brand-downloads",
          heading: "Download",
          subheading: "SVG for print and the web, PNG for everything else.",
          actions: [
            { label: "Logo (light), SVG", href: "/brand/vexcms-logo-light.svg" },
            { label: "Logo (dark), SVG", href: "/brand/vexcms-logo-dark.svg" },
            { label: "Mark only, SVG", href: "/brand/vexcms-mark.svg" },
            { label: "Logo (light), PNG", href: "/brand/vexcms-logo-light.png" },
            { label: "Logo (dark), PNG", href: "/brand/vexcms-logo-dark.png" },
            { label: "Mark only, PNG", href: "/brand/vexcms-mark.png" },
            { label: "Mark only, 240px PNG", href: "/brand/vexcms-mark-240.png" },
          ],
        },
      ],
    },
  });
  if (existingBrandPage) {
    if (mode === "patch") {
      await update({ access: { bypass: true }, collection: TABLE_SLUG_PAGES, ctx, data: brandPageDoc, id: existingBrandPage._id });
      patched.push("page:brand");
    } else {
      skipped.push("page:brand");
    }
  } else {
    await create({ access: { bypass: true }, collection: TABLE_SLUG_PAGES, ctx, data: brandPageDoc, status: "published" });
    created.push("page:brand");
  }

  const [existingAccessibilityPage] = await find({
    access: { bypass: true },
    collection: TABLE_SLUG_PAGES,
    ctx,
    withIndex: { name: "by_slug", range: (q) => q.eq("slug", "accessibility") },
  });
  const accessibilityPageDoc: WithoutSystemFields<Doc<typeof TABLE_SLUG_PAGES>> =
    assignArrayItemIds({
      fields: pages.fields,
      data: {
        title: "Accessibility",
        slug: "accessibility",
        blocks: [
          {
            blockType: BLOCK_SLUG_HERO,
            blockName: "Hero",
            id: "accessibility-hero",
            variant: ["compact"],
            badgeText: "Accessibility",
            heading: "VexCMS aims for WCAG 2.2 AA, plus a stronger focus indicator.",
            subheading:
              "This page states our conformance target, how we test it, and every known gap, so you always know exactly where this site stands.",
          },
          {
            blockType: BLOCK_SLUG_FAQ,
            blockName: "FAQ",
            id: "accessibility-faq",
            heading: "Accessibility FAQ",
            subheading: "",
            supportLink: "",
            items: [
              {
                question: "What's the conformance target?",
                answer: [
                  paragraph(
                    "WCAG 2.2 Level AA in full — every Level A and AA success criterion — plus 2.4.13 Focus Appearance, which is normally a Level AAA criterion. We hold the focus indicator to that AAA bar everywhere on this site.",
                  ),
                ],
              },
              {
                question: "How is this tested?",
                answer: [
                  paragraph(
                    "Automated: axe-core 4.14 (via Playwright, tagged for WCAG 2.2 A/AA), the Nu Html Checker, Lighthouse CI's accessibility category, and eslint-plugin-jsx-a11y. We also ran a full keyboard-only sweep of every page. A VoiceOver and 200%-zoom/reflow pass hasn't run yet; this statement will be updated once it has, with no date promised.",
                  ),
                ],
              },
              {
                question: "When was this last tested?",
                answer: [paragraph("2026-11-08.")],
              },
              {
                question: "What doesn't conform yet?",
                answer: [
                  paragraph(
                    "One: selecting, resizing, or choosing a table size in the richtext editor's image and table tools needs a pointer — there's no keyboard equivalent yet (WCAG 2.1.1 Keyboard, 2.5.7 Dragging Movements). Every other issue found during testing has been fixed.",
                  ),
                ],
              },
              {
                question: "Who do I contact about this?",
                answer: [
                  paragraph("Questions about accessibility or this page: hello@vexcms.dev."),
                ],
              },
            ],
          },
        ],
      },
    });
  if (existingAccessibilityPage) {
    if (mode === "patch") {
      await update({ access: { bypass: true }, collection: TABLE_SLUG_PAGES, ctx, data: accessibilityPageDoc, id: existingAccessibilityPage._id });
      patched.push("page:accessibility");
    } else {
      skipped.push("page:accessibility");
    }
  } else {
    await create({ access: { bypass: true }, collection: TABLE_SLUG_PAGES, ctx, data: accessibilityPageDoc, status: "published" });
    created.push("page:accessibility");
  }

  const [existingFoundingPage] = await find({
    access: { bypass: true },
    collection: TABLE_SLUG_PAGES,
    ctx,
    withIndex: { name: "by_slug", range: (q) => q.eq("slug", "founding") },
  });
  const foundingPageDoc: WithoutSystemFields<Doc<typeof TABLE_SLUG_PAGES>> = assignArrayItemIds({
    fields: pages.fields,
    data: {
      title: "Founding members",
      slug: "founding",
      blocks: [
        {
          blockType: BLOCK_SLUG_HERO,
          blockName: "Hero",
          id: "founding-hero",
          variant: ["compact"],
          badgeText: "Founding members",
          heading: "Back the project",
          subheading:
            "VexCMS is built and maintained by one developer. If you want to back that work directly — not wait for a feature, not negotiate a contract — this is the way to do it today.",
        },
        {
          blockType: BLOCK_SLUG_FOUNDING_CHECKOUT,
          blockName: "Founding checkout",
          id: "founding-checkout",
          heading: "Founding member",
          // LAWYER REVIEW: what founding membership sells
          subheading:
            "Priority on your bug reports until Pro launches, extra weight on your roadmap votes for good, and Pro free for your own projects when it launches.",
          buttonLabel: "Back as a founding member — $795",
          note: "One-time payment. Paddle, our merchant of record, runs the checkout and emails your receipt.",
          soldOutLabel:
            "Every founding seat is taken. Thank you to everyone who backed the project.",
          unavailableLabel: "The founding checkout isn't open yet.",
          errorLabel: "The checkout couldn't open. Please try again, or email business@vexcms.dev.",
          githubUsernameLabel: "GitHub username (optional)",
          githubUsernameHint:
            "So we can recognise your bug reports and count your roadmap votes as extra.",
          githubUsernameError: "That isn't a valid GitHub username.",
          consentLabel: "List me as a founding member in the VexCMS README.",
          displayNameLabel: "Display name (not your billing name)",
          successHeading: "Thank you for backing VexCMS",
          successBody:
            "Paddle has emailed your receipt. You can ask for a refund within 14 days, no questions asked.",
          optInHeading: "Your founding details",
          optInBody:
            "Add your GitHub username so your bug reports get priority and your roadmap votes carry extra weight, and choose whether to be listed in the README. Both are optional; opt out of the listing any time by emailing business@vexcms.dev.",
          optInButtonLabel: "Save",
          savedBody: "Saved. Thanks!",
          githubSavedLabel: "Bug reports from @{username} get priority.",
          pendingLabel: "Confirming purchase…",
          listedBody: "You're on the list. Your name appears at the next README update.",
          overCapBody:
            "The last founding seat sold just before your payment went through, so we've refunded it in full. Paddle emails you when the refund is processed.",
          items: [
            {
              question: "What do I get?",
              // LAWYER REVIEW: what founding membership sells
              answer: [
                paragraph(
                  "Until Pro launches, priority on your own bug reports: open them on GitHub as usual and we triage and fix them before others. Feature requests aren't bugs and get no priority — instead, your votes on roadmap and feature-request discussions carry extra weight, for as long as we hold those votes.",
                ),
                paragraph(
                  "Both work through the GitHub username you can enter before paying. When Pro launches, bug-report priority ends, your extra vote weight stays, and you get Pro free for your own projects.",
                ),
                paragraph("Founding member — $795, one time."),
                paragraph(
                  "Prices go up as the project reaches milestones. Limited to the first 30 founding seats, expandable to 50 later.",
                ),
              ],
            },
            {
              question: "What else comes with it?",
              // LAWYER REVIEW: goodwill Pro licence, not part of the purchase
              answer: [
                paragraph(
                  "Early access to Pro betas as they're built, and your name in the Founding members list in the VexCMS README if you opt in.",
                ),
                paragraph(
                  "When Pro launches (planned for 2027), founding members get a free Pro licence for their own projects, as a thank-you on top of what you pay for. It doesn't cover client work under the Agency tier or an enterprise contract — those are priced and handled separately.",
                ),
              ],
            },
            {
              question: "What are the terms?",
              // LAWYER REVIEW: back the project, not an investment
              answer: [
                bulletItem(
                  "This is a one-time payment. You never pay for founding membership again.",
                ),
                bulletItem("Refund within 14 days of purchase, no questions asked."),
                bulletItem(
                  "Our order process is conducted by our online reseller Paddle.com. Paddle.com is the merchant of record for all our orders and provides all customer service inquiries. Paddle's buyer terms (and its own 14-day refund right) apply to your purchase.",
                ),
                bulletItem(
                  "This is not an investment. There's no profit share, no equity, no return beyond founding membership itself — you're backing a project you want to see built, the way you'd back a creator's work anywhere else.",
                ),
                paragraph(
                  "The full ",
                  link({ url: "/terms", text: "terms" }),
                  " and ",
                  link({ url: "/refunds", text: "refund policy" }),
                  " apply.",
                ),
              ],
            },
            {
              question: "Will my name be listed?",
              // LAWYER REVIEW: listing consent
              answer: [
                paragraph(
                  "Only if you say yes. Tick the box above the button before paying and choose a display name — never your billing name — for the Founding members list in the VexCMS README. Change your mind any time: email ",
                  mailto("business@vexcms.dev"),
                  " and the name comes off at the next README update. A refund removes it too.",
                ),
              ],
            },
            {
              question: "Who do I contact?",
              answer: [
                paragraph(
                  "Questions about founding membership: ",
                  mailto("business@vexcms.dev"),
                  ".",
                ),
              ],
            },
          ],
        },
      ],
    },
  });
  if (existingFoundingPage) {
    if (mode === "patch") {
      await update({ access: { bypass: true }, collection: TABLE_SLUG_PAGES, ctx, data: foundingPageDoc, id: existingFoundingPage._id });
      patched.push("page:founding");
    } else {
      skipped.push("page:founding");
    }
  } else {
    await create({ access: { bypass: true }, collection: TABLE_SLUG_PAGES, ctx, data: foundingPageDoc, status: "published" });
    created.push("page:founding");
  }

  const [existingServicesPage] = await find({
    access: { bypass: true },
    collection: TABLE_SLUG_PAGES,
    ctx,
    withIndex: { name: "by_slug", range: (q) => q.eq("slug", "services") },
  });
  const servicesPageDoc: WithoutSystemFields<Doc<typeof TABLE_SLUG_PAGES>> = assignArrayItemIds({
    fields: pages.fields,
    data: {
      title: "Services",
      slug: "services",
      blocks: [
        {
          blockType: BLOCK_SLUG_HERO,
          blockName: "Hero",
          id: "services-hero",
          variant: ["compact"],
          badgeText: "Services",
          heading: "A marketing site on VexCMS, built by the person who builds VexCMS.",
          subheading:
            "I take on a small number of client builds alongside the open-source work: one fixed-price package, and everything else quoted case by case.",
        },
        {
          blockType: BLOCK_SLUG_FAQ,
          blockName: "FAQ",
          id: "services-faq",
          heading: "Services",
          subheading: "",
          supportLink: "",
          items: [
            {
              question: "What's in the package?",
              answer: [
                paragraph(
                  "A new VexCMS project built from the marketing-site template: schema design, collections for pages, blocks and media, a themed Next.js frontend, your content seeded, then handed over to you.",
                ),
              ],
            },
            {
              question: "What does it cost?",
              answer: [
                paragraph("$6,500, fixed price, for about 30 hours of work."),
                paragraph(
                  "Anything beyond that scope — extra pages, custom integrations, work outside the template — is quoted at $150–175 an hour before it starts.",
                ),
              ],
            },
            {
              question: "How do payment and sign-off work?",
              // LAWYER REVIEW: services payment and auto-acceptance
              answer: [
                bulletItem("50% when the agreement is signed, 50% on delivery."),
                bulletItem(
                  "After delivery you have 10 business days to sign off. If you haven't by then, the build counts as accepted.",
                ),
                bulletItem(
                  `Invoices come directly from ${LEGAL_ENTITY_NAME} through Stripe. Services aren't sold through Paddle and Paddle's terms don't apply to them; the agreement we sign governs the project.`,
                ),
              ],
            },
            {
              question: "What else do you take on?",
              answer: [
                paragraph(
                  "Internal tools, migrations from Payload, setting VexCMS up on an existing Convex app, and paid feature development. These are quoted case by case, after a conversation about scope; feature work is billed at the hourly rate.",
                ),
              ],
            },
            {
              question: "Who owns the code?",
              answer: [
                paragraph(
                  "Code written specifically for your project is yours. General improvements to VexCMS that come out of the work land in the open-source core or a free plugin, so everyone gets them.",
                ),
              ],
            },
          ],
        },
        {
          blockType: BLOCK_SLUG_CTA,
          blockName: "Call to Action",
          id: "services-cta",
          heading: "Start a project",
          subheading: "Tell me what you're building and when you need it.",
          actions: [{ label: "Email agency@vexcms.dev", href: "mailto:agency@vexcms.dev" }],
        },
      ],
    },
  });
  if (existingServicesPage) {
    if (mode === "patch") {
      await update({ access: { bypass: true }, collection: TABLE_SLUG_PAGES, ctx, data: servicesPageDoc, id: existingServicesPage._id });
      patched.push("page:services");
    } else {
      skipped.push("page:services");
    }
  } else {
    await create({ access: { bypass: true }, collection: TABLE_SLUG_PAGES, ctx, data: servicesPageDoc, status: "published" });
    created.push("page:services");
  }

  const policyDocs: WithoutSystemFields<Doc<typeof TABLE_SLUG_POLICIES>>[] = [
    {
      title: "Terms of service",
      slug: POLICY_SLUGS.terms,
      lastUpdated: POLICIES_LAST_UPDATED,
      description:
        "The terms for using vexcms.dev and buying founding membership, sold through Paddle as merchant of record.",
      body: termsBody,
    },
    {
      title: "Refund policy",
      slug: POLICY_SLUGS.refunds,
      lastUpdated: POLICIES_LAST_UPDATED,
      description:
        "Every purchase is refundable within 14 days, no questions asked. This page explains how to ask and what a refund ends.",
      body: refundsBody,
    },
    {
      title: "Privacy notice",
      slug: POLICY_SLUGS.privacy,
      lastUpdated: POLICIES_LAST_UPDATED,
      description:
        "What vexcms.dev, the CLI and deployed VexCMS sites collect, why, who receives it, how long it's kept, and your rights.",
      body: privacyBody,
    },
  ];
  for (const policyDoc of policyDocs) {
    const [existingPolicy] = await find({
      access: { bypass: true },
      collection: TABLE_SLUG_POLICIES,
      ctx,
      withIndex: { name: "by_slug", range: (q) => q.eq("slug", policyDoc.slug) },
    });
    if (existingPolicy) {
      if (mode === "patch") {
        await update({ access: { bypass: true }, collection: TABLE_SLUG_POLICIES, ctx, data: policyDoc, id: existingPolicy._id });
        patched.push(`policy:${policyDoc.slug}`);
      } else {
        skipped.push(`policy:${policyDoc.slug}`);
      }
    } else {
      await create({ access: { bypass: true }, collection: TABLE_SLUG_POLICIES, ctx, data: policyDoc, status: "published" });
      created.push(`policy:${policyDoc.slug}`);
    }
  }

  // ── Posts ──────────────────────────────────────────────────────────────
  // Seeded as a draft (Design Decision 21): published from the admin on D1
  // morning. Unlike `pages`, a draft-only row has no published twin to find,
  // so the locator cannot filter on `vex_status: "published"` the way the
  // page locators above do — collect by slug and prefer a non-draft row, the
  // same preference order `getBySlugPreview` already uses.
  const announcementRows = await find({
    access: { bypass: true },
    collection: TABLE_SLUG_POSTS,
    ctx,
    drafts: true,
    withIndex: { name: "by_slug", range: (q) => q.eq("slug", "vexcms-0-1-0") },
  });
  const existingAnnouncementPost =
    announcementRows.find((row) => row.vex_status !== "draft") ?? announcementRows[0];
  const announcementSeedStatus = "draft" as const;
  const announcementPostDoc: WithoutSystemFields<Doc<typeof TABLE_SLUG_POSTS>> = {
    title: "VexCMS 0.1.0",
    slug: "vexcms-0-1-0",
    excerpt:
      "PLACEHOLDER — replace before D1: VexCMS is Apache-2.0 licensed, built and maintained by one developer.",
    body: [
      { type: "h2", children: [{ text: "VexCMS 0.1.0" }] },
      { type: "p", children: [{ text: "VexCMS is Apache-2.0 licensed." }] },
      {
        type: "p",
        children: [
          {
            text: "PLACEHOLDER — replace before D1: the real announcement copy for this release goes here.",
          },
        ],
      },
      { type: "h2", children: [{ text: "What's next" }] },
      {
        type: "p",
        children: [
          {
            text: "Everything below is free and lands in the Apache-2.0 core. It ships in this order.",
          },
        ],
      },
      {
        type: "ol",
        children: [
          { type: "li", children: [{ text: "vex init" }] },
          { type: "li", children: [{ text: "Plugin launch" }] },
          { type: "li", children: [{ text: "Form builder, SEO fields and localization" }] },
          { type: "li", children: [{ text: "Brownfield adoption" }] },
          {
            type: "li",
            children: [{ text: "Voted features, in the order the roadmap vote sets" }],
          },
        ],
      },
      { type: "h2", children: [{ text: "Who builds this" }] },
      {
        type: "p",
        children: [
          {
            text:
              "VexCMS is built and maintained by one developer, @ianyimi (https://github.com/ianyimi), " +
              "in their free time. New issues are triaged within a week; how fast a fix lands depends " +
              "on its severity and on sponsorship.",
          },
        ],
      },
      { type: "h2", children: [{ text: "Follow" }] },
      {
        type: "p",
        children: [
          {
            text:
              "Release emails: one email per release, nothing else — subscribe at " +
              "https://buttondown.com/vexcms.",
          },
        ],
      },
    ],
  };
  // D1 publish guard: `reinit` reconciles every other seeded document
  // unconditionally, but once an admin has published this post from the
  // panel, blind-patching it back to this file's hard-coded `draft` status
  // would silently unpublish the live announcement and overwrite its real
  // body with this skeleton. Only skip when the LOCATED row is the
  // published twin (`existingAnnouncementPost.vex_status !== "draft"`,
  // same predicate the locator above uses) and this file still says
  // `draft` — the inverse (seed flips to `"published"` on D1, cross-spec
  // decision 1) is allowed to patch through normally.
  const announcementPublishedInAdmin =
    existingAnnouncementPost !== undefined && existingAnnouncementPost.vex_status !== "draft";
  if (existingAnnouncementPost) {
    if (mode === "patch") {
      if (announcementPublishedInAdmin && announcementSeedStatus === "draft") {
        skipped.push("post:vexcms-0-1-0 (published in admin; seed is draft)");
      } else if (announcementPublishedInAdmin) {
        await update({ access: { bypass: true }, collection: TABLE_SLUG_POSTS, ctx, data: announcementPostDoc, id: existingAnnouncementPost._id });
        patched.push("post:vexcms-0-1-0");
      } else {
        // `update()` unconditionally rejects a draft-status row ("use
        // versions.saveDraft to edit it" — `update/server.ts`); the
        // announcement is still a draft pre-D1, so patching it goes
        // through `saveDraft` instead.
        await saveDraft({
          access: { bypass: true },
          collection: TABLE_SLUG_POSTS,
          config,
          ctx,
          data: announcementPostDoc,
          id: existingAnnouncementPost._id,
        });
        patched.push("post:vexcms-0-1-0");
      }
    } else {
      skipped.push("post:vexcms-0-1-0");
    }
  } else {
    await create({
      access: { bypass: true },
      collection: TABLE_SLUG_POSTS,
      ctx,
      data: announcementPostDoc,
      status: announcementSeedStatus,
    });
    created.push("post:vexcms-0-1-0");
  }

  // ── Testimonials ──────────────────────────────────────────────────────
  // 200 deterministic rows, insert-if-missing as a single batch (checked by
  // total count) — there is no natural per-row identifier to reconcile
  // against, so re-running never touches this section once seeded. Mirrors
  // `apps/test`'s testimonials section: `source` rotates through all 4
  // values, `rating` 1-5, `featured`/`approved` each roughly 1 in 3,
  // `internalScore` spans 10-99 with every 4th row under 50 (the "Needs
  // Review" hidden-where preset). `contributorId` is only set when the
  // `user` table already has rows — www seeds before the first sign-in, so
  // it can be empty and this must never throw.
  const existingTestimonials = await find({ access: { bypass: true }, collection: TABLE_SLUG_TESTIMONIALS, ctx, limit: 1 });
  if (existingTestimonials.length > 0) {
    skipped.push("testimonials (already seeded)");
  } else {
    const contributors = await find({ access: { bypass: true }, collection: TABLE_SLUG_USERS, ctx, limit: 3 });
    const sources = Object.values(TESTIMONIAL_SOURCES);
    const companies = [
      "Northwind",
      "Acme Robotics",
      "Globex",
      "Initech",
      "Umbrella Labs",
      "Hooli",
      "Soylent",
      "Stark Industries",
    ];
    const names = [
      "Alex Rivera",
      "Jordan Lee",
      "Sam Patel",
      "Morgan Chen",
      "Taylor Brooks",
      "Casey Nguyen",
      "Riley Okafor",
      "Jamie Fischer",
      "Drew Tanaka",
      "Avery Costa",
    ];
    for (let i = 0; i < 200; i++) {
      const name = names[i % names.length];
      await create({
        access: { bypass: true },
        collection: TABLE_SLUG_TESTIMONIALS,
        ctx,
        data: {
          customerName: `${name} ${i}`,
          company: companies[i % companies.length],
          quote: `Testimonial #${i} — switching to VexCMS cut our admin workflow time dramatically.`,
          rating: (i % 5) + 1,
          source: [sources[i % sources.length]],
          featured: i % 3 === 0,
          approved: i % 3 !== 1,
          contributorId:
            contributors.length > 0 ? [contributors[i % contributors.length]._id] : undefined,
          internalScore: 10 + ((i * 7) % 90),
        },
      });
    }
    created.push("testimonials x200");
  }

  // ── Products ─────────────────────────────────────────────────────────
  // 10 deterministic rows, insert-if-missing as a single batch. Exercises
  // every field type the collection declares (`date`, `color`, `url`,
  // `email`, `json`, `group`, `array`): `status` rotates through all 3
  // values, `archived` true for every 5th row (hidden from the Catalog/
  // Pricing preset views), `highlights`/`specs`/`metadata` populated so the
  // Fields tab has real nested data to show.
  const existingProducts = await find({ access: { bypass: true }, collection: TABLE_SLUG_PRODUCTS, ctx, limit: 1 });
  if (existingProducts.length > 0) {
    skipped.push("products (already seeded)");
  } else {
    const productStatuses = Object.values(PRODUCT_STATUSES);
    const productNames = [
      "Launchpad",
      "Pulse",
      "Nimbus",
      "Forge",
      "Beacon",
      "Relay",
      "Atlas",
      "Cascade",
      "Vertex",
      "Horizon",
    ];
    const baseLaunchedOn = new Date("2024-01-08T00:00:00Z").getTime();
    for (let i = 0; i < 10; i++) {
      const productName = productNames[i];
      const slug = productName.toLowerCase();
      await create({
        access: { bypass: true },
        collection: TABLE_SLUG_PRODUCTS,
        ctx,
        data: assignArrayItemIds({
          fields: products.fields,
          data: {
            name: productName,
            tagline: `${productName} keeps your ${i % 2 === 0 ? "team" : "pipeline"} moving.`,
            description: `${productName} is a demo catalog entry seeded to exercise every field type the products collection declares — ${slug}.`,
            status: [productStatuses[i % productStatuses.length]],
            archived: i % 5 === 0,
            price: 19 + i * 10,
            launchedOn: baseLaunchedOn + i * 15 * 24 * 60 * 60 * 1000,
            website: `https://products.vexcms.dev/${slug}`,
            supportEmail: `support+${slug}@vexcms.dev`,
            brandColor: `oklch(${(60 + i * 2) % 100}% 0.18 ${(i * 36) % 360})`,
            highlights: [
              {
                id: `${slug}-h1`,
                title: "Fast setup",
                detail: `${productName} ships with sane defaults.`,
              },
              {
                id: `${slug}-h2`,
                title: "Scales with you",
                detail: `${productName} grows from one team to many.`,
              },
            ],
            specs: { sku: `SKU-${1000 + i}`, weightGrams: 100 + i * 50 },
            metadata: { tier: productStatuses[i % productStatuses.length], seedIndex: i },
          },
        }),
      });
    }
    created.push("products x10");
  }

  // ── Leads ────────────────────────────────────────────────────────────
  // 60 deterministic rows, insert-if-missing as a single batch. `source`
  // rotates through all 4 values, `status` through all 5, `score` spans
  // 0-100 with every 4th row at 80+ (the "Hot Leads" hidden-where preset),
  // `subscribed` true for roughly 1 in 3 (the "Newsletter" preset).
  const existingLeads = await find({ access: { bypass: true }, collection: TABLE_SLUG_LEADS, ctx, limit: 1 });
  if (existingLeads.length > 0) {
    skipped.push("leads (already seeded)");
  } else {
    const leadSources = Object.values(LEAD_SOURCES);
    const leadStatuses = Object.values(LEAD_STATUSES);
    const companies = [
      "Northwind",
      "Acme Robotics",
      "Globex",
      "Initech",
      "Umbrella Labs",
      "Hooli",
      "Soylent",
      "Stark Industries",
      "Wayne Enterprises",
      "Cyberdyne",
    ];
    const names = [
      "Blake Harmon",
      "Noa Feldman",
      "Priya Shah",
      "Lena Ortiz",
      "Mateo Diaz",
      "Sora Kim",
      "Theo Novak",
      "Yuki Sato",
      "Imani Clarke",
      "Rafael Costa",
    ];
    const baseFollowUpOn = new Date("2024-02-01T00:00:00Z").getTime();
    for (let i = 0; i < 60; i++) {
      const name = names[i % names.length];
      const company = companies[i % companies.length];
      await create({
        access: { bypass: true },
        collection: TABLE_SLUG_LEADS,
        ctx,
        data: {
          fullName: `${name} ${i}`,
          company,
          email: `${name.toLowerCase().replace(" ", ".")}${i}@${company.toLowerCase().replace(/\s+/g, "")}.example`,
          source: [leadSources[i % leadSources.length]],
          status: [leadStatuses[i % leadStatuses.length]],
          score: i % 4 === 0 ? 80 + (i % 20) : (i * 13) % 80,
          internalNotes: `Lead #${i} — follow up after the ${leadStatuses[i % leadStatuses.length]} touchpoint.`,
          followUpOn: baseFollowUpOn + i * 7 * 24 * 60 * 60 * 1000,
          subscribed: i % 3 === 0,
        },
      });
    }
    created.push("leads x60");
  }

  return { created, patched, skipped };
}

/**
 * Seed a deployment, inserting only what is missing.
 *
 * This is what a fresh scaffold runs. It deliberately does NOT update a
 * document that already exists, so it can never clobber an editor's work —
 * which also means editing this file does nothing to an already-seeded
 * deployment. Use `reinit` for that.
 *
 * Run from terminal: `pnpm seed` (`npx convex run seed:init`)
 */
export const init = vexInternalMutation({
  args: {},
  handler: async (ctx) => runSeed(ctx, "insert"),
});

/**
 * Re-seed a deployment, reconciling every seeded document in place.
 *
 * Same content as `init`, but an existing document is patched instead of
 * skipped, so this file becomes the source of truth for seeded content and a
 * content change ships by editing it and re-running. Nothing is deleted and
 * nothing is duplicated: documents are matched on name or slug, so ids,
 * relationships pointing at them, and any field this file does not set all
 * survive.
 *
 * This overwrites admin-panel edits to the fields seeded here. That is the
 * intended behaviour — it is a reconcile, not a merge.
 *
 * Run from terminal: `pnpm seed:reinit` (`npx convex run seed:reinit`)
 */
export const reinit = vexInternalMutation({
  args: {},
  handler: async (ctx) => runSeed(ctx, "patch"),
});
