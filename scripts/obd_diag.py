"""DTCs, readiness, Mode 09 — parked diagnostic pass."""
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


def send(ser: serial.Serial, cmd: str, wait: float = 0.8) -> str:
    ser.reset_input_buffer()
    ser.write((cmd + "\r").encode())
    time.sleep(wait)
    return ser.read(4096).decode("utf-8", errors="replace")


def hex_all(raw: str) -> list[int]:
    return [int(x, 16) for x in re.findall(r"[0-9A-Fa-f]{2}", raw)]


def parse_dtcs(raw: str, response_byte: int) -> list[str]:
    codes: list[str] = []
    data = hex_all(raw)
    i = 0
    while i < len(data):
        if data[i] == response_byte and i + 1 < len(data):
            count = data[i + 1]
            i += 2
            for _ in range(count):
                if i + 1 >= len(data):
                    break
                a, b = data[i], data[i + 1]
                i += 2
                if a == 0 and b == 0:
                    continue
                family = {0: "P", 1: "C", 2: "B", 3: "U"}[(a >> 6) & 3]
                codes.append(f"{family}{(a >> 4) & 3}{a & 0xF:01X}{b:02X}")
            continue
        i += 1
    return codes


def parse_mode09_ascii(raw: str) -> str:
    chunks: dict[int, str] = {}
    current = 0
    for line in raw.splitlines():
        line = line.strip()
        if not line or "SEARCHING" in line.upper():
            continue
        m = re.match(r"^(\d+):\s*(.+)", line)
        if m:
            current = int(m.group(1))
            hex_tokens = re.findall(r"[0-9A-Fa-f]{2}", m.group(2))
        else:
            hex_tokens = re.findall(r"[0-9A-Fa-f]{2}", line)
        if not hex_tokens:
            continue
        if hex_tokens[0].upper() in ("49", "014"):
            hex_tokens = hex_tokens[2:] if hex_tokens[0].upper() == "49" else hex_tokens[1:]
        text = "".join(chr(int(t, 16)) for t in hex_tokens if 32 <= int(t, 16) <= 126)
        if text:
            chunks[current] = chunks.get(current, "") + text
    return "".join(chunks[k] for k in sorted(chunks))


def mil_and_monitors(raw: str) -> dict:
    m = re.search(r"41\s+01\s+([0-9A-F]{2})\s+([0-9A-F]{2})", raw, re.I)
    if not m:
        return {"raw": raw.strip()}
    a, b = int(m.group(1), 16), int(m.group(2), 16)
    labels = [
        "MIL on",
        "DTC count (0-127)",
        "Ignition type",
        "Fuel type",
    ]
    continuous = [
        "Cat",
        "Heated cat",
        "Evap system",
        "Sec. air",
        "A/C refrigerant",
        "O2 B1S1",
        "O2 heater B1S1",
        "O2 B1S2",
        "O2 heater B1S2",
        "O2 B2S1",
        "O2 heater B2S1",
        "O2 B2S2",
        "O2 heater B2S2",
        "EGR/VVT",
    ]
    not_ready = []
    ready = []
    for bit in range(8):
        bit_set = bool(b & (1 << (7 - bit)))
        name = continuous[bit] if bit < len(continuous) else f"bit{bit}"
        (ready if bit_set else not_ready).append(name)
    return {
        "milOn": bool(a & 0x80),
        "dtcCountStoredInPid01": a & 0x7F,
        "monitorByteA_hex": f"{a:02X}",
        "monitorByteB_hex": f"{b:02X}",
        "continuousMonitors_readyBitSetInB": ready,
        "continuousMonitors_notReadyInB": not_ready,
    }


def u16_pid(raw: str, pid: str) -> int | None:
    m = re.search(rf"41\s+{pid}\s+([0-9A-F]{{2}})\s+([0-9A-F]{{2}})", raw, re.I)
    if not m:
        return None
    return int(m.group(1), 16) * 256 + int(m.group(2), 16)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    report: dict = {"capturedAt": datetime.now(timezone.utc).isoformat(), "port": PORT}

    with serial.Serial(PORT, 38400, timeout=1) as ser:
        time.sleep(0.2)
        report["adapter"] = send(ser, "ATI").strip()
        report["storedDTCs"] = {
            "mode": "03",
            "codes": parse_dtcs(send(ser, "03", 1.0), 0x43),
        }
        report["pendingDTCs"] = {
            "mode": "07",
            "codes": parse_dtcs(send(ser, "07", 1.0), 0x47),
        }
        perm_raw = send(ser, "0A", 1.0)
        report["permanentDTCs"] = {
            "mode": "0A",
            "codes": parse_dtcs(perm_raw, 0x4A),
            "unsupportedOrEmpty": "NO DATA" in perm_raw.upper() or "ERROR" in perm_raw.upper(),
            "rawSnippet": perm_raw.strip()[:180],
        }
        report["readiness"] = mil_and_monitors(send(ser, "0101"))
        report["vehicleInfo"] = {
            "vin": parse_mode09_ascii(send(ser, "0902", 1.2)),
            "calibrationId": parse_mode09_ascii(send(ser, "0904", 1.2)),
            "calibrationVerificationNumber": parse_mode09_ascii(send(ser, "0906", 1.2)),
            "ecuName": parse_mode09_ascii(send(ser, "090A", 1.0)),
        }
        report["distances"] = {
            "withMilOn_km": u16_pid(send(ser, "0121"), "21"),
            "sinceCodesCleared_km": u16_pid(send(ser, "0131"), "31"),
        }
        ff = send(ser, "0200", 1.0)
        report["freezeFrame_0200"] = {
            "rawSnippet": ff.strip()[:400],
            "hasData": "NO DATA" not in ff.upper() and "41 02" in ff.replace(">", " "),
        }

    out_path = OUT_DIR / f"diag_{stamp}.json"
    out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))
    print(f"\nSaved: {out_path}", file=sys.stderr)


if __name__ == "__main__":
    main()