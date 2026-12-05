# Mazda-specific OBD signals — research backlog (P2)

**Status:** Wish-list only. No addresses, formulas, or module IDs are confirmed in Notch yet.

## Goal

Signals that standard J1979 Mode 01 often omits on Mazda 6 GH (2009):

- Automatic gear / shift state  
- ATF temperature  
- Torque converter / shaft speeds  
- Wheel speeds, steering angle (ABS/DSC)  
- Instrument-cluster odometer and fuel level (when not on 012F)  
- BCM lighting / door states  

## Approach (before any capture)

1. Cross-read **FORScan** module list and documented read-only PIDs for GH platform (LF 2.0 petrol + auto).  
2. Compare with one **read-only** FORScan session (no writes) — export raw hex if available.  
3. Validate against a capture with **ATH1** so PCM vs TCM vs ABS responders are separated.  
4. Store experimental definitions under `scripts/obd_lib/mazda_experimental.json` with `confidence: low|medium` and `source:` citation — never merge into generic J1979 decoders without review.

## Hardware notes

- Some modules may need a different adapter or non-OBD CAN — Android-Vlink ELM327 clone may not expose them.  
- Dual-bus (HS-CAN / MS-CAN) may require Mazda-specific tooling; document outcome instead of guessing.

## Not attempted in repo yet

- UDS `22`/`2C` service probing  
- Arbitrary address brute force  
- Security access seeds  