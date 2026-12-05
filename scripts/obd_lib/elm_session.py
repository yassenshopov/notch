"""Serialized ELM327 session — one command queue, full raw preservation."""
from __future__ import annotations

import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

import serial

from .decoder import DECODER_VERSION
from .elm_parse import ObdResponse, parse_elm_serial

ADAPTER_INIT_CMDS = [
    ("ATZ", 1.5),
    ("ATE0", 0.3),
    ("ATL1", 0.2),
    ("ATS1", 0.2),
    ("ATH1", 0.2),
    ("ATSP0", 0.5),
    ("ATI", 0.3),
    ("ATDPN", 0.4),
    ("AT@1", 0.3),
]


@dataclass
class ElmSession:
    port: str
    baud: int = 38400
    responses: list[dict[str, Any]] = field(default_factory=list)
    adapter_config: dict[str, str] = field(default_factory=dict)

    def __post_init__(self) -> None:
        self._ser: serial.Serial | None = None

    def open(self) -> None:
        self._ser = serial.Serial(self.port, self.baud, timeout=1, write_timeout=2)
        time.sleep(0.2)

    def close(self) -> None:
        if self._ser and self._ser.is_open:
            self._ser.close()
        self._ser = None

    def transceive(self, cmd: str, wait_s: float = 0.65) -> ObdResponse:
        if not self._ser:
            raise RuntimeError("serial not open")
        requested_at = datetime.now(timezone.utc).isoformat()
        t0 = time.perf_counter()
        self._ser.reset_input_buffer()
        self._ser.write((cmd.strip() + "\r").encode())
        time.sleep(wait_s)
        raw = self._ser.read(8192).decode("utf-8", errors="replace")
        latency = (time.perf_counter() - t0) * 1000
        resp = parse_elm_serial(raw, request=cmd, requested_at=requested_at)
        resp.latency_ms = round(latency, 1)
        resp.received_at = datetime.now(timezone.utc).isoformat()
        self.responses.append(
            {
                "request": cmd,
                "requestedAt": resp.requested_at,
                "receivedAt": resp.received_at,
                "latencyMs": resp.latency_ms,
                "rawSerial": resp.raw_serial,
                "responderId": resp.responder_id,
                "rawFrames": resp.raw_frames,
                "payloadHex": resp.payload_hex,
                "status": resp.status,
                "decoderVersion": DECODER_VERSION,
            }
        )
        return resp

    def configure_adapter(self) -> dict[str, str]:
        out: dict[str, str] = {}
        for cmd, wait in ADAPTER_INIT_CMDS:
            r = self.transceive(cmd, wait)
            snippet = r.raw_serial.replace("\r", " ").strip()[:300]
            out[cmd] = snippet
        self.adapter_config = out
        return out

    def export_jsonl(self) -> list[str]:
        return [str(r) for r in self.responses]