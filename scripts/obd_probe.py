"""Quick probe for ELM327-style adapters on Bluetooth COM ports."""
import sys
import time

import serial

PORTS = sys.argv[1:] if len(sys.argv) > 1 else ["COM4", "COM5"]
BAUDS = [38400, 9600, 115200]
CMDS = [b"ATZ\r", b"ATI\r", b"0100\r", b"ATDPN\r", b"0902\r"]


def probe(port: str, baud: int) -> bool:
    try:
        ser = serial.Serial(port, baud, timeout=1, write_timeout=2)
    except serial.SerialException as e:
        print(f"{port} @ {baud}: open failed: {e}")
        return False
    try:
        time.sleep(0.2)
        ser.reset_input_buffer()
        any_out = False
        for cmd in CMDS:
            ser.write(cmd)
            time.sleep(0.6)
            raw = ser.read(1024)
            if not raw:
                continue
            text = raw.decode("utf-8", errors="replace").strip()
            if text:
                any_out = True
                print(f"--- {port} @ {baud} {cmd!r} ---")
                print(text)
                print()
        return any_out
    finally:
        ser.close()


def main() -> None:
    for port in PORTS:
        for baud in BAUDS:
            if probe(port, baud):
                print(f"OK: use {port} @ {baud}")
                return
    print("No ELM-like responses on any port/baud.")


if __name__ == "__main__":
    main()