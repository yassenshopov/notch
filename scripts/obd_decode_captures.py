"""Decode scripts/captures/* into decoded_v2.json (read-only; raw captures immutable)."""
from __future__ import annotations

import json
import sys
import re
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from obd_lib.decoder import DECODER_VERSION, bitmap_pids, decode_mode01_pid, decode_pid01, decode_pid41, parse_mode06
from obd_lib.drive_analysis import analyze_drive_csv, estimate_idle_fuel_lph
from obd_lib.elm_parse import extract_mode_responses

CAPTURES = Path(__file__).resolve().parent / "captures"
ARCHIVE = Path(__file__).resolve().parent.parent / "docs" / "obd2" / "2026-11-27-session" / "data"
OUT = CAPTURES / "decoded_v2.json"
MANIFEST = CAPTURES / "capture_manifest.json"

PROTOCOLS = {6: "ISO 15765-4 CAN (11-bit, 500 kbaud)"}

LEGACY_SOURCES = [
    "scan_20261127T183155Z.json",
    "drive_20261127T183649Z.csv",
    "diag_20261127T184620Z.json",
    "safe_scan_20261127T184827Z.json",
]


def load_json(name: str) -> dict:
    return json.loads((CAPTURES / name).read_text(encoding="utf-8"))


def effective_raw_line(item: dict) -> str:
    """Use full ELM token stream when legacy JSON truncated ``raw`` but ``decoded`` holds the rest."""
    raw = item.get("raw", "")
    dec = item.get("decoded")
    if isinstance(dec, str) and "41" in dec.upper():
        if dec.upper() not in raw.upper():
            return f"{raw} {dec}"
    return raw


def decode_raw_line(raw: str, pid: str) -> list[dict]:
    pid = pid.upper()
    hits = extract_mode_responses(raw, 1, pid)
    decoded: list[dict] = []
    for h in hits:
        payload = h.get("payloadInts") or []
        n = {"01": 4, "20": 4, "40": 4, "41": 4, "0C": 2, "10": 2, "1F": 2, "21": 2, "31": 2, "42": 2}.get(pid, 4)
        trimmed = []
        for p in payload:
            if trimmed and len(trimmed) >= n:
                break
            if not trimmed and p == 0x41:
                continue
            trimmed.append(p)
        payload = trimmed[:n] if trimmed else []
        signals = decode_mode01_pid(pid, payload)
        decoded.append(
            {
                "responderId": h.get("responderId"),
                "rawLine": h.get("rawLine"),
                "payloadBytes": [f"{x:02X}" for x in payload],
                "legacyTokenStream": h.get("legacyTokenStream", False),
                "signals": [
                    {"signal": s.signal, "value": s.value, "unit": s.unit, "kind": s.kind} for s in signals
                ],
            }
        )
    return decoded


def readiness_from_safe(safe: dict) -> dict:
    per_ecu: list[dict] = []
    for item in safe.get("extendedMode01", []):
        if item["pid"] not in ("0101", "0141"):
            continue
        pid = item["pid"][2:]
        hits = decode_raw_line(effective_raw_line(item), pid)
        for h in hits:
            if pid == "01":
                ints = [int(x, 16) for x in h["payloadBytes"][:4]]
                while len(ints) < 4:
                    ints.append(0)
                per_ecu.append(
                    {
                        "pid": "0101",
                        "responderId": h["responderId"],
                        "rawPreserved": item["raw"],
                        "readiness": decode_pid01(ints),
                    }
                )
            elif pid == "41":
                raw = item["raw"]
                if raw.count("41") >= 3 and "41 41" in raw.replace("  ", " "):
                    per_ecu.append(
                        {
                            "pid": "0141",
                            "responderId": h["responderId"],
                            "rawPreserved": raw,
                            "status": "malformed",
                            "note": "Preserved ELM duplicate 41 headers — payload not shifted to fit a decode.",
                        }
                    )
                else:
                    ints = [int(x, 16) for x in h["payloadBytes"][:4]]
                    per_ecu.append(
                        {
                            "pid": "0141",
                            "responderId": h["responderId"],
                            "rawPreserved": raw,
                            "readinessThisCycle": decode_pid41(
                                ints if len(ints) >= 4 else ints + [0] * (4 - len(ints))
                            ),
                        }
                    )
    return {"perEcu": per_ecu, "note": "Responder identity unknown in legacy captures without ATH1."}


def bitmap_per_response(safe: dict) -> dict:
    out: dict[str, list] = {"0120": [], "0140": []}
    for item in safe.get("extendedMode01", []):
        if item["pid"] not in ("0120", "0140"):
            continue
        pid = item["pid"][2:]
        for h in decode_raw_line(effective_raw_line(item), pid):
            ints = [int(x, 16) for x in h["payloadBytes"][:4]]
            while len(ints) < 4:
                ints.append(0)
            out[item["pid"]].append(
                {
                    "responderId": h["responderId"],
                    "maskHex": "".join(f"{x:02X}" for x in ints),
                    "pids": [f"{p:02X}" for p in bitmap_pids(int(pid, 16), ints)],
                    "rawLine": h["rawLine"],
                }
            )
    return out


