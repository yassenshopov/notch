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
    samples?: Array<{
      t_s: number
      iso: string
      speed_kmh: number
      rpm: number
      coolant_c: number
      load_pct: number
      throttle_pct: number | null
      lat?: number
      lng?: number
      accuracy_m?: number
    }>
  }>
  getStatus(): Promise<VehicleStatus>
  addListener(
    eventName: "driveSample",
    listener: (evt: { json: string }) => void,
  ): Promise<{ remove: () => void }>
}

export const NotchVehicle = registerPlugin<NotchVehiclePlugin>("NotchVehicle", {
  web: () => import("./web").then((m) => new m.NotchVehicleWeb()),
})