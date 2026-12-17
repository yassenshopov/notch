package com.yassenshopov.notch.vehicle;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Notification action: stop foreground drive logging and notify the WebView. */
public class NotchDriveEndReceiver extends BroadcastReceiver {
  public static final String ACTION_END_DRIVE = "com.yassenshopov.notch.action.END_DRIVE";

  @Override
  public void onReceive(Context context, Intent intent) {
    if (intent == null || !ACTION_END_DRIVE.equals(intent.getAction())) return;
    NotchVehiclePlugin.endDriveFromNotification(context.getApplicationContext());
  }
}