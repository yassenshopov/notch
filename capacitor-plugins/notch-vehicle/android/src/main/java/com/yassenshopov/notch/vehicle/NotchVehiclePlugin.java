package com.yassenshopov.notch.vehicle;

import android.Manifest;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothSocket;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@CapacitorPlugin(
    name = "NotchVehicle",
    permissions = {
      @Permission(
          strings = {
            Manifest.permission.BLUETOOTH_CONNECT,
            Manifest.permission.BLUETOOTH_SCAN,
          },
          alias = "bluetooth")
    })
public class NotchVehiclePlugin extends Plugin {
  private static final UUID SPP_UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
  private static final ExecutorService IO = Executors.newSingleThreadExecutor();
  private static final Handler MAIN = new Handler(Looper.getMainLooper());

  private BluetoothSocket socket;
  private InputStream in;
  private OutputStream out;
  private String connectedName = "";
  private volatile boolean logging = false;
  private volatile int sampleCount = 0;

  private final List<JSObject> driveSamples = new ArrayList<>();
  private volatile long driveT0Ms = 0;
  private volatile long lastSlowMs = 0;
  private double lastCoolant = 0;
  private double lastLoad = 0;
  private double lastThrottle = 0;

  @PluginMethod
  public void listBondedDevices(PluginCall call) {
    if (!ensureBluetoothPermissions(call, "bluetoothListCallback")) {
      return;
    }
    listBondedDevicesImpl(call);
  }

  @PermissionCallback
  private void bluetoothListCallback(PluginCall call) {
    if (getPermissionState("bluetooth") == PermissionState.GRANTED) {
      listBondedDevicesImpl(call);
    } else {
      reject(call, "Nearby devices permission required (Bluetooth)");
    }
  }

  private void listBondedDevicesImpl(PluginCall call) {
    IO.execute(
        () -> {
          try {
            BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
            if (adapter == null) {
              reject(call, "Bluetooth not available");
              return;
            }
            JSArray devices = new JSArray();
            Set<BluetoothDevice> bonded = adapter.getBondedDevices();
            if (bonded != null) {
              for (BluetoothDevice d : bonded) {
                JSObject row = new JSObject();
                String name = d.getName() != null ? d.getName() : "Unknown";
                row.put("name", name);
                row.put("address", d.getAddress());
                devices.put(row);
              }
            }
            JSObject ret = new JSObject();
            ret.put("devices", devices);
            resolve(call, ret);
          } catch (Exception e) {
            reject(call, e.getMessage());
          }
        });
  }

  @PluginMethod
  public void connect(PluginCall call) {
    if (!ensureBluetoothPermissions(call, "bluetoothPermsCallback")) {
      return;
    }
    performConnect(call);
  }

  @PermissionCallback
  private void bluetoothPermsCallback(PluginCall call) {
    if (getPermissionState("bluetooth") == PermissionState.GRANTED) {
      performConnect(call);
    } else {
      reject(call, "Nearby devices permission required (Bluetooth)");
    }
  }

