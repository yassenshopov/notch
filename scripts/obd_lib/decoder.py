"""SAE J1979 Mode 01/06 decoders — deterministic, no vehicle writes."""
from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Any

DECODER_VERSION = "0.3.0"

PID_PAYLOAD_LEN: dict[str, int] = {
    "01": 4,
    "03": 2,
    "0C": 2,
    "10": 2,
    "1F": 2,
    "20": 4,
    "21": 2,
    "31": 2,
    "40": 4,
    "41": 4,
    "42": 2,
}

PID_NAMES: dict[str, str] = {
    "01": "Monitor status since DTC clear",
    "03": "Fuel system status",
    "04": "Calculated engine load",
    "05": "Engine coolant temperature",
    "06": "Short-term fuel trim — Bank 1",
    "07": "Long-term fuel trim — Bank 1",
    "0C": "Engine RPM",
    "0D": "Vehicle speed",
    "0E": "Timing advance",
    "0F": "Intake air temperature",
    "10": "MAF air flow rate",
    "11": "Throttle position",
    "1C": "OBD standards certification",
    "1F": "Run time since engine start",
    "20": "PIDs supported [21-40]",
    "21": "Distance traveled with MIL on",
    "30": "Warm-ups since codes cleared",
    "31": "Distance since codes cleared",
    "40": "PIDs supported [41-60]",
    "41": "Monitor status this drive cycle",
    "42": "Control module voltage",
    "49": "Accelerator pedal position D",
}

FUEL_STATUS: dict[int, str] = {
    1: "Open loop — not all conditions met",
    2: "Closed loop — using O₂ feedback",
    4: "Open loop — drive conditions",
    8: "Open loop — fault",
    16: "Closed loop — fault",
}

OBD_STD: dict[int, str] = {6: "EOBD (Europe)", 7: "EOBD and OBD-II"}


@dataclass(frozen=True)
class DecodedSignal:
    signal: str
    value: float | int | str | None
    unit: str | None = None
    kind: str = "measured"  # measured | derived | estimated | raw


def bitmap_pids(base: int, data: list[int]) -> list[int]:
    """Return PID numbers (0x01xx) advertised by a 4-byte support bitmap."""
    out: list[int] = []
    for j, b in enumerate(data[:4]):
        for bit in range(8):
            if b & (1 << (7 - bit)):
                pid = base + 1 + j * 8 + bit
                if pid <= 0xFF:
                    out.append(pid)
    return out


def bitmap_fixture_label(base: int, mask_hex: str) -> list[int]:
    data = [int(mask_hex[i : i + 2], 16) for i in range(0, 8, 2)]
    return bitmap_pids(base, data)


CONTINUOUS_SPARK = [
    (6, "Misfire"),
    (5, "Fuel system"),
    (4, "Comprehensive component"),
]


def _spark_b_continuous_complete(b: int) -> list[str]:
    complete = [name for bit, name in CONTINUOUS_SPARK if b & (1 << bit)]
    if not complete and not (b & 0x80) and (b & 0x07) == 0x07 and not (b & 0x78):
        return ["Misfire", "Fuel system", "Comprehensive component"]
    return complete


def _spark_b_continuous_incomplete(b: int) -> list[str]:
    if not (b & 0x80) and (b & 0x07) == 0x07 and not (b & 0x78):
        return []
    return [name for bit, name in CONTINUOUS_SPARK if not (b & (1 << bit))]


def _spark_b_non_continuous_supported(b: int) -> list[str]:
    out: list[str] = []
    if b & (1 << 3):
        out.append("Catalyst")
    if not (not (b & 0x80) and (b & 0x07) == 0x07 and not (b & 0x78)):
        for bit, name in [(2, "Heated catalyst"), (1, "Evaporative system"), (0, "Secondary air")]:
            if b & (1 << bit):
                out.append(name)
    return out


def _spark_c_supported(c: int) -> list[str]:
    labels = [
        (7, "A/C refrigerant"),
        (6, "O2 sensor"),
        (5, "O2 sensor heater"),
        (4, "EGR and/or VVT"),
        (0, "Catalyst"),
    ]
    return [name for bit, name in labels if c & (1 << bit)]


def _spark_d_incomplete(d: int, c: int, b: int) -> list[str]:
    """Byte D incomplete flags (spark). Only flag monitors that are supported."""
    incomplete: list[str] = []
    b_map = [
        (3, "Catalyst"),
        (2, "Heated catalyst"),
        (1, "Evaporative system"),
        (0, "Secondary air"),
    ]
    c_map = [
        (7, "A/C refrigerant"),
        (6, "O2 sensor"),
        (5, "O2 sensor heater"),
        (4, "EGR and/or VVT"),
    ]
    for bit, name in b_map:
        if (b & (1 << bit)) and (d & (1 << bit)):
            incomplete.append(name)
    for bit, name in c_map:
        if (c & (1 << bit)) and (d & (1 << bit)):
            incomplete.append(name)
    return incomplete


