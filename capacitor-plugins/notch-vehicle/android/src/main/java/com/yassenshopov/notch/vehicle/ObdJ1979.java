package com.yassenshopov.notch.vehicle;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** SAE J1979 Mode 01 helpers for drive recorder — read-only, no writes. */
final class ObdJ1979 {
  private ObdJ1979() {}

  static final String DECODER_VERSION = "0.4.1";

  private static final Pattern TOKEN = Pattern.compile("[0-9A-Fa-f]{2}");
  private static final Pattern HEADER =
      Pattern.compile("^([0-9A-F]{3,8})\\s+(\\d+)\\s+(.+)$", Pattern.CASE_INSENSITIVE);

  enum Quality {
    valid,
    timeout,
    malformed,
    no_data,
    unsupported,
    mismatch
  }

  static class Parsed {
    Quality quality;
    List<Integer> payload = new ArrayList<>();
    String raw;
    String detail;
    String responderId;
  }

  static String normalizePid(String pidHex) {
    String compact = pidHex.toUpperCase(Locale.US).replace(" ", "");
    if (compact.startsWith("01") && compact.length() == 4) return compact.substring(2);
    if (compact.length() == 1) return "0" + compact;
    return compact;
  }

  /** Data bytes after `41 <pid>`. Null when the PID is not in the table (slice is capped by the caller). */
  static Integer expectedPayloadLength(String pidHex) {
    String pid = normalizePid(pidHex);
    switch (pid) {
      case "01":
        return 4;
      case "03":
        return 2;
      case "04":
      case "05":
      case "06":
      case "07":
      case "0A":
      case "0B":
      case "0D":
      case "0E":
      case "0F":
      case "11":
      case "13":
      case "1D":
      case "2F":
      case "33":
      case "45":
      case "46":
      case "49":
      case "4A":
      case "5C":
        return 1;
      case "0C":
      case "10":
      case "1F":
      case "42":
      case "44":
      case "5E":
        return 2;
      case "00":
      case "20":
      case "40":
      case "60":
      case "80":
      case "A0":
      case "C0":
      case "E0":
        return 4;
      default:
        break;
    }
    int value = Integer.parseInt(pid, 16);
    if (value >= 0x14 && value <= 0x1b) return 2;
    if ((value >= 0x24 && value <= 0x2b) || (value >= 0x34 && value <= 0x3b)) return 4;
    return null;
  }

  static boolean isCommandEchoOnly(String raw, String command) {
    String cmd = command.replaceAll("[^0-9A-Fa-f]", "").toUpperCase(Locale.US);
    if (cmd.isEmpty() || raw == null) return false;
    String[] lines = raw.replace("\r", "\n").split("\n");
    boolean any = false;
    for (String line : lines) {
      String stripped = line.replace(">", "").trim();
      if (stripped.isEmpty()) continue;
      any = true;
      String compact = stripped.replaceAll("[^0-9A-Fa-f]", "").toUpperCase(Locale.US);
      if (!compact.equals(cmd)) return false;
    }
    return any;
  }

  static Parsed parseMode01(String raw, String pidHex) {
    Parsed parsed = new Parsed();
    parsed.raw = raw;
    String pid = normalizePid(pidHex);
    int pidValue = Integer.parseInt(pid, 16);
    String command = "01" + pid;
    Integer expected = expectedPayloadLength(pid);

    if (raw == null || raw.trim().isEmpty()) {
      parsed.quality = Quality.timeout;
      parsed.detail = "timeout";
      return parsed;
    }

    Integer mismatched = null;
    String[] lines = raw.replace("\r", "\n").split("\n");
    for (String line : lines) {
      String stripped = line.replace(">", "").trim();
      if (stripped.isEmpty()) continue;
      String compact = stripped.replaceAll("[^0-9A-Fa-f]", "").toUpperCase(Locale.US);
      if (compact.equals(command)) continue;

      String body = stripped;
      Matcher header = HEADER.matcher(stripped);
      if (header.find()) {
        int count = Integer.parseInt(header.group(2));
        if (count >= 1 && count <= 8) {
          parsed.responderId = header.group(1).toUpperCase(Locale.US);
          body = header.group(3);
        }
      }
      List<Integer> tokens = tokens(body);
      for (int i = 0; i < tokens.size() - 1; i++) {
        if (tokens.get(i) != 0x41) continue;
        if (tokens.get(i + 1) != pidValue) {
          if (mismatched == null) mismatched = tokens.get(i + 1);
          continue;
        }
        List<Integer> available = tokens.subList(i + 2, tokens.size());
        if (expected != null && available.size() < expected) {
          parsed.quality = Quality.malformed;
          parsed.detail = "short_payload";
          parsed.payload.addAll(available);
          return parsed;
        }
        int take = expected != null ? expected : Math.min(8, available.size());
        parsed.payload.addAll(available.subList(0, take));
        parsed.quality = Quality.valid;
        return parsed;
      }
    }

    String upper = raw.toUpperCase(Locale.US);
    if (upper.contains("NO DATA")
        || upper.contains("UNABLE TO CONNECT")
        || upper.contains("CAN ERROR")
        || upper.contains("BUS INIT")) {
      parsed.quality = Quality.no_data;
      parsed.detail = "no_data";
      return parsed;
    }
    if (isCommandEchoOnly(raw, command)) {
      parsed.quality = Quality.timeout;
      parsed.detail = "command_echo";
      return parsed;
    }
    if (upper.contains("SEARCHING")) {
      parsed.quality = Quality.timeout;
      parsed.detail = "searching";
      return parsed;
    }
    if (mismatched != null) {
      parsed.quality = Quality.mismatch;
      parsed.detail = String.format(Locale.US, "response_pid_%02x", mismatched);
      return parsed;
    }
    if (upper.contains("ERROR") || raw.contains("?")) {
      parsed.quality = Quality.malformed;
      parsed.detail = "adapter_error";
      return parsed;
    }
    parsed.quality = Quality.malformed;
    parsed.detail = "no_mode01_frame";
    return parsed;
  }