  /** Android 12+ needs CONNECT + SCAN before cancelDiscovery / bonded device names. */
  private boolean ensureBluetoothPermissions(PluginCall call, String callbackName) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
      return true;
    }
    if (getPermissionState("bluetooth") != PermissionState.GRANTED) {
      requestPermissionForAlias("bluetooth", call, callbackName);
      return false;
    }
    return true;
  }

  private void safeCancelDiscovery(BluetoothAdapter adapter) {
    if (adapter == null || !adapter.isDiscovering()) {
      return;
    }
    try {
      adapter.cancelDiscovery();
    } catch (SecurityException ignored) {
      /* bonded SPP connect still works without scan */
    }
  }

  private void performConnect(PluginCall call) {
    String address = call.getString("address");
    String nameHint = call.getString("nameHint", "Vlink");
    IO.execute(
        () -> {
          try {
            disconnectSilently();
            BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
            if (adapter == null) {
              reject(call, "Bluetooth not available");
              return;
            }
            BluetoothDevice device = null;
            if (address != null && !address.isEmpty()) {
              device = adapter.getRemoteDevice(address);
            } else {
              Set<BluetoothDevice> bonded = adapter.getBondedDevices();
              if (bonded != null) {
                for (BluetoothDevice d : bonded) {
                  String n = d.getName() != null ? d.getName() : "";
                  if (n.toLowerCase().contains(nameHint.toLowerCase())) {
                    device = d;
                    break;
                  }
                }
              }
            }
            if (device == null) {
              reject(call, "No bonded OBD device found");
              return;
            }
            socket = device.createRfcommSocketToServiceRecord(SPP_UUID);
            safeCancelDiscovery(adapter);
            socket.connect();
            in = socket.getInputStream();
            out = socket.getOutputStream();
            connectedName = device.getName() != null ? device.getName() : device.getAddress();
            JSObject ret = new JSObject();
            ret.put("connected", true);
            ret.put("name", connectedName);
            resolve(call, ret);
          } catch (Exception e) {
            disconnectSilently();
            reject(call, e.getMessage());
          }
        });
  }

  @PluginMethod
  public void disconnect(PluginCall call) {
    IO.execute(
        () -> {
          disconnectSilently();
          resolve(call);
        });
  }

  @PluginMethod
  public void transceive(PluginCall call) {
    if (logging) {
      reject(call, "Drive logging owns the adapter — stop the drive first");
      return;
    }
    String command = call.getString("command", "");
    int waitMs = call.getInt("waitMs", 400);
    IO.execute(
        () -> {
          try {
            String response = transceiveObd(command, waitMs);
            JSObject ret = new JSObject();
            ret.put("response", response);
            resolve(call, ret);
          } catch (Exception e) {
            reject(call, e.getMessage());
          }
        });
  }

  @PluginMethod
  public void startDriveLogging(PluginCall call) {
    if (logging) {
      JSObject ret = new JSObject();
      ret.put("started", true);
      resolve(call, ret);
      return;
    }
    logging = true;
    sampleCount = 0;
    driveSamples.clear();
    DriveLogLocation.reset();
    driveT0Ms = System.currentTimeMillis();
    lastSlowMs = driveT0Ms;
    lastCoolant = 0;
    lastLoad = 0;
    lastThrottle = 0;
    NotchDriveService.start(getContext());
    IO.execute(this::driveSampleLoop);
    JSObject ret = new JSObject();
    ret.put("started", true);
    resolve(call, ret);
  }

  @PluginMethod
  public void stopDriveLogging(PluginCall call) {
    logging = false;
    NotchDriveService.stop(getContext());
    IO.execute(
        () -> {
          try {
            JSArray samples = new JSArray();
            synchronized (driveSamples) {
              for (JSObject row : driveSamples) {
                samples.put(row);
              }
            }
            JSObject ret = new JSObject();
            ret.put("path", "");
            ret.put("gpsPath", DriveLogLocation.pathAsJs());
            ret.put("samples", samples);
            resolve(call, ret);
          } catch (Exception e) {
            reject(call, e.getMessage());
          }
        });
  }

  @PluginMethod
  public void getStatus(PluginCall call) {
    JSObject ret = new JSObject();
    ret.put("connected", socket != null && socket.isConnected());
    ret.put("deviceName", connectedName);
    ret.put("logging", logging);
    ret.put("samples", sampleCount);
    resolve(call, ret);
  }

  /** ~2 Hz fast loop (speed + RPM); slow PIDs ~5s; GPS stamped each sample from foreground service. */
  private void driveSampleLoop() {
    final int fastWaitMs = 260;
    final int slowWaitMs = 300;
    final long targetPeriodMs = 280;

    while (logging && out != null && in != null) {
      long loopStart = System.currentTimeMillis();
      try {
        JSObject row = new JSObject();
        double tS = Math.round((loopStart - driveT0Ms) / 100.0) / 10.0;
        row.put("t_s", tS);
        row.put("iso", Instant.ofEpochMilli(loopStart).toString());

        String spdRaw = transceiveObd("010D", fastWaitMs);
        Integer speed = parseU8(spdRaw, "0D");
        row.put("speed_kmh", speed != null ? speed : 0);

        String rpmRaw = transceiveObd("010C", fastWaitMs);
        Double rpm = parseRpm(rpmRaw);
        row.put("rpm", rpm != null ? rpm : 0);

        if (loopStart - lastSlowMs >= 5000) {
          String ectRaw = transceiveObd("0105", slowWaitMs);
          Integer ect = parseU8(ectRaw, "05");
          lastCoolant = ect != null ? ect - 40 : lastCoolant;

          String loadRaw = transceiveObd("0104", slowWaitMs);
          Integer load = parseU8(loadRaw, "04");
          lastLoad = load != null ? Math.round(load * 1000.0 / 255) / 10.0 : lastLoad;

          String thrRaw = transceiveObd("0111", slowWaitMs);
          Integer thr = parseU8(thrRaw, "11");
          lastThrottle = thr != null ? Math.round(thr * 1000.0 / 255) / 10.0 : lastThrottle;

          lastSlowMs = loopStart;
        }

        row.put("coolant_c", lastCoolant);
        row.put("load_pct", lastLoad);
        row.put("throttle_pct", lastThrottle);
        DriveLogLocation.stampOnto(row);

        synchronized (driveSamples) {
          driveSamples.add(row);
          sampleCount = driveSamples.size();
        }

        JSObject evt = new JSObject();
        evt.put("json", row.toString());
        notifyListeners("driveSample", evt);
      } catch (Exception ignored) {
        /* single bad loop — keep logging */
      }

      long elapsed = System.currentTimeMillis() - loopStart;
      long sleepMs = Math.max(30, targetPeriodMs - elapsed);
      if (logging) {
        try {
          Thread.sleep(sleepMs);
        } catch (InterruptedException ignored) {
          Thread.currentThread().interrupt();
          break;
        }
      }
    }
  }

  private String transceiveObd(String command, int waitMs) throws IOException, InterruptedException {
    if (out == null || in == null) {
      throw new IOException("Not connected");
    }
    drainObdInput();
    String payload = command.trim() + "\r";
    out.write(payload.getBytes(StandardCharsets.US_ASCII));
    out.flush();
    Thread.sleep(waitMs);
    byte[] buf = new byte[4096];
    int n = in.read(buf);
    return n > 0 ? new String(buf, 0, n, StandardCharsets.UTF_8) : "";
  }

  private void drainObdInput() throws IOException {
    if (in == null) return;
    int avail = in.available();
    while (avail > 0) {
      long skipped = in.skip(avail);
      if (skipped <= 0) break;
      avail = in.available();
    }
  }

  private static Integer parseU8(String raw, String pid) {
    Pattern p = Pattern.compile("41\\s+" + pid + "\\s+([0-9A-F]{2})", Pattern.CASE_INSENSITIVE);
    Matcher m = p.matcher(raw);
    if (!m.find()) return null;
    return Integer.parseInt(m.group(1), 16);
  }

  private static Double parseRpm(String raw) {
    Pattern p = Pattern.compile("41\\s+0C\\s+([0-9A-F]{2})\\s+([0-9A-F]{2})", Pattern.CASE_INSENSITIVE);
    Matcher m = p.matcher(raw);
    if (!m.find()) return null;
    int a = Integer.parseInt(m.group(1), 16);
    int b = Integer.parseInt(m.group(2), 16);
    return (a * 256 + b) / 4.0;
  }

  private void disconnectSilently() {
    logging = false;
    synchronized (driveSamples) {
      driveSamples.clear();
    }
    sampleCount = 0;
    try {
      if (socket != null) socket.close();
    } catch (IOException ignored) {
    }
    socket = null;
    in = null;
    out = null;
    connectedName = "";
  }

  private void resolve(PluginCall call, JSObject data) {
    MAIN.post(() -> call.resolve(data));
  }

  private void resolve(PluginCall call) {
    MAIN.post(() -> call.resolve());
  }

  private void reject(PluginCall call, String msg) {
    MAIN.post(() -> call.reject(msg));
  }
}