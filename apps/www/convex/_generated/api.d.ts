/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as auth_anonymousUsers from "../auth/anonymousUsers.js";
import type * as auth_api from "../auth/api.js";
import type * as auth_db from "../auth/db.js";
import type * as auth_index from "../auth/index.js";
import type * as auth_options from "../auth/options.js";
import type * as auth_plugins_index from "../auth/plugins/index.js";
import type * as auth_rateLimits from "../auth/rateLimits.js";
import type * as auth_sessions from "../auth/sessions.js";
import type * as crons from "../crons.js";
import type * as footers from "../footers.js";
import type * as founding_checkout from "../founding/checkout.js";
import type * as founding_env from "../founding/env.js";
import type * as founding_ingest from "../founding/ingest.js";
import type * as founding_listing from "../founding/listing.js";
import type * as founding_lookup from "../founding/lookup.js";
import type * as founding_notify from "../founding/notify.js";
import type * as founding_paddleApi from "../founding/paddleApi.js";
import type * as founding_seats from "../founding/seats.js";
import type * as founding_validators from "../founding/validators.js";
import type * as headers from "../headers.js";
import type * as http from "../http.js";
import type * as images from "../images.js";
import type * as pages from "../pages.js";
import type * as policies from "../policies.js";
import type * as posts from "../posts.js";
import type * as seed from "../seed.js";
import type * as siteSettings from "../siteSettings.js";
import type * as telemetry_deleteTelemetryProject from "../telemetry/deleteTelemetryProject.js";
import type * as telemetry_deriveTelemetryProject from "../telemetry/deriveTelemetryProject.js";
import type * as telemetry_ingest from "../telemetry/ingest.js";
import type * as telemetry_rateLimits from "../telemetry/rateLimits.js";
import type * as telemetry_validators from "../telemetry/validators.js";
import type * as theme from "../theme.js";
import type * as vex from "../vex.js";
import type * as vex_firstUser from "../vex/firstUser.js";
import type * as vex_globals from "../vex/globals.js";
import type * as vex_media from "../vex/media.js";
import type * as vex_versions from "../vex/versions.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  "auth/anonymousUsers": typeof auth_anonymousUsers;
  "auth/api": typeof auth_api;
  "auth/db": typeof auth_db;
  "auth/index": typeof auth_index;
  "auth/options": typeof auth_options;
  "auth/plugins/index": typeof auth_plugins_index;
  "auth/rateLimits": typeof auth_rateLimits;
  "auth/sessions": typeof auth_sessions;
  crons: typeof crons;
  footers: typeof footers;
  "founding/checkout": typeof founding_checkout;
  "founding/env": typeof founding_env;
  "founding/ingest": typeof founding_ingest;
  "founding/listing": typeof founding_listing;
  "founding/lookup": typeof founding_lookup;
  "founding/notify": typeof founding_notify;
  "founding/paddleApi": typeof founding_paddleApi;
  "founding/seats": typeof founding_seats;
  "founding/validators": typeof founding_validators;
  headers: typeof headers;
  http: typeof http;
  images: typeof images;
  pages: typeof pages;
  policies: typeof policies;
  posts: typeof posts;
  seed: typeof seed;
  siteSettings: typeof siteSettings;
  "telemetry/deleteTelemetryProject": typeof telemetry_deleteTelemetryProject;
  "telemetry/deriveTelemetryProject": typeof telemetry_deriveTelemetryProject;
  "telemetry/ingest": typeof telemetry_ingest;
  "telemetry/rateLimits": typeof telemetry_rateLimits;
  "telemetry/validators": typeof telemetry_validators;
  theme: typeof theme;
  vex: typeof vex;
  "vex/firstUser": typeof vex_firstUser;
  "vex/globals": typeof vex_globals;
  "vex/media": typeof vex_media;
  "vex/versions": typeof vex_versions;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
};
