package com.bensaad.rental

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class BackupAlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    val serviceIntent = Intent(context, BackupHeadlessService::class.java)
    context.startService(serviceIntent)
  }
}
