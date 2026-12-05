"""Scan supported Mode 01 PIDs and read values from ELM327 (COM4 @ 38400 default)."""
from __future__ import annotations

import json
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import serial

PORT = sys.argv[1] if len(sys.argv) > 1 else "COM4"
BAUD = 38400
OUT_DIR = Path(__file__).resolve().parent / "captures"

# pid -> (label, unit, decoder lambda on bytes A,B,...)
def pct_a(a: int) -> float:
    return round(a * 100 / 255, 1)


def temp_a(a: int) -> int:
    return a - 40


DECODERS: dict[str, tuple[str, str, object]] = {
    "01": ("MIL / DTC status", "", lambda a, b: f"raw A={a} B={b}"),
    "03": ("Fuel system status", "", lambda a, b: f"{a:02X} {b:02X}"),
    "04": ("Engine load", "%", lambda a, b: pct_a(a)),
    "05": ("Coolant temp", "°C", lambda a, b: temp_a(a)),
    "06": ("STFT bank 1", "%", lambda a, b: (a - 128) * 100 / 128),
    "07": ("LTFT bank 1", "%", lambda a, b: (a - 128) * 100 / 128),
    "08": ("STFT bank 2", "%", lambda a, b: (a - 128) * 100 / 128),
    "09": ("LTFT bank 2", "%", lambda a, b: (a - 128) * 100 / 128),
    "0A": ("Fuel pressure", "kPa", lambda a, b: a * 3),
    "0B": ("MAP", "kPa", lambda a, b: a),
    "0C": ("Engine RPM", "rpm", lambda a, b: round(((a * 256) + b) / 4, 1)),
    "0D": ("Vehicle speed", "km/h", lambda a, b: a),
    "0E": ("Timing advance", "°", lambda a, b: round(a / 2 - 64, 1)),
    "0F": ("Intake air temp", "°C", lambda a, b: temp_a(a)),
    "10": ("MAF", "g/s", lambda a, b: round(((a * 256) + b) / 100, 2)),
    "11": ("Throttle position", "%", lambda a, b: pct_a(a)),
    "1F": ("Run time since start", "s", lambda a, b: (a * 256) + b),
    "21": ("Distance w/ MIL", "km", lambda a, b: (a * 256) + b),
    "2F": ("Fuel tank level", "%", lambda a, b: pct_a(a)),
    "31": ("Distance since clear", "km", lambda a, b: (a * 256) + b),
    "33": ("Barometric pressure", "kPa", lambda a, b: a),
    "42": ("Control module voltage", "V", lambda a, b: round(((a * 256) + b) / 1000, 2)),
    "46": ("Ambient air temp", "°C", lambda a, b: temp_a(a)),
    "5C": ("Engine oil temp", "°C", lambda a, b: temp_a(a)),
}


def send(ser: serial.Serial, cmd: str, wait: float = 0.55) -> str:
    ser.reset_input_buffer()
    ser.write((cmd + "\r").encode())
    time.sleep(wait)
    return ser.read(4096).decode("utf-8", errors="replace")


def hex_bytes_from_response(raw: str, expect_prefix: str) -> list[int] | None:
    """Parse ELM response like '41 0C 1A F0' into payload bytes after header."""
    for line in raw.replace(">", " ").splitlines():
        line = line.strip()
        if not line or line.upper().startswith("SEARCHING"):
            continue
        toks = re.findall(r"[0-9A-Fa-f]{2}", line)
        if len(toks) < 3:
            continue
        if toks[0].upper() != "41":
            continue
        if toks[1].upper() != expect_prefix.upper():
            continue
        return [int(t, 16) for t in toks[2:]]
    return None


def supported_pids(ser: serial.Serial) -> set[str]:
    supported: set[str] = set()
    for base in range(0x00, 0xE1, 0x20):
        cmd = f"01{base:02X}"
        raw = send(ser, cmd)
        data = hex_bytes_from_response(raw, f"{base:02X}")
        if not data or len(data) < 4:
            continue
        for i, b in enumerate(data[:4]):
            for bit in range(8):
                if b & (1 << (7 - bit)):
                    pid = base + 1 + i * 8 + bit
                    if pid <= 0xFF:
                        supported.add(f"{pid:02X}")
    return supported


