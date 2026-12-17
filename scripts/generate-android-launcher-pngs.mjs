/**
 * Rasterize resources/android-launcher.svg into legacy mipmap PNGs.
 * Requires: npm i --no-save sharp
 */
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const svgPath = path.join(root, "resources", "android-launcher.svg")
const resRoot = path.join(root, "android", "app", "src", "main", "res")

const sizes = {
  mdpi: 48,
  hdpi: 72,
  xhdpi: 96,
  xxhdpi: 144,
  xxxhdpi: 192,
}

const sharp = (await import("sharp")).default
const svg = fs.readFileSync(svgPath)

for (const [folder, size] of Object.entries(sizes)) {
  const dir = path.join(resRoot, `mipmap-${folder}`)
  const png = await sharp(svg).resize(size, size).png().toBuffer()
  for (const name of ["ic_launcher.png", "ic_launcher_round.png", "ic_launcher_foreground.png"]) {
    fs.writeFileSync(path.join(dir, name), png)
  }
}

const splashDirs = fs
  .readdirSync(resRoot, { withFileTypes: true })
  .filter((d) => d.isDirectory() && d.name.startsWith("drawable") && d.name.includes("splash") === false)
  .map((d) => d.name)

const splashTargets = [
  "drawable",
  "drawable-port-mdpi",
  "drawable-port-hdpi",
  "drawable-port-xhdpi",
  "drawable-port-xxhdpi",
  "drawable-port-xxxhdpi",
  "drawable-land-mdpi",
  "drawable-land-hdpi",
  "drawable-land-xhdpi",
  "drawable-land-xxhdpi",
  "drawable-land-xxxhdpi",
]

const splashHeights = {
  drawable: 1280,
  "drawable-port-mdpi": 480,
  "drawable-port-hdpi": 800,
  "drawable-port-xhdpi": 1280,
  "drawable-port-xxhdpi": 1920,
  "drawable-port-xxxhdpi": 2560,
  "drawable-land-mdpi": 320,
  "drawable-land-hdpi": 480,
  "drawable-land-xhdpi": 800,
  "drawable-land-xxhdpi": 1280,
  "drawable-land-xxxhdpi": 1920,
}

for (const dir of splashTargets) {
  const full = path.join(resRoot, dir)
  if (!fs.existsSync(full)) continue
  const h = splashHeights[dir] ?? 1280
  const w = dir.includes("land") ? Math.round(h * 16 / 9) : Math.round(h * 9 / 16)
  const splash = await sharp(svg).resize(w, h, { fit: "contain", background: "#0D1117" }).png().toBuffer()
  fs.writeFileSync(path.join(full, "splash.png"), splash)
}

console.log("Android launcher + splash PNGs updated from resources/android-launcher.svg")