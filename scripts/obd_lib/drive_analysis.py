"""Drive log statistics — measured sample intervals, no invented rates."""
from __future__ import annotations

import csv
from pathlib import Path
from typing import Any


def analyze_drive_csv(path: Path) -> dict[str, Any]:
    rows = list(csv.DictReader(path.read_text(encoding="utf-8").splitlines()))
    if not rows:
        return {"samples": 0}

    ts = [float(r["t_s"]) for r in rows]
    speeds = [float(r["speed_kmh"]) if r.get("speed_kmh") not in (None, "") else 0 for r in rows]
    rpms = [float(r["rpm"]) if r.get("rpm") not in (None, "") else 0 for r in rows]

    gaps = [ts[i + 1] - ts[i] for i in range(len(ts) - 1)]
    duration = ts[-1] - ts[0] if len(ts) > 1 else 0
    dist = 0.0
    moving_s = 0.0
    for i in range(len(rows) - 1):
        dt = ts[i + 1] - ts[i]
        avg = (speeds[i] + speeds[i + 1]) / 2
        dist += avg * dt / 3600
        if avg > 5:
            moving_s += dt

    return {
        "samples": len(rows),
        "duration_s": round(duration, 1),
        "meanSampleInterval_s": round(sum(gaps) / len(gaps), 2) if gaps else None,
        "minSampleInterval_s": round(min(gaps), 2) if gaps else None,
        "maxSampleInterval_s": round(max(gaps), 2) if gaps else None,
        "effectiveHz_fullSample": round(len(rows) / duration, 3) if duration > 0 else None,
        "note": "Each row polls 5 PIDs serially; effective rate is wall-clock between rows, not per-PID target.",
        "movingTime_s": round(moving_s, 1),
        "maxSpeed_kmh": max(speeds) if speeds else None,
        "maxRpm": max(rpms) if rpms else None,
        "avgSpeedWhenMoving_kmh": round(
            sum(s for s in speeds if s > 5) / max(1, sum(1 for s in speeds if s > 5)), 1
        ),
        "estimatedDistance_km": round(dist, 3),
        "distanceMethod": "trapezoidal speed integration (estimated, not GPS-verified)",
        "coolantStart_C": float(rows[0].get("coolant_c", 0) or 0),
        "coolantMin_C": min(float(r.get("coolant_c") or 0) for r in rows),
        "coolantEnd_C": float(rows[-1].get("coolant_c") or 0),
    }


def estimate_idle_fuel_lph(maf_gs: float, afr: float = 14.7, density_gl: float = 745) -> dict[str, Any]:
    if maf_gs <= 0:
        return {"status": "unsupported", "lph": None}
    lph = maf_gs * 3600 / (afr * density_gl)
    return {
        "status": "estimated",
        "lph": round(lph, 3),
        "assumptions": {"maf_g_s": maf_gs, "afr": afr, "fuel_density_g_per_L": density_gl},
    }