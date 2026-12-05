"""Log OBD PIDs to CSV during a drive. Usage: python obd_log.py [COM4] [--seconds 240]"""
from __future__ import annotations

import argparse
import csv
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import serial

OUT_DIR = Path(__file__).resolve().parent / "captures"
INTERVAL_S = 0.55
PIDS = [
    ("010C", "rpm"),
    ("010D", "speed_kmh"),
    ("0105", "coolant_c"),
    ("0104", "load_pct"),
    ("0111", "throttle_pct"),
]


def parse_01(raw: str, pid_hex: str) -> float | int | None:
    m = re.search(rf"41 {pid_hex} ([0-9A-F]{{2}})(?:\s+([0-9A-F]{{2}}))?", raw, re.I)
    if not m:
        return None
    a = int(m.group(1), 16)
    b = int(m.group(2), 16) if m.group(2) else 0
    if pid_hex == "0C":
        return round((a * 256 + b) / 4, 1)
    if pid_hex in ("04", "11"):
        return round(a * 100 / 255, 1)
    if pid_hex == "05":
        return a - 40
    if pid_hex == "0D":
        return a
    return a


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("port", nargs="?", default="COM4")
    ap.add_argument("--seconds", type=int, default=240, help="Max log duration")
    ap.add_argument("--countdown", type=int, default=5)
    args = ap.parse_args()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    out_path = OUT_DIR / f"drive_{stamp}.csv"

    for n in range(args.countdown, 0, -1):
        print(f"Go in {n}… (lap the block once logging starts)", flush=True)
        time.sleep(1)
    print("LOGGING — drive now. Park safely to finish early (Ctrl+C).", flush=True)

    rows: list[dict] = []
    t0 = time.monotonic()
    deadline = t0 + args.seconds

    with serial.Serial(args.port, 38400, timeout=1) as ser:
        time.sleep(0.2)
        while time.monotonic() < deadline:
            row: dict = {
                "t_s": round(time.monotonic() - t0, 2),
                "iso": datetime.now(timezone.utc).isoformat(),
            }
            for cmd, col in PIDS:
                pid = cmd[2:]
                ser.reset_input_buffer()
                ser.write((cmd + "\r").encode())
                time.sleep(INTERVAL_S)
                raw = ser.read(512).decode("utf-8", errors="replace")
                row[col] = parse_01(raw, pid)
            rows.append(row)
            rpm = row.get("rpm")
            spd = row.get("speed_kmh")
            print(f"  {row['t_s']:6.1f}s  {spd} km/h  {rpm} rpm", flush=True)

    fields = ["t_s", "iso", "speed_kmh", "rpm", "coolant_c", "load_pct", "throttle_pct"]
    with out_path.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore")
        w.writeheader()
        w.writerows(rows)

    speeds = [r["speed_kmh"] for r in rows if isinstance(r.get("speed_kmh"), int)]
    print(f"\nDone — {len(rows)} samples", flush=True)
    print(f"Saved: {out_path}", flush=True)
    if speeds:
        print(f"Speed: max {max(speeds)} km/h, points >5 km/h: {sum(1 for s in speeds if s > 5)}", flush=True)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nStopped early.", file=sys.stderr)
        sys.exit(0)