def main() -> None:
    safe = load_json("safe_scan_20261127T184827Z.json")
    diag = load_json("diag_20261127T184620Z.json")
    scan = load_json("scan_20261127T183155Z.json")
    drive_path = CAPTURES / "drive_20261127T183649Z.csv"
    drive = analyze_drive_csv(drive_path)

    maf_est = estimate_idle_fuel_lph(2.0)

    mode06: list[dict] = []
    for hit in safe.get("mode06_onBoardMonitorTests", []):
        tokens = [int(x, 16) for x in re.findall(r"[0-9A-Fa-f]{2}", hit["response"])]
        for row in parse_mode06(tokens):
            row["sourceResponse"] = hit["response"].strip()
            mode06.append(row)

    pid31_hits: list[dict] = []
    for item in safe.get("extendedMode01", []):
        if item["pid"] == "0131":
            for h in decode_raw_line(effective_raw_line(item), "31"):
                for s in h["signals"]:
                    if s["signal"] == "distanceSinceClear":
                        pid31_hits.append(
                            {
                                "responderId": h["responderId"],
                                "km": s["value"],
                                "rawLine": h["rawLine"],
                            }
                        )

    master = {
        "schema": "notch.obd.decode.v2",
        "decoderVersion": DECODER_VERSION,
        "generatedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "vehicle": {
            "vin": diag["vehicleInfo"]["vin"],
            "calibrationId": diag["vehicleInfo"]["calibrationId"],
            "cvn_raw": diag["vehicleInfo"]["calibrationVerificationNumber"],
            "ecuName": diag["vehicleInfo"].get("ecuName") or None,
        },
        "adapter": {
            "name": "Android-Vlink",
            "firmware": "ELM327 v2.3 (clone)",
            "port": "COM4",
            "baud": 38400,
            "obdProtocol": PROTOCOLS.get(scan.get("protocol", 6), str(scan.get("protocol"))),
        },
        "dtcSummary": {
            "milOn": diag["readiness"]["milOn"],
            "stored": diag["storedDTCs"]["codes"],
            "pending": diag["pendingDTCs"]["codes"],
            "permanent": {
                "status": "unsupported_or_empty" if diag["permanentDTCs"]["unsupportedOrEmpty"] else "ok",
                "codes": diag["permanentDTCs"]["codes"],
                "rawSnippet": diag["permanentDTCs"].get("rawSnippet"),
            },
            "freezeFrameAvailable": diag["freezeFrame_0200"]["hasData"],
        },
        "readiness": readiness_from_safe(safe),
        "supportedPidBitmaps": bitmap_per_response(safe),
        "mode06": mode06,
        "driveAnalysis": drive,
        "distanceSinceClear_km_by_responder": pid31_hits,
        "fuelEstimateIdle": maf_est,
        "notchLivePidSupport": {
            "010C_rpm": True,
            "010D_speed": True,
            "0105_coolant": True,
            "0104_load": True,
            "0111_throttle": True,
            "012F_fuelLevel": False,
            "0142_voltage": True,
        },
        "sourceFiles": LEGACY_SOURCES,
        "dataQualityNotes": [
            "Legacy captures lack ATH1 CAN headers — responder IDs unknown; conflicting token streams preserved.",
            "PID 0131 differed across responses (e.g. 9806 vs 11325 km) — treat as per-module counter, not odometer.",
            "PID 0130 returned 0xFF — may be saturated or N/A; not automatically labeled unavailable.",
            "Mode 06 TID 0x00 interpreted as supported-test bitmap, not O₂ threshold failure.",
            "Drive distance is trapezoidal estimate from speed; GPS not recorded on 27 Nov lap.",
        ],
        "legacyDecodedMaster": "decoded_master.json",
    }

    # Fix MIL from diag readiness
    hit0101 = next((x for x in readiness_from_safe(safe)["perEcu"] if x["pid"] == "0101"), None)
    if hit0101:
        master["dtcSummary"]["milOn"] = hit0101["readiness"]["milOn"]

    OUT.write_text(json.dumps(master, indent=2), encoding="utf-8")
    manifest = {
        "generatedAt": master["generatedAt"],
        "decoderVersion": DECODER_VERSION,
        "artifacts": {
            "raw": LEGACY_SOURCES,
            "decoded": ["decoded_v2.json", "decoded_master.json"],
        },
        "redactionNote": "Redact VIN in public exports; full VIN retained in local decode.",
    }
    MANIFEST.write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    ARCHIVE.mkdir(parents=True, exist_ok=True)
    (ARCHIVE / "decoded_v2.json").write_text(json.dumps(master, indent=2), encoding="utf-8")
    (ARCHIVE / "capture_manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    print(OUT)
    print(json.dumps(master, indent=2))


if __name__ == "__main__":
    main()