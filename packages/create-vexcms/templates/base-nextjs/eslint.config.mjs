import convexPlugin from "@convex-dev/eslint-plugin"
import nextCoreWebVitals from "eslint-config-next/core-web-vitals"
import importX from "eslint-plugin-import-x"
import jsxA11y from "eslint-plugin-jsx-a11y"
import perfectionist from "eslint-plugin-perfectionist"
import tseslint from "typescript-eslint"

const convexConfig = convexPlugin.configs.recommended[0]
const convexRules = convexConfig.rules

/**
 * Promotes one `jsx-a11y/flatConfigs.recommended` rule entry's severity to
 * `"error"`, keeping its options. Rules the preset ships `"off"` stay off.
 *
 * @param config - `"off"` | `"warn"` | `"error"` | `[severity, ...options]`.
 * @returns The same shape at `"error"`, or `"off"` unchanged.
 */
function promoteToError(config) {
  if (config === "off" || (Array.isArray(config) && config[0] === "off")) {
    return "off"
  }
  if (Array.isArray(config)) {
    return ["error", ...config.slice(1)]
  }
  return "error"
}

/**
 * Every `jsx-a11y` recommended rule with its own options, blocking instead of
 * warning. `label-has-for` stays off: it is deprecated and double-reports what
 * `label-has-associated-control` already checks.
 */
const jsxA11yConfig = {
  files: ["**/*.tsx"],
  rules: {
    ...Object.fromEntries(
      Object.entries(jsxA11y.flatConfigs.recommended.rules).map(([rule, config]) => [
        rule,
        promoteToError(config),
      ]),
    ),
    "jsx-a11y/label-has-for": "off",
  },
}

export const defaultESLintIgnores = [
  "**/.temp",
  "**/.git",
  "**/.hg",
  "**/.pnp.*",
  "**/.svn",
  "**/.next",
  "**/.open-next",
  "**/.sst",
  "**/playwright.config.ts",
  "**/vitest.config.ts",
  "**/tsconfig.tsbuildinfo",
  "**/README.md",
  "**/eslint.config.js",
  "**/dist/",
  "**/.yarn/",
  "**/build/",
  "**/node_modules/",
  "**/temp/",
  "**/registry/",
  "**/public/",
  "**/convex/_generated/",
  "**/.source/",
  "**/sst.config.ts",
  "**/sst.workflow.ts",
]

export default tseslint.config(
  {
    ignores: defaultESLintIgnores,
  },
  ...nextCoreWebVitals,
  perfectionist.configs["recommended-natural"],
  {
    extends: [
      ...tseslint.configs.recommended,
      ...tseslint.configs.recommendedTypeChecked,
      ...tseslint.configs.stylisticTypeChecked,
    ],
    files: ["**/*.ts", "**/*.tsx"],
    plugins: {
      "import-x": importX,
    },
    rules: {
      "@typescript-eslint/array-type": "off",
      "@typescript-eslint/ban-tslint-comment": "off",
      "@typescript-eslint/consistent-type-definitions": "off",
      "@typescript-eslint/consistent-type-imports": [
        "warn",
        { fixStyle: "inline-type-imports", prefer: "type-imports" },
      ],
      "@typescript-eslint/no-misused-promises": [
        "error",
        { checksVoidReturn: { attributes: false } },
      ],
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^(_|ignore)",
          destructuredArrayIgnorePattern: "^_",
          varsIgnorePattern: "^_",
        },
      ],
      "@typescript-eslint/require-await": "off",
      "@typescript-eslint/unbound-method": "off",

      curly: ["warn", "all"],
      "import-x/no-duplicates": "warn",
      "import-x/prefer-default-export": "off",
      "no-console": "off",
      // Allow default exports for Next.js
      "no-restricted-exports": "off",
      "no-underscore-dangle": "off",
      "no-useless-escape": "warn",

      "object-shorthand": "warn",

      "perfectionist/sort-imports": "warn",
      "perfectionist/sort-interfaces": "warn",
      "perfectionist/sort-intersection-types": "warn",
      // Perfectionist sorting configuration (from PayloadCMS)
      "perfectionist/sort-jsx-props": "warn",
      "perfectionist/sort-modules": "warn",
      "perfectionist/sort-named-imports": "warn",
      "perfectionist/sort-object-types": "warn",
      "perfectionist/sort-objects": [
        "off",
        {
          customGroups: [
            {
              elementNamePattern: "^(_id|id|name|slug|type)$",
              groupName: "top",
            },
          ],
          groups: ["top", "unknown"],
          order: "asc",
          partitionByComment: true,
          partitionByNewLine: true,
          type: "natural",
        },
      ],
      "perfectionist/sort-switch-case": "off",
      "perfectionist/sort-union-types": "warn",
    },
  },
  {
    // Disable rules for test files and config files
    files: ["src/test/**/*.js", "src/test/**/*.ts", "tests/**/*.ts", "*.config.js", "*.config.mjs"],
    rules: {
      "import/no-anonymous-default-export": "off",
    },
  },
  jsxA11yConfig,
  {
    // P-031: app Convex code goes through the bound vex server API
    // (`~/vexcms/api`), never raw `ctx.db`. A case that seems to need it is
    // raised with the developer first, then exempted here by file with a reason.
    files: ["convex/**/*.ts", "src/**/*.ts", "src/**/*.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          message: "Use the vex server API (~/vexcms/api: find/get/create/update/remove/normalizeId) instead of ctx.db (P-031).",
          selector: "MemberExpression[property.name='db'][object.name='ctx']",
        },
        {
          message: "Use the vex server API (~/vexcms/api: find/get/create/update/remove/normalizeId) instead of ctx.db (P-031).",
          selector: "MemberExpression[property.name='db'][object.type='MemberExpression'][object.property.name='ctx']",
        },
        {
          message: "Use the vex server API (~/vexcms/api: find/get/create/update/remove/normalizeId) instead of ctx.db (P-031).",
          selector: "VariableDeclarator[init.name='ctx'] > ObjectPattern > Property[key.name='db']",
        },
        {
          message: "Use the vex server API (~/vexcms/api: find/get/create/update/remove/normalizeId) instead of ctx.db (P-031).",
          selector: "VariableDeclarator[init.object.name='props'][init.property.name='ctx'] > ObjectPattern > Property[key.name='db']",
        },
        {
          message: "Use the vex server API (~/vexcms/api: find/get/create/update/remove/normalizeId) instead of ctx.db (P-031).",
          selector: "MemberExpression[computed=true][property.value='db']",
        },
      ],
    },
  },
  {
    languageOptions: {
      parserOptions: {
        ecmaVersion: "latest",
        project: "./tsconfig.json",
        sourceType: "module",
        tsconfigRootDir: import.meta.dirname,
      },
    },
    linterOptions: {
      reportUnusedDisableDirectives: "error",
    },
    settings: {
      // Workaround for ESLint flat config circular reference in diagnostics
      _internalSilentUse: true,
    },
  }
)
