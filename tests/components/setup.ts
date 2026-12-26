import React from "react"
import { cleanup } from "@testing-library/react"
import { afterEach, vi } from "vitest"
import { installNotchBridgeMock } from "../fixtures/electron-bridge-mock"

;(globalThis as typeof globalThis & { React: typeof React }).React = React

vi.mock("@iconify/react", () => ({
  Icon: ({ icon }: { icon?: string }) => React.createElement("span", { "data-icon": icon }),
  addIcon: () => {},
  addCollection: () => {},
  disableCache: () => {},
  enableCache: () => {},
}))

vi.mock("@clerk/react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@clerk/react")>()
  return {
    ...actual,
    useUser: () => ({ isLoaded: true, isSignedIn: false, user: null }),
    useSession: () => ({ isLoaded: true, session: null }),
    useAuth: () => ({ isLoaded: true, isSignedIn: false, userId: null }),
  }
})

installNotchBridgeMock()

afterEach(async () => {
  cleanup()
  await new Promise((resolve) => setTimeout(resolve, 0))
})

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

globalThis.ResizeObserver = ResizeObserverStub as typeof ResizeObserver

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: query.includes("prefers-color-scheme: dark"),
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
})