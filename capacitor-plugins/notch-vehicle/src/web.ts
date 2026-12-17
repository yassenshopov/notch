import { WebPlugin } from "@capacitor/core"
import type { NotchVehiclePlugin } from "./index"

export class NotchVehicleWeb extends WebPlugin implements NotchVehiclePlugin {
  async listBondedDevices() {
    return { devices: [] }
  }

  async connect() {
    return { connected: false, name: "" }
  }

  async disconnect() {}

  async transceive() {
    return { response: "NO DATA" }
  }

  async startDriveLogging() {
    return { started: false }
  }

  async stopDriveLogging() {
    return { path: "", gpsPath: [], samples: [] }
  }

  async getStatus() {
    return { connected: false, logging: false, samples: 0 }
  }

  async setKeepScreenOn() {}

  async addListener() {
    return { remove: async () => {} }
  }
}