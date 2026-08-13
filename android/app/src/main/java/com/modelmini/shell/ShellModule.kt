package com.modelmini.shell

import android.app.PendingIntent
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

/** One in-flight Termux execution waiting for its result broadcast. */
private class PendingExec(val promise: Promise) {
    var timeout: Runnable? = null
}

/**
 * Bridges two very different command runners to JS:
 *
 *  - [runShell]  runs inside this app's own sandbox (`/system/bin/sh`). No root,
 *    no package manager, but always available.
 *  - [runTermux] hands the command to Termux's `RunCommandService`, which gives
 *    the model a real Linux userland (pkg/apt, python, node, git...).
 *
 * Termux only accepts external commands when the user has set
 * `allow-external-apps=true` in `~/.termux/termux.properties` and granted the
 * `com.termux.permission.RUN_COMMAND` runtime permission.
 */
class ShellModule(private val ctx: ReactApplicationContext) :
    ReactContextBaseJavaModule(ctx) {

    override fun getName(): String = NAME

    // ---------------------------------------------------------------- status

    @ReactMethod
    fun isTermuxInstalled(promise: Promise) {
        val map = Arguments.createMap()
        try {
            val info = ctx.packageManager.getPackageInfo(TERMUX_PACKAGE, 0)
            map.putBoolean("installed", true)
            map.putString("versionName", info.versionName ?: "")
        } catch (e: PackageManager.NameNotFoundException) {
            map.putBoolean("installed", false)
            map.putString("versionName", "")
        }
        map.putString("home", TERMUX_HOME)
        map.putString("prefix", TERMUX_PREFIX)
        promise.resolve(map)
    }

    @ReactMethod
    fun openTermux(promise: Promise) {
        val intent = ctx.packageManager.getLaunchIntentForPackage(TERMUX_PACKAGE)
        if (intent == null) {
            promise.resolve(false)
            return
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        ctx.startActivity(intent)
        promise.resolve(true)
    }

    // ----------------------------------------------------------- app sandbox

    @ReactMethod
    fun runShell(script: String, timeoutMs: Double, promise: Promise) {
        val limit = if (timeoutMs > 0) timeoutMs.toLong() else 30_000L
        Thread {
            try {
                val builder = ProcessBuilder("/system/bin/sh", "-c", script)
                builder.directory(ctx.filesDir)
                val proc = builder.start()
                proc.outputStream.close()

                val out = StringBuilder()
                val err = StringBuilder()
                val tOut = Thread {
                    try {
                        proc.inputStream.bufferedReader().forEachLine {
                            out.append(it).append('\n')
                        }
                    } catch (ignored: Throwable) {
                    }
                }
                val tErr = Thread {
                    try {
                        proc.errorStream.bufferedReader().forEachLine {
                            err.append(it).append('\n')
                        }
                    } catch (ignored: Throwable) {
                    }
                }
                tOut.start()
                tErr.start()

                // Process.waitFor(timeout, unit) needs API 26; poll instead.
                val deadline = System.currentTimeMillis() + limit
                var finished = false
                while (System.currentTimeMillis() < deadline) {
                    try {
                        proc.exitValue()
                        finished = true
                        break
                    } catch (e: IllegalThreadStateException) {
                        Thread.sleep(50)
                    }
                }
                if (!finished) {
                    proc.destroy()
                }
                tOut.join(1000)
                tErr.join(1000)

                val map = Arguments.createMap()
                map.putInt("exitCode", if (finished) proc.exitValue() else -1)
                map.putString("stdout", out.toString())
                map.putString(
                    "stderr",
                    if (finished) err.toString()
                    else err.toString() + "命令超时（${limit / 1000}s）已终止\n",
                )
                promise.resolve(map)
            } catch (e: Throwable) {
                promise.reject("shell_failed", e.message ?: "命令执行失败", e)
            }
        }.start()
    }

    // ---------------------------------------------------------------- termux

    @ReactMethod
    fun runTermux(script: String, workdir: String?, timeoutMs: Double, promise: Promise) {
        try {
            ctx.packageManager.getPackageInfo(TERMUX_PACKAGE, 0)
        } catch (e: PackageManager.NameNotFoundException) {
            promise.reject(
                "termux_missing",
                "未检测到 Termux，请先安装 Termux（F-Droid 或 GitHub 版本，应用商店的旧版不支持外部调用）",
            )
            return
        }

        val id = seq.incrementAndGet()
        val limit = if (timeoutMs > 0) timeoutMs.toLong() else 120_000L

        val resultIntent = Intent(ctx.applicationContext, TermuxResultReceiver::class.java)
        resultIntent.putExtra(EXTRA_EXEC_ID, id)
        var flags = PendingIntent.FLAG_UPDATE_CURRENT
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            // Termux fills the result extras in, so the intent must stay mutable.
            flags = flags or PendingIntent.FLAG_MUTABLE
        }
        val callback = PendingIntent.getBroadcast(
            ctx.applicationContext,
            id,
            resultIntent,
            flags,
        )

        val intent = Intent(ACTION_RUN_COMMAND)
        intent.setClassName(TERMUX_PACKAGE, TERMUX_SERVICE)
        intent.putExtra(EXTRA_COMMAND_PATH, "$TERMUX_PREFIX/bin/bash")
        intent.putExtra(EXTRA_ARGUMENTS, arrayOf("-c", script))
        intent.putExtra(
            EXTRA_WORKDIR,
            if (workdir.isNullOrBlank()) TERMUX_HOME else workdir,
        )
        intent.putExtra(EXTRA_BACKGROUND, true)
        intent.putExtra(EXTRA_LABEL, "ModelMini")
        intent.putExtra(EXTRA_PENDING_INTENT, callback)

        val exec = PendingExec(promise)
        waiting[id] = exec
        val timeout = Runnable {
            waiting.remove(id)?.promise?.reject(
                "termux_timeout",
                "Termux 在 ${limit / 1000}s 内没有返回结果。请确认：" +
                    "1) Termux 已打开并完成首次初始化；" +
                    "2) ~/.termux/termux.properties 中已写入 allow-external-apps=true 并执行 termux-reload-settings；" +
                    "3) 已授予 RUN_COMMAND 权限；" +
                    "4) 命令不是交互式的（会一直等待输入）",
            )
        }
        exec.timeout = timeout
        handler.postDelayed(timeout, limit)

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ctx.startForegroundService(intent)
            } else {
                ctx.startService(intent)
            }
        } catch (e: Throwable) {
            handler.removeCallbacks(timeout)
            waiting.remove(id)
            promise.reject(
                "termux_start_failed",
                "无法启动 Termux 服务：${e.message}。" +
                    "通常是没有授予 com.termux.permission.RUN_COMMAND 权限，" +
                    "或 Termux 未开启 allow-external-apps",
                e,
            )
        }
    }

    companion object {
        const val NAME = "MiniShell"

        private const val TERMUX_PACKAGE = "com.termux"
        private const val TERMUX_SERVICE = "com.termux.app.RunCommandService"
        private const val TERMUX_PREFIX = "/data/data/com.termux/files/usr"
        private const val TERMUX_HOME = "/data/data/com.termux/files/home"

        private const val ACTION_RUN_COMMAND = "com.termux.RUN_COMMAND"
        private const val EXTRA_COMMAND_PATH = "com.termux.RUN_COMMAND_PATH"
        private const val EXTRA_ARGUMENTS = "com.termux.RUN_COMMAND_ARGUMENTS"
        private const val EXTRA_WORKDIR = "com.termux.RUN_COMMAND_WORKDIR"
        private const val EXTRA_BACKGROUND = "com.termux.RUN_COMMAND_BACKGROUND"
        private const val EXTRA_LABEL = "com.termux.RUN_COMMAND_COMMAND_LABEL"
        private const val EXTRA_PENDING_INTENT = "com.termux.RUN_COMMAND_PENDING_INTENT"

        /** Extra we add ourselves so the receiver can match the reply back. */
        const val EXTRA_EXEC_ID = "com.modelmini.EXEC_ID"

        private val waiting = ConcurrentHashMap<Int, PendingExec>()
        private val seq = AtomicInteger(1)
        private val handler = Handler(Looper.getMainLooper())

        /** Called by [TermuxResultReceiver] when Termux replies. */
        fun deliverResult(id: Int, bundle: Bundle?) {
            val exec = waiting.remove(id) ?: return
            exec.timeout?.let { handler.removeCallbacks(it) }

            val stdout = bundle?.getString(RESULT_STDOUT) ?: ""
            val stderr = bundle?.getString(RESULT_STDERR) ?: ""
            val errmsg = bundle?.getString(RESULT_ERRMSG) ?: ""
            val exitCode = bundle?.getInt(RESULT_EXIT_CODE, -1) ?: -1

            val map = Arguments.createMap()
            map.putInt("exitCode", exitCode)
            map.putString("stdout", stdout)
            map.putString(
                "stderr",
                if (errmsg.isBlank()) stderr else (stderr + "\n" + errmsg).trim(),
            )
            exec.promise.resolve(map)
        }

        /** Termux packs everything into one bundle under this key. */
        const val RESULT_BUNDLE = "result"
        private const val RESULT_STDOUT = "stdout"
        private const val RESULT_STDERR = "stderr"
        private const val RESULT_EXIT_CODE = "exitCode"
        private const val RESULT_ERRMSG = "errmsg"
    }
}
