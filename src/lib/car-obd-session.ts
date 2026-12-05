import driveBlock from "../data/drives/drive-2026-11-27-block.json"
import session from "../data/mazda6-obd-session.json"
import type {
  CarObdLivePid,
  CarObdReadiness,
  CarObdScanEvent,
  CarObdSnapshot,
  CarSnapshot,
  CarTrip,
  ObdTripSample,
} from "./car-mock"
import { inferRouteFromObdSamples } from "./car-drive-geometry"
import { CAR_SOFIA_HOME } from "./car-sofia-routes"

type Mazda6ObdSession = typeof session

export const MAZDA6_OBD_SESSION = session as Mazda6ObdSession

function sessionReadiness(): CarObdReadiness {
  const r = MAZDA6_OBD_SESSION.readiness as CarObdReadiness & {
    nonContinuousUnsupported?: string[]
    nonContinuousIncomplete?: string[]
    continuousIncompleteSinceClear?: string[]
    rawBytes?: CarObdReadiness["rawBytes"]
    responderId?: string | null
  }
  return {
    sinceClearComplete: r.sinceClearComplete,
    sinceClearNotComplete: r.sinceClearNotComplete ?? [],
    continuousIncompleteSinceClear: r.continuousIncompleteSinceClear,
    nonContinuousIncomplete: r.nonContinuousIncomplete,
    nonContinuousUnsupported: r.nonContinuousUnsupported,
    continuousNotReady: [],
    responderId: r.responderId ?? null,
    rawBytes: r.rawBytes,
    note: MAZDA6_OBD_SESSION.dataQualityNotes.join(" "),
  }
}

function sessionObd(): CarObdSnapshot {
  const a = MAZDA6_OBD_SESSION.adapter
  return {
    adapter: {
      name: a.name,
      model: a.model,
      interface: "OBD-II",
      link: "bluetooth",
      status: "connected",
      statusLabel: `Paired · ${a.port} @ ${a.baud}`,
      notes: `${a.protocol}. Last idle capture after block lap. Fuel level not available via standard OBD on this ECU.`,
    },
    milOn: MAZDA6_OBD_SESSION.dtcSummary.milOn,
    lastScanAt: MAZDA6_OBD_SESSION.lastScanAt,
    dtcs: [],
    livePids: MAZDA6_OBD_SESSION.livePidsIdle as CarObdLivePid[],
    readiness: sessionReadiness(),
    sessionId: MAZDA6_OBD_SESSION.sessionId,
    sessionSource: MAZDA6_OBD_SESSION.driveLog.sourceFile,
    scanTimeline: MAZDA6_OBD_SESSION.scanTimeline as CarObdScanEvent[],
  }
}

function sessionTrip(): CarTrip {
  const d = MAZDA6_OBD_SESSION.driveLog
  const telemetry = driveBlock.samples as ObdTripSample[]
  const path = inferRouteFromObdSamples(telemetry, CAR_SOFIA_HOME)
  return {
    id: d.id,
    title: d.title,
    status: "completed",
    startedAt: d.startedAt,
    endedAt: d.endedAt,
    distanceKm: d.distanceKm,
    durationMin: d.durationMin,
    from: "Home",
    to: "Block lap · return",
    peakSpeedKmh: d.maxSpeedKmh,
    peakRpm: d.maxRpm,
    telemetry,
    route: {
      source: "obd_inferred",
      path,
      label: "Track from OBD speed (no GPS) — shape is approximate",
    },
  }
}

/** Merge frozen OBD session (27 Nov 2026) into the Mazda 6 catalog snapshot. */
export function applyMazda6ObdSession(base: CarSnapshot): CarSnapshot {
  const ecu = MAZDA6_OBD_SESSION.ecu
  return {
    ...base,
    vehicle: {
      ...base.vehicle,
      status: "idle",
      statusLabel: `OBD scan · ${new Date(MAZDA6_OBD_SESSION.lastScanAt).toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
      })}`,
    },
    tripHistory: [sessionTrip(), ...base.tripHistory],
    technicalSheet: [
      ...base.technicalSheet,
      {
        id: "obd-session",
        title: "Last OBD session",
        rows: [
          {
            label: "Adapter",
            value: `${MAZDA6_OBD_SESSION.adapter.name} · ${MAZDA6_OBD_SESSION.adapter.model}`,
          },
          { label: "Link", value: MAZDA6_OBD_SESSION.adapter.port },
          { label: "Bus", value: MAZDA6_OBD_SESSION.adapter.protocol },
          { label: "OBD standard", value: ecu.obdStandard },
          { label: "Calibration ID", value: ecu.calibrationId },
          { label: "Last lap (logged)", value: `${MAZDA6_OBD_SESSION.driveLog.distanceKm} km · max ${MAZDA6_OBD_SESSION.driveLog.maxSpeedKmh} km/h` },
        ],
      },
    ],
    obd: sessionObd(),
  }
}