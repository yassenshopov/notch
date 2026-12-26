/** @vitest-environment jsdom */
import { render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { CarDataProvider } from "../../src/context/CarDataContext"
import { TimerEngineProvider } from "../../src/hooks/useTimerEngine"
import { NotchActivePanel } from "../../src/components/NotchActivePanel"
import { DESKTOP_NAV_PANELS, type NotchPanel } from "../../src/lib/panel-routing"
import { makeNotchActivePanelProps } from "../fixtures/notch-active-panel-props"

function PanelHarness({ panel }: { panel: NotchPanel }) {
  const body = (
    <TimerEngineProvider>
      <NotchActivePanel {...makeNotchActivePanelProps(panel)} layout="desktop" />
    </TimerEngineProvider>
  )
  if (panel === "car") {
    return <CarDataProvider carId="mazda6">{body}</CarDataProvider>
  }
  return body
}

describe("NotchActivePanel desktop smoke", () => {
  for (const panel of DESKTOP_NAV_PANELS) {
    it(`mounts ${panel} without throwing`, async () => {
      const view = render(<PanelHarness panel={panel} />)
      await waitFor(
        () => {
          const node = view.container.querySelector(`[data-panel="${panel}"]`)
          expect(node).toBeTruthy()
        },
        { timeout: 15_000 },
      )
      view.unmount()
    })
  }

  it("renders Today overview without onNavigatePanel", async () => {
    const props = makeNotchActivePanelProps("overview")
    delete (props as { onNavigatePanel?: (p: NotchPanel) => void }).onNavigatePanel
    render(<NotchActivePanel {...props} layout="compact" />)
    await waitFor(
      () => {
        expect(screen.queryByText(/desktop-only/i)).not.toBeInTheDocument()
        expect(screen.getByLabelText(/connection health/i)).toBeInTheDocument()
      },
      { timeout: 15_000 },
    )
  })
})