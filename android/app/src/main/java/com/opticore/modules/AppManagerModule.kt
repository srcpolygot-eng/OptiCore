package com.opticore.modules

import android.app.AppOpsManager
import android.app.usage.StorageStats
import android.app.usage.StorageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.net.Uri
import android.os.Environment
import android.os.Process
import android.os.Build
import android.os.UserHandle
import android.provider.Settings
import android.util.TypedValue
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import java.io.File
import java.io.FileOutputStream

/**
 * App storage manager backend.
 *
 * Lists installed packages via PackageManager (QUERY_ALL_PACKAGES), loads
 * icons on demand, and delegates launching / settings / uninstall to the
 * official system intents. Per-package storage sizes are only reported when
 * the user has granted Usage Access AND the platform API exists; otherwise
 * the module honestly reports "unavailable" instead of inventing numbers.
 */
class AppManagerModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "Apps"

  private fun isUsageAccessGranted(): Boolean =
      try {
        val aom =
            reactContext.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        val mode =
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
              aom.unsafeCheckOpNoThrow(
                  AppOpsManager.OPSTR_GET_USAGE_STATS,
                  Process.myUid(),
                  reactContext.packageName,
              )
            } else {
              @Suppress("DEPRECATION")
              aom.checkOpNoThrow(
                  AppOpsManager.OPSTR_GET_USAGE_STATS,
                  Process.myUid(),
                  reactContext.packageName,
              )
            }
        mode == AppOpsManager.MODE_ALLOWED
      } catch (e: Exception) {
        false
      }

  @ReactMethod
  fun getInstalledApps(includeSystem: Boolean, promise: Promise) {
    Thread {
      try {
        val pm = reactContext.packageManager
        val apps = pm.getInstalledApplications(0)
        val result: WritableArray = Arguments.createArray()
        for (app in apps) {
          try {
            val isSystem =
                (app.flags and ApplicationInfo.FLAG_SYSTEM) != 0 ||
                    (app.flags and ApplicationInfo.FLAG_UPDATED_SYSTEM_APP) != 0
            val launch = pm.getLaunchIntentForPackage(app.packageName)
            if (!includeSystem && isSystem && launch == null) {
              continue
            }
            val info =
                try {
                  pm.getPackageInfo(app.packageName, 0)
                } catch (e: PackageManager.NameNotFoundException) {
                  null
                }
            val map = Arguments.createMap()
            map.putString("packageName", app.packageName)
            map.putString("label", pm.getApplicationLabel(app).toString())
            map.putBoolean("isSystem", isSystem)
            map.putBoolean("hasLauncher", launch != null)
            map.putBoolean("enabled", app.enabled)
            map.putDouble("firstInstallTime", (info?.firstInstallTime ?: 0L).toDouble())
            map.putDouble("lastUpdateTime", (info?.lastUpdateTime ?: 0L).toDouble())
            info?.versionName?.let { map.putString("versionName", it) }
            map.putDouble("versionCode", versionCodeOf(info).toDouble())
            result.pushMap(map)
          } catch (e: Exception) {
            // Skip packages we cannot read; never fabricate entries.
          }
        }
        promise.resolve(result)
      } catch (e: Exception) {
        promise.reject("E_APPS", "Installed app listing failed", e)
      }
    }.start()
  }

  private fun versionCodeOf(info: android.content.pm.PackageInfo?): Long =
      when {
        info == null -> 0L
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.P -> info.longVersionCode
        else -> {
          @Suppress("DEPRECATION")
          info.versionCode.toLong()
        }
      }

  /**
   * Renders an app icon to a PNG in the app's private files dir and returns
   * its path. Returns null when no icon can be loaded.
   */
  @ReactMethod
  fun getIcon(packageName: String, promise: Promise) {
    Thread {
      try {
        val dir = File(reactContext.filesDir, "app-icons")
        dir.mkdirs()
        val file = File(dir, "$packageName.png")
        if (!file.exists()) {
          val pm = reactContext.packageManager
          val drawable: Drawable = pm.getApplicationIcon(packageName)
          val bmp = drawableToBitmap(drawable, 192)
          if (bmp == null) {
            promise.resolve(null)
            return@Thread
          }
          FileOutputStream(file).use { out ->
            bmp.compress(Bitmap.CompressFormat.PNG, 100, out)
          }
          bmp.recycle()
        }
        val map = Arguments.createMap()
        map.putString("path", file.absolutePath)
        promise.resolve(map)
      } catch (e: Exception) {
        promise.resolve(null)
      }
    }.start()
  }

  private fun drawableToBitmap(drawable: Drawable, maxDim: Int): Bitmap? {
    return try {
      if (drawable is BitmapDrawable && drawable.bitmap != null &&
          drawable.bitmap.width in 1..maxDim * 2
      ) {
        return Bitmap.createScaledBitmap(
            drawable.bitmap,
            minOf(drawable.bitmap.width, maxDim),
            minOf(drawable.bitmap.height, maxDim),
            true,
        )
      }
      val w = drawable.intrinsicWidth.coerceIn(1, maxDim)
      val h = drawable.intrinsicHeight.coerceIn(1, maxDim)
      val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
      val canvas = Canvas(bmp)
      drawable.setBounds(0, 0, canvas.width, canvas.height)
      drawable.draw(canvas)
      bmp
    } catch (e: Exception) {
      null
    }
  }

  // ------------------------------------------------- per-package storage

  @ReactMethod
  fun hasUsageAccess(promise: Promise) {
    promise.resolve(isUsageAccessGranted())
  }

  @ReactMethod
  fun openUsageAccessSettings(promise: Promise) {
    try {
      val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      reactContext.currentActivity?.startActivity(intent)
          ?: reactContext.startActivity(intent)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("E_SETTINGS", "Could not open usage access settings", e)
    }
  }

  /**
   * Per-package storage sizes from StorageStatsManager. Available only when
   * Usage Access is granted and the platform exposes the API (Android 14+).
   * Reports available=false otherwise — never guessed numbers.
   */
  @ReactMethod
  fun getPackageStorage(packageName: String, promise: Promise) {
    Thread {
      val map = Arguments.createMap()
      try {
        if (!isUsageAccessGranted()) {
          map.putBoolean("available", false)
          map.putString("reason", "usage-access-needed")
          promise.resolve(map)
          return@Thread
        }
        if (Build.VERSION.SDK_INT < 34) {
          map.putBoolean("available", false)
          map.putString("reason", "api-unavailable")
          promise.resolve(map)
          return@Thread
        }
        val pm = reactContext.packageManager
        val appInfo = pm.getApplicationInfo(packageName, 0)
        val sm = reactContext.getSystemService(Context.STORAGE_STATS_SERVICE) as StorageStatsManager
        val storageManager =
            reactContext.getSystemService(Context.STORAGE_SERVICE)
                as android.os.storage.StorageManager
        val uuid = storageManager.getUuidForPath(Environment.getExternalStorageDirectory())
        val stats: StorageStats =
            sm.queryStatsForPackage(
                uuid,
                packageName,
                UserHandle.getUserHandleForUid(appInfo.uid),
            )
        map.putBoolean("available", true)
        map.putDouble("appBytes", stats.appBytes.toDouble())
        map.putDouble("cacheBytes", stats.cacheBytes.toDouble())
        map.putDouble("dataBytes", stats.dataBytes.toDouble())
        map.putDouble("totalBytes", (stats.appBytes + stats.cacheBytes + stats.dataBytes).toDouble())
        promise.resolve(map)
      } catch (e: Throwable) {
        // NoSuchMethodError on older platforms, SecurityException without
        // usage access, etc. Degrade honestly.
        map.putBoolean("available", false)
        map.putString("reason", "unavailable: ${e.message}")
        promise.resolve(map)
      }
    }.start()
  }

  // ------------------------------------------------------- system actions

  @ReactMethod
  fun openApp(packageName: String, promise: Promise) {
    try {
      val pm = reactContext.packageManager
      val intent =
          pm.getLaunchIntentForPackage(packageName)
              ?: pm.getLeanbackLaunchIntentForPackage(packageName)
      if (intent == null) {
        promise.resolve(false)
        return
      }
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      reactContext.startActivity(intent)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("E_OPEN", "Could not open app", e)
    }
  }

  @ReactMethod
  fun openAppSettings(packageName: String, promise: Promise) {
    try {
      val intent =
          Intent(
              Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
              Uri.parse("package:$packageName"),
          )
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      reactContext.currentActivity?.startActivity(intent)
          ?: reactContext.startActivity(intent)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("E_SETTINGS", "Could not open app settings", e)
    }
  }

  /**
   * Requests uninstall through the system package installer UI. The system
   * shows its own confirmation dialog; OptiCore never uninstalls silently.
   */
  @ReactMethod
  fun uninstallApp(packageName: String, promise: Promise) {
    try {
      val intent = Intent(Intent.ACTION_DELETE, Uri.parse("package:$packageName"))
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      reactContext.currentActivity?.startActivity(intent)
          ?: reactContext.startActivity(intent)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("E_UNINSTALL", "Uninstall intent failed", e)
    }
  }
}
