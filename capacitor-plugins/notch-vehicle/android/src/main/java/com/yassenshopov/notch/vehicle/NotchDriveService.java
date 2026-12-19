package com.yassenshopov.notch.vehicle;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;

public class NotchDriveService extends Service {
  private static final String CHANNEL = "notch_drive";
  private static final int NOTIFICATION_ID = 73145;

  private PowerManager.WakeLock wakeLock;
  private LocationManager locationManager;
  private LocationListener locationListener;

  static void start(Context ctx) {
    Intent i = new Intent(ctx, NotchDriveService.class);
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      ctx.startForegroundService(i);
    } else {
      ctx.startService(i);
    }
  }

  static void stop(Context ctx) {
    ctx.stopService(new Intent(ctx, NotchDriveService.class));
  }

  @Override
  public void onCreate() {
    super.onCreate();
    PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
    if (pm != null) {
      try {
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "notch:drive");
        wakeLock.setReferenceCounted(false);
        wakeLock.acquire(6 * 60 * 60 * 1000L);
      } catch (SecurityException ignored) {
        wakeLock = null;
      }
    }
  }

  @Override
  public int onStartCommand(Intent intent, int flags, int startId) {
    ensureChannel();
    Intent open =
        getPackageManager().getLaunchIntentForPackage(getPackageName());
    PendingIntent content =
        open == null
            ? null
            : PendingIntent.getActivity(
                this,
                0,
                open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    Intent endIntent = new Intent(this, NotchDriveEndReceiver.class);
    endIntent.setAction(NotchDriveEndReceiver.ACTION_END_DRIVE);
    PendingIntent end =
        PendingIntent.getBroadcast(
            this,
            1,
            endIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    NotificationCompat.Builder builder =
        new NotificationCompat.Builder(this, CHANNEL)
            .setContentTitle("Notch · drive logging")
            .setContentText("Recording OBD + GPS — tap to open")
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "End drive", end);
    if (content != null) {
      builder.setContentIntent(content);
    }
    Notification n = builder.build();
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(NOTIFICATION_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
    } else {
      startForeground(NOTIFICATION_ID, n);
    }
    startGps();
    return START_STICKY;
  }

  private void startGps() {
    stopGps();
    locationManager = (LocationManager) getSystemService(LOCATION_SERVICE);
    if (locationManager == null) return;

    locationListener =
        new LocationListener() {
          @Override
          public void onLocationChanged(Location location) {
            if (location == null) return;
            DriveLogLocation.onFix(
                location.getLatitude(),
                location.getLongitude(),
                location.getAccuracy(),
                location.getTime());
          }
        };

    try {
      Looper looper = Looper.getMainLooper();
      if (locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
        locationManager.requestLocationUpdates(
            LocationManager.GPS_PROVIDER, 400L, 2f, locationListener, looper);
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
          && locationManager.isProviderEnabled(LocationManager.FUSED_PROVIDER)) {
        locationManager.requestLocationUpdates(
            LocationManager.FUSED_PROVIDER, 400L, 2f, locationListener, looper);
      }
      if (locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
        locationManager.requestLocationUpdates(
            LocationManager.NETWORK_PROVIDER, 800L, 4f, locationListener, looper);
      }
    } catch (SecurityException ignored) {
      /* runtime permission must be granted before start */
    }
  }

  private void stopGps() {
    if (locationManager != null && locationListener != null) {
      try {
        locationManager.removeUpdates(locationListener);
      } catch (SecurityException ignored) {
      }
    }
    locationListener = null;
    locationManager = null;
  }

  private void ensureChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      NotificationChannel ch = new NotificationChannel(CHANNEL, "Drive logging", NotificationManager.IMPORTANCE_LOW);
      NotificationManager mgr = getSystemService(NotificationManager.class);
      if (mgr != null) mgr.createNotificationChannel(ch);
    }
  }

  @Override
  public void onDestroy() {
    stopGps();
    if (wakeLock != null && wakeLock.isHeld()) {
      wakeLock.release();
    }
    wakeLock = null;
    super.onDestroy();
  }

  @Override
  public IBinder onBind(Intent intent) {
    return null;
  }
}