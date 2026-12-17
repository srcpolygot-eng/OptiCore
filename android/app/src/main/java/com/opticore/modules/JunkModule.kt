package com.opticore.modules

import android.content.Context
import android.net.Uri
import android.os.Build
import android.provider.DocumentsContract
import android.provider.MediaStore
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import java.io.File

/**
 * Junk file detector.
 *
 * Scope is deliberate: OptiCore only touches its own cache directory,
 * user-granted SAF folders (empty-folder cleanup) and the public Downloads
 * collection via MediaStore. Other apps' private caches are never accessed
 * directly; the UI points users at the official system settings screens for
 * those. Nothing is deleted without explicit user confirmation in the UI.
 */
class JunkModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "Junk"

  // ------------------------------------------------------- app cache (own)

  @ReactMethod
  fun getAppCache(promise: Promise) {
    try {
      val cacheDir = reactContext.cacheDir
      var bytes = 0L
      var fileCount = 0L
      val entries: WritableArray = Arguments.createArray()
      cacheDir?.listFiles()?.forEach { entry ->
        val size = dirSize(entry)
        bytes += size
        fileCount += countFiles(entry)
        val map = Arguments.createMap()
        map.putString("name", entry.name)
        map.putBoolean("isDirectory", entry.isDirectory)
        map.putDouble("bytes", size.toDouble())
        entries.pushMap(map)
      }
      val result = Arguments.createMap()
      result.putDouble("bytes", bytes.toDouble())
      result.putDouble("fileCount", fileCount.toDouble())
      result.putString("path", cacheDir?.absolutePath ?: "")
      result.putArray("entries", entries)
      promise.resolve(result)
    } catch (e: Exception) {
      promise.reject("E_CACHE", "App cache scan failed", e)
    }
  }

  private fun dirSize(file: File): Long =
      if (file.isDirectory) {
        file.listFiles()?.sumOf { dirSize(it) } ?: 0L
      } else {
        file.length()
      }

  private fun countFiles(file: File): Long =
      if (file.isDirectory) {
        file.listFiles()?.sumOf { countFiles(it) } ?: 0L
      } else {
        1L
      }

  /** Clears only OptiCore's own cache directory. */
  @ReactMethod
  fun cleanAppCache(promise: Promise) {
    Thread {
      try {
        val cacheDir = reactContext.cacheDir ?: run {
          val m = Arguments.createMap()
          m.putDouble("freedBytes", 0.0)
          promise.resolve(m)
          return@Thread
        }
        var freed = 0L
        cacheDir.listFiles()?.forEach { entry ->
          freed += dirSize(entry)
          entry.deleteRecursively()
        }
        val map = Arguments.createMap()
        map.putDouble("freedBytes", freed.toDouble())
        promise.resolve(map)
      } catch (e: Exception) {
        promise.reject("E_CACHE_CLEAN", "Cache cleanup failed", e)
      }
    }.start()
  }

  // -------------------------------------------------- empty folders (SAF)

  /**
   * Finds empty folders inside the user-granted SAF tree. Returns
   * {requiresTree: true} when no folder access was granted yet.
   */
  @ReactMethod
  fun findEmptyFolders(limit: Int, promise: Promise) {
    Thread {
      try {
        val tree = TreeStore.get(reactContext)
        val result = Arguments.createMap()
        if (tree == null) {
          result.putBoolean("requiresTree", true)
          result.putArray("folders", Arguments.createArray())
          result.putInt("scanned", 0)
          promise.resolve(result)
          return@Thread
        }
        val safeLimit = if (limit in 1..2000) limit else 500
        val resolver = reactContext.contentResolver
        val rootUri = Uri.parse(tree)
        val rootDocId = DocumentsContract.getTreeDocumentId(rootUri)

        val folders: WritableArray = Arguments.createArray()
        var scanned = 0
        // (documentId, name, path) triples, breadth-first.
        val queue = ArrayDeque<Pair<String, Triple<String, String, String>>>()
        queue.add(rootDocId to Triple(rootDocId, "", ""))

        while (queue.isNotEmpty() && scanned < 4000 && folders.size() < safeLimit) {
          val (parentDocId, node) = queue.removeFirst()
          scanned++
          val childrenUri =
              DocumentsContract.buildChildDocumentsUriUsingTree(rootUri, parentDocId)
          val childDirs = ArrayList<Triple<String, String, String>>()
          var hasFile = false
          resolver.query(
              childrenUri,
              arrayOf(
                  DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                  DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                  DocumentsContract.Document.COLUMN_MIME_TYPE,
              ),
              null,
              null,
              null,
          )?.use { cursor ->
            val idIdx =
                cursor.getColumnIndexOrThrow(DocumentsContract.Document.COLUMN_DOCUMENT_ID)
            val nameIdx =
                cursor.getColumnIndexOrThrow(DocumentsContract.Document.COLUMN_DISPLAY_NAME)
            val mimeIdx =
                cursor.getColumnIndexOrThrow(DocumentsContract.Document.COLUMN_MIME_TYPE)
            while (cursor.moveToNext()) {
              val docId = cursor.getString(idIdx) ?: continue
              val name = cursor.getString(nameIdx) ?: continue
              val mime = cursor.getString(mimeIdx)
              if (mime == DocumentsContract.Document.MIME_TYPE_DIR) {
                childDirs.add(Triple(docId, name, "${node.third}/$name"))
              } else {
                hasFile = true
              }
            }
          }
          if (!hasFile && childDirs.isEmpty() && node.third.isNotEmpty()) {
            val map = Arguments.createMap()
            map.putString("documentId", node.first)
            map.putString("name", node.second)
            map.putString("path", node.third)
            folders.pushMap(map)
          }
          childDirs.forEach { queue.add(node.first to it) }
        }

        result.putBoolean("requiresTree", false)
        result.putArray("folders", folders)
        result.putInt("scanned", scanned)
        promise.resolve(result)
      } catch (e: Exception) {
        promise.reject("E_EMPTY", "Empty folder scan failed", e)
      }
    }.start()
  }

  // ------------------------------------------------------- old downloads

  /**
   * Lists downloads untouched for longer than [days], newest first.
   * Uses the legacy Download path filter, which works across API levels;
   * failures degrade to an empty list with a note instead of fake results.
   */
  @ReactMethod
  fun getOldDownloads(days: Int, limit: Int, promise: Promise) {
    Thread {
      try {
        val safeDays = if (days in 1..3650) days else 90
        val safeLimit = if (limit in 1..1000) limit else 300
        val cutoffSec = (System.currentTimeMillis() / 1000L) - safeDays * 86400L
        val result = Arguments.createMap()
        val items: WritableArray = Arguments.createArray()
        try {
          val uri = MediaStore.Files.getContentUri("external")
          val selection =
              "${MediaStore.Files.FileColumns.DATA} LIKE " +
                  "'/storage/emulated/0/Download/%' AND " +
                  "${MediaStore.Files.FileColumns.DATE_ADDED} < $cutoffSec"
          reactContext.contentResolver.query(
              uri,
              MediaUtils.columns,
              selection,
              null,
              MediaUtils.sortOrder("date", true),
          )?.use { cursor ->
            var count = 0
            while (cursor.moveToNext() && count < safeLimit) {
              items.pushMap(MediaUtils.mapItem(cursor, uri))
              count++
            }
          }
          result.putBoolean("supported", true)
        } catch (e: Exception) {
          result.putBoolean("supported", false)
          result.putString("note", "Download listing unavailable: ${e.message}")
        }
        result.putArray("items", items)
        result.putInt("count", items.size())
        promise.resolve(result)
      } catch (e: Exception) {
        promise.reject("E_DOWNLOADS", "Old downloads scan failed", e)
      }
    }.start()
  }

  /** Free space hint used by the cleanup recommendation engine. */
  @ReactMethod
  fun getRecommendationHints(promise: Promise) {
    try {
      val map = Arguments.createMap()
      map.putString(
          "note",
          "Other apps' caches can only be cleared from the system app-info screen.",
      )
      promise.resolve(map)
    } catch (e: Exception) {
      promise.reject("E_HINTS", e)
    }
  }
}
