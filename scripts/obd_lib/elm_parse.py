"""Parse ELM327 serial text — preserve headers, multi-responder, unknown bytes."""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Literal

from .decoder import DECODER_VERSION

ObdStatus = Literal[
    "ok",
    "no_data",
    "timeout",
    "negative_response",
    "incomplete",
    "malformed",
    "unsupported",
]


@dataclass
class ElmFrame:
    responder_id: str | None
    raw_line: str
    hex_tokens: list[int]


@dataclass
class ObdResponse:
    request: str
    requested_at: str
    received_at: str
    latency_ms: float
    raw_serial: str
    responder_id: str | None
    raw_frames: list[str]
    payload_hex: str | None
    status: ObdStatus
    decoder_version: str = DECODER_VERSION
    decoded: list[dict] = field(default_factory=list)
    frames: list[ElmFrame] = field(default_factory=list)


CAN_HEADER_RE = re.compile(r"^([0-9A-F]{3,4})\s+(\d+)\s+(.+)$", re.I)
TOKEN_RE = re.compile(r"[0-9A-Fa-f]{2}")


def parse_elm_serial(raw: str, request: str = "", requested_at: str | None = None) -> ObdResponse:
    now = datetime.now(timezone.utc).isoformat()
    requested_at = requested_at or now
    received_at = now
    upper = raw.upper()

    if not raw.strip():
        return ObdResponse(
            request=request,
            requested_at=requested_at,
            received_at=received_at,
            latency_ms=0,
            raw_serial=raw,
            responder_id=None,
            raw_frames=[],
            payload_hex=None,
            status="timeout",
        )

    if "NO DATA" in upper or "UNABLE TO CONNECT" in upper or "ERROR" in upper:
        return ObdResponse(
            request=request,
            requested_at=requested_at,
            received_at=received_at,
            latency_ms=0,
            raw_serial=raw,
            responder_id=None,
            raw_frames=[],
            payload_hex=None,
            status="no_data",
        )

    frames: list[ElmFrame] = []
    for line in raw.replace("\r", "\n").split("\n"):
        line = line.strip()
        if not line or line == ">":
            continue
        m = CAN_HEADER_RE.match(line)
        if m:
            rid, _pci, body = m.group(1).upper(), m.group(2), m.group(3)
            toks = [int(t, 16) for t in TOKEN_RE.findall(body)]
            frames.append(ElmFrame(responder_id=rid, raw_line=line, hex_tokens=toks))
        else:
            toks = [int(t, 16) for t in TOKEN_RE.findall(line)]
            if toks:
                frames.append(ElmFrame(responder_id=None, raw_line=line, hex_tokens=toks))

    primary = frames[0] if frames else None
    payload_hex = None
    if primary:
        payload_hex = " ".join(f"{x:02X}" for x in primary.hex_tokens)

    return ObdResponse(
        request=request,
        requested_at=requested_at,
        received_at=received_at,
        latency_ms=0,
        raw_serial=raw,
        responder_id=primary.responder_id if primary else None,
        raw_frames=[f.raw_line for f in frames],
        payload_hex=payload_hex,
        status="ok" if frames else "malformed",
        frames=frames,
    )


def extract_mode_responses(
    raw: str,
    mode: int,
    pid: str | None = None,
    *,
    split_by_responder: bool = True,
) -> list[dict]:
    """
    Extract each ISO-TP payload for a mode (and optional PID) from ELM text.
    Returns one dict per distinct responder / response line (never merged blindly).
    """
    expect = (0x40 + mode) if mode < 0x10 else None
    pid = pid.upper() if pid else None
    hits: list[dict] = []

    for frame in parse_elm_serial(raw).frames:
        toks = frame.hex_tokens
        payload_len = PID_LEN.get(pid or "", 4)
        seen_masks: set[str] = set()
        i = 0
        while i < len(toks) - 2:
            if expect is not None and toks[i] != expect:
                i += 1
                continue
            if pid is not None and f"{toks[i + 1]:02X}" != pid:
                i += 1
                continue
            payload = toks[i + 2 : i + 2 + payload_len]
            key = " ".join(f"{x:02X}" for x in payload[:payload_len])
            if key and key not in seen_masks:
                seen_masks.add(key)
                hits.append(
                    {
                        "responderId": frame.responder_id,
                        "rawLine": " ".join(f"{x:02X}" for x in toks[i : i + 2 + payload_len]),
                        "service": f"{expect:02X}" if expect else None,
                        "pid": pid,
                        "payloadBytes": [f"{x:02X}" for x in payload[:payload_len]],
                        "payloadInts": payload,
                    }
                )
            i += 1

    # Legacy captures without ATH1: collect every distinct 41+PID+payload in the token stream
    if not hits:
        toks = [int(t, 16) for t in TOKEN_RE.findall(raw)]
        seen_masks: set[str] = set()
        i = 0
        while i < len(toks) - 2:
            if expect is not None and toks[i] != expect:
                i += 1
                continue
            if pid is not None and f"{toks[i + 1]:02X}" != pid:
                i += 1
                continue
            payload_len = PID_LEN.get(pid or "", 4)
            payload = toks[i + 2 : i + 2 + payload_len]
            key = " ".join(f"{x:02X}" for x in payload[:payload_len])
            if key and key not in seen_masks:
                seen_masks.add(key)
                hits.append(
                    {
                        "responderId": None,
                        "rawLine": " ".join(f"{x:02X}" for x in toks[i : i + 2 + payload_len]),
                        "service": f"{expect:02X}" if expect else None,
                        "pid": pid,
                        "payloadBytes": [f"{x:02X}" for x in payload[:payload_len]],
                        "payloadInts": payload,
                        "legacyTokenStream": True,
                    }
                )
            i += 1
    return hits


def first_mode01_payload(raw: str, pid: str, *, prefer_responder: str | None = None) -> list[int] | None:
    """Return first matching payload or all distinct payloads for provenance."""
    hits = extract_mode_responses(raw, 1, pid)
    if prefer_responder:
        for h in hits:
            if h.get("responderId") == prefer_responder:
                return h["payloadInts"]
    if not hits:
        return None
    # Use shortest clean payload when ELM duplicated frames in one line
    best = hits[0]["payloadInts"]
    n = PID_LEN.get(pid.upper(), 1)
    for h in hits:
        p = h["payloadInts"]
        if len(p) >= n and h.get("legacyTokenStream"):
            # take first n bytes of first valid 41 XX after duplicates
            trimmed = p[:n]
            if trimmed and trimmed[0] != 0x41:
                return trimmed
    return best[: PID_LEN.get(pid.upper(), len(best))] if best else None


PID_LEN = {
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