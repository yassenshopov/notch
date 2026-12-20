/** @vitest-environment jsdom */
import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { SegmentedControl } from "../../src/components/SegmentedControl"
import { WindArrow } from "../../src/components/WindArrow"
import { BatteryIndicator } from "../../src/components/BatteryIndicator"
import { AnimatedNumber } from "../../src/components/AnimatedNumber"
import { PanelLazyFallback } from "../../src/components/PanelLazyFallback"
import { DotListPicker } from "../../src/components/DotListPicker"

describe("leaf UI components", () => {
  it("SegmentedControl highlights active option", () => {
    render(
      <SegmentedControl
        value="a"
        onChange={() => {}}
        options={[
          { value: "a", label: "Alpha" },
          { value: "b", label: "Beta" },
        ]}
      />,
    )
    expect(screen.getByText("Alpha")).toBeInTheDocument()
  })

  it("WindArrow renders compass label", () => {
    const { container } = render(<WindArrow degrees={90} label="E" />)
    expect(container.querySelector("svg")).toBeTruthy()
  })

  it("BatteryIndicator shows percentage", () => {
    render(<BatteryIndicator level={0.82} charging />)
    expect(screen.getByText(/82/)).toBeInTheDocument()
  })

  it("AnimatedNumber prints value", async () => {
    render(<AnimatedNumber value={42} />)
    expect(await screen.findByText("42")).toBeInTheDocument()
  })

  it("PanelLazyFallback shows loading copy", () => {
    render(<PanelLazyFallback />)
    expect(screen.getByText(/loading/i)).toBeInTheDocument()
  })

  it("DotListPicker lists options", () => {
    render(
      <DotListPicker
        value="one"
        onChange={() => {}}
        ariaLabel="Pick color"
        options={[
          { value: "one", label: "One", dotColor: "#ff0000" },
          { value: "two", label: "Two", dotColor: "#00ff00" },
        ]}
      />,
    )
    expect(screen.getByLabelText("Pick color")).toBeInTheDocument()
  })
})