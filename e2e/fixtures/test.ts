import path from "node:path"
import { test as base } from "@playwright/test"

export const test = base.extend({
  context: async ({ context }, use) => {
    await context.addInitScript({
      path: path.join(import.meta.dirname, "notch-bridge.init.js"),
    })
    await use(context)
  },
})

export { expect } from "@playwright/test"