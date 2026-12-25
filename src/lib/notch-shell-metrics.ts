import type { NotchForm, NotchPlacement } from "../config/settings"
import { collapsedContentDimensions } from "./notch-collapsed-size"

/** Match electron/notch-placement.cjs — expanded panel gutter beside the island */
export const EAR_PAD = 36

/** Gap between the pill and the display edge (floating capsule, not docked). */
export const SHELL_EDGE_INSET = 12

export function earPadsForPlacement(_edge: NotchPlacement["edge"], _form: NotchForm) {
  return { start: SHELL_EDGE_INSET, end: SHELL_EDGE_INSET }
}

export function collapsedShellSize(
  contentW: number,
  contentH: number,
  edge: NotchPlacement["edge"],
  form: NotchForm,
) {
  const sized = collapsedContentDimensions(
    form,
    Math.max(40, contentW),
    Math.max(24, contentH),
  )
  const w = sized.width
  const h = sized.height
  const pads = earPadsForPlacement(edge, form)
  const vertical = pads.start + pads.end
  if (edge === "left" || edge === "right") {
    return {
      shellW: h + vertical,
      shellH: w + pads.start + pads.end,
    }
  }
  return {
    shellW: w + pads.start + pads.end,
    shellH: h + vertical,
  }
}

/** Content box inset inside the collapsed OS window — keep in sync with shellSize(). */
export function collapsedShellPadding(
  _edge: NotchPlacement["edge"],
  _form: NotchForm,
) {
  const pad = SHELL_EDGE_INSET
  return { top: pad, right: pad, bottom: pad, left: pad }
}
