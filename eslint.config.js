import base, { browser } from "@gumlark/blipit-config/eslint";

export default [
  ...base,
  browser,
  {
    files: ["packages/engine/**/*.ts", "packages/league/**/*.ts"],
    rules: {
      "no-restricted-properties": [
        "error",
        { object: "Math", property: "random" },
        { object: "Date", property: "now" },
      ],
      "no-restricted-imports": ["error", "react", "three"],
    },
  },
];
