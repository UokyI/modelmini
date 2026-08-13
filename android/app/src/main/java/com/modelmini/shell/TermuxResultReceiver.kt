package com.modelmini.shell

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Receives the result Termux sends back through the PendingIntent supplied with
 * `com.termux.RUN_COMMAND`. It is not exported: Termux fires the PendingIntent
 * with *our* identity, so the broadcast never leaves this app.
 */
class TermuxResultReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val id = intent.getIntExtra(ShellModule.EXTRA_EXEC_ID, -1)
        if (id < 0) {
            return
        }
        ShellModule.deliverResult(id, intent.getBundleExtra(ShellModule.RESULT_BUNDLE))
    }
}
