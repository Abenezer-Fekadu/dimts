package et.dimts.app

import android.content.Context
import android.net.Uri
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * Updates outside of a store: about 1 MB, as the languages already on the phone stay there. Android itself refuses an
 * update that is not signed with the same key as the installed app.
 */
object Updater {
    /** Downloads the newest version (continuing where the last try stopped) and returns it, ready to be installed. */
    fun get(c: Context, onBytes: (Long, Long) -> Unit): Uri {
        val f = File(c.cacheDir, "update.apk")
        var r = open(if (f.exists()) f.length() else 0)
        if (r.responseCode == 416) { r.disconnect(); f.delete(); r = open(0) }
        check(r.responseCode in 200..299) { "network" }
        val more = r.responseCode == 206
        var at = if (more) f.length() else 0L
        val total = at + r.contentLengthLong
        r.inputStream.use { i -> java.io.FileOutputStream(f, more).use { o ->
            val b = ByteArray(1 shl 15)
            while (true) { val n = i.read(b); if (n < 0) break; o.write(b, 0, n); at += n; onBytes(at, total) }
        } }
        @Suppress("DEPRECATION") val p = c.packageManager.getPackageArchiveInfo(f.path, 0)
        @Suppress("DEPRECATION") val fits = p != null && p.packageName == c.packageName && p.versionCode > BuildConfig.VERSION_CODE
        if (!fits) { f.delete(); error("damaged") }
        Packs.keepBundled(c)
        return OutProvider.put(c, "dimts.apk", f.inputStream()).also { f.delete() }
    }
    private fun open(from: Long) = (URL(BuildConfig.UPDATE_URL).openConnection() as HttpURLConnection).apply {
        connectTimeout = 20000; readTimeout = 30000
        if (from > 0) setRequestProperty("Range", "bytes=$from-")
    }
}
