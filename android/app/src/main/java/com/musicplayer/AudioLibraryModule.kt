package com.musicplayer

import android.content.ContentUris
import android.content.Context
import android.database.Cursor
import android.net.Uri
import android.provider.MediaStore
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class AudioLibraryModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "AudioLibrary"

  private val prefs
    get() =
        reactApplicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  @ReactMethod
  fun getDeviceTracks(folderPath: String?, promise: Promise) {
    try {
      val collection = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
      val projection = arrayOf(
          MediaStore.Audio.Media._ID,
          MediaStore.Audio.Media.TITLE,
          MediaStore.Audio.Media.ARTIST,
          MediaStore.Audio.Media.ALBUM,
          MediaStore.Audio.Media.ALBUM_ID,
          MediaStore.Audio.Media.DURATION,
          MediaStore.Audio.Media.DATA,
          MediaStore.Audio.Media.DISPLAY_NAME,
      )

      val sortOrder = MediaStore.Audio.Media.DISPLAY_NAME + " ASC"
      val tracks = Arguments.createArray()

      // When a folder is selected, only return files inside it (including
      // sub-folders). An empty/null path scans the whole device.
      val trimmedFolder = folderPath?.trim()?.trimEnd('/')
      val selection: String?
      val selectionArgs: Array<String>?
      if (!trimmedFolder.isNullOrEmpty()) {
        selection = "${MediaStore.Audio.Media.DATA} LIKE ? ESCAPE '\\'"
        selectionArgs = arrayOf("${escapeLike(trimmedFolder)}/%")
      } else {
        selection = null
        selectionArgs = null
      }

      val cursor: Cursor? = reactApplicationContext.contentResolver.query(
          collection, projection, selection, selectionArgs, sortOrder)

      val seen = HashSet<Long>()

      cursor?.use { c ->
        val idCol = c.getColumnIndexOrThrow(MediaStore.Audio.Media._ID)
        val titleCol = c.getColumnIndex(MediaStore.Audio.Media.TITLE)
        val artistCol = c.getColumnIndex(MediaStore.Audio.Media.ARTIST)
        val albumCol = c.getColumnIndex(MediaStore.Audio.Media.ALBUM)
        val albumIdCol = c.getColumnIndex(MediaStore.Audio.Media.ALBUM_ID)
        val durationCol = c.getColumnIndex(MediaStore.Audio.Media.DURATION)
        val dataCol = c.getColumnIndex(MediaStore.Audio.Media.DATA)
        val nameCol = c.getColumnIndex(MediaStore.Audio.Media.DISPLAY_NAME)

        while (c.moveToNext()) {
          val id = c.getLong(idCol)
          if (!seen.add(id)) continue
          val contentUri: Uri = ContentUris.withAppendedId(
              MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, id)
          val title = if (titleCol >= 0) c.getString(titleCol) else null
          val artist = if (artistCol >= 0) c.getString(artistCol) else null
          val album = if (albumCol >= 0) c.getString(albumCol) else null
          val albumId =
              if (albumIdCol >= 0) c.getLong(albumIdCol) else -1L
          val duration = if (durationCol >= 0) c.getLong(durationCol) else 0L
          val data = if (dataCol >= 0) c.getString(dataCol) else null
          val name = if (nameCol >= 0) c.getString(nameCol) else null

          val track = Arguments.createMap()
          track.putString("id", id.toString())
          track.putString("uri", contentUri.toString())
          track.putString("title", title ?: (name ?: "Unknown"))
          track.putString("artist", artist ?: "Unknown Artist")
          track.putString("album", album ?: "Unknown Album")
          val artwork =
              if (albumId > 0) {
                ContentUris.withAppendedId(
                    Uri.parse("content://media/external/audio/albumart"),
                    albumId).toString()
              } else {
                ""
              }
          track.putString("artwork", artwork)
          track.putDouble("duration", duration / 1000.0)
          track.putString("path", data)
          tracks.pushMap(track)
        }
      }

      promise.resolve(tracks)
    } catch (e: Exception) {
      promise.reject("AUDIO_LIBRARY_ERROR", e.message, e)
    }
  }

  /**
   * Returns every folder that contains audio (directly or via sub-folders),
   * with a song count. Used by the in-app folder picker on the Library tab.
   * Parent folders are included so a root like .../Music can be selected to
   * scan everything beneath it.
   */
  @ReactMethod
  fun getAudioFolders(promise: Promise) {
    try {
      val projection = arrayOf(MediaStore.Audio.Media.DATA)
      val cursor: Cursor? = reactApplicationContext.contentResolver.query(
          MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
          projection,
          null,
          null,
          null)

      val directCounts = HashMap<String, Int>()

      cursor?.use { c ->
        val dataCol = c.getColumnIndexOrThrow(MediaStore.Audio.Media.DATA)
        while (c.moveToNext()) {
          val data = c.getString(dataCol) ?: continue
          val separator = data.lastIndexOf('/')
          if (separator <= 0) continue
          val folder = data.substring(0, separator)
          directCounts[folder] = (directCounts[folder] ?: 0) + 1
        }
      }

      // Collect audio folders plus their ancestors, stopping at the storage
      // volume root (e.g. /storage/678B-1DEE or /storage/emulated/0).
      val allFolders = HashSet<String>()
      for (folder in directCounts.keys) {
        var current = folder
        while (true) {
          allFolders.add(current)
          val parent = current.substringBeforeLast('/', "")
          if (parent.isEmpty() || isVolumeRoot(parent)) {
            break
          }
          current = parent
        }
      }

      val result = Arguments.createArray()
      allFolders
          .sortedBy { it.lowercase() }
          .forEach { path ->
            val prefix = "$path/"
            var count = 0
            for ((dir, dirCount) in directCounts) {
              if (dir == path || dir.startsWith(prefix)) {
                count += dirCount
              }
            }
            if (count <= 0) {
              return@forEach
            }
            val map = Arguments.createMap()
            map.putString("path", path)
            map.putString("name", path.substringAfterLast('/').ifEmpty { path })
            map.putInt("count", count)
            result.pushMap(map)
          }

      promise.resolve(result)
    } catch (e: Exception) {
      promise.reject("AUDIO_FOLDERS_ERROR", e.message, e)
    }
  }

  private fun isVolumeRoot(path: String): Boolean {
    val parts = path.split('/').filter { it.isNotEmpty() }
    if (parts.size <= 1) {
      return true
    }
    if (parts[0] != "storage") {
      return false
    }
    // Physical SD-card volume: /storage/678B-1DEE
    if (parts.size == 2) {
      return true
    }
    // Emulated/internal volume: /storage/emulated/0 (or /storage/self/primary)
    return parts.size == 3 && (parts[1] == "emulated" || parts[1] == "self")
  }

  @ReactMethod
  fun getSelectedFolder(promise: Promise) {
    try {
      promise.resolve(prefs.getString(KEY_SELECTED_FOLDER, "") ?: "")
    } catch (e: Exception) {
      promise.reject("SELECTED_FOLDER_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun setSelectedFolder(folderPath: String?, promise: Promise) {
    try {
      prefs.edit()
          .putString(KEY_SELECTED_FOLDER, folderPath ?: "")
          .apply()
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("SELECTED_FOLDER_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun getAppInfo(promise: Promise) {
    try {
      val info = Arguments.createMap()
      val pkg = reactApplicationContext.packageManager.getPackageInfo(
          reactApplicationContext.packageName, 0)
      info.putString("versionName", pkg.versionName)
      info.putInt("versionCode", pkg.versionCode)
      info.putString("version", pkg.versionName)
      promise.resolve(info)
    } catch (e: Exception) {
      promise.reject("APP_INFO_ERROR", e.message, e)
    }
  }

  private fun escapeLike(value: String): String =
      value
          .replace("\\", "\\\\")
          .replace("%", "\\%")
          .replace("_", "\\_")

  companion object {
    private const val PREFS_NAME = "music_player_prefs"
    private const val KEY_SELECTED_FOLDER = "selected_folder"
  }
}
