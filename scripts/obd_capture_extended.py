"""
Read-only extended OBD capture (next physical session).

Usage (vehicle connected, COM4 free):
  python scripts/obd_capture_extended.py COM4

Outputs under scripts/captures/<stamp>/:
  responses.jsonl  — full raw serial per command
  decoded.json     — structured decode
  summary.md       — human report (VIN redacted in copy under public_redacted/)
"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from obd_lib.decoder import DECODER_VERSION, bitmap_pids, decode_mode01_pid, decode_pid01, parse_mode06
from obd_lib.elm_parse import extract_mode_responses
from obd_lib.elm_session import ElmSession

CAPTURES = Path(__file__).resolve().parent / "captures"

EXTRA_PIDS = [
    "04",
    "05",
    "0C",
    "0D",
    "0E",
    "0F",
    "10",
    "11",
    "1F",
    "2C",
    "2E",
    "34",
    "3C",
    "43",
    "44",
    "45",
    "47",
    "49",
    "4A",
    "4C",
    "42",
]

BITMAP_BASES = ["00", "20", "40", "60", "80", "A0", "C0", "E0"]

MODE09 = ["0900", "0902", "0904", "0906", "090A"]
DTC_CMDS = ["03", "07", "0A"]
READINESS = ["0101", "0141"]


def parse_dtcs(raw: str, response_byte: int) -> list[str]:
    import re

    codes: list[str] = []
    data = [int(x, 16) for x in re.findall(r"[0-9A-Fa-f]{2}", raw)]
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


def decode_mode09_vin(raw: str) -> str:
    import re

    chunks: dict[int, str] = {}
    for line in raw.replace("\r", "\n").split("\n"):
        line = line.strip()
        if not line or "SEARCHING" in line.upper():
            continue
        m = re.match(r"^(\d+):\s*(.+)", line)
        hex_tokens = re.findall(r"[0-9A-Fa-f]{2}", m.group(2) if m else line)
        if hex_tokens and hex_tokens[0].upper() in ("49", "014"):
            hex_tokens = hex_tokens[2:] if hex_tokens[0].upper() == "49" else hex_tokens[1:]
        text = "".join(chr(int(t, 16)) for t in hex_tokens if 32 <= int(t, 16) <= 126)
        if text:
            idx = int(m.group(1)) if m else 0
            chunks[idx] = chunks.get(idx, "") + text
    return "".join(chunks[k] for k in sorted(chunks))


def redact_vin(vin: str) -> str:
    if len(vin) < 8:
        return "***"
    return vin[:3] + "***" + vin[-4:]


def main() -> None:
    ap = argparse.ArgumentParser(description="Read-only extended OBD capture")
    ap.add_argument("port", nargs="?", default="COM4")
    ap.add_argument("--dry-run", action="store_true", help="Print plan only (offline)")
    args = ap.parse_args()

    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    out_dir = CAPTURES / stamp
    if args.dry_run:
        print(json.dumps({"plan": "extended_capture", "port": args.port, "out_dir": str(out_dir)}, indent=2))
        return

    out_dir.mkdir(parents=True, exist_ok=True)
    session = ElmSession(args.port)
    session.open()
    decoded: dict = {
        "schema": "notch.obd.capture.v1",
        "decoderVersion": DECODER_VERSION,
        "capturedAt": datetime.now(timezone.utc).isoformat(),
        "readOnly": True,
        "adapterConfig": session.configure_adapter(),
        "perResponderPids": {},
        "readiness": [],
        "mode06": [],
        "dtcs": {},
        "vehicleInfo": {},
    }

    try:
        for cmd in DTC_CMDS:
            r = session.transceive(cmd, 1.0)
            rb = {"03": 0x43, "07": 0x47, "0A": 0x4A}[cmd]
            decoded["dtcs"][cmd] = {
                "codes": parse_dtcs(r.raw_serial, rb),
                "status": r.status,
                "rawSerial": r.raw_serial,
            }

        for cmd in READINESS:
            r = session.transceive(cmd, 0.8)
            pid = cmd[2:]
            for hit in extract_mode_responses(r.raw_serial, 1, pid):
                payload = hit["payloadInts"][:4]
                while len(payload) < 4:
                    payload.append(0)
                if pid == "01":
                    decoded["readiness"].append(
                        {
                            "pid": cmd,
                            "responderId": hit.get("responderId"),
                            "decode": decode_pid01(payload),
                            "rawSerial": r.raw_serial,
                        }
                    )
                else:
                    decoded["readiness"].append(
                        {
                            "pid": cmd,
                            "responderId": hit.get("responderId"),
                            "payloadBytes": [f"{x:02X}" for x in payload],
                            "rawSerial": r.raw_serial,
                            "note": "0141 decoded separately — do not alias 0101",
                        }
                    )

        supported: dict[str, set[str]] = {}
        for base in BITMAP_BASES:
            cmd = f"01{base}"
            r = session.transceive(cmd, 0.55)
            for hit in extract_mode_responses(r.raw_serial, 1, base):
                mask = hit["payloadInts"][:4]
                while len(mask) < 4:
                    mask.append(0)
                pids = bitmap_pids(int(base, 16), mask)
                key = hit.get("responderId") or "unknown"
                supported.setdefault(key, set()).update(f"{p:02X}" for p in pids)
                decoded["perResponderPids"].setdefault(key, {})[cmd] = {
                    "maskHex": "".join(f"{x:02X}" for x in mask),
                    "pids": [f"{p:02X}" for p in pids],
                }

        union = set()
        for s in supported.values():
            union |= s
        for pid in sorted(union | set(EXTRA_PIDS)):
            cmd = f"01{pid}"
            r = session.transceive(cmd, 0.55)
            for hit in extract_mode_responses(r.raw_serial, 1, pid):
                payload = hit["payloadInts"][:8]
                signals = decode_mode01_pid(pid, payload[:4] if pid in ("01", "20", "40", "41") else payload[:2])
                key = hit.get("responderId") or "unknown"
                decoded["perResponderPids"].setdefault(key, {})[cmd] = {
                    "signals": [s.__dict__ for s in signals],
                    "rawSerial": r.raw_serial,
                }

        for cmd in MODE09:
            r = session.transceive(cmd, 1.2)
            if cmd == "0902":
                decoded["vehicleInfo"]["vin"] = decode_mode09_vin(r.raw_serial)
            elif cmd == "0904":
                decoded["vehicleInfo"]["calibrationId"] = decode_mode09_vin(r.raw_serial)
            elif cmd == "0906":
                decoded["vehicleInfo"]["cvn_raw"] = decode_mode09_vin(r.raw_serial)
            elif cmd == "090A":
                decoded["vehicleInfo"]["ecuName"] = decode_mode09_vin(r.raw_serial)
            decoded["vehicleInfo"][cmd] = r.raw_serial

        for tid in range(0x00, 0x20):
            cmd = f"06{tid:02X}"
            r = session.transceive(cmd, 0.45)
            if r.status == "no_data":
                continue
            import re

            tokens = [int(x, 16) for x in re.findall(r"[0-9A-Fa-f]{2}", r.raw_serial)]
            for row in parse_mode06(tokens):
                row["request"] = cmd
                decoded["mode06"].append(row)

    finally:
        session.close()

    jsonl_path = out_dir / "responses.jsonl"
    with jsonl_path.open("w", encoding="utf-8") as f:
        for row in session.responses:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")

    (out_dir / "decoded.json").write_text(json.dumps(decoded, indent=2), encoding="utf-8")

    vin = decoded["vehicleInfo"].get("vin", "")
    summary = [
        f"# OBD extended capture `{stamp}`",
        "",
        f"- Decoder: **{DECODER_VERSION}**",
        f"- Port: **{args.port}**",
        f"- VIN (redacted): `{redact_vin(vin)}`",
        f"- Raw JSONL: `responses.jsonl` ({len(session.responses)} commands)",
        "",
        "## Limitations",
        "- Read-only; no DTC clear or actuator tests.",
        "- Responder identity is CAN header when ATH1 enabled.",
        "",
    ]
    (out_dir / "summary.md").write_text("\n".join(summary), encoding="utf-8")
    print(json.dumps({"outDir": str(out_dir), "commands": len(session.responses)}, indent=2))


if __name__ == "__main__":
    main()