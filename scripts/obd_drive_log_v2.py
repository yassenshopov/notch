"""Multi-rate read-only drive log — timestamps per PID, measured throughput."""
from __future__ import annotations

import argparse
import csv
import json
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from obd_lib.decoder import DECODER_VERSION
from obd_lib.elm_session import ElmSession

CAPTURES = Path(__file__).resolve().parent / "captures"

FAST = [("010C", "rpm"), ("010D", "speed_kmh"), ("0149", "pedal_pct")]
SLOW = [("0105", "coolant_c"), ("0142", "voltage_v"), ("0104", "load_pct"), ("0111", "throttle_pct")]
MED = [("0106", "stft_pct"), ("0107", "ltft_pct"), ("0110", "maf_gs")]


def parse_u8u16(raw: str, pid: str) -> float | int | None:
    import re

    m = re.search(rf"41\s+{pid}\s+([0-9A-F]{{2}})(?:\s+([0-9A-F]{{2}}))?", raw, re.I)
    if not m:
        return None
    a = int(m.group(1), 16)
    b = int(m.group(2), 16) if m.group(2) else 0
    if pid == "0C":
        return round((a * 256 + b) / 4, 1)
    if pid == "42":
        return round((a * 256 + b) / 1000, 3)
    if pid == "10":
        return round((a * 256 + b) / 100, 2)
    if pid in ("04", "11", "49"):
        return round(a * 100 / 255, 2)
    if pid in ("06", "07"):
        return round((a - 128) * 100 / 128, 2)
    if pid == "05":
        return a - 40
    if pid == "0D":
        return a
    return a


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("port", nargs="?", default="COM4")
    ap.add_argument("--seconds", type=int, default=1800)
    ap.add_argument("--countdown", type=int, default=5)
    args = ap.parse_args()

    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    out_dir = CAPTURES / stamp
    out_dir.mkdir(parents=True, exist_ok=True)
    csv_path = out_dir / "drive_timeseries.csv"
    meta_path = out_dir / "drive_meta.json"

    for n in range(args.countdown, 0, -1):
        print(f"Starting in {n}s…", flush=True)
        time.sleep(1)

    session = ElmSession(args.port)
    session.open()
    session.configure_adapter()

    fields = [
        "t_s",
        "iso",
        "rpm",
        "speed_kmh",
        "pedal_pct",
        "coolant_c",
        "voltage_v",
        "load_pct",
        "throttle_pct",
        "stft_pct",
        "ltft_pct",
        "maf_gs",
        "slow_dt_s",
        "med_dt_s",
    ]
    rows: list[dict] = []
    t0 = time.monotonic()
    deadline = t0 + args.seconds
    last_slow = t0
    last_med = t0

    try:
        while time.monotonic() < deadline:
            loop_start = time.monotonic()
            row: dict = {
                "t_s": round(loop_start - t0, 3),
                "iso": datetime.now(timezone.utc).isoformat(),
            }
            for cmd, col in FAST:
                r = session.transceive(cmd, 0.35)
                row[col] = parse_u8u16(r.raw_serial, cmd[2:])

            now = time.monotonic()
            if now - last_slow >= 5.0:
                for cmd, col in SLOW:
                    r = session.transceive(cmd, 0.35)
                    row[col] = parse_u8u16(r.raw_serial, cmd[2:])
                row["slow_dt_s"] = round(now - last_slow, 2)
                last_slow = now

            if now - last_med >= 2.0:
                for cmd, col in MED:
                    r = session.transceive(cmd, 0.35)
                    row[col] = parse_u8u16(r.raw_serial, cmd[2:])
                row["med_dt_s"] = round(now - last_med, 2)
                last_med = now

            rows.append(row)
            print(
                f"  {row['t_s']:7.1f}s  spd={row.get('speed_kmh')} rpm={row.get('rpm')}",
                flush=True,
            )
    except KeyboardInterrupt:
        print("Stopped early.", file=sys.stderr)
    finally:
        session.close()

    with csv_path.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore")
        w.writeheader()
        w.writerows(rows)

    jsonl_path = out_dir / "responses.jsonl"
    with jsonl_path.open("w", encoding="utf-8") as f:
        for row in session.responses:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")

    gaps = [rows[i + 1]["t_s"] - rows[i]["t_s"] for i in range(len(rows) - 1)]
    meta = {
        "decoderVersion": DECODER_VERSION,
        "samples": len(rows),
        "duration_s": rows[-1]["t_s"] if rows else 0,
        "meanLoopInterval_s": round(sum(gaps) / len(gaps), 3) if gaps else None,
        "effectiveHz_fastLoop": round(len(rows) / (rows[-1]["t_s"] or 1), 3) if rows else 0,
        "csv": csv_path.name,
        "jsonl": jsonl_path.name,
    }
    meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()