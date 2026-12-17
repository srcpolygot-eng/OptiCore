package com.opticore.modules

import android.content.Context
import android.content.SharedPreferences
import android.database.Cursor
import android.net.Uri
import android.provider.MediaStore
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.WritableMap

/**
 * Shared helpers for mapping MediaStore cursors to bridge maps and for the
 * persisted Storage Access Framework tree used by the junk cleaner.
 */
internal object MediaUtils {

  val columns: Array<String> =
      arrayOf(
          MediaStore.Files.FileColumns._ID,
          MediaStore.Files.FileColumns.TITLE,
          MediaStore.Files.FileColumns.DISPLAY_NAME,
          MediaStore.Files.FileColumns.MIME_TYPE,
          MediaStore.Files.FileColumns.SIZE,
          MediaStore.Files.FileColumns.DATE_ADDED,
          MediaStore.Files.FileColumns.DATE_MODIFIED,
          MediaStore.MediaColumns.WIDTH,
          MediaStore.MediaColumns.HEIGHT,
          MediaStore.MediaColumns.DURATION,
      )

  fun mapItem(cursor: Cursor, baseUri: Uri): WritableMap {
    val id = cursor.getLong(cursor.getColumnIndexOrThrow(MediaStore.Files.FileColumns._ID))
    val map = Arguments.createMap()
    map.putString("id", id.toString())
    map.putString("uri", Uri.withAppendedPath(baseUri, id.toString()).toString())
    map.putString(
        "title",
        cursor.getString(cursor.getColumnIndexOrThrow(MediaStore.Files.FileColumns.TITLE))
    )
    map.putString(
        "name",
        cursor.getString(cursor.getColumnIndexOrThrow(MediaStore.Files.FileColumns.DISPLAY_NAME))
    )
    val mime =
        cursor.getString(cursor.getColumnIndexOrThrow(MediaStore.Files.FileColumns.MIME_TYPE))
    if (mime != null) {
      map.putString("mime", mime)
    }
    putLongIfPresent(cursor, map, "size", MediaStore.Files.FileColumns.SIZE)
    putLongIfPresent(cursor, map, "dateAdded", MediaStore.Files.FileColumns.DATE_ADDED)
    putLongIfPresent(cursor, map, "dateModified", MediaStore.Files.FileColumns.DATE_MODIFIED)
    putIntIfPresent(cursor, map, "width", MediaStore.MediaColumns.WIDTH)
    putIntIfPresent(cursor, map, "height", MediaStore.MediaColumns.HEIGHT)
    putLongIfPresent(cursor, map, "duration", MediaStore.MediaColumns.DURATION)
    return map
  }

  private fun putLongIfPresent(
      cursor: Cursor,
      map: WritableMap,
      key: String,
      column: String
  ) {
    val idx = cursor.getColumnIndex(column)
    if (idx >= 0 && !cursor.isNull(idx)) {
      map.putDouble(key, cursor.getLong(idx).toDouble())
    }
  }

  private fun putIntIfPresent(
      cursor: Cursor,
      map: WritableMap,
      key: String,
      column: String
  ) {
    val idx = cursor.getColumnIndex(column)
    if (idx >= 0 && !cursor.isNull(idx)) {
      map.putDouble(key, cursor.getInt(idx).toDouble())
    }
  }

  fun sortOrder(sortBy: String?, descending: Boolean): String {
    val column =
        when (sortBy) {
          "name" -> MediaStore.Files.FileColumns.DISPLAY_NAME
          "size" -> MediaStore.Files.FileColumns.SIZE
          "date" -> MediaStore.Files.FileColumns.DATE_MODIFIED
          else -> MediaStore.Files.FileColumns.DATE_MODIFIED
        }
    return "$column ${if (descending) "DESC" else "ASC"}"
  }

  fun escapeLike(value: String): String = value.replace("\\", "\\\\").replace("'", "''")

  /** Collection URI for a high-level category, or null for "all"/unknown. */
  fun categoryUri(category: String): Uri? =
      when (category) {
        "images" -> MediaStore.Images.Media.EXTERNAL_CONTENT_URI
        "videos" -> MediaStore.Video.Media.EXTERNAL_CONTENT_URI
        "audio" -> MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
        "documents" -> MediaStore.Files.getContentUri("external")
        else -> null
      }

  /** MIME selection for a category, applied on top of the collection query. */
  fun categorySelection(category: String): String? =
      when (category) {
        "images" -> "${MediaStore.Files.FileColumns.MIME_TYPE} LIKE 'image/%'"
        "videos" -> "${MediaStore.Files.FileColumns.MIME_TYPE} LIKE 'video/%'"
        "audio" -> "${MediaStore.Files.FileColumns.MIME_TYPE} LIKE 'audio/%'"
        "documents" ->
            "(${MediaStore.Files.FileColumns.MIME_TYPE} IS NOT NULL) " +
                "AND (${MediaStore.Files.FileColumns.MIME_TYPE} NOT LIKE 'image/%') " +
                "AND (${MediaStore.Files.FileColumns.MIME_TYPE} NOT LIKE 'video/%') " +
                "AND (${MediaStore.Files.FileColumns.MIME_TYPE} NOT LIKE 'audio/%') " +
                "AND (${MediaStore.Files.FileColumns.SIZE} > 0)"
        else -> null
      }
}

/**
 * Persists the SAF tree URI the user picked for scoped-storage folder access
 * (empty-folder cleanup, file deletion outside MediaStore).
 */
internal object TreeStore {
  private const val PREFS = "opticore_storage"
  private const val KEY = "tree_uri"

  fun prefs(context: Context): SharedPreferences =
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  /** Returns the granted tree URI or null when no valid grant exists. */
  fun get(context: Context): String? {
    val saved = prefs(context).getString(KEY, null) ?: return null
    val granted =
        context.contentResolver.persistedUriPermissions.any {
          it.uri.toString() == saved && it.isWritePermission
        }
    if (!granted) {
      prefs(context).edit().remove(KEY).apply()
      return null
    }
    return saved
  }

  fun save(context: Context, uri: Uri) {
    prefs(context).edit().putString(KEY, uri.toString()).apply()
  }

  fun clear(context: Context) {
    prefs(context).edit().remove(KEY).apply()
  }
}
