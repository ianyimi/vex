import { authSchema } from "@convex/auth/schema"
import { betterAuthCollections } from "@vexcms/better-auth/client"
import { defineConfig } from "@vexcms/core"
import { uploadFile } from "@vexcms/file-storage-convex/client"
import { plateEditor } from "@vexcms/richtext-plate"

import { access } from "~/auth/access"
import {
  images,
  posts, // Example: posts
  users,
} from "~/vexcms/collections"

/**
 * VexCMS client-safe configuration for this project.
 *
 * Registers the admin sidebar layout and every collection, global, and
 * media collection. Add collections/globals here as you define them —
 * `vex dev` / `vex generate` derive the Convex schema and TypeScript types
 * from this file, and the browser imports it directly via
 * `VexConfigProvider`, so nothing here may reach a server SDK or an
 * environment variable.
 *
 * @see defineConfig in @vexcms/core
 * @see ./vex.config.server for the auth adapter and storage adapter wiring
 */
const vexConfig = defineConfig({
  access,
  authCollections: betterAuthCollections(authSchema),
  // Editor for every `richtext()` field. Without one, a richtext field shows a config error in the admin.
  editor: plateEditor(),
  admin: {
    sidebar: {
      side: "right",
    },
  },
  storage: {
    clientUploads: { convex: uploadFile },
  },
  collections: [
    users,
    posts, // Example: posts
  ],
  mediaCollections: [images],
})

export default vexConfig
