package com.bensaad.rental

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class BackupBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    BackupAlarmScheduler.schedule(context)
  }
}
