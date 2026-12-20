import { describe, expect, it } from "vitest"

const modules = import.meta.glob("../../src/components/**/*.{tsx,ts}", {
  eager: false,
})

describe("component module graph", () => {
  for (const [path, loader] of Object.entries(modules)) {
    if (path.endsWith(".d.ts")) continue
    it(`loads ${path.replace("../../src/components/", "")}`, async () => {
      const mod = await loader()
      expect(mod).toBeTruthy()
    })
  }
})