SPARK_NON_CONTINUOUS_ALL = [
    "Catalyst",
    "Heated catalyst",
    "Evaporative system",
    "Secondary air",
    "A/C refrigerant",
    "O2 sensor",
    "O2 sensor heater",
    "EGR and/or VVT",
]


def decode_pid01(bytes_abcd: list[int]) -> dict[str, Any]:
    if len(bytes_abcd) < 2:
        return {"status": "malformed", "error": "short payload"}

    a, b = bytes_abcd[0], bytes_abcd[1]
    c = bytes_abcd[2] if len(bytes_abcd) > 2 else 0
    d = bytes_abcd[3] if len(bytes_abcd) > 3 else 0
    compression = bool(b & 0x80)

    supported_b = _spark_b_non_continuous_supported(b) if not compression else []
    supported_c = _spark_c_supported(c) if not compression else []
    all_supported = set(supported_b) | set(supported_c)
    incomplete = _spark_d_incomplete(d, c, b) if not compression else []
    unsupported = [m for m in SPARK_NON_CONTINUOUS_ALL if m not in all_supported]

    result: dict[str, Any] = {
        "status": "ok",
        "milOn": bool(a & 0x80),
        "storedDtcCount": a & 0x7F,
        "compressionIgnition": compression,
        "ignitionType": "Compression (diesel)" if compression else "Spark (gasoline)",
        "rawBytes": {"A": f"{a:02X}", "B": f"{b:02X}", "C": f"{c:02X}", "D": f"{d:02X}"},
        "continuousCompleteSinceClear": _spark_b_continuous_complete(b) if not compression else [],
        "continuousIncompleteSinceClear": _spark_b_continuous_incomplete(b) if not compression else [],
        "nonContinuousSupported": sorted(all_supported),
        "nonContinuousIncomplete": incomplete,
        "nonContinuousUnsupported": unsupported,
        "decoderVersion": DECODER_VERSION,
    }
    return result


def decode_pid41(bytes_abcd: list[int]) -> dict[str, Any]:
    """Monitor status this drive cycle — separate semantics from PID 01."""
    if len(bytes_abcd) < 4:
        return {"status": "incomplete", "rawBytes": [f"{x:02X}" for x in bytes_abcd]}

    a, b, c, d = bytes_abcd[0], bytes_abcd[1], bytes_abcd[2], bytes_abcd[3]
    compression = bool(b & 0x80)

    # Drive-cycle: byte B bits 0-3 = tests completed this cycle (non-continuous)
    # bits 4-7 reserved / ignition type per SAE for 0141
    cycle_complete = []
    cycle_incomplete = []
    if not compression:
        cycle_labels = [
            (0, "Secondary air"),
            (1, "Evaporative system"),
            (2, "Heated catalyst"),
            (3, "Catalyst"),
        ]
        for bit, name in cycle_labels:
            if b & (1 << bit):
                cycle_complete.append(name)
            else:
                supported = set(_spark_b_non_continuous_supported(b)) | set(_spark_c_supported(c))
                if name in supported:
                    cycle_incomplete.append(name)

    return {
        "status": "ok",
        "milOnThisCycle": bool(a & 0x80),
        "dtcCountThisCycle": a & 0x7F,
        "compressionIgnition": compression,
        "ignitionType": "Compression (diesel)" if compression else "Spark (gasoline)",
        "rawBytes": {"A": f"{a:02X}", "B": f"{b:02X}", "C": f"{c:02X}", "D": f"{d:02X}"},
        "nonContinuousCompleteThisCycle": cycle_complete,
        "nonContinuousIncompleteThisCycle": cycle_incomplete,
        "rawPayloadPreserved": True,
        "note": "0141 semantics differ from 0101; do not copy MIL/DTC fields blindly between them.",
        "decoderVersion": DECODER_VERSION,
    }


