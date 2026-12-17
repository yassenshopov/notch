import { registerPlugin } from "@capacitor/core"

export type BondedObdDevice = {
  name: string
  address: string
}

export type VehicleStatus = {
  connected: boolean
  deviceName?: string
  deviceAddress?: string
  logging: boolean
  samples: number
}

export interface NotchVehiclePlugin {
  listBondedDevices(): Promise<{ devices: BondedObdDevice[] }>
  connect(options: { address?: string; nameHint?: string }): Promise<{ connected: boolean; name: string }>
  disconnect(): Promise<void>
  transceive(options: { command: string; waitMs?: number }): Promise<{ response: string }>
  startDriveLogging(): Promise<{ started: boolean }>
  stopDriveLogging(): Promise<{
    path: string
    gpsPath?: [number, number][]
    obdRecord?: unknown
    samples?: Array<{
      t_s: number
      iso: string
      phase?: string
      speed_kmh: number | null
      rpm: number | null
      coolant_c: number | null
      load_pct: number | null
      throttle_pct: number | null
      stft_pct?: number | null
      ltft_pct?: number | null
      maf_gs?: number | null
      voltage_v?: number | null
      pedal_d_pct?: number | null
      lat?: number
      lng?: number
      accuracy_m?: number
    }>
  }>
  getStatus(): Promise<VehicleStatus>
  setKeepScreenOn(options: { on: boolean }): Promise<void>
  addListener(
    eventName: "driveSample",
    listener: (evt: { json: string }) => void,
  ): Promise<{ remove: () => void }>
  addListener(
    eventName: "driveEndRequested",
    listener: (evt: { reason?: string }) => void,
  ): Promise<{ remove: () => void }>
}

export const NotchVehicle = registerPlugin<NotchVehiclePlugin>("NotchVehicle", {
  web: () => import("./web").then((m) => new m.NotchVehicleWeb()),
})