/** ELM327 AT / Mode 01 helpers (works with native BT transceive or desktop serial scripts). */

export type ElmTransceive = (command: string, waitMs?: number) => Promise<string>

export function parseMode01U16(raw: string, pid: string): number | null {
  const re = new RegExp(`41\\s+${pid}\\s+([0-9A-F]{2})\\s+([0-9A-F]{2})`, "i")
  const m = raw.match(re)
  if (!m) return null
  return parseInt(m[1], 16) * 256 + parseInt(m[2], 16)
}

export function parseMode01U8(raw: string, pid: string): number | null {
  const re = new RegExp(`41\\s+${pid}\\s+([0-9A-F]{2})`, "i")
  const m = raw.match(re)
  return m ? parseInt(m[1], 16) : null
}

/** Drive loop: RPM + speed every tick; coolant/load/throttle when `includeSlow` is true. */
export async function readDriveObdFastBundle(elm: ElmTransceive, includeSlow: boolean) {
  const rpmRaw = await elm("010C", 280)
  const spdRaw = await elm("010D", 280)
  const rpm = parseMode01U16(rpmRaw, "0C")
  const speed = parseMode01U8(spdRaw, "0D")

  let ect: number | null = null
  let load: number | null = null
  let thr: number | null = null
  if (includeSlow) {
    const ectRaw = await elm("0105", 300)
    const loadRaw = await elm("0104", 300)
    const thrRaw = await elm("0111", 300)
    const ectB = parseMode01U8(ectRaw, "05")
    const loadB = parseMode01U8(loadRaw, "04")
    const thrB = parseMode01U8(thrRaw, "11")
    ect = ectB != null ? ectB - 40 : null
    load = loadB != null ? Math.round((loadB * 100) / 255 * 10) / 10 : null
    thr = thrB != null ? Math.round((thrB * 100) / 255 * 10) / 10 : null
  }

  return {
    rpm: rpm != null ? rpm / 4 : null,
    speed_kmh: speed,
    coolant_c: ect,
    load_pct: load,
    throttle_pct: thr,
  }
}

export async function readLiveObdBundle(elm: ElmTransceive) {
  const rpmRaw = await elm("010C", 500)
  const spdRaw = await elm("010D", 500)
  const ectRaw = await elm("0105", 500)
  const loadRaw = await elm("0104", 500)
  const thrRaw = await elm("0111", 500)
  const voltRaw = await elm("0142", 600)
  const stftRaw = await elm("0106", 500)
  const ltftRaw = await elm("0107", 500)

  const rpm = parseMode01U16(rpmRaw, "0C")
  const speed = parseMode01U8(spdRaw, "0D")
  const ect = parseMode01U8(ectRaw, "05")
  const load = parseMode01U8(loadRaw, "04")
  const thr = parseMode01U8(thrRaw, "11")
  const volt = parseMode01U16(voltRaw, "42")
  const stft = parseMode01U8(stftRaw, "06")
  const ltft = parseMode01U8(ltftRaw, "07")

  return {
    rpm: rpm != null ? rpm / 4 : null,
    speed_kmh: speed,
    coolant_c: ect != null ? ect - 40 : null,
    load_pct: load != null ? Math.round((load * 100) / 255 * 10) / 10 : null,
    throttle_pct: thr != null ? Math.round((thr * 100) / 255 * 10) / 10 : null,
    voltage: volt != null ? Math.round((volt / 1000) * 100) / 100 : null,
    stft_pct: stft != null ? Math.round(((stft - 128) * 100) / 128 * 10) / 10 : null,
    ltft_pct: ltft != null ? Math.round(((ltft - 128) * 100) / 128 * 10) / 10 : null,
  }
}