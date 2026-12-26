package com.shopledger

import android.app.Activity
import android.content.Intent
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.ByteArrayOutputStream
import java.util.concurrent.Executors

class ShopBackupModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context) {
  private data class Operation(val promise: Promise, val contents: String?)
  private var pending: Operation? = null
  private val worker = Executors.newSingleThreadExecutor()
  private val pickerRequest = 4421

  private val listener = object : BaseActivityEventListener() {
    override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
      if (requestCode != pickerRequest) return
      val operation = pending ?: return
      val uri = data?.data
      if (resultCode != Activity.RESULT_OK || uri == null) {
        pending = null
        operation.promise.resolve(null)
        return
      }
      worker.execute {
        try {
          val contents = operation.contents
          val result = if (contents == null) {
            context.contentResolver.openInputStream(uri)?.use { input ->
              val output = ByteArrayOutputStream()
              val buffer = ByteArray(8192)
              while (true) {
                val count = input.read(buffer)
                if (count < 0) break
                if (output.size() + count > 50 * 1024 * 1024) error("Backup exceeds the 50 MB import limit")
                output.write(buffer, 0, count)
              }
              output.toString(Charsets.UTF_8.name())
            } ?: error("Could not open the backup")
          } else {
            context.contentResolver.openOutputStream(uri, "wt")?.use { stream ->
              stream.bufferedWriter(Charsets.UTF_8).use { it.write(contents) }
            } ?: error("Could not write the backup")
            true
          }
          activity.runOnUiThread {
            pending = null
            operation.promise.resolve(result)
          }
        } catch (error: Exception) {
          activity.runOnUiThread {
            pending = null
            operation.promise.reject("E_BACKUP_FILE", error.message ?: "Could not access the backup file", error)
          }
        }
      }
    }
  }

  init {
    context.addActivityEventListener(listener)
  }

  override fun getName() = "ShopBackup"

  private fun selectFile(intent: Intent, promise: Promise, contents: String? = null) {
    val activity = context.currentActivity
    if (activity == null) {
      promise.reject("E_BACKUP_ACTIVITY", "Open the app before choosing a backup file")
      return
    }
    activity.runOnUiThread {
      if (pending != null) {
        promise.reject("E_BACKUP_BUSY", "A backup file is already open")
        return@runOnUiThread
      }
      pending = Operation(promise, contents)
      try {
        activity.startActivityForResult(intent, pickerRequest)
      } catch (error: Exception) {
        pending = null
        promise.reject("E_BACKUP_PICKER", "Could not open the file picker", error)
      }
    }
  }

  @ReactMethod
  fun save(filename: String, contents: String, promise: Promise) {
    val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
      addCategory(Intent.CATEGORY_OPENABLE)
      type = "application/json"
      putExtra(Intent.EXTRA_TITLE, filename)
    }
    selectFile(intent, promise, contents)
  }

  @ReactMethod
  fun open(promise: Promise) {
    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
      addCategory(Intent.CATEGORY_OPENABLE)
      type = "*/*"
    }
    selectFile(intent, promise)
  }

  override fun invalidate() {
    context.removeActivityEventListener(listener)
    worker.shutdown()
    super.invalidate()
  }
}
