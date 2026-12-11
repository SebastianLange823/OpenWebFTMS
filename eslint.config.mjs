import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import boundaries from "eslint-plugin-boundaries";
import tseslint from "typescript-eslint";

const eslintConfig = [
  {
    ignores: [
      ".next/**",
      ".next-build/**",
      "out/**",
      "node_modules/**",
      "next-env.d.ts",
      "public/sw.js",
    ],
  },
  ...nextVitals,
  ...nextTs,
  {
    plugins: {
      boundaries,
    },
    settings: {
      "boundaries/include": ["src/**/*"],
      "boundaries/elements": [
        { type: "domain", pattern: "src/domain/**/*" },
        { type: "application", pattern: "src/application/**/*" },
        { type: "infrastructure", pattern: "src/infrastructure/**/*" },
        { type: "presentation", pattern: "src/presentation/**/*" },
        { type: "app", pattern: "src/app/**/*" },
      ],
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "boundaries/dependencies": [
        "error",
        {
          default: "disallow",
          policies: [
            {
              from: { element: { type: "domain" } },
              allow: [{ to: { element: { type: "domain" } } }],
            },
            {
              from: { element: { type: "application" } },
              allow: [
                { to: { element: { type: "domain" } } },
                { to: { element: { type: "application" } } },
              ],
            },
            {
              from: { element: { type: "infrastructure" } },
              allow: [
                { to: { element: { type: "domain" } } },
                { to: { element: { type: "application" } } },
                { to: { element: { type: "infrastructure" } } },
              ],
            },
            {
              from: { element: { type: "presentation" } },
              allow: [
                { to: { element: { type: "domain" } } },
                { to: { element: { type: "application" } } },
                { to: { element: { type: "presentation" } } },
              ],
            },
            {
              from: { element: { type: "app" } },
              allow: [
                { to: { element: { type: "domain" } } },
                { to: { element: { type: "application" } } },
                { to: { element: { type: "infrastructure" } } },
                { to: { element: { type: "presentation" } } },
                { to: { element: { type: "app" } } },
              ],
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/domain/**/*.ts", "src/domain/**/*.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["react", "react/*", "react-dom", "react-dom/*", "next", "next/*"],
              message: "ARCH-01: Domain layer must have zero React or Next.js dependencies.",
            },
          ],
        },
      ],
    },
  },
  ...tseslint.configs.recommended.map((config) => ({
    ...config,
    files: ["src/**/*.ts", "src/**/*.tsx"],
  })),
  {
    files: ["src/**/*.ts", "src/**/*.tsx"],
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
];

export default eslintConfig;
