import { expect, test as base } from "@playwright/test";

// Listen across tabs. Network errors are intentional in the offline scenarios.
export const test = base.extend<{ runtimeErrors: void }>({
  runtimeErrors: [
    async ({ context }, use) => {
      const errors: string[] = [];
      context.on("weberror", (event) => errors.push(String(event.error())));
      await use();
      expect(errors, "Uncaught browser exceptions").toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };
