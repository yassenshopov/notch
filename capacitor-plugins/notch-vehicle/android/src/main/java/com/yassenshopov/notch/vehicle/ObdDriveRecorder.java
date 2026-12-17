package com.yassenshopov.notch.vehicle;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import java.io.IOException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * One ELM327 request per acquire call, on that PID's own schedule.
 * Telemetry rows are emitted on a separate 650ms clock from the latest readings.
 */
final class ObdDriveRecorder {
  static final int SNAPSHOT_INTERVAL_MS = 650;
  private static final int DIAGNOSTIC_CAP = 400;
  private static final int STFT_RAW_CAP = 250;
  private static final int FUEL_RAW_CAP = 250;

  interface Transceive {
    String transceive(String cmd, int waitMs) throws IOException, InterruptedException;
  }

  private static final class PidRuntime {
    long nextDueAt;
    int consecutiveFailures;
    Long lastSuccessAt;
  }

  private static final class Reading {
    String pid;
    String signal;
    Double number;
    String text;
    String unit;
    long measuredAtMs;
    int latencyMs;
    String raw;
  }

  private static final class ModeCapture {
    String status;
    JSObject meta;
    JSArray codes;
  }

  private final Transceive elm;
  private final long t0Ms;
  private long nextSnapshotAt;
  private long lastSnapshotAt = -1;
  private String lastPhase = "unknown";
  private Double prevRpm = null;
  private boolean coolantFramingNoted = false;

  private final Set<String> supported = new HashSet<>(ObdJ1979.defaultMazda6Seed());
  private final Map<String, PidRuntime> pidState = new HashMap<>();
  private final Map<String, Reading> readings = new HashMap<>();
  private final Map<String, int[]> failureCounts = new HashMap<>();
  private final List<JSObject> frames = new ArrayList<>();
  private final List<JSObject> diagnostics = new ArrayList<>();
  private final List<JSObject> stftRaw = new ArrayList<>();
  private final List<JSObject> fuelRaw = new ArrayList<>();
  private final List<Long> snapshotGaps = new ArrayList<>();
  private JSObject dtcStart;
  private JSObject dtcEnd;

  ObdDriveRecorder(Transceive elm, long t0Ms) {
    this.elm = elm;
    this.t0Ms = t0Ms;
  }

  void captureDtcBookendsStart() {
    try {
      dtcStart = snapshotDtcs();
    } catch (Exception ignored) {
      dtcStart = null;
    }
  }

  void discoverSupported() {
    String[] bases = {"00", "20", "40", "60", "80", "A0", "C0", "E0"};
    Set<String> discovered = new HashSet<>();
    for (String base : bases) {
      try {
        String raw = elm.transceive("01" + base, 500);
        ObdJ1979.Parsed parsed = ObdJ1979.parseMode01(raw, base);
        if (parsed.quality == ObdJ1979.Quality.valid && parsed.payload.size() >= 4) {
          for (Integer n : ObdJ1979.bitmapPids(Integer.parseInt(base, 16), parsed.payload)) {
            discovered.add(String.format(Locale.US, "%02X", n));
          }
        }
      } catch (Exception ignored) {
        /* keep seed */
      }
    }
    if (!discovered.isEmpty()) {
      supported.clear();
      supported.addAll(discovered);
    }
  }

  /** @return true when a command was sent */
  boolean acquireNext(long now) throws IOException, InterruptedException {
    String hex = selectDue(now);
    if (hex == null) return false;
    int timeout = ObdJ1979.priorityRank(hex) <= 1 ? 250 : 450;
    long reqStart = System.currentTimeMillis();
    String raw;
    try {
      raw = elm.transceive("01" + hex, timeout);
    } catch (IOException e) {
      raw = "";
    }
    int latency = (int) (System.currentTimeMillis() - reqStart);
    ObdJ1979.Parsed parsed = ObdJ1979.parseMode01(raw, hex);
    boolean failed = parsed.quality != ObdJ1979.Quality.valid;
    noteFailure(hex, failed);
    PidRuntime state = pidState.computeIfAbsent(hex, key -> new PidRuntime());
    state.consecutiveFailures = failed ? state.consecutiveFailures + 1 : 0;
    if (!failed) state.lastSuccessAt = now;
    state.nextDueAt = now + ObdJ1979.backoffIntervalMs(ObdJ1979.baseIntervalMs(hex), state.consecutiveFailures);
    if (failed) {
      logDiagnostic(now, hex, parsed.detail != null ? parsed.detail : parsed.quality.name(), latency, raw);
      if ("05".equals(hex)
          && !coolantFramingNoted
          && ("command_echo".equals(parsed.detail) || parsed.quality == ObdJ1979.Quality.mismatch)) {
        coolantFramingNoted = true;
        logDiagnostic(
            now,
            hex,
            "Coolant PID 0105 uses (A-40) and previously decoded. This failure is framing: the adapter returned only the command echo, or a 41 frame for a different PID.",
            latency,
            raw);
      }
      return true;
    }
    applyDecoded(hex, parsed.payload, raw, latency, reqStart);
    return true;
  }

  JSObject snapshotIfDue(long now) {
    if (!frames.isEmpty() && now < nextSnapshotAt) return null;
    double tS = Math.round((now - t0Ms) / 100.0) / 10.0;
    String iso = Instant.ofEpochMilli(now).toString();
    JSObject signals = projectSignals(now);
    Double rpm = knownNumber("rpm");
    Double speed = knownNumber("speed_kmh");
    Double runtime = freshNumber("runtime_s", now);
    String phase = detectPhase(rpm, speed, runtime, tS);
    lastPhase = phase;
    prevRpm = rpm;

    JSObject frame = new JSObject();
    frame.put("t_s", tS);
    frame.put("iso", iso);
    frame.put("phase", phase);
    frame.put("signals", signals);
    copyLegacyFields(frame);
    frames.add(frame);
    if (lastSnapshotAt >= 0) snapshotGaps.add(now - lastSnapshotAt);
    lastSnapshotAt = now;
    nextSnapshotAt = now + SNAPSHOT_INTERVAL_MS;
    return frame;
  }

  JSObject finishRecord() throws Exception {
    try {
      dtcEnd = snapshotDtcs();
    } catch (Exception ignored) {
      dtcEnd = null;
    }
    JSObject counts = new JSObject();
    counts.put("t_s", 0);
    counts.put("at", Instant.now().toString());
    counts.put("kind", "throughput");
    counts.put("detail", failureJson());
    diagnostics.add(counts);

    JSObject record = new JSObject();
    record.put("schemaVersion", "1.0.0");
    record.put("decoderVersion", ObdJ1979.DECODER_VERSION);
    record.put("capabilityRegistry", buildRegistry());
    JSArray frameArr = new JSArray();
    for (JSObject f : frames) frameArr.put(f);
    record.put("frames", frameArr);
    JSArray diagArr = new JSArray();
    for (JSObject d : diagnostics) diagArr.put(d);
    record.put("diagnostics", diagArr);
    JSArray stftArr = new JSArray();
    for (JSObject s : stftRaw) stftArr.put(s);
    record.put("stftRawVerification", stftArr);
    JSArray fuelArr = new JSArray();
    for (JSObject s : fuelRaw) fuelArr.put(s);
    record.put("fuelSystemRawVerification", fuelArr);
    JSObject throughput = new JSObject();
    throughput.put("adaptedTargetPeriodMs", SNAPSHOT_INTERVAL_MS);
    throughput.put("sampleLoops", snapshotGaps.size());
    record.put("throughput", throughput);
    JSObject dtc = new JSObject();
    dtc.put("start", dtcStart);
    dtc.put("end", dtcEnd);
    record.put("dtcSnapshots", dtc);
    JSObject mfg = new JSObject();
    mfg.put("status", "not_probed");
    mfg.put("note", "Mazda extended PCM/TCM params not probed — see docs/obd2/mazda-manufacturer-pids.md");
    record.put("manufacturerParams", mfg);
    return record;
  }

  int frameCount() {
    return frames.size();
  }

  private String selectDue(long now) {
    String best = null;
    double bestScore = -1;
    int bestRank = 1000;
    long bestDue = Long.MAX_VALUE;
    for (String hex : supported) {
      PidRuntime state = pidState.get(hex);
      long due = state == null ? 0 : state.nextDueAt;
      long last = state == null || state.lastSuccessAt == null ? 0 : state.lastSuccessAt;
      int interval = ObdJ1979.baseIntervalMs(hex);
      int ceiling = ObdJ1979.maxIntervalMs(hex);
      double starve = last == 0 ? Double.POSITIVE_INFINITY : Math.max(0, (double) (now - last) / ceiling);
      double overdue = now < due ? 0 : (double) (now - due) / interval;
      if (starve <= 0 && overdue <= 0 && now < due) continue;
      double score = starve > 0 ? starve : overdue;
      int rank = ObdJ1979.priorityRank(hex);
      if (best == null
          || score > bestScore + 1e-6
          || (Math.abs(score - bestScore) < 1e-6 && rank < bestRank)
          || (Math.abs(score - bestScore) < 1e-6 && rank == bestRank && due < bestDue)) {
        best = hex;
        bestScore = score;
        bestRank = rank;
        bestDue = due;
      }
    }
    return best;
  }

  private void applyDecoded(String hex, List<Integer> payload, String raw, int latencyMs, long measuredAt) {
    String pid = hex.toUpperCase(Locale.US);
    int pidValue = Integer.parseInt(pid, 16);
    if ("0C".equals(pid)) {
      storeNumber(pid, "rpm", ObdJ1979.decodeRpm(payload), "rpm", raw, latencyMs, measuredAt);
    } else if ("0D".equals(pid)) {
      storeNumber(pid, "speed_kmh", payload.isEmpty() ? null : (double) payload.get(0), "km/h", raw, latencyMs, measuredAt);
    } else if ("04".equals(pid) || "11".equals(pid) || "49".equals(pid) || "4A".equals(pid) || "45".equals(pid)) {
      storeNumber(pid, signalName(pid), payload.isEmpty() ? null : round1(ObdJ1979.decodePct(payload.get(0))), "%", raw, latencyMs, measuredAt);
    } else if ("05".equals(pid)) {
      storeNumber(pid, "coolant_c", payload.isEmpty() ? null : (double) (payload.get(0) - 40), "°C", raw, latencyMs, measuredAt);
    } else if ("0F".equals(pid)) {
      storeNumber(pid, "iat_c", payload.isEmpty() ? null : (double) (payload.get(0) - 40), "°C", raw, latencyMs, measuredAt);
    } else if ("46".equals(pid)) {
      storeNumber(pid, "ambient_c", payload.isEmpty() ? null : (double) (payload.get(0) - 40), "°C", raw, latencyMs, measuredAt);
    } else if ("5C".equals(pid)) {
      storeNumber(pid, "oil_temp_c", payload.isEmpty() ? null : (double) (payload.get(0) - 40), "°C", raw, latencyMs, measuredAt);
    } else if ("06".equals(pid)) {
      Double trim = payload.isEmpty() ? null : round1(ObdJ1979.decodeTrim(payload.get(0)));
      storeNumber(pid, "stft_pct", trim, "%", raw, latencyMs, measuredAt);
      if (trim != null && stftRaw.size() < STFT_RAW_CAP) {
        JSObject sample = new JSObject();
        sample.put("at", Instant.ofEpochMilli(measuredAt).toString());
        sample.put("raw", clip(raw, 500));
        sample.put("dataByte", payload.get(0));
        sample.put("decodedPct", trim);
        stftRaw.add(sample);
      }
    } else if ("07".equals(pid)) {
      storeNumber(pid, "ltft_pct", payload.isEmpty() ? null : round1(ObdJ1979.decodeTrim(payload.get(0))), "%", raw, latencyMs, measuredAt);
    } else if ("0E".equals(pid)) {
      storeNumber(pid, "ignition_timing_deg", payload.isEmpty() ? null : round1(payload.get(0) / 2.0 - 64), "° BTDC", raw, latencyMs, measuredAt);
    } else if ("10".equals(pid)) {
      storeNumber(
          pid,
          "maf_gs",
          payload.size() < 2 ? null : Math.round((payload.get(0) * 256 + payload.get(1)) / 100.0 * 100.0) / 100.0,
          "g/s",
          raw,
          latencyMs,
          measuredAt);
    } else if ("0B".equals(pid) || "0A".equals(pid)) {
      storeNumber(pid, "map_kpa", payload.isEmpty() ? null : (double) payload.get(0), "kPa", raw, latencyMs, measuredAt);
    } else if ("03".equals(pid)) {
      if (payload.size() >= 2) {
        storeText(pid, "fuelSystemBank1", ObdJ1979.fuelSystemStatus(payload.get(0)), raw, latencyMs, measuredAt);
        storeText(pid, "fuelSystemBank2", ObdJ1979.fuelSystemStatus(payload.get(1)), raw, latencyMs, measuredAt);
        if (fuelRaw.size() < FUEL_RAW_CAP) {
          JSObject sample = new JSObject();
          sample.put("at", Instant.ofEpochMilli(measuredAt).toString());
          sample.put("raw", clip(raw, 500));
          sample.put("bank1Byte", payload.get(0));
          sample.put("bank2Byte", payload.get(1));
          sample.put("bank1Status", ObdJ1979.fuelSystemStatus(payload.get(0)));
          sample.put("bank2Status", ObdJ1979.fuelSystemStatus(payload.get(1)));
          fuelRaw.add(sample);
        }
      }
    } else if ("44".equals(pid)) {
      storeNumber(
          pid,
          "cmd_equiv_ratio",
          payload.size() < 2 ? null : Math.round((payload.get(0) * 256 + payload.get(1)) / 32768.0 * 10000.0) / 10000.0,
          "λ",
          raw,
          latencyMs,
          measuredAt);
    } else if (pidValue >= 0x34 && pidValue <= 0x3b && payload.size() >= 2) {
      storeNumber(
          pid,
          "wb_" + pid + "_meas_equiv_ratio",
          Math.round((payload.get(0) * 256 + payload.get(1)) / 32768.0 * 10000.0) / 10000.0,
          "λ",
          raw,
          latencyMs,
          measuredAt);
      storeNumber(
          pid,
          "wb_" + pid + "_lambda",
          Math.round((payload.get(0) * 256 + payload.get(1)) / 32768.0 * 10000.0) / 10000.0,
          "λ",
          raw,
          latencyMs,
          measuredAt);
      if (payload.size() >= 4) {
        storeNumber(
            pid,
            "wb_" + pid + "_current_ma",
            Math.round(((payload.get(2) * 256 + payload.get(3)) / 256.0 - 128) * 10.0) / 10.0,
            "mA",
            raw,
            latencyMs,
            measuredAt);
      }
    } else if ("1F".equals(pid)) {
      storeNumber(
          pid,
          "runtime_s",
          payload.size() < 2 ? null : (double) (payload.get(0) * 256 + payload.get(1)),
          "s",
          raw,
          latencyMs,
          measuredAt);
    } else if ("2F".equals(pid)) {
      storeNumber(pid, "fuel_level_pct", payload.isEmpty() ? null : round1(ObdJ1979.decodePct(payload.get(0))), "%", raw, latencyMs, measuredAt);
    } else if ("33".equals(pid)) {
      storeNumber(pid, "baro_kpa", payload.isEmpty() ? null : (double) payload.get(0), "kPa", raw, latencyMs, measuredAt);
    } else if ("42".equals(pid)) {
      storeNumber(
          pid,
          "voltage_v",
          payload.size() < 2 ? null : Math.round((payload.get(0) * 256 + payload.get(1)) / 1000.0 * 1000.0) / 1000.0,
          "V",
          raw,
          latencyMs,
          measuredAt);
    } else if (pidValue >= 0x14 && pidValue <= 0x1b && !payload.isEmpty()) {
      storeNumber(pid, "o2_" + pid + "_v", Math.round(payload.get(0) / 200.0 * 1000.0) / 1000.0, "V", raw, latencyMs, measuredAt);
      if (payload.size() >= 2) {
        storeNumber(pid, "o2_" + pid + "_stft_pct", round1(ObdJ1979.decodeTrim(payload.get(1))), "%", raw, latencyMs, measuredAt);
      }
    } else if (!payload.isEmpty()) {
      StringBuilder hexPayload = new StringBuilder();
      for (int i = 0; i < payload.size(); i++) {
        if (i > 0) hexPayload.append(' ');
        hexPayload.append(String.format(Locale.US, "%02X", payload.get(i)));
      }
      storeText(pid, "pid_" + pid + "_raw", hexPayload.toString(), raw, latencyMs, measuredAt);
    }
  }

  private String signalName(String hex) {
    switch (hex) {
      case "04":
        return "load_pct";
      case "11":
        return "throttle_pct";
      case "49":
        return "pedal_d_pct";
      case "4A":
        return "pedal_e_pct";
      case "45":
        return "rel_throttle_pct";
      default:
        return "sig_" + hex;
    }
  }

  private void storeNumber(
      String hex, String signal, Double value, String unit, String raw, int latencyMs, long measuredAt) {
    if (value == null) return;
    Reading reading = new Reading();
    reading.pid = "01" + hex;
    reading.signal = signal;
    reading.number = value;
    reading.unit = unit;
    reading.measuredAtMs = measuredAt;
    reading.latencyMs = latencyMs;
    if ("06".equals(hex)) reading.raw = clip(raw, 500);
    readings.put(signal, reading);
  }

  private void storeText(String hex, String signal, String value, String raw, int latencyMs, long measuredAt) {
    if (value == null) return;
    Reading reading = new Reading();
    reading.pid = "01" + hex;
    reading.signal = signal;
    reading.text = value;
    reading.measuredAtMs = measuredAt;
    reading.latencyMs = latencyMs;
    readings.put(signal, reading);
  }

  private JSObject projectSignals(long now) {
    JSObject signals = new JSObject();
    for (Reading reading : readings.values()) {
      int freshFor = ObdJ1979.freshnessMs(ObdJ1979.baseIntervalMs(reading.pid));
      String quality = now - reading.measuredAtMs > freshFor ? "stale" : "valid";
      JSObject row = new JSObject();
      row.put("pid", reading.pid);
      row.put("signal", reading.signal);
      if (reading.number != null) row.put("value", reading.number);
      else row.put("value", reading.text);
      if (reading.unit != null) row.put("unit", reading.unit);
      row.put("sampledAt", Instant.ofEpochMilli(reading.measuredAtMs).toString());
      row.put("quality", quality);
      row.put("latencyMs", reading.latencyMs);
      if (reading.raw != null) row.put("raw", reading.raw);
      signals.put(reading.signal, row);
    }
    return signals;
  }

  private Double knownNumber(String signal) {
    Reading reading = readings.get(signal);
    return reading == null ? null : reading.number;
  }

  private Double freshNumber(String signal, long now) {
    Reading reading = readings.get(signal);
    if (reading == null || reading.number == null) return null;
    int freshFor = ObdJ1979.freshnessMs(ObdJ1979.baseIntervalMs(reading.pid));
    if (now - reading.measuredAtMs > freshFor) return null;
    return reading.number;
  }

  private String knownText(String signal) {
    Reading reading = readings.get(signal);
    return reading == null ? null : reading.text;
  }

  private String detectPhase(Double rpm, Double speed, Double runtime, double tS) {
    if (rpm != null && rpm <= 5 && (speed == null || speed <= 1)) {
      if ("normal_driving".equals(lastPhase) || "startup".equals(lastPhase) || "parked_diagnostic".equals(lastPhase)) {
        return "engine_shutdown";
      }
      return "ignition_on_engine_off";
    }
    if (rpm != null && rpm >= 80 && rpm <= 500 && (speed == null || speed < 3)) {
      if (prevRpm != null && prevRpm <= 5) return "cranking";
      if ("cranking".equals(lastPhase)) return "cranking";
    }
    if (speed != null && speed > 5) return "normal_driving";
    if (runtime != null && runtime < 90 && rpm != null && rpm > 500) return "startup";
    if (rpm != null && rpm > 500 && rpm < 1800 && (speed == null || speed <= 3)) {
      return "stationary";
    }
    if (!"unknown".equals(lastPhase) && !"engine_shutdown".equals(lastPhase) && !"startup".equals(lastPhase)) {
      return lastPhase;
    }
    return rpm != null && rpm > 500 ? "stationary" : "unknown";
  }

