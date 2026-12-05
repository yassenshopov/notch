"""Read-only OBD pass: extended PIDs, idle health, modes 05/06. No clears/writes."""
from __future__ import annotations

import json
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import serial

PORT = sys.argv[1] if len(sys.argv) > 1 else "COM4"
OUT_DIR = Path(__file__).resolve().parent / "captures"


def send(ser: serial.Serial, cmd: str, wait: float = 0.65) -> str:
    ser.reset_input_buffer()
    ser.write((cmd + "\r").encode())
    time.sleep(wait)
    return ser.read(4096).decode("utf-8", errors="replace")


def is_no_data(raw: str) -> bool:
    u = raw.upper()
    return "NO DATA" in u or "UNABLE TO CONNECT" in u or "?:" in u


def supported_pids(ser: serial.Serial) -> set[str]:
    supported: set[str] = set()
    for base in range(0x00, 0xE1, 0x20):
        raw = send(ser, f"01{base:02X}", 0.55)
        toks = re.findall(r"[0-9A-Fa-f]{2}", raw)
        for i in range(0, len(toks) - 5):
            if toks[i].upper() != "41" or toks[i + 1].upper() != f"{base:02X}":
                continue
            data = [int(t, 16) for t in toks[i + 2 : i + 6]]
            for j, b in enumerate(data):
                for bit in range(8):
                    if b & (1 << (7 - bit)):
                        pid = base + 1 + j * 8 + bit
                        if pid <= 0xFF:
                            supported.add(f"{pid:02X}")
            break
    return supported


def decode_pid(pid: str, data: list[int]) -> str | float | int | None:
    if not data:
        return None
    a, b = data[0], data[1] if len(data) > 1 else 0
    if pid == "03":
        systems = {1: "OL", 2: "CL", 4: "OL-Drive", 8: "OL-Fault", 16: "CL-Fault"}
        s1 = systems.get(data[0] if data else 0, hex(a))
        s2 = systems.get(data[1] if len(data) > 1 else 0, hex(b))
        return f"bank1={s1}, bank2={s2}" if len(data) > 1 else str(s1)
    decoders = {
        "04": ("%", round(a * 100 / 255, 1)),
        "05": ("°C", a - 40),
        "06": ("% STFT B1", round((a - 128) * 100 / 128, 1)),
        "07": ("% LTFT B1", round((a - 128) * 100 / 128, 1)),
        "08": ("% STFT B2", round((a - 128) * 100 / 128, 1)),
        "09": ("% LTFT B2", round((a - 128) * 100 / 128, 1)),
        "0A": ("kPa fuel rail", a * 3),
        "0B": ("kPa MAP", a),
        "0C": ("rpm", round((a * 256 + b) / 4, 1)),
        "0D": ("km/h", a),
        "0E": ("° timing", round(a / 2 - 64, 1)),
        "0F": ("°C intake", a - 40),
        "10": ("g/s MAF", round((a * 256 + b) / 100, 2)),
        "11": ("% throttle", round(a * 100 / 255, 1)),
        "0F": ("°C IAT", a - 40),
        "1F": ("s runtime", a * 256 + b),
        "21": ("km w/ MIL", a * 256 + b),
        "31": ("km since clear", a * 256 + b),
        "33": ("kPa baro", a),
        "42": ("V", round((a * 256 + b) / 1000, 2)),
        "43": ("% abs load", round((a * 256 + b) * 100 / 255, 1)),
        "46": ("°C ambient", a - 40),
    }
    if pid in decoders:
        unit, val = decoders[pid]
        return f"{val} {unit}"
    return " ".join(f"{x:02X}" for x in data)


def read_pid(ser: serial.Serial, pid: str) -> dict:
    raw = send(ser, f"01{pid}")
    toks = re.findall(r"[0-9A-Fa-f]{2}", raw)
    for i in range(len(toks) - 2):
        if toks[i].upper() == "41" and toks[i + 1].upper() == pid.upper():
            data = [int(t, 16) for t in toks[i + 2 :]]
            return {"pid": f"01{pid}", "raw": " ".join(toks[i : i + 2 + min(len(data), 4)]), "decoded": decode_pid(pid, data)}
    return {"pid": f"01{pid}", "raw": raw.strip()[:120], "decoded": None}


def scan_mode_tid(ser: serial.Serial, mode: str, tid_range: range) -> list[dict]:
    hits: list[dict] = []
    streak = 0
    for tid in tid_range:
        raw = send(ser, f"{mode}{tid:02X}", 0.5)
        if is_no_data(raw):
            streak += 1
            if streak >= 8:
                break
            continue
        streak = 0
        snippet = re.sub(r"\s+", " ", raw.strip())[:200]
        if snippet and ">" in snippet or "45" in snippet or "46" in snippet:
            hits.append({"tid": f"{mode}{tid:02X}", "response": snippet})
    return hits


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    report: dict = {
        "capturedAt": datetime.now(timezone.utc).isoformat(),
        "port": PORT,
        "readOnly": True,
        "note": "No code clear, no actuator tests, no writes.",
    }

    with serial.Serial(PORT, 38400, timeout=1) as ser:
        time.sleep(0.2)
        report["adapter"] = send(ser, "ATI").strip()
        supported = supported_pids(ser)
        report["supportedPidCount"] = len(supported)

        labels = {
            "03": "Fuel system status",
            "04": "Engine load",
            "05": "Coolant",
            "06": "STFT bank 1",
            "07": "LTFT bank 1",
            "0A": "Fuel pressure",
            "0B": "MAP",
            "0C": "RPM",
            "0D": "Speed",
            "0E": "Timing advance",
            "0F": "Intake air temp",
            "10": "MAF",
            "11": "Throttle",
            "1F": "Seconds since start",
            "33": "Barometric pressure",
            "42": "Control module voltage",
            "43": "Absolute load",
            "46": "Ambient air temp",
        }
        extended: list[dict] = []
        for pid in sorted(supported):
            entry = read_pid(ser, pid)
            if labels.get(pid):
                entry["label"] = labels[pid]
            if entry.get("decoded"):
                extended.append(entry)
        report["extendedMode01"] = extended

        idle_keys = ["0C", "0D", "04", "05", "06", "07", "0E", "0F", "10", "11", "42", "03"]
        report["idleHealth"] = {
            "hint": "Parked, ignition on — trims/MAF/MAP at idle",
            "readings": [read_pid(ser, p) for p in idle_keys if p in supported or p in ("06", "07", "10", "03")],
        }
        for r in report["idleHealth"]["readings"]:
            if r["pid"][2:] in labels:
                r["label"] = labels[r["pid"][2:]]

        report["mode05_oxygenMonitorTests"] = scan_mode_tid(ser, "05", range(0x01, 0x40))
        report["mode06_onBoardMonitorTests"] = scan_mode_tid(ser, "06", range(0x00, 0x60))

    out_path = OUT_DIR / f"safe_scan_{stamp}.json"
    out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))
    print(f"\nSaved: {out_path}", file=sys.stderr)


if __name__ == "__main__":
    main()