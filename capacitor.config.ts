import type { CapacitorConfig } from "@capacitor/cli"

const config: CapacitorConfig = {
  appId: "com.yassenshopov.notch",
  appName: "Notch",
  webDir: "dist",
  server: {
    androidScheme: "https",
  },
  android: {
    allowMixedContent: true,
    backgroundColor: "#0a0a0a",
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: false,
      androidSplashResourceName: "splash",
      backgroundColor: "#0a0a0a",
    },
    Geolocation: {
      backgroundPermissionRationale: {
        title: "Allow location during drives",
        message: "Notch records GPS with OBD data for accurate trip maps.",
        buttonPositive: "Allow",
        buttonNegative: "Cancel",
      },
    },
  },
}

export default config