  private void copyLegacyFields(JSObject frame) {
    putLegacyNumber(frame, "speed_kmh");
    putLegacyNumber(frame, "rpm");
    putLegacyNumber(frame, "coolant_c");
    putLegacyNumber(frame, "load_pct");
    putLegacyNumber(frame, "throttle_pct");
    putLegacyNumber(frame, "stft_pct");
    putLegacyNumber(frame, "ltft_pct");
    putLegacyNumber(frame, "maf_gs");
    putLegacyNumber(frame, "voltage_v");
    putLegacyNumber(frame, "iat_c");
    putLegacyNumber(frame, "pedal_d_pct");
    Double o2 = knownNumber("o2_14_v");
    if (o2 == null) frame.put("o2_b1s1_v", null);
    else frame.put("o2_b1s1_v", o2);
    String fuel = knownText("fuelSystemBank1");
    if (fuel == null) frame.put("fuel_system_status", null);
    else frame.put("fuel_system_status", fuel);
  }

  private void putLegacyNumber(JSObject frame, String signal) {
    Double value = knownNumber(signal);
    if (value == null) frame.put(signal, null);
    else frame.put(signal, value);
  }

  private void noteFailure(String hex, boolean failed) {
    int[] row = failureCounts.computeIfAbsent("01" + hex, key -> new int[2]);
    row[0] += 1;
    if (failed) row[1] += 1;
  }

  private String failureJson() {
    StringBuilder sb = new StringBuilder("{");
    boolean first = true;
    for (Map.Entry<String, int[]> entry : failureCounts.entrySet()) {
      if (!first) sb.append(',');
      first = false;
      sb.append('"').append(entry.getKey()).append('"');
      sb.append(":{");
      sb.append("\"attempts\":").append(entry.getValue()[0]);
      sb.append(",\"failures\":").append(entry.getValue()[1]);
      sb.append('}');
    }
    sb.append('}');
    return sb.toString();
  }

  private void logDiagnostic(long now, String hex, String detail, int latency, String raw) {
    if (diagnostics.size() >= DIAGNOSTIC_CAP) return;
    JSObject d = new JSObject();
    d.put("t_s", Math.round((now - t0Ms) / 100.0) / 10.0);
    d.put("at", Instant.now().toString());
    d.put("kind", "request_error");
    d.put("pid", "01" + hex);
    d.put("latencyMs", latency);
    d.put("detail", detail);
    if (raw != null && !raw.isEmpty()) d.put("raw", clip(raw, 200));
    diagnostics.add(d);
  }

  private JSObject snapshotDtcs() throws IOException, InterruptedException {
    ModeCapture stored = captureMode("03", 0x43);
    ModeCapture pending = captureMode("07", 0x47);
    ModeCapture permanent = captureMode("0A", 0x4A);
    String milRaw = elm.transceive("0101", 600);
    ObdJ1979.Parsed mil = ObdJ1979.parseMode01(milRaw, "01");
    Boolean milOn = mil.quality == ObdJ1979.Quality.valid && !mil.payload.isEmpty()
        ? (mil.payload.get(0) & 0x80) != 0
        : null;
    String milStatus = mil.quality == ObdJ1979.Quality.valid
        ? "ok"
        : mil.quality == ObdJ1979.Quality.no_data
            ? "no_data"
            : mil.quality == ObdJ1979.Quality.timeout ? "timeout" : "malformed";

    JSObject milMeta = new JSObject();
    milMeta.put("mode", "0101");
    milMeta.put("status", milStatus);
    if (milOn != null) milMeta.put("milOn", milOn.booleanValue());
    if (mil.detail != null) milMeta.put("detail", mil.detail);
    if (milRaw != null && !milRaw.isEmpty()) milMeta.put("raw", clip(milRaw, 500));

    JSObject modes = new JSObject();
    modes.put("stored", stored.meta);
    modes.put("pending", pending.meta);
    modes.put("permanent", permanent.meta);
    modes.put("mil", milMeta);

    StringBuilder note = new StringBuilder();
    appendModeNote(note, "03", stored.status);
    appendModeNote(note, "07", pending.status);
    appendModeNote(note, "0A", permanent.status);
    appendModeNote(note, "0101", milStatus);

    JSObject snap = new JSObject();
    snap.put("capturedAt", Instant.now().toString());
    if (milOn == null) snap.put("milOn", null);
    else snap.put("milOn", milOn.booleanValue());
    snap.put("stored", "ok".equals(stored.status) ? stored.codes : new JSArray());
    snap.put("pending", "ok".equals(pending.status) ? pending.codes : new JSArray());
    snap.put("permanent", "ok".equals(permanent.status) ? permanent.codes : new JSArray());
    snap.put("modes", modes);
    if (note.length() > 0) snap.put("note", note.toString());
    return snap;
  }

