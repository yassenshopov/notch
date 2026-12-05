# OBD audit implementation report (2026-11-27)

Decoder **v0.3.0** · `npm run obd:test` **10 tests OK** · `npm run build` **OK**

## What changed

| Area | Change |
|------|--------|
| **P0 protocol** | `scripts/obd_lib/elm_parse.py`, `elm_session.py` — ATH1-ready queue, full `rawSerial`, per-frame `responderId` when headers present |
| **P0 readiness** | `decode_pid01` / `decode_pid41` — support vs complete vs unsupported; no “failed” for unadvertised monitors |
| **P0 Mode 06** | `46 00 80 00 00 01` → supported-test **bitmap**, not O₂ threshold failure |
| **P1 regression** | `scripts/test_obd_decoder.py` (unittest) — PID formulas, bitmaps, readiness, Mode 06, drive interval |
| **P1 re-decode** | `decoded_v2.json` + `capture_manifest.json` (raw captures unchanged) |
| **P1 capture** | `obd_capture_extended.py`, `obd_drive_log_v2.py` + npm `obd:capture`, `obd:drive` |
| **P2 Notch UI** | Readiness card: unsupported vs incomplete, ECU unknown, raw PID 0101 bytes |
| **P2 Mazda** | `docs/obd2/mazda-manufacturer-pids.md` research backlog only |

## Corrected findings (vs first FINDINGS.md)

1. **Multi-responder hypothesis** — Conflicting lines (`0120` `80 01 80 01` vs `80 15 90 11`, etc.) preserved separately in `decoded_v2.json` → `supportedPidBitmaps`. Identity **unknown** without ATH1 on legacy files.

2. **Readiness** — PID `0101` payload `00 07 61 00`: continuous complete (misfire, fuel, CCM); supported complete non-continuous: catalyst, O₂, O₂ heater; **not advertised** (not failed): heated cat, EVAP, sec air, A/C, EGR.

3. **PID 0141** — Legacy raw `41 41 41 00 07 61` marked **malformed** — no shifted-byte decode.

4. **Mode 06** — No pass/fail fault labels on incomplete frames; TID `0x00` bitmap documented.

5. **Drive sampling** — Mean row interval **~7.8 s** (0.128 Hz), not 0.55 s (that was per-PID sleep inside each row). Distance **0.665 km** = trapezoidal speed estimate, not GPS.

6. **0131** — Multiple values (9806 vs 11325 km) likely **per-module counters**, not odometer.

7. **Permanent DTCs** — Mode `0A` `NO DATA` = **unsupported or empty**, not confirmed zero.

## Artifacts for external review

| Path | Role |
|------|------|
| `scripts/captures/scan_*.json` | Immutable raw |
| `scripts/captures/diag_*.json` | Immutable raw |
| `scripts/captures/safe_scan_*.json` | Immutable raw |
| `scripts/captures/drive_*.csv` | Immutable raw |
| `scripts/captures/decoded_v2.json` | Audit decode |
| `scripts/captures/decoded_master.json` | Legacy decode (superseded) |
| `scripts/captures/capture_manifest.json` | File index |
| `docs/obd2/2026-11-27-session/data/*` | Archive copy for ChatGPT |
| `docs/obd2/2026-11-27-session/FINDINGS.md` | Human summary |
| `docs/obd2/2026-11-27-session/NEXT_SESSION.md` | Commands in car |

## Commands

```powershell
npm run obd:test
npm run obd:decode
python scripts/obd_capture_extended.py --dry-run
```

In car: see `NEXT_SESSION.md`.