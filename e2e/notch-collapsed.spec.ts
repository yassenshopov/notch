import { expect, test } from "./fixtures/test"

test.describe("collapsed notch shell", () => {
  test("loads notch window without desktop hash", async ({ page }) => {
    await page.goto("/")
    await expect(page.getByTestId("notch-root")).toBeVisible({ timeout: 20_000 })
  })
})