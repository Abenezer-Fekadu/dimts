package et.dimts.app

import android.content.Context
import java.io.BufferedOutputStream
import java.io.DataInputStream
import java.io.EOFException
import java.io.File
import java.io.InputStream
import java.io.OutputStream
import java.util.zip.GZIPInputStream
import org.json.JSONObject

/** Language packs on this phone, unpacked to the files the engine reads. The format is described in tools/pack.py. */
object Packs {
    private fun dir(c: Context, id: String) = File(c.noBackupFilesDir, "packs/" + id.filter { it.isLetterOrDigit() || it == '-' })
    fun incoming(c: Context, id: String) = File(c.cacheDir, "in-" + id.filter { it.isLetterOrDigit() || it == '-' } + ".dmt")

    /** The pack as it was downloaded, kept to be passed on to another phone. */
    private fun kept(c: Context, id: String) = File(dir(c, id).path + ".dmt")
    fun open(c: Context, id: String): InputStream = bundled(c, id)?.let { c.assets.open(it) } ?: kept(c, id).inputStream()

    /** Before an update: updates come without a language inside, so the one in this version moves to the phone. */
    @Synchronized
    fun keepBundled(c: Context) {
        for (name in c.assets.list("packs").orEmpty()) {
            val id = name.substringBeforeLast('-')
            ready(c, id)
            val f = kept(c, id)
            val part = File(f.path + ".part")
            c.assets.open("packs/$name").use { i -> part.outputStream().use { i.copyTo(it, 1 shl 16) } }
            check(part.renameTo(f)) { "full" }
        }
    }

    /** The pack inside the app itself (the "full" version), as an asset path. */
    fun bundled(c: Context, id: String): String? = c.assets.list("packs")?.firstOrNull { it.startsWith("$id-") }?.let { "packs/$it" }

    fun list(c: Context): List<String> {
        val inside = c.assets.list("packs").orEmpty().map { it.substringBeforeLast('-') }
        val unpacked = File(c.noBackupFilesDir, "packs").listFiles().orEmpty().filter { File(it, "ok").exists() }.map { it.name }
        return (inside + unpacked).distinct()
    }

    @Synchronized
    fun ready(c: Context, id: String): File {
        val d = dir(c, id)
        val asset = bundled(c, id)
        // an update of the app may bring a newer pack
        val ok = File(d, "ok")
        if (ok.exists() && (asset == null || ok.readText() == asset || ok.readText() == "file")) return d
        c.assets.open(asset ?: error("This language is not on the phone")).use { unpack(it, d) }
        ok.writeText(asset)
        return d
    }

    @Synchronized
    fun install(c: Context, id: String) {
        val f = incoming(c, id)
        val d = dir(c, id)
        try {
            f.inputStream().use { unpack(it, d) }
            val k = kept(c, id)
            k.delete()
            check(f.renameTo(k) || f.copyTo(k, true).exists()) { "full" }
            File(d, "ok").writeText("file")
        } finally { f.delete() }
    }

    fun remove(c: Context, id: String) { dir(c, id).deleteRecursively(); kept(c, id).delete() }

    fun unpack(gz: InputStream, dir: File) {
        dir.deleteRecursively()
        check(dir.mkdirs()) { "full" }
        val r = DataInputStream(GZIPInputStream(gz, 1 shl 16).buffered(1 shl 16))
        check(String(r.bytes(4)) == "DMP1") { "This is not a Dimts language pack" }
        val files = JSONObject(String(r.bytes(r.int32()))).getJSONArray("files")
        for (i in 0 until files.length()) {
            val f = files.getJSONObject(i)
            val name = f.getString("name")
            check(name.all { it.isLetterOrDigit() || it == '.' } && !name.startsWith(".")) { "damaged" }
            BufferedOutputStream(File(dir, name).outputStream(), 1 shl 16).use { expand(r, it, f.getLong("size")) }
        }
    }

    private fun DataInputStream.int32() = Integer.reverseBytes(readInt())
    private fun DataInputStream.bytes(n: Int) = ByteArray(n).also { readFully(it) }
    private fun ByteArray.f32(at: Int, v: Float) {
        val b = v.toRawBits()
        this[at] = b.toByte(); this[at + 1] = (b shr 8).toByte(); this[at + 2] = (b shr 16).toByte(); this[at + 3] = (b shr 24).toByte()
    }

    private fun expand(r: DataInputStream, out: OutputStream, size: Long) {
        var left = size
        while (left > 0) {
            val op = r.readUnsignedByte()
            val n = r.int32()
            when (op) {
                0 -> {
                    val buf = ByteArray(1 shl 16)
                    var k = n
                    while (k > 0) {
                        val got = r.read(buf, 0, minOf(k, buf.size))
                        if (got < 0) throw EOFException()
                        out.write(buf, 0, got)
                        k -= got
                    }
                    left -= n
                }
                1, 3 -> {
                    val b = r.bytes(2 * n)
                    val wide = op == 1
                    val o = ByteArray(if (wide) 4 * n else 2 * n)
                    for (i in 0 until n) {
                        if (wide) o.f32(4 * i, half((b[i].toInt() and 255) or ((b[n + i].toInt() and 255) shl 8)))
                        else { o[2 * i] = b[i]; o[2 * i + 1] = b[n + i] }
                    }
                    out.write(o)
                    left -= o.size
                }
                2 -> {
                    val scale = FloatArray(r.int32()) { Float.fromBits(r.int32()) }
                    val q = r.bytes(n)
                    val cols = n / scale.size
                    val o = ByteArray(4 * cols)
                    for (row in scale.indices) {
                        for (i in 0 until cols) o.f32(4 * i, q[row * cols + i] * scale[row])
                        out.write(o)
                    }
                    left -= 4L * n
                }
                else -> error("The language pack needs a newer version of the app")
            }
        }
        check(left == 0L) { "damaged" }
    }

    fun half(h: Int): Float {
        val s = if (h and 0x8000 != 0) -1f else 1f
        val e = (h shr 10) and 31
        val m = h and 1023
        return when (e) {
            0 -> s * m * Math.scalb(1f, -24)
            31 -> if (m != 0) Float.NaN else s * Float.POSITIVE_INFINITY
            else -> s * Math.scalb(1f + m / 1024f, e - 15)
        }
    }
}
