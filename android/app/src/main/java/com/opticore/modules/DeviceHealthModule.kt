package com.opticore.modules

import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.Build
import android.os.PowerManager
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableArray
import java.io.File

/**
 * Real device telemetry: battery, memory, CPU and build information.
 * Every value is read from the platform; nothing is simulated.
 */
class DeviceHealthModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "DeviceHealth"

  @ReactMethod
  fun getBattery(promise: Promise) {
    try {
      val map = Arguments.createMap()
      val intent =
          reactContext.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
      if (intent == null) {
        map.putBoolean("present", false)
        promise.resolve(map)
        return
      }
      val level = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
      val scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, -1)
      val status = intent.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
      val plugged = intent.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0)
      val health = intent.getIntExtra(BatteryManager.EXTRA_HEALTH, -1)
      val voltage = intent.getIntExtra(BatteryManager.EXTRA_VOLTAGE, -1)
      // Temperature is only reported when the kernel exposes it.
      val temperature = intent.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, Int.MIN_VALUE)

      map.putBoolean("present", true)
      map.putInt("level", level)
      map.putInt("scale", scale)
      map.putDouble(
          "percent",
          if (scale > 0) level * 100.0 / scale else -1.0
      )
      map.putInt("status", status)
      map.putBoolean(
          "charging",
          status == BatteryManager.BATTERY_STATUS_CHARGING ||
              status == BatteryManager.BATTERY_STATUS_FULL
      )
      map.putInt("plugged", plugged)
      map.putInt("health", health)
      map.putInt("voltageMv", voltage)
      map.putDouble(
          "temperatureC",
          if (temperature != Int.MIN_VALUE) temperature / 10.0 else -1.0
      )
      map.putInt(
          "currentNowMa",
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val bm =
                reactContext.getSystemService(Context.BATTERY_SERVICE) as BatteryManager
            bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_NOW)
          } else {
            -1
          }
      )
      // Thermal status (API 29+). -1 means the platform does not report it.
      map.putInt(
          "thermalStatus",
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val pm = reactContext.getSystemService(Context.POWER_SERVICE) as PowerManager
            pm.currentThermalStatus
          } else {
            -1
          }
      )
      promise.resolve(map)
    } catch (e: Exception) {
      promise.reject("E_BATTERY", "Battery read failed", e)
    }
  }

  @ReactMethod
  fun getMemory(promise: Promise) {
    try {
      val am = reactContext.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
      val info = ActivityManager.MemoryInfo()
      am.getMemoryInfo(info)
      val rt = Runtime.getRuntime()
      val map = Arguments.createMap()
      map.putDouble("totalMem", info.totalMem.toDouble())
      map.putDouble("availMem", info.availMem.toDouble())
      map.putBoolean("lowMemory", info.lowMemory)
      map.putDouble("javaMaxMem", rt.maxMemory().toDouble())
      map.putDouble("javaTotalMem", rt.totalMemory().toDouble())
      map.putDouble("javaFreeMem", rt.freeMemory().toDouble())
      promise.resolve(map)
    } catch (e: Exception) {
      promise.reject("E_MEMORY", "Memory read failed", e)
    }
  }

  @ReactMethod
  fun getDeviceInfo(promise: Promise) {
    try {
      val map = Arguments.createMap()
      map.putString("manufacturer", Build.MANUFACTURER)
      map.putString("brand", Build.BRAND)
      map.putString("model", Build.MODEL)
      map.putString("device", Build.DEVICE)
      map.putString("product", Build.PRODUCT)
      map.putString("hardware", Build.HARDWARE)
      map.putString("androidVersion", Build.VERSION.RELEASE)
      map.putInt("sdkInt", Build.VERSION.SDK_INT)
      map.putString("securityPatch", Build.VERSION.SECURITY_PATCH)
      map.putString("buildFingerprint", Build.FINGERPRINT)
      map.putString("cpuArch", System.getProperty("os.arch") ?: "unknown")
      map.putInt("cpuCores", Runtime.getRuntime().availableProcessors())

      val abis: WritableArray = Arguments.createArray()
      Build.SUPPORTED_ABIS.forEach { abis.pushString(it) }
      map.putArray("supportedAbis", abis)
      map.putString(
          "cpuAbi",
          if (Build.SUPPORTED_ABIS.isNotEmpty()) Build.SUPPORTED_ABIS[0] else "unknown"
      )

      map.putDouble(
          "cpuMaxFreqKhz",
          (readLongFile("/sys/devices/system/cpu/cpu0/cpufreq/cpuinfo_max_freq")
                  ?: readLongFile("/sys/devices/system/cpu/cpu0/cpufreq/scaling_max_freq")
                  ?: -1L)
              .toDouble()
      )
      map.putString("cpuHardware", readCpuInfoField("Hardware") ?: Build.HARDWARE)
      map.putString("cpuProcessor", readCpuInfoField("processor"))
      promise.resolve(map)
    } catch (e: Exception) {
      promise.reject("E_DEVICE", "Device info failed", e)
    }
  }

  private fun readLongFile(path: String): Long? =
      try {
        File(path).readText().trim().toLongOrNull()
      } catch (e: Exception) {
        null
      }

  /** Parses the first "Field : value" line of /proc/cpuinfo, if present. */
  private fun readCpuInfoField(field: String): String? =
      try {
        File("/proc/cpuinfo")
            .readLines()
            .firstOrNull { line ->
              val parts = line.split(":", limit = 2)
              parts.size == 2 &&
                  parts[0].trim().equals(field, ignoreCase = true)
            }
            ?.let { it.split(":", limit = 2)[1].trim() }
      } catch (e: Exception) {
        null
      }
}
