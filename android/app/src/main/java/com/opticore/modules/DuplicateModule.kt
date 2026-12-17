package com.opticore.modules

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.provider.MediaStore
import com.facebook.react.bridge.Arguments
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import com.facebook.react.bridge.ReactContext
import java.security.MessageDigest

/**
 * Duplicate file detection.
 *
 * Exact duplicates are found by grouping MediaStore items by size and then
 * verifying candidates with a streaming SHA-256 hash. Visually similar
 * images use a 64-bit dHash (difference hash) with a Hamming-distance
 * threshold. Nothing is ever deleted by this module; deletion always goes
 * through the storage module after explicit user confirmation in the UI.
 */
class DuplicateModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "Duplicates"

  private fun emitProgress(phase: String, done: Int, total: Int) {
    try {
      val map = Arguments.createMap()
      map.putString("phase", phase)
      map.putInt("done", done)
      map.putInt("total", total)
      reactContext
          .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
          .emit("OptiCoreScanProgress", map)
    } catch (e: Exception) {
      // Emitter unavailable (app backgrounding); progress is best effort.
    }
  }

  /** Streaming SHA-256 of a content URI. Returns null when unreadable or too large. */
  private fun sha256(uri: Uri, maxBytes: Long): String? {
    return try {
      reactContext.contentResolver.openInputStream(uri)?.use { input ->
        val digest = MessageDigest.getInstance("SHA-256")
        val buffer = ByteArray(64 * 1024)
        var total = 0L
        while (true) {
          val read = input.read(buffer)
          if (read <= 0) break
          total += read
          if (total > maxBytes) return null
          digest.update(buffer, 0, read)
        }
        digest.digest().joinToString("") { "%02x".format(it) }
      }
    } catch (e: Exception) {
      null
    }
  }

  private fun collectItems(
      categories: List<String>,
      minBytes: Long,
      maxBytes: Long,
      cap: Int
  ): ArrayList<WritableMap> {
    val items = ArrayList<WritableMap>()
    for (category in categories) {
      val uri = MediaUtils.categoryUri(category) ?: continue
      val parts = ArrayList<String>()
      val catSel = MediaUtils.categorySelection(category)
      if (catSel != null) parts.add("($catSel)")
      if (minBytes > 0) {
        parts.add("${MediaStore.Files.FileColumns.SIZE} >= $minBytes")
      }
      if (maxBytes in 1..Long.MAX_VALUE) {
        parts.add("${MediaStore.Files.FileColumns.SIZE} <= $maxBytes")
      }
      reactContext.contentResolver.query(
          uri,
          MediaUtils.columns,
          if (parts.isEmpty()) null else parts.joinToString(" AND "),
          null,
          MediaUtils.sortOrder("size", true),
      )?.use { cursor ->
        while (cursor.moveToNext() && items.size < cap) {
          items.add(MediaUtils.mapItem(cursor, uri))
        }
      }
      if (items.size >= cap) break
    }
    return items
  }

  /**
   * Scans media for exact duplicates: same size, then same SHA-256.
   * Files larger than maxHashBytes are reported in an unverified size-match
   * group instead of being fully hashed.
   */
  @ReactMethod
  fun scanDuplicates(
      minBytes: Double,
      maxBytes: Double,
      maxHashBytes: Double,
      includeVideos: Boolean,
      includeAudio: Boolean,
      promise: Promise
  ) {
    Thread {
      try {
        val categories = mutableListOf("images")
        if (includeVideos) categories.add("videos")
        if (includeAudio) categories.add("audio")

        val items = collectItems(categories, minBytes.toLong(), maxBytes.toLong(), 6000)
        emitProgress("collect", items.size, items.size)

        val bySize = LinkedHashMap<Double, ArrayList<WritableMap>>()
        for (item in items) {
          val size = if (item.hasKey("size")) item.getDouble("size") else -1.0
          bySize.getOrPut(size) { ArrayList() }.add(item)
        }
        val candidates = bySize.values.filter { it.size >= 2 }
        val candidateCount = candidates.sumOf { it.size }
        var processed = 0

        val groups: WritableArray = Arguments.createArray()
        var duplicateFiles = 0
        var reclaimableBytes = 0.0

        for (list in candidates) {
          val size = if (list[0].hasKey("size")) list[0].getDouble("size") else 0.0
          val byHash = LinkedHashMap<String, ArrayList<WritableMap>>()
          val unverified = ArrayList<WritableMap>()
          for (item in list) {
            processed++
            emitProgress("hash", processed, candidateCount)
            val uriString = item.getString("uri")
            if (uriString == null) continue
            val hash = sha256(Uri.parse(uriString), maxHashBytes.toLong())
            if (hash == null) {
              unverified.add(item)
            } else {
              byHash.getOrPut(hash) { ArrayList() }.add(item)
            }
          }
          for ((hash, list2) in byHash) {
            if (list2.size >= 2) {
              groups.pushMap(
                  buildGroup(hash, true, size, list2)
              )
              duplicateFiles += list2.size - 1
              reclaimableBytes += size * (list2.size - 1)
            }
          }
          if (unverified.isNotEmpty() && list.size > byHash.values.sumOf { it.size }) {
            // Size-matched but not fully verified (too large to hash safely).
            val group = Arguments.createMap()
            group.putNull("hash")
            group.putBoolean("verified", false)
            group.putDouble("size", size)
            group.putInt("count", unverified.size)
            val arr = Arguments.createArray()
            unverified.forEach { arr.pushMap(it) }
            group.putArray("items", arr)
            groups.pushMap(group)
          }
        }

        val result = Arguments.createMap()
        result.putArray("groups", groups)
        result.putInt("scanned", items.size)
        result.putInt("groupCount", groups.size())
        result.putInt("duplicateFiles", duplicateFiles)
        result.putDouble("reclaimableBytes", reclaimableBytes)
        emitProgress("done", candidateCount, candidateCount)
        promise.resolve(result)
      } catch (e: Exception) {
        promise.reject("E_DUP_SCAN", "Duplicate scan failed", e)
      }
    }.start()
  }

  private fun buildGroup(
      hash: String?,
      verified: Boolean,
      size: Double,
      list: List<WritableMap>
  ): WritableMap {
    val group = Arguments.createMap()
    if (hash != null) {
      group.putString("hash", hash)
    } else {
      group.putNull("hash")
    }
    group.putBoolean("verified", verified)
    group.putDouble("size", size)
    group.putInt("count", list.size)
    val arr = Arguments.createArray()
    list.forEach { arr.pushMap(it) }
    group.putArray("items", arr)
    return group
  }

  /** SHA-256 of a single file, as hex, or null. */
  @ReactMethod
  fun hashFile(uri: String, maxBytes: Double, promise: Promise) {
    Thread {
      val hash = sha256(Uri.parse(uri), maxBytes.toLong())
      promise.resolve(hash)
    }.start()
  }

  // ------------------------------------------------- perceptual image hash

  /**
   * 64-bit dHash: resize to 9x8, compare adjacent grayscale pixels per row.
   * Returns null when the image cannot be decoded.
   */
  private fun dHash(uri: Uri): Long? {
    return try {
      val opts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      reactContext.contentResolver.openInputStream(uri)?.use {
        BitmapFactory.decodeStream(it, null, opts)
      }
      if (opts.outWidth <= 0 || opts.outHeight <= 0) return null
      var sample = 1
      while (maxOf(opts.outWidth, opts.outHeight) / sample > 96) {
        sample *= 2
      }
      val opts2 = BitmapFactory.Options().apply { inSampleSize = sample }
      val original =
          reactContext.contentResolver.openInputStream(uri)?.use {
            BitmapFactory.decodeStream(it, null, opts2)
          } ?: return null
      val small = Bitmap.createScaledBitmap(original, 9, 8, true)
      val pixels = IntArray(72)
      small.getPixels(pixels, 0, 9, 0, 0, 9, 8)
      val gray = IntArray(72) { i ->
        val p = pixels[i]
        val r = (p shr 16) and 0xFF
        val g = (p shr 8) and 0xFF
        val b = p and 0xFF
        (299 * r + 587 * g + 114 * b) / 1000
      }
      var hash = 0L
      for (y in 0 until 8) {
        for (x in 0 until 8) {
          hash = hash shl 1
          if (gray[y * 9 + x] > gray[y * 9 + x + 1]) {
            hash = hash or 1L
          }
        }
      }
      if (small != original) {
        small.recycle()
      }
      original.recycle()
      hash
    } catch (e: Exception) {
      null
    }
  }

  private fun hamming(a: Long, b: Long): Int = java.lang.Long.bitCount(a xor b)

  /**
   * Finds visually similar images with dHash + Hamming distance <= threshold.
   * Union-find merges similar items into clusters. Bounded by [limit] images.
   */
  @ReactMethod
  fun scanSimilarImages(limit: Int, threshold: Int, minBytes: Double, promise: Promise) {
    Thread {
      try {
        val safeLimit = if (limit in 1..5000) limit else 1500
        val safeThreshold = if (threshold in 1..32) threshold else 10
        val uri = MediaStore.Images.Media.EXTERNAL_CONTENT_URI
        val parts = ArrayList<String>()
        parts.add("(${MediaStore.Files.FileColumns.MIME_TYPE} LIKE 'image/%')")
        if (minBytes > 0) {
          parts.add("${MediaStore.Files.FileColumns.SIZE} >= ${minBytes.toLong()}")
        }
        val cursor =
            reactContext.contentResolver.query(
                uri,
                MediaUtils.columns,
                parts.joinToString(" AND "),
                null,
                "${MediaUtils.sortOrder(null, false)} LIMIT $safeLimit",
            )
        val items = ArrayList<WritableMap>()
        cursor?.use {
          while (it.moveToNext()) {
            items.add(MediaUtils.mapItem(it, uri))
          }
        }
        // Hash each image once; items that fail to decode are skipped.
        val validItems = ArrayList<WritableMap>()
        val validHashes = ArrayList<Long>()
        emitProgress("hash", 0, items.size)
        for ((index, item) in items.withIndex()) {
          val uriString = item.getString("uri")
          if (uriString != null) {
            val h = dHash(Uri.parse(uriString))
            if (h != null) {
              validItems.add(item)
              validHashes.add(h)
            }
          }
          if ((index + 1) % 25 == 0 || index == items.size - 1) {
            emitProgress("hash", index + 1, items.size)
          }
        }

        val n = validHashes.size
        val parent = IntArray(n) { it }

        fun find(x: Int): Int {
          var root = x
          while (parent[root] != root) root = parent[root]
          var cur = x
          while (parent[cur] != cur) {
            val next = parent[cur]
            parent[cur] = root
            cur = next
          }
          return root
        }

        fun union(a: Int, b: Int) {
          val ra = find(a)
          val rb = find(b)
          if (ra != rb) parent[rb] = ra
        }

        for (i in 0 until n) {
          for (j in i + 1 until n) {
            if (hamming(validHashes[i], validHashes[j]) <= safeThreshold) {
              union(i, j)
            }
          }
        }

        val clusters = LinkedHashMap<Int, ArrayList<WritableMap>>()
        for (i in 0 until n) {
          clusters.getOrPut(find(i)) { ArrayList() }.add(validItems[i])
        }
        val groups: WritableArray = Arguments.createArray()
        for ((_, list) in clusters) {
          if (list.size >= 2) {
            val group = Arguments.createMap()
            group.putString("type", "similar")
            group.putInt("count", list.size)
            val arr = Arguments.createArray()
            list.forEach { arr.pushMap(it) }
            group.putArray("items", arr)
            groups.pushMap(group)
          }
        }
        emitProgress("done", n, n)
        val result = Arguments.createMap()
        result.putArray("groups", groups)
        result.putInt("scanned", n)
        result.putInt("groupCount", groups.size())
        promise.resolve(result)
      } catch (e: Exception) {
        promise.reject("E_SIM_SCAN", "Similar image scan failed", e)
      }
    }.start()
  }
}