def decode_vin(raw: str) -> str:
    chars: list[str] = []
    for line in raw.splitlines():
        toks = re.findall(r"[0-9A-Fa-f]{2}", line)
        if not toks:
            continue
        if toks[0].upper() in ("49", "014") and len(toks) > 3:
            payload = toks[3:] if toks[0].upper() == "49" else toks[1:]
            for t in payload:
                v = int(t, 16)
                if 32 <= v <= 126:
                    chars.append(chr(v))
    return "".join(chars)


def read_dtcs(raw: str) -> list[str]:
    codes: list[str] = []
    bytes_all: list[int] = []
    for line in raw.splitlines():
        bytes_all.extend(int(t, 16) for t in re.findall(r"[0-9A-Fa-f]{2}", line))
    i = 0
    while i < len(bytes_all):
        if bytes_all[i] == 0x43 and i + 1 < len(bytes_all):
            count = bytes_all[i + 1]
            i += 2
            for _ in range(count):
                if i + 1 >= len(bytes_all):
                    break
                a, b = bytes_all[i], bytes_all[i + 1]
                i += 2
                if a == 0 and b == 0:
                    continue
                first = (a >> 6) & 0x03
                family = {0: "P", 1: "C", 2: "B", 3: "U"}[first]
                d2 = (a >> 4) & 0x03
                d3 = a & 0x0F
                codes.append(f"{family}{d2}{d3:01X}{b:02X}")
            continue
        i += 1
    return codes


def mil_on(raw_0101: str) -> bool | None:
    data = hex_bytes_from_response(raw_0101, "01")
    if not data:
        return None
    return bool(data[0] & 0x80)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    out_path = OUT_DIR / f"scan_{stamp}.json"

    report: dict = {
        "capturedAt": datetime.now(timezone.utc).isoformat(),
        "port": PORT,
        "adapter": None,
        "protocol": None,
        "vin": None,
        "milOn": None,
        "dtcs": [],
        "supportedPidCount": 0,
        "readings": [],
        "notchDefaults": {},
    }

    with serial.Serial(PORT, BAUD, timeout=1, write_timeout=2) as ser:
        time.sleep(0.2)
        report["adapter"] = send(ser, "ATI").strip().split("\n")[-1]
        proto = send(ser, "ATDPN").strip()
        m = re.search(r"\b(\d+)\b", proto)
        report["protocol"] = int(m.group(1)) if m else proto
        report["vin"] = decode_vin(send(ser, "0902", wait=1.0))
        report["milOn"] = mil_on(send(ser, "0101"))
        report["dtcs"] = read_dtcs(send(ser, "03", wait=0.8))

        supported = supported_pids(ser)
        report["supportedPidCount"] = len(supported)

        notch_pids = ["0C", "0D", "05", "04", "11", "2F", "42"]
        for pid in sorted(supported):
            if pid not in DECODERS:
                continue
            label, unit, dec = DECODERS[pid]
            raw = send(ser, f"01{pid}")
            data = hex_bytes_from_response(raw, pid)
            if not data:
                continue
            a = data[0]
            b = data[1] if len(data) > 1 else 0
            try:
                val = dec(a, b)
            except Exception as e:
                val = f"decode error: {e}"
            entry = {"pid": f"01{pid}", "label": label, "value": val, "unit": unit}
            report["readings"].append(entry)
            if pid in notch_pids:
                report["notchDefaults"][f"01{pid}"] = entry

        for extra in ("0121", "0131"):  # distance counters even if bitmap odd
            raw = send(ser, extra)
            pid = extra[2:]
            if pid in DECODERS:
                data = hex_bytes_from_response(raw, pid)
                if data:
                    label, unit, dec = DECODERS[pid]
                    val = dec(data[0], data[1] if len(data) > 1 else 0)
                    report["readings"].append(
                        {"pid": extra, "label": label, "value": val, "unit": unit}
                    )

    out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))
    print(f"\nSaved: {out_path}", file=sys.stderr)


if __name__ == "__main__":
    main()