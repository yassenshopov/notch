package com.yassenshopov.notch.vehicle;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import java.util.ArrayList;
import org.json.JSONException;
import java.util.List;

/** Thread-safe GPS ring + path shared between the drive foreground service and OBD sampler. */
public final class DriveLogLocation {
  private static final Object LOCK = new Object();
  private static volatile double lastLat = Double.NaN;
  private static volatile double lastLng = Double.NaN;
  private static volatile float lastAccuracyM = -1f;
  private static volatile long lastFixMs;
  private static long lastPathPointMs;
  private static final List<double[]> path = new ArrayList<>();

  private DriveLogLocation() {}

  static void reset() {
    synchronized (LOCK) {
      path.clear();
      lastLat = Double.NaN;
      lastLng = Double.NaN;
      lastAccuracyM = -1f;
      lastFixMs = 0;
      lastPathPointMs = 0;
    }
  }

  static void onFix(double lat, double lng, float accuracyM, long timeMs) {
    synchronized (LOCK) {
      lastLat = lat;
      lastLng = lng;
      lastAccuracyM = accuracyM;
      lastFixMs = timeMs;

      boolean append = path.isEmpty();
      if (!append) {
        double[] prev = path.get(path.size() - 1);
        float moved = haversineM(prev[0], prev[1], lat, lng);
        append = moved >= 2.5f || (timeMs - lastPathPointMs) >= 1200;
      }
      if (append) {
        path.add(new double[] {lat, lng});
        lastPathPointMs = timeMs;
      }
    }
  }

  static void stampOnto(JSObject row) {
    double lat = lastLat;
    double lng = lastLng;
    if (Double.isNaN(lat) || Double.isNaN(lng)) return;
    row.put("lat", lat);
    row.put("lng", lng);
    if (lastAccuracyM >= 0) row.put("accuracy_m", (double) lastAccuracyM);
  }

  static JSArray pathAsJs() {
    JSArray out = new JSArray();
    synchronized (LOCK) {
      for (double[] p : path) {
        JSArray pair = new JSArray();
        try {
          pair.put(p[0]);
          pair.put(p[1]);
          out.put(pair);
        } catch (JSONException ignored) {
          // JSONArray.put does not fail for numeric values
        }
      }
    }
    return out;
  }

  private static float haversineM(double lat1, double lon1, double lat2, double lon2) {
    double rLat1 = Math.toRadians(lat1);
    double rLat2 = Math.toRadians(lat2);
    double dLat = rLat2 - rLat1;
    double dLon = Math.toRadians(lon2 - lon1);
    double a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2)
            + Math.cos(rLat1) * Math.cos(rLat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    double c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return (float) (6371000.0 * c);
  }
}