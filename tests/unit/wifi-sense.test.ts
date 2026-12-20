import { describe, expect, it } from "vitest"
import {
  agentUrlFromMintHosts,
  authHeaders,
  defaultAgentUrlFromTailscale,
  wsUrlFromHttpBase,
} from "../../src/lib/wifi-sense"

describe("wifi sense URL helpers", () => {
  it("builds agent URLs from manual, LAN, then tailscale", () => {
    expect(defaultAgentUrlFromTailscale("100.64.0.2")).toBe("http://100.64.0.2:8765")
    expect(defaultAgentUrlFromTailscale("")).toBe("")
    expect(
      agentUrlFromMintHosts({
        manualUrl: "http://custom:9000",
        tailscaleIp: "100.0.0.1",
      }),
    ).toBe("http://custom:9000")
    expect(
      agentUrlFromMintHosts({ lanIp: "192.168.1.10", port: 8765, tailscaleIp: "100.0.0.1" }),
    ).toBe("http://192.168.1.10:8765")
    expect(agentUrlFromMintHosts({ tailscaleIp: "100.0.0.1", port: 8080 })).toBe(
      "http://100.0.0.1:8080",
    )
  })

  it("derives websocket URLs and auth headers", () => {
    expect(wsUrlFromHttpBase("http://pi.local:8765/")).toBe("ws://pi.local:8765/ws/live")
    expect(wsUrlFromHttpBase("https://secure.example/wifi")).toBe(
      "wss://secure.example/wifi/ws/live",
    )
    expect(authHeaders("  secret  ")).toEqual({ Authorization: "Bearer secret" })
    expect(authHeaders("")).toEqual({})
  })
})