  private ModeCapture captureMode(String command, int responseByte) throws IOException, InterruptedException {
    String raw = elm.transceive(command, 800);
    ModeCapture capture = new ModeCapture();
    capture.codes = new JSArray();
    capture.meta = new JSObject();
    capture.meta.put("mode", command);
    if (raw == null || raw.trim().isEmpty() || ObdJ1979.isCommandEchoOnly(raw, command)) {
      capture.status = "timeout";
      capture.meta.put("detail", raw != null && !raw.trim().isEmpty() ? "command_echo" : "timeout");
    } else if (isNoData(raw)) {
      capture.status = "no_data";
      capture.meta.put("detail", "no_data");
    } else if (raw.contains("?") || raw.toUpperCase(Locale.US).contains("ERROR")) {
      capture.status = "error";
      capture.meta.put("detail", "adapter_error");
    } else if (!containsByte(raw, responseByte)) {
      capture.status = "malformed";
      capture.meta.put("detail", "no_mode_frame");
    } else {
      capture.status = "ok";
      capture.codes = parseDtcCodes(raw, responseByte);
    }
    capture.meta.put("status", capture.status);
    capture.meta.put("count", capture.codes.length());
    if (raw != null && !raw.isEmpty()) capture.meta.put("raw", clip(raw, 500));
    return capture;
  }

  private static void appendModeNote(StringBuilder note, String mode, String status) {
    if ("ok".equals(status)) return;
    if (note.length() > 0) note.append("; ");
    note.append(mode).append(':').append(status);
  }

  private static boolean isNoData(String raw) {
    String upper = raw.toUpperCase(Locale.US);
    return upper.contains("NO DATA")
        || upper.contains("UNABLE TO CONNECT")
        || upper.contains("CAN ERROR")
        || upper.contains("BUS INIT");
  }

  private static boolean containsByte(String raw, int responseByte) {
    java.util.regex.Matcher matcher = java.util.regex.Pattern.compile("[0-9A-Fa-f]{2}").matcher(raw);
    while (matcher.find()) {
      if (Integer.parseInt(matcher.group(), 16) == responseByte) return true;
    }
    return false;
  }

  private static JSArray parseDtcCodes(String raw, int responseByte) {
    JSArray arr = new JSArray();
    if (raw == null) return arr;
    java.util.regex.Matcher matcher = java.util.regex.Pattern.compile("[0-9A-Fa-f]{2}").matcher(raw);
    List<Integer> data = new ArrayList<>();
    while (matcher.find()) data.add(Integer.parseInt(matcher.group(), 16));
    for (int i = 0; i < data.size(); i++) {
      if (data.get(i) == responseByte && i + 1 < data.size()) {
        int count = data.get(i + 1);
        i += 2;
        for (int n = 0; n < count && i + 1 < data.size(); n++, i += 2) {
          int a = data.get(i);
          int b = data.get(i + 1);
          if (a == 0 && b == 0) continue;
          String family = new String[] {"P", "C", "B", "U"}[(a >> 6) & 3];
          String code =
              family
                  + ((a >> 4) & 3)
                  + String.format(Locale.US, "%01X", a & 0xf)
                  + String.format(Locale.US, "%02X", b);
          arr.put(code);
        }
        break;
      }
    }
    return arr;
  }

  private JSObject buildRegistry() {
    JSObject reg = new JSObject();
    reg.put("vehicleId", "mazda6");
    reg.put("discoveredAt", Instant.now().toString());
    reg.put("decoderVersion", ObdJ1979.DECODER_VERSION);
    JSArray pids = new JSArray();
    for (String hex : supported) {
      JSObject entry = new JSObject();
      entry.put("pid", "01" + hex);
      entry.put("tier", ObdJ1979.tierFor(hex));
      pids.put(entry);
    }
    reg.put("supported", pids);
    return reg;
  }

  private static double round1(double value) {
    return Math.round(value * 10.0) / 10.0;
  }

  private static String clip(String raw, int max) {
    if (raw == null) return null;
    return raw.length() > max ? raw.substring(0, max) : raw;
  }
}
