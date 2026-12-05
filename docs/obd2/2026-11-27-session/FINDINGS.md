# OBD2 findings — Mazda 6 GH (audit v0.3.0)

**Vehicle:** VIN `JMZGH19F701192872` · **Adapter:** Android-Vlink · ELM327 v2.3 clone · **COM4 @ 38400** · CAN protocol 6.

**Decoder:** `0.3.0` · **Regenerate:** `npm run obd:decode` · **Tests:** `npm run obd:test`

Immutable raw captures live in `scripts/captures/`. Audit bundle: [`data/`](./data/) (includes `decoded_v2.json`). Next car session: [`NEXT_SESSION.md`](./NEXT_SESSION.md).

---

## Audit corrections (vs initial 27 Nov write-up)

| Topic | Before | After (v0.3.0) |
|--------|--------|----------------|
| Readiness “not complete” | Heated cat, EVAP, sec air listed as failed | **Unsupported** — not advertised on PID 0101 |
| PID 0141 | Copied 0101-style “continuous O₂ not ready” | **Malformed raw preserved** (`41 41 41…`) — not decoded |
| Mode 06 `46 00 80…` | O₂ threshold failure | **Supported-test bitmap** — no pass/fail |
| Multi-ECU | Merged token stream | **Separate masks** in `decoded_v2.json`; responder ID **unknown** (no ATH1) |
| Drive rate | “~0.55 s” | **~7.8 s mean** per full sample row (~0.128 Hz) |
| Distance | Stated as lap fact | **0.665 km estimated** (trapezoidal speed; no GPS) |
| Mode 0A | “No permanent codes” | **NO DATA** = unsupported / empty |
| 0131 | Odometer drift | **Per-module distance-since-clear**, not odometer |

---

## Session timeline (UTC)

| Time | Activity | Raw file |
|------|----------|----------|
| 18:31:55 | Baseline Mode 01 scan | `scan_20261127T183155Z.json` |
| 18:36:55 – 18:40:10 | Block lap drive log | `drive_20261127T183649Z.csv` |
| 18:46:20 | DTC + Mode 09 | `diag_20261127T184620Z.json` |
| 18:48:27 | Extended idle + Mode 06 | `safe_scan_20261127T184827Z.json` |
| Offline | Legacy merge | `decoded_master.json` |
| Offline | Audit re-decode | **`decoded_v2.json`** |

---

## DTC / MIL

| Check | Result |
|-------|--------|
| MIL | Off |
| Stored (03) | None |
| Pending (07) | None |
| Permanent (0A) | `NO DATA` — **not** confirmed zero |
| Freeze frame | No data |

---

## Readiness PID 0101 (preserved raw `41 01 00 07 61 00`)

| Category | Monitors |
|----------|----------|
| **Continuous complete since clear** | Misfire · Fuel system · Comprehensive component |
| **Supported non-continuous complete** | Catalyst · O2 sensor · O2 sensor heater |
| **Not advertised (not a fault)** | Heated catalyst · Evaporative system · Secondary air · A/C refrigerant · EGR/VVT |

Byte **B=0x07** on this ECU uses a documented quirk (bits 2–0 pattern when 6–4 clear) — raw bytes always stored.

**PID 0141:** raw `41 41 41 00 07 61` — **malformed** (duplicate ELM headers). No shifted decode. Fresh capture with **ATH1** required for per-ECU 0141.

---

## Multi-responder evidence (hypothesis — not confirmed IDs)

Legacy captures show **two distinct bitmaps** for the same PID request:

| Request | Mask A (example) | Advertised (hex) |
|---------|------------------|------------------|
| `0120` | `80018001` | 21, 30, 31, 40 |
| `0120` | `80159011` | 21, 2C, 2E, 30, 31, 34, 3C, 40 |
| `0140` | `FAD00000` | 41, 42, 43, 44, 45, 47, 49, 4A, 4C |
| `0140` | `C0800000` | 41, 42, 49 |

Second responder **may** be TCM — **unverified** until ATH1 capture. **Do not merge** masks or **0131** counters without `responderId`.

**0131 timeline:** 9806 km (early) → 11325 km (later) same evening; GPS-style lap ~0.67 km — treat as **separate module counters**, not odometer.

---

## Supported live signals (Notch tiles)

| PID | Signal | Status |
|-----|--------|--------|
| 010C | RPM | Supported |
| 010D | Speed | Supported |
| 0104 / 0105 / 0111 | Load / coolant / throttle | Supported |
| 0142 | ECU voltage | Supported |
| 0106 / 0107 / 0110 / 0103 | Trims / MAF / fuel state | Read on extended scan |
| 012F | Fuel level | **Not advertised** |

Regression-tested formulas: see `scripts/test_obd_decoder.py` (e.g. 010C `0B 10` → 708 rpm, 0142 `34 50` → 13.392 V).

---

## Mode 06

| Response | Interpretation |
|----------|----------------|
| `46 00 80 00 00 01` | Supported on-board monitor **bitmap** |
| `0601` multi-line | **Incomplete** framing — no sensor fault asserted |

---

## Drive analysis (`drive_20261127T183649Z.csv`)

| Metric | Value |
|--------|--------|
| Samples | 26 |
| Duration | 195 s |
| **Mean interval between rows** | **~7.84 s** |
| Effective row rate | **~0.128 Hz** |
| Max speed / RPM | 40 km/h · 2082 rpm |
| Estimated distance | **0.665 km** (trapezoidal; not GPS) |
| Coolant | 95°C → min 80°C → end 86°C — short lap; **no thermostat conclusion** |

Idle MAF ~2 g/s → fuel **estimate** ~0.66 L/h at AFR 14.7 (assumption-labeled in `decoded_v2.json`).

---

## What standard OBD still cannot provide (this car/dongle)

- Reliable tank % (`012F`)  
- Odometer via `0131`  
- Full CVN via Mode 09  
- Permanent DTCs / rich freeze frames  
- Mazda manufacturer PIDs (see [`../mazda-manufacturer-pids.md`](../mazda-manufacturer-pids.md))

---

## Data files in this folder

| File | Description |
|------|-------------|
| `decoded_v2.json` | **Primary audit decode** |
| `decoded_master.json` | Legacy (superseded) |
| `capture_manifest.json` | Index + decoder version |
| `scan_*.json`, `diag_*.json`, `safe_scan_*.json` | Raw JSON |
| `drive_*.csv`, `drive-2026-11-27-block.json` | Drive series |
| `mazda6-obd-session.json` | Notch Car UI snapshot |

Zip `docs/obd2/2026-11-27-session/data/` for handoff to another reviewer.