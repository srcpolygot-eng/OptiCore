package com.opticore.modules

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.StatFs
import android.provider.DocumentsContract
import android.provider.MediaStore
import android.provider.Settings
import android.util.TypedValue
import androidx.core.app.ActivityCompat
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import java.io.File

/**
 * Smart storage analyzer backend.
 *
 * Uses StatFs for volume totals and MediaStore for per-category scans.
 * Deletion respects scoped storage: MediaStore.delete for media this app may
 * remove, the system ACTION_DELETE confirmation dialog otherwise, and an
 * explicit user-granted SAF tree for folder operations.
 */
class StorageModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "Storage"

  companion object {
    private const val TREE_REQUEST_CODE = 4201
  }

  private val activityListener =
      object : ActivityEventListener {
        override fun onActivityResult(
            activity: Activity,
            requestCode: Int,
            resultCode: Int,
            data: Intent?
        ) {
          if (requestCode == TREE_REQUEST_CODE && resultCode == Activity.RESULT_OK) {
            data?.data?.let { uri ->
              try {
                reactContext.contentResolver.takePersistableUriPermission(
                    uri,
                    Intent.FLAG_GRANT_READ_URI_PERMISSION or
                        Intent.FLAG_GRANT_WRITE_URI_PERMISSION,
                )
                TreeStore.save(reactContext, uri)
              } catch (e: Exception) {
                // Permission not persistable; the grant still works this session.
                TreeStore.save(reactContext, uri)
              }
            }
          }
        }

        override fun onNewIntent(intent: Intent) {}
      }

  init {
    reactContext.addActivityEventListener(activityListener)
  }

  override fun invalidate() {
    reactContext.removeActivityEventListener(activityListener)
    super.invalidate()
  }

  // ---------------------------------------------------------------- storage

  @ReactMethod
  fun getStorageInfo(promise: Promise) {
    try {
      val path = Environment.getExternalStorageDirectory()
      val stat = StatFs(path.absolutePath)
      val map = Arguments.createMap()
      map.putDouble("totalBytes", stat.totalBytes.toDouble())
      map.putDouble("freeBytes", stat.freeBytes.toDouble())
      map.putDouble("availableBytes", stat.availableBytes.toDouble())
      map.putString("path", path.absolutePath)
      promise.resolve(map)
    } catch (e: Exception) {
      promise.reject("E_STORAGE", "Storage info failed", e)
    }
  }

  // ------------------------------------------------------------- permissions

  private fun requiredPermissions(): List<String> =
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        listOf(
            Manifest.permission.READ_MEDIA_IMAGES,
            Manifest.permission.READ_MEDIA_VIDEO,
            Manifest.permission.READ_MEDIA_AUDIO,
        )
      } else {
        listOf(Manifest.permission.READ_EXTERNAL_STORAGE)
      }

  private fun hasPermission(permission: String): Boolean =
      reactContext.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED

  @ReactMethod
  fun checkPermissions(promise: Promise) {
    val map = Arguments.createMap()
    val perms = requiredPermissions()
    perms.forEach { map.putBoolean(it, hasPermission(it)) }
    map.putBoolean("allGranted", perms.all { hasPermission(it) })
    map.putBoolean(
        "manageExternal",
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
          Environment.isExternalStorageManager()
        } else {
          true
        }
    )
    promise.resolve(map)
  }

  @ReactMethod
  fun requestPermissions(perms: ReadableArray, promise: Promise) {
    val activity = reactContext.currentActivity
    if (activity == null) {
      promise.reject("E_NO_ACTIVITY", "No active activity to request permissions")
      return
    }
    try {
      val list = ArrayList<String>()
      for (i in 0 until perms.size()) {
        val permission = perms.getString(i)
        if (permission != null) {
          list.add(permission)
        }
      }
      ActivityCompat.requestPermissions(activity, list.toTypedArray(), 1001)
      val map = Arguments.createMap()
      map.putBoolean("started", true)
      promise.resolve(map)
    } catch (e: Exception) {
      promise.reject("E_PERM", "Permission request failed", e)
    }
  }

  @ReactMethod
  fun openManageStorageSettings(promise: Promise) {
    try {
      val intent =
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION)
          } else {
            Intent(
                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:" + reactContext.packageName),
            )
          }
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      reactContext.currentActivity?.startActivity(intent)
          ?: reactContext.startActivity(intent)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("E_SETTINGS", "Could not open settings", e)
    }
  }

  // ------------------------------------------------------------------- scan

  @ReactMethod
  fun scanCategories(promise: Promise) {
    Thread {
      try {
        val result: WritableArray = Arguments.createArray()
        val categories = listOf("images", "videos", "audio", "documents")
        for (category in categories) {
          val uri = MediaUtils.categoryUri(category) ?: continue
          val selection = MediaUtils.categorySelection(category)
          var count = 0L
          var bytes = 0L
          reactContext.contentResolver.query(
              uri,
              arrayOf(MediaStore.Files.FileColumns.SIZE),
              selection,
              null,
              null,
          )?.use { cursor ->
            val idx = cursor.getColumnIndexOrThrow(MediaStore.Files.FileColumns.SIZE)
            while (cursor.moveToNext()) {
              count++
              if (!cursor.isNull(idx)) {
                bytes += cursor.getLong(idx)
              }
            }
          }
          val map = Arguments.createMap()
          map.putString("category", category)
          map.putDouble("count", count.toDouble())
          map.putDouble("bytes", bytes.toDouble())
          result.pushMap(map)
        }
        promise.resolve(result)
      } catch (e: Exception) {
        promise.reject("E_SCAN", "Category scan failed", e)
      }
    }.start()
  }

  private fun buildSelection(
      category: String,
      minSize: Double,
      maxSize: Double,
      query: String?
  ): String? {
    val parts = ArrayList<String>()
    val catSel = MediaUtils.categorySelection(category)
    if (catSel != null) {
      parts.add("($catSel)")
    } else if (category == "all") {
      parts.add("(${MediaStore.Files.FileColumns.MIME_TYPE} IS NOT NULL)")
      parts.add("(${MediaStore.Files.FileColumns.SIZE} > 0)")
    }
    if (minSize > 0) {
      parts.add("${MediaStore.Files.FileColumns.SIZE} >= ${minSize.toLong()}")
    }
    if (maxSize > 0 && maxSize < Long.MAX_VALUE.toDouble()) {
      parts.add("${MediaStore.Files.FileColumns.SIZE} <= ${maxSize.toLong()}")
    }
    if (!query.isNullOrBlank()) {
      val q = MediaUtils.escapeLike(query.trim())
      parts.add(
          "(${MediaStore.Files.FileColumns.DISPLAY_NAME} LIKE '%${q}%' " +
              "OR ${MediaStore.Files.FileColumns.TITLE} LIKE '%${q}%')"
      )
    }
    return if (parts.isEmpty()) null else parts.joinToString(" AND ")
  }

  @ReactMethod
  fun getFiles(
      category: String,
      sortBy: String?,
      descending: Boolean,
      limit: Int,
      minSize: Double,
      maxSize: Double,
      query: String?,
      promise: Promise
  ) {
    Thread {
      try {
        val baseUri = MediaUtils.categoryUri(category) ?: MediaStore.Files.getContentUri("external")
        val selection = buildSelection(category, minSize, maxSize, query)
        val cursor =
            reactContext.contentResolver.query(
                baseUri,
                MediaUtils.columns,
                selection,
                null,
                MediaUtils.sortOrder(sortBy, descending),
            )
        val items: WritableArray = Arguments.createArray()
        cursor?.use {
          var count = 0
          while (it.moveToNext() && (limit <= 0 || count < limit)) {
            items.pushMap(MediaUtils.mapItem(it, baseUri))
            count++
          }
        }
        val result = Arguments.createMap()
        result.putArray("items", items)
        result.putInt("count", items.size())
        promise.resolve(result)
      } catch (e: Exception) {
        promise.reject("E_FILES", "File query failed", e)
      }
    }.start()
  }

  @ReactMethod
  fun getLargeFiles(minBytes: Double, limit: Int, promise: Promise) {
    getFiles("all", "size", true, limit, minBytes, 0.0, null, promise)
  }

  // --------------------------------------------------------------- deletion

  /**
   * Deletes media rows through MediaStore. Files this app does not own are
   * rejected by scoped storage; the caller should fall back to
   * requestSystemDelete for those.
   */
  @ReactMethod
  fun deleteItems(uris: ReadableArray, promise: Promise) {
    Thread {
      var deleted = 0
      var failed = 0
      val errors: WritableArray = Arguments.createArray()
      for (i in 0 until uris.size()) {
        val uriString = uris.getString(i) ?: continue
        try {
          val rows = reactContext.contentResolver.delete(Uri.parse(uriString), null, null)
          if (rows > 0) {
            deleted++
          } else {
            failed++
            errors.pushString("No row deleted for $uriString")
          }
        } catch (e: Exception) {
          failed++
          errors.pushString("$uriString: ${e.message}")
        }
      }
      val map = Arguments.createMap()
      map.putInt("deleted", deleted)
      map.putInt("failed", failed)
      map.putArray("errors", errors)
      promise.resolve(map)
    }.start()
  }

  /**
   * Opens the system delete confirmation dialog for a single file. This is
   * the sanctioned scoped-storage path for files owned by other apps: the
   * user explicitly approves the deletion in the system UI.
   */
  @ReactMethod
  fun requestSystemDelete(uri: String, mime: String?, promise: Promise) {
    try {
      val activity = reactContext.currentActivity
      if (activity == null) {
        promise.reject("E_NO_ACTIVITY", "No active activity")
        return
      }
      val intent = Intent(Intent.ACTION_DELETE)
      intent.setDataAndType(Uri.parse(uri), mime ?: "application/octet-stream")
      intent.addFlags(
          Intent.FLAG_GRANT_READ_URI_PERMISSION or
              Intent.FLAG_GRANT_WRITE_URI_PERMISSION or
              Intent.FLAG_ACTIVITY_NEW_TASK
      )
      activity.startActivity(intent)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("E_DELETE", "System delete dialog failed", e)
    }
  }

  /** Opens a file with the default system viewer (user-approved preview). */
  @ReactMethod
  fun openInSystem(uri: String, mime: String?, promise: Promise) {
    try {
      val activity = reactContext.currentActivity
      if (activity == null) {
        promise.reject("E_NO_ACTIVITY", "No active activity")
        return
      }
      val intent = Intent(Intent.ACTION_VIEW)
      intent.setDataAndType(Uri.parse(uri), mime ?: "*/*")
      intent.addFlags(
          Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK
      )
      activity.startActivity(intent)
      promise.resolve(true)
    } catch (e: android.content.ActivityNotFoundException) {
      promise.resolve(false)
    } catch (e: Exception) {
      promise.reject("E_OPEN", "Open failed", e)
    }
  }

  // ------------------------------------------------------- SAF tree access

  @ReactMethod
  fun openTreePicker(promise: Promise) {
    val activity = reactContext.currentActivity
    if (activity == null) {
      promise.reject("E_NO_ACTIVITY", "No active activity")
      return
    }
    try {
      val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
      intent.addFlags(
          Intent.FLAG_GRANT_READ_URI_PERMISSION or
              Intent.FLAG_GRANT_WRITE_URI_PERMISSION or
              Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION or
              Intent.FLAG_ACTIVITY_NEW_TASK
      )
      activity.startActivityForResult(intent, TREE_REQUEST_CODE)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("E_TREE", "Folder picker failed", e)
    }
  }

  @ReactMethod
  fun getGrantedTree(promise: Promise) {
    val saved = TreeStore.get(reactContext)
    val map = Arguments.createMap()
    map.putBoolean("granted", saved != null)
    if (saved != null) {
      map.putString("uri", saved)
    }
    promise.resolve(map)
  }

  @ReactMethod
  fun clearGrantedTree(promise: Promise) {
    TreeStore.clear(reactContext)
    promise.resolve(true)
  }

  @ReactMethod
  fun deleteTreeDocument(treeUri: String, documentId: String, promise: Promise) {
    Thread {
      try {
        val docUri =
            DocumentsContract.buildDocumentUriUsingTree(
                Uri.parse(treeUri),
                documentId,
            )
        val deleted =
            DocumentsContract.deleteDocument(reactContext.contentResolver, docUri)
        promise.resolve(deleted)
      } catch (e: Exception) {
        promise.reject("E_TREE_DELETE", "Tree delete failed", e)
      }
    }.start()
  }
}