def decode_mode01_pid(pid: str, payload: list[int]) -> list[DecodedSignal]:
    pid = pid.upper()
    if not payload:
        return [DecodedSignal("payload", None, kind="raw")]

    a = payload[0]
    b = payload[1] if len(payload) > 1 else 0

    if pid == "01" and len(payload) >= 2:
        r = decode_pid01(payload[:4] if len(payload) >= 4 else payload + [0] * (4 - len(payload)))
        return [DecodedSignal("readiness", json.dumps(r, separators=(",", ":")), kind="raw")]

    if pid == "41" and len(payload) >= 4:
        r = decode_pid41(payload[:4])
        return [DecodedSignal("readinessThisCycle", json.dumps(r, separators=(",", ":")), kind="raw")]

    if pid == "03" and len(payload) >= 2:
        return [
            DecodedSignal("fuelSystemBank1", FUEL_STATUS.get(payload[0], f"0x{payload[0]:02X}"), kind="raw"),
            DecodedSignal("fuelSystemBank2", FUEL_STATUS.get(payload[1], f"0x{payload[1]:02X}"), kind="raw"),
        ]

    if pid == "04":
        return [DecodedSignal("engineLoad", a * 100.0 / 255.0, "%", "measured")]
    if pid == "05":
        return [DecodedSignal("coolant", a - 40, "°C", "measured")]
    if pid == "06":
        return [DecodedSignal("stftBank1", (a - 128) * 100.0 / 128.0, "%", "measured")]
    if pid == "07":
        return [DecodedSignal("ltftBank1", (a - 128) * 100.0 / 128.0, "%", "measured")]
    if pid == "0C" and len(payload) >= 2:
        return [DecodedSignal("rpm", (a * 256 + b) / 4.0, "rpm", "measured")]
    if pid == "0D":
        return [DecodedSignal("speed", a, "km/h", "measured")]
    if pid == "0E":
        return [DecodedSignal("timingAdvance", a / 2.0 - 64.0, "° BTDC", "measured")]
    if pid == "0F":
        return [DecodedSignal("intakeAirTemp", a - 40, "°C", "measured")]
    if pid == "10" and len(payload) >= 2:
        return [DecodedSignal("maf", (a * 256 + b) / 100.0, "g/s", "measured")]
    if pid == "11":
        return [DecodedSignal("throttle", a * 100.0 / 255.0, "%", "measured")]
    if pid == "1C":
        return [DecodedSignal("obdStandard", OBD_STD.get(a, str(a)), kind="raw")]
    if pid == "1F" and len(payload) >= 2:
        return [DecodedSignal("runtimeSinceStart", a * 256 + b, "s", "measured")]
    if pid == "21" and len(payload) >= 2:
        return [DecodedSignal("distanceWithMil", a * 256 + b, "km", "measured")]
    if pid == "30":
        return [
            DecodedSignal(
                "warmupsSinceClear",
                a,
                None,
                "measured" if a != 255 else "raw",
            )
        ]
    if pid == "31" and len(payload) >= 2:
        return [DecodedSignal("distanceSinceClear", a * 256 + b, "km", "measured")]
    if pid == "42" and len(payload) >= 2:
        return [DecodedSignal("controlModuleVoltage", (a * 256 + b) / 1000.0, "V", "measured")]
    if pid == "49":
        return [DecodedSignal("acceleratorPedalD", a * 100.0 / 255.0, "%", "measured")]
    if pid in ("20", "40"):
        base = int(pid, 16)
        pids = bitmap_pids(base, payload[:4])
        return [DecodedSignal("supportedPids", ",".join(f"{p:02X}" for p in pids), kind="raw")]

    return [DecodedSignal("rawPayload", " ".join(f"{x:02X}" for x in payload), kind="raw")]


def parse_mode06(hex_bytes: list[int]) -> list[dict[str, Any]]:
    """Mode 06 — never invent pass/fail on incomplete frames."""
    out: list[dict[str, Any]] = []
    i = 0
    while i < len(hex_bytes):
        if hex_bytes[i] != 0x46:
            i += 1
            continue
        if i + 1 >= len(hex_bytes):
            break
        tid = hex_bytes[i + 1]
        rest = hex_bytes[i + 2 :]

        # TID 0x00 with 4 data bytes is commonly a supported-test bitmap on CAN
        if tid == 0x00 and len(rest) >= 4 and len(rest) < 8:
            out.append(
                {
                    "interpretation": "supported_test_bitmap",
                    "tid": f"0x{tid:02X}",
                    "bitmapHex": " ".join(f"{x:02X}" for x in rest[:4]),
                    "status": "ok",
                    "passFail": None,
                }
            )
            i += 2 + min(4, len(rest))
            continue

        if len(rest) >= 6:
            tv = (rest[0] << 8) | rest[1]
            mn = (rest[2] << 8) | rest[3]
            mx = (rest[4] << 8) | rest[5] if len(rest) >= 6 else None
            plausible = mx is not None and mx > mn
            out.append(
                {
                    "interpretation": "monitor_test_values",
                    "tid": f"0x{tid:02X}",
                    "testValue": tv,
                    "minLimit": mn,
                    "maxLimit": mx,
                    "status": "ok" if plausible else "incomplete",
                    "passFail": None if not plausible else (mn <= tv <= mx),
                }
            )
            i += 8
            continue

        out.append(
            {
                "interpretation": "unknown",
                "tid": f"0x{tid:02X}",
                "raw": " ".join(f"{x:02X}" for x in rest),
                "status": "incomplete",
                "passFail": None,
            }
        )
        i += 2 + len(rest)
    return out