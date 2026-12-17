package com.opticore.modules

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap

/**
 * SQLite-backed local storage for recent activity and app settings.
 * Uses the platform database; no third-party dependency required.
 */
class DatabaseModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "Database"

  private fun db(): SQLiteDatabase {
    val database =
        reactContext.openOrCreateDatabase("opticore.db", Context.MODE_PRIVATE, null)
    database.execSQL(
        "CREATE TABLE IF NOT EXISTS activity (" +
            "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
            "ts INTEGER NOT NULL, " +
            "type TEXT NOT NULL, " +
            "title TEXT NOT NULL, " +
            "detail TEXT)"
    )
    database.execSQL(
        "CREATE TABLE IF NOT EXISTS settings (" +
            "key TEXT PRIMARY KEY NOT NULL, " +
            "value TEXT NOT NULL)"
    )
    return database
  }

  @ReactMethod
  fun logActivity(type: String, title: String, detail: String?, promise: Promise) {
    try {
      db().execSQL(
          "INSERT INTO activity (ts, type, title, detail) VALUES (?, ?, ?, ?)",
          arrayOf<Any?>(System.currentTimeMillis(), type, title, detail),
      )
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("E_DB", "logActivity failed", e)
    }
  }

  @ReactMethod
  fun getRecentActivity(limit: Int, promise: Promise) {
    try {
      val safeLimit = if (limit in 1..200) limit else 20
      val cursor =
          db().rawQuery(
              "SELECT id, ts, type, title, detail FROM activity ORDER BY ts DESC LIMIT ?",
              arrayOf(safeLimit.toString()),
          )
      val array = Arguments.createArray()
      cursor.use {
        while (it.moveToNext()) {
          val map = Arguments.createMap()
          map.putDouble("id", it.getLong(0).toDouble())
          map.putDouble("ts", it.getLong(1).toDouble())
          map.putString("type", it.getString(2))
          map.putString("title", it.getString(3))
          val detail = it.getString(4)
          if (detail != null) {
            map.putString("detail", detail)
          }
          array.pushMap(map)
        }
      }
      promise.resolve(array)
    } catch (e: Exception) {
      promise.reject("E_DB", "getRecentActivity failed", e)
    }
  }

  @ReactMethod
  fun clearActivity(promise: Promise) {
    try {
      db().execSQL("DELETE FROM activity")
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("E_DB", "clearActivity failed", e)
    }
  }

  @ReactMethod
  fun setSetting(key: String, value: String, promise: Promise) {
    try {
      db().execSQL(
          "INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)",
          arrayOf<Any?>(key, value),
      )
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("E_DB", "setSetting failed", e)
    }
  }

  @ReactMethod
  fun getSetting(key: String, promise: Promise) {
    try {
      val cursor =
          db().rawQuery(
              "SELECT value FROM settings WHERE key = ?",
              arrayOf(key),
          )
      cursor.use {
        promise.resolve(if (it.moveToFirst()) it.getString(0) else null)
      }
    } catch (e: Exception) {
      promise.reject("E_DB", "getSetting failed", e)
    }
  }

  @ReactMethod
  fun getAllSettings(promise: Promise) {
    try {
      val cursor = db().rawQuery("SELECT key, value FROM settings", null)
      val map: WritableMap = Arguments.createMap()
      cursor.use {
        while (it.moveToNext()) {
          map.putString(it.getString(0), it.getString(1))
        }
      }
      promise.resolve(map)
    } catch (e: Exception) {
      promise.reject("E_DB", "getAllSettings failed", e)
    }
  }

  @ReactMethod
  fun deleteSetting(key: String, promise: Promise) {
    try {
      db().execSQL("DELETE FROM settings WHERE key = ?", arrayOf<Any?>(key))
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("E_DB", "deleteSetting failed", e)
    }
  }
}
