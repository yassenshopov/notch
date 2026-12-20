import type { Page } from "@playwright/test"
import { MOBILE_MORE_PANELS } from "../src/components/mobile/MobileMoreSheet"
import { MOBILE_PRIMARY_PANELS } from "../src/components/mobile/MobileTabBar"
import type { NotchPanel } from "../src/lib/panel-routing"
import { expect, test } from "./fixtures/test"

async function selectMorePanel(page: Page, panel: NotchPanel) {
  await page.getByTestId("mobile-more-trigger").click()
  const sheet = page.getByTestId("mobile-more-sheet")
  await expect(sheet).toBeVisible()
  const target = page.getByTestId(`mobile-more-${panel}`)
  await expect(target).toBeVisible()
  await target.click({ force: true, timeout: 15_000 })
  await expect(sheet).toBeHidden()
  await expect(page.getByTestId("mobile-main")).toHaveAttribute("data-active-panel", panel)
  await expect(page.getByTestId("panel-root")).toHaveAttribute("data-panel", panel)
}

test.describe("mobile shell", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/#/mobile/overview")
    await expect(page.getByTestId("mobile-app")).toBeVisible()
  })

  for (const panel of MOBILE_PRIMARY_PANELS) {
    test(`tab bar opens ${panel}`, async ({ page }) => {
      await page.getByTestId(`mobile-tab-${panel}`).click()
      await expect(page.getByTestId("mobile-main")).toHaveAttribute("data-active-panel", panel)
      await expect(page.getByTestId("panel-root")).toHaveAttribute("data-panel", panel)
    })
  }

  test("more sheet opens every overflow panel", async ({ page }) => {
    test.setTimeout(120_000)
    for (const panel of MOBILE_MORE_PANELS) {
      await selectMorePanel(page, panel)
      await page.getByTestId("mobile-tab-overview").click()
      await expect(page.getByTestId("mobile-main")).toHaveAttribute("data-active-panel", "overview")
    }
  })

  const MOBILE_ROUTE_PANELS = [...MOBILE_PRIMARY_PANELS, ...MOBILE_MORE_PANELS]

  for (const panel of MOBILE_ROUTE_PANELS) {
    test(`deep-link opens ${panel} from hash`, async ({ page }) => {
      await page.goto(`/#/mobile/${panel}`)
      await expect(page.getByTestId("mobile-main")).toHaveAttribute("data-active-panel", panel)
      await expect(page.getByTestId("panel-root")).toHaveAttribute("data-panel", panel)
    })
  }
})