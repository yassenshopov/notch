package com.yassenshopov.notch.vehicle;

import android.Manifest;
import android.content.Context;
import android.view.WindowManager;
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
  private static volatile NotchVehiclePlugin instance;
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
  private ObdDriveRecorder obdRecorder;
  private JSObject obdRecordResult;
  private final Object elmLock = new Object();
  private final Object rxLock = new Object();
  private final StringBuilder rxBuf = new StringBuilder();
  private volatile boolean rxRunning = false;
  private Thread rxThread;

  @Override
  public void load() {
    instance = this;
  }

  public static void endDriveFromNotification(Context ctx) {
    NotchDriveService.stop(ctx);
    NotchVehiclePlugin plugin = instance;
    if (plugin == null) return;
    plugin.logging = false;
    JSObject evt = new JSObject();
    evt.put("reason", "notification");
    plugin.notifyListeners("driveEndRequested", evt);
    plugin.setKeepScreenOnOnUiThread(false);
  }

  @PluginMethod
  public void setKeepScreenOn(PluginCall call) {
    boolean on = call.getBoolean("on", true);
    getActivity()
        .runOnUiThread(
            () -> {
              setKeepScreenOnImpl(on);
              resolve(call);
            });
  }

  private void setKeepScreenOnOnUiThread(boolean on) {
    if (getActivity() == null) return;
    getActivity().runOnUiThread(() -> setKeepScreenOnImpl(on));
  }

  private void setKeepScreenOnImpl(boolean on) {
    if (getActivity() == null) return;
    if (on) {
      getActivity()
          .getWindow()
          .addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    } else {
      getActivity()
          .getWindow()
          .clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }
  }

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
            startRx();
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
    obdRecordResult = null;
    obdRecorder = new ObdDriveRecorder(this::transceiveObd, driveT0Ms);
    NotchDriveService.start(getContext());
    setKeepScreenOnOnUiThread(true);
    IO.execute(this::driveSampleLoopV2);
    JSObject ret = new JSObject();
    ret.put("started", true);
    resolve(call, ret);
  }

  @PluginMethod
  public void stopDriveLogging(PluginCall call) {
    logging = false;
    NotchDriveService.stop(getContext());
    setKeepScreenOnOnUiThread(false);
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
            if (obdRecordResult != null) ret.put("obdRecord", obdRecordResult);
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

  /** PID acquisition and snapshot emission run on separate clocks. */
  private void driveSampleLoopV2() {
    if (obdRecorder != null) {
      try {
        configureElmForDrive();
        obdRecorder.captureDtcBookendsStart();
        obdRecorder.discoverSupported();
      } catch (Exception ignored) {
        /* seed PIDs */
      }
    }
    while (logging && out != null && in != null && obdRecorder != null) {
      boolean acquired = false;
      JSObject row = null;
      try {
        acquired = obdRecorder.acquireNext(System.currentTimeMillis());
        row = obdRecorder.snapshotIfDue(System.currentTimeMillis());
      } catch (InterruptedException interrupted) {
        Thread.currentThread().interrupt();
        break;
      } catch (Exception ignored) {
        /* single bad command — keep logging */
      }

      if (row != null) {
        DriveLogLocation.stampOnto(row);
        synchronized (driveSamples) {
          driveSamples.add(row);
          sampleCount = driveSamples.size();
        }
        JSObject evt = new JSObject();
        evt.put("json", row.toString());
        notifyListeners("driveSample", evt);
      }

      if (!acquired && row == null && logging) {
        try {
          Thread.sleep(15);
        } catch (InterruptedException ignored) {
          Thread.currentThread().interrupt();
          break;
        }
      }
    }
    if (obdRecorder != null) {
      try {
        obdRecordResult = obdRecorder.finishRecord();
      } catch (Exception ignored) {
        obdRecordResult = null;
      }
    }
  }

  private void configureElmForDrive() {
    for (String command : new String[] {"ATE0", "ATL0", "ATS1", "ATH1"}) {
      try {
        transceiveObd(command, 500);
      } catch (Exception ignored) {
        return;
      }
    }
  }

  /**
   * One command at a time. `waitMs` is the deadline for the ELM `>` prompt, not a fixed sleep.
   * A successful ECU reply returns as soon as the prompt arrives.
   */
  private String transceiveObd(String command, int waitMs) throws IOException, InterruptedException {
    synchronized (elmLock) {
      if (out == null || in == null) {
        throw new IOException("Not connected");
      }
      if (rxThread == null || !rxThread.isAlive()) startRx();
      synchronized (rxLock) {
        rxBuf.setLength(0);
      }
      out.write((command.trim() + "\r").getBytes(StandardCharsets.US_ASCII));
      out.flush();
      String text = waitForPrompt(waitMs);
      if (text.indexOf('>') < 0) {
        out.write('\r');
        out.flush();
        text = text + waitForPrompt(200);
      }
      return text;
    }
  }

  private String waitForPrompt(int timeoutMs) throws InterruptedException {
    long deadline = System.currentTimeMillis() + Math.max(20, timeoutMs);
    synchronized (rxLock) {
      while (rxBuf.indexOf(">") < 0) {
        long remaining = deadline - System.currentTimeMillis();
        if (remaining <= 0) break;
        rxLock.wait(remaining);
      }
      String text = rxBuf.toString();
      rxBuf.setLength(0);
      return text;
    }
  }

  private void startRx() {
    if (in == null || (rxThread != null && rxThread.isAlive())) return;
    rxRunning = true;
    synchronized (rxLock) {
      rxBuf.setLength(0);
    }
    final InputStream stream = in;
    rxThread =
        new Thread(
            () -> {
              byte[] buf = new byte[256];
              while (rxRunning && stream != null) {
                try {
                  int n = stream.read(buf);
                  if (n < 0) break;
                  if (n == 0) continue;
                  synchronized (rxLock) {
                    rxBuf.append(new String(buf, 0, n, StandardCharsets.ISO_8859_1));
                    rxLock.notifyAll();
                  }
                } catch (IOException e) {
                  break;
                }
              }
              rxRunning = false;
              synchronized (rxLock) {
                rxLock.notifyAll();
              }
            },
            "elm-rx");
    rxThread.setDaemon(true);
    rxThread.start();
  }

  private void stopRx() {
    rxRunning = false;
    synchronized (rxLock) {
      rxLock.notifyAll();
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
    stopRx();
    synchronized (driveSamples) {
      driveSamples.clear();
    }
    sampleCount = 0;
    try {
      if (socket != null) socket.close();
    } catch (IOException ignored) {
    }
    Thread reader = rxThread;
    if (reader != null && reader != Thread.currentThread()) {
      try {
        reader.join(400);
      } catch (InterruptedException ignored) {
        Thread.currentThread().interrupt();
      }
    }
    rxThread = null;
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