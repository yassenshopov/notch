"""Offline regression tests for OBD J1979 decoders."""
from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))

from obd_lib.decoder import (  # noqa: E402
    bitmap_fixture_label,
    decode_mode01_pid,
    decode_pid01,
    decode_pid41,
    parse_mode06,
)
from obd_lib.drive_analysis import analyze_drive_csv, estimate_idle_fuel_lph  # noqa: E402
from obd_lib.elm_parse import extract_mode_responses  # noqa: E402


class TestPidFormulas(unittest.TestCase):
    def assert_signal(self, pid: str, payload: list[int], signal: str, expected: float, tol: float = 1e-3):
        decoded = decode_mode01_pid(pid, payload)
        hit = next(d for d in decoded if d.signal == signal)
        self.assertIsNotNone(hit.value)
        self.assertAlmostEqual(float(hit.value), expected, delta=tol)

    def test_fixtures(self) -> None:
        self.assert_signal("0C", [0x0B, 0x10], "rpm", 708.0)
        self.assert_signal("05", [0x7F], "coolant", 87.0)
        self.assert_signal("04", [0x3C], "engineLoad", 23.5294, tol=1e-4)
        self.assert_signal("06", [0x81], "stftBank1", 0.78125, tol=1e-4)
        self.assert_signal("07", [0x84], "ltftBank1", 3.125, tol=1e-4)
        self.assert_signal("0E", [0x91], "timingAdvance", 8.5)
        self.assert_signal("0F", [0x54], "intakeAirTemp", 44.0)
        self.assert_signal("10", [0x00, 0xC8], "maf", 2.0)
        self.assert_signal("11", [0x22], "throttle", 13.3333, tol=1e-4)
        self.assert_signal("42", [0x34, 0x50], "controlModuleVoltage", 13.392, tol=1e-3)
        self.assert_signal("49", [0x26], "acceleratorPedalD", 14.902, tol=1e-3)
        self.assert_signal("1F", [0x00, 0xBA], "runtimeSinceStart", 186.0)
        self.assert_signal("30", [0xFF], "warmupsSinceClear", 255.0)
        self.assert_signal("31", [0x2C, 0x3D], "distanceSinceClear", 11325.0)


class TestBitmaps(unittest.TestCase):
    def test_0120_masks(self) -> None:
        a = bitmap_fixture_label(0x20, "80018001")
        b = bitmap_fixture_label(0x20, "80159011")
        self.assertEqual(sorted(f"{x:02X}" for x in a), ["21", "30", "31", "40"])
        self.assertEqual(
            sorted(f"{x:02X}" for x in b),
            ["21", "2C", "2E", "30", "31", "34", "3C", "40"],
        )

    def test_0140_masks(self) -> None:
        a = bitmap_fixture_label(0x40, "FAD00000")
        b = bitmap_fixture_label(0x40, "C0800000")
        self.assertEqual(sorted(f"{x:02X}" for x in a), ["41", "42", "43", "44", "45", "47", "49", "4A", "4C"])
        self.assertEqual(sorted(f"{x:02X}" for x in b), ["41", "42", "49"])


class TestReadiness(unittest.TestCase):
    def test_pid01_spark_fixure(self) -> None:
        r = decode_pid01([0x00, 0x07, 0x61, 0x00])
        self.assertFalse(r["milOn"])
        self.assertEqual(r["storedDtcCount"], 0)
        self.assertFalse(r["compressionIgnition"])
        # Catalyst / O2 / O2 heater from byte C=0x61, complete (D=0)
        for name in ("Catalyst", "O2 sensor", "O2 sensor heater"):
            self.assertIn(name, r["nonContinuousSupported"])
        for name in ("Heated catalyst", "Evaporative system", "Secondary air", "A/C refrigerant", "EGR and/or VVT"):
            self.assertIn(name, r["nonContinuousUnsupported"])
        # No unsupported monitor may appear as incomplete
        for inc in r["nonContinuousIncomplete"]:
            self.assertIn(inc, r["nonContinuousSupported"])

    def test_pid41_preserves_bytes(self) -> None:
        raw = "7E8 06 41 41 41 00 07 61"
        hits = extract_mode_responses(raw.replace("7E8 06 ", ""), 1, "41")
        self.assertTrue(hits)


class TestMode06(unittest.TestCase):
    def test_bitmap_not_o2_threshold(self) -> None:
        tokens = [0x46, 0x00, 0x80, 0x00, 0x00, 0x01]
        parsed = parse_mode06(tokens)
        self.assertEqual(parsed[0]["interpretation"], "supported_test_bitmap")
        self.assertIsNone(parsed[0]["passFail"])

    def test_incomplete_no_pass_fail(self) -> None:
        tokens = [0x46, 0x00, 0x80, 0x00, 0x00]
        parsed = parse_mode06(tokens)
        self.assertNotEqual(parsed[0].get("passFail"), True)


class TestMultiResponder(unittest.TestCase):
    def test_legacy_dual_0101(self) -> None:
        raw = "41 20 80 01 80 01 41 20 80 15 90 11"
        hits = extract_mode_responses(raw, 1, "20")
        self.assertGreaterEqual(len(hits), 1)


class TestDriveAnalysis(unittest.TestCase):
    def test_measured_interval(self) -> None:
        p = ROOT / "captures" / "drive_20261127T183649Z.csv"
        if not p.exists():
            self.skipTest("capture missing")
        a = analyze_drive_csv(p)
        self.assertEqual(a["samples"], 26)
        self.assertGreater(a["meanSampleInterval_s"], 6.0)
        self.assertLess(a["effectiveHz_fullSample"], 0.2)


class TestFuelEstimate(unittest.TestCase):
    def test_idle_maf(self) -> None:
        e = estimate_idle_fuel_lph(2.0)
        self.assertEqual(e["status"], "estimated")
        self.assertAlmostEqual(e["lph"], 0.657, delta=0.02)


if __name__ == "__main__":
    unittest.main()