  private static List<Integer> tokens(String line) {
    List<Integer> tokens = new ArrayList<>();
    Matcher matcher = TOKEN.matcher(line);
    while (matcher.find()) tokens.add(Integer.parseInt(matcher.group(), 16));
    return tokens;
  }

  static List<Integer> bitmapPids(int base, List<Integer> data) {
    List<Integer> out = new ArrayList<>();
    for (int j = 0; j < Math.min(4, data.size()); j++) {
      int b = data.get(j);
      for (int bit = 0; bit < 8; bit++) {
        if ((b & (1 << (7 - bit))) != 0) {
          int pid = base + 1 + j * 8 + bit;
          if (pid <= 0xff) out.add(pid);
        }
      }
    }
    return out;
  }

  static Double decodeRpm(List<Integer> payload) {
    if (payload.size() < 2) return null;
    return (payload.get(0) * 256 + payload.get(1)) / 4.0;
  }

  static Double decodePct(int a) {
    return a * 100.0 / 255.0;
  }

  /** SAE fuel trim percent. 0x80 → 0, 0xA0 → +25. Not A×100/255 and not A×100/512. */
  static Double decodeTrim(int a) {
    return (a - 128) * 100.0 / 128.0;
  }

  static String fuelSystemStatus(int a) {
    switch (a) {
      case 0:
        return "unused";
      case 1:
        return "OL-not-all-conditions";
      case 2:
        return "CL-O2-feedback";
      case 4:
        return "OL-drive-conditions";
      case 8:
        return "OL-fault";
      case 16:
        return "CL-fault";
      default:
        return String.format(Locale.US, "0x%02X", a);
    }
  }

  /** Standard PIDs to poll when supported bitmap includes them. */
  static Set<String> defaultMazda6Seed() {
    String[] hex = {
      "03", "04", "05", "06", "07", "0C", "0D", "0E", "0F", "10", "11", "1F", "42", "49"
    };
    Set<String> s = new HashSet<>();
    for (String h : hex) s.add(h);
    return s;
  }

  static String tierFor(String pidHex) {
    String h = normalizePid(pidHex);
    if (h.equals("0C") || h.equals("0D") || h.equals("11") || h.equals("49") || h.equals("4A") || h.equals("04")) {
      return "fast";
    }
    if (h.equals("05")
        || h.equals("42")
        || h.equals("06")
        || h.equals("07")
        || h.equals("10")
        || h.equals("03")
        || h.equals("0F")
        || h.equals("0B")
        || h.equals("0E")) {
      return "medium";
    }
    return "slow";
  }

  /** Keep in sync with src/lib/car-obd-scheduler.ts */
  static int baseIntervalMs(String pidHex) {
    switch (normalizePid(pidHex)) {
      case "0C":
      case "0D":
        return 200;
      case "06":
      case "10":
        return 400;
      case "05":
      case "42":
      case "07":
      case "03":
        return 1000;
      case "14":
      case "34":
        return 2500;
      case "0F":
        return 2000;
      default:
        break;
    }
    String tier = tierFor(pidHex);
    if ("fast".equals(tier)) return 800;
    if ("medium".equals(tier)) return 2000;
    return 5000;
  }

  static int freshnessMs(int intervalMs) {
    return Math.max(1500, (int) Math.round(intervalMs * 2.5));
  }

  static int backoffIntervalMs(int baseMs, int consecutiveFailures) {
    if (consecutiveFailures < 3) return baseMs;
    int exponent = consecutiveFailures - 2;
    int mult = Math.min(32, 1 << Math.min(exponent, 5));
    return Math.min(30_000, baseMs * mult);
  }

  static int maxIntervalMs(String pidHex) {
    switch (normalizePid(pidHex)) {
      case "03":
      case "14":
      case "34":
        return 6000;
      case "04":
      case "0B":
      case "0E":
      case "0F":
      case "11":
      case "49":
        return 8000;
      default:
        break;
    }
    String tier = tierFor(pidHex);
    if ("fast".equals(tier)) return 4000;
    if ("medium".equals(tier)) return 10000;
    return 18000;
  }

  static int priorityRank(String pidHex) {
    String pid = normalizePid(pidHex);
    String[] order = {"0C", "0D", "05", "42", "06", "07", "10", "03", "34", "14"};
    for (int i = 0; i < order.length; i++) {
      if (order[i].equals(pid)) return i;
    }
    return 1000;
  }
}
