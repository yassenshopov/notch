# Next physical session — Mazda 6 + Android-Vlink

**Read-only only.** No DTC clear, actuator tests, security access, or bus writes. One process on **COM4 @ 38400** (close phone apps using the dongle).

## Prerequisites

```powershell
pip install pyserial
cd C:\Users\yasse\Documents\Github_Repos\notch
```

Pair **Android-Vlink** in Windows Bluetooth. Confirm outgoing COM port (historically **COM4**, not COM5).

## 1. Link check (parked, ignition ON)

```powershell
python scripts/obd_probe.py COM4
```

Expect ELM327 identity and `0100` / `010C` responses.

## 2. Extended stationary capture (~5–10 min)

ATH1 headers enabled; per-responder PID inventory; DTCs; Mode 09; Mode 06 bitmaps.

```powershell
python scripts/obd_capture_extended.py COM4
```

**Output:** `scripts/captures/<UTC-stamp>/`

- `responses.jsonl` — full raw serial per command  
- `decoded.json` — structured decode (decoder **0.3.0**)  
- `summary.md` — short report (VIN redacted in text)

## 3. Drive log (20–30 min, normal driving)

Passenger starts if possible; driver focuses on road.

```powershell
python scripts/obd_drive_log_v2.py COM4 --seconds 1800 --countdown 5
```

Fast loop: RPM, speed, pedal (~max adapter throughput). Coolant/voltage ~5 s; trims/MAF ~2 s.

**Output:** same stamp folder pattern — `drive_timeseries.csv`, `responses.jsonl`, `drive_meta.json` (measured Hz).

Legacy single-rate logger still available:

```powershell
python scripts/obd_log.py COM4 --seconds 240 --countdown 5
```

## 4. Optional focused passes

```powershell
python scripts/obd_diag.py COM4
python scripts/obd_safe_scan.py COM4
```

Prefer **`obd_capture_extended.py`** for new work; legacy JSON remains for comparison.

## 5. Offline merge (at home, no car)

```powershell
npm run obd:test
npm run obd:decode
```

Copy new stamp folder into `docs/obd2/` archive if you want a frozen bundle for external review.

## Cold-start suggestion (future session)

1. Extended capture within 60 s of first start (engine cold).  
2. Idle 3–5 min.  
3. Run `obd_drive_log_v2.py` for 20–30 min including warm-up.  
4. Note HVAC on/off in a text file in the capture folder (not inferred).

## Manufacturer PIDs (P2 — not in this session)

See [`../mazda-manufacturer-pids.md`](../mazda-manufacturer-pids.md). No brute-force on the bus.