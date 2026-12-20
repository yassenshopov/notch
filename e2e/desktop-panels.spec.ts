import { DESKTOP_NAV_PANELS } from "../src/lib/panel-routing"
import { expect, test } from "./fixtures/test"

test.describe("desktop shell", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/#/desktop/overview")
    await expect(page.getByTestId("desktop-app")).toBeVisible()
  })

  for (const panel of DESKTOP_NAV_PANELS) {
    test(`renders ${panel} panel via sidebar`, async ({ page }) => {
      await page.getByTestId(`nav-${panel}`).click()
      await expect(page.getByTestId("desktop-main")).toHaveAttribute("data-active-panel", panel)
      await expect(page.getByTestId("panel-root")).toBeVisible()
      await expect(page.getByTestId("panel-root")).toHaveAttribute("data-panel", panel)
    })
  }

  for (const panel of DESKTOP_NAV_PANELS) {
    test(`deep-link opens ${panel} from hash`, async ({ page }) => {
      await page.goto(`/#/desktop/${panel}`)
      await expect(page.getByTestId("desktop-main")).toHaveAttribute("data-active-panel", panel)
      await expect(page.getByTestId("panel-root")).toHaveAttribute("data-panel", panel)
      await expect(page.getByTestId(`nav-${panel}`)).toHaveAttribute("aria-current", "page")
    })
  }

  test("command palette jumps to settings", async ({ page }) => {
    await page.keyboard.press("Control+k")
    const dialog = page.getByRole("dialog", { name: "Command palette" })
    await expect(dialog).toBeVisible()
    await dialog.getByPlaceholder("Search panels and actions…").fill("settings")
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("desktop-main")).toHaveAttribute("data-active-panel", "settings")
  })
})