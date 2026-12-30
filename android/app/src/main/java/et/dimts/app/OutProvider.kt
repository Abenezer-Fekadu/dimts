package et.dimts.app

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.database.MatrixCursor
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.provider.OpenableColumns
import java.io.File
import java.io.InputStream

/** Lets the app a file is shared with read that one file (cache/out). */
class OutProvider : ContentProvider() {
    companion object {
        fun put(c: Context, name: String, data: InputStream): Uri {
            val d = File(c.cacheDir, "out").apply { deleteRecursively(); mkdirs() }
            val f = File(d, safe(name))
            data.use { i -> f.outputStream().use { i.copyTo(it) } }
            return uri(c, f)
        }
        /** The same in pieces, for big files. */
        fun add(c: Context, name: String, first: Boolean, data: ByteArray): Uri {
            val d = File(c.cacheDir, "out")
            if (first) { d.deleteRecursively(); d.mkdirs() }
            val f = File(d, safe(name))
            f.appendBytes(data)
            return uri(c, f)
        }
        /** Where the camera puts its photo. */
        const val PHOTO = "photo.jpg"
        fun photo(c: Context): Uri { val f = File(File(c.cacheDir, "out").apply { mkdirs() }, PHOTO); f.writeBytes(ByteArray(0)); return uri(c, f) }
        fun hasPhoto(c: Context) = File(File(c.cacheDir, "out"), PHOTO).length() > 0
        private fun safe(name: String) = name.replace(Regex("[\\\\/:*?\"<>|\\x00-\\x1f]"), " ").trim('.', ' ').ifEmpty { "dimts" }
        private fun uri(c: Context, f: File): Uri = Uri.Builder().scheme("content").authority(c.packageName + ".out").appendPath(f.name).build()
    }
    private fun file(u: Uri): File {
        val d = File(context!!.cacheDir, "out")
        return File(d, u.lastPathSegment ?: "").also { require(it.canonicalFile.parentFile == d.canonicalFile) }
    }
    override fun onCreate() = true
    override fun openFile(u: Uri, mode: String): ParcelFileDescriptor = 
        ParcelFileDescriptor.open(file(u), if (u.lastPathSegment == PHOTO) ParcelFileDescriptor.parseMode(mode) else ParcelFileDescriptor.MODE_READ_ONLY)
    override fun getType(u: Uri) = when (u.lastPathSegment?.substringAfterLast('.')) { "txt" -> "text/plain"; "csv" -> "text/csv"; "srt" -> "application/x-subrip"; "vtt" -> "text/vtt"; "md" -> "text/markdown"; "html" -> "text/html"; "pdf" -> "application/pdf"; "zip" -> "application/zip"; "jpg" -> "image/jpeg"
        "apk" -> "application/vnd.android.package-archive"; else -> "application/octet-stream" }
    override fun query(u: Uri, p: Array<String>?, s: String?, a: Array<String>?, o: String?): MatrixCursor {
        val f = file(u)
        val cols = p ?: arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE)
        return MatrixCursor(cols).apply { addRow(cols.map { when (it) { OpenableColumns.DISPLAY_NAME -> f.name; OpenableColumns.SIZE -> f.length(); else -> null } }) }
    }
    override fun insert(u: Uri, v: ContentValues?): Uri? = null
    override fun delete(u: Uri, s: String?, a: Array<String>?) = 0
    override fun update(u: Uri, v: ContentValues?, s: String?, a: Array<String>?) = 0
}
