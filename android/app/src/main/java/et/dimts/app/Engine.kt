package et.dimts.app

import android.content.Context
import java.io.File

/** tinyasr, native (engine/jni). One model in memory for the app and the keyboard together. */
object Engine {
    init { System.loadLibrary("dimts_engine") }

    external fun load(asr: String, vad: String, para: String, threads: Int): Long
    external fun free(model: Long)
    external fun liveNew(model: Long, lang: String, words: String, lowPower: Int): Long
    external fun livePush(session: Long, pcm: ShortArray, n: Int): String
    /** The last events; the session is gone after this. */
    external fun liveFinish(session: Long): String
    external fun fileNew(model: Long, lang: String, words: String, song: Int): Long
    external fun filePush(file: Long, pcm: ShortArray, n: Int): String
    external fun fileFinish(file: Long): String
    external fun fileFree(file: Long)

    private val models = HashMap<String, Long>()

    val threads = Runtime.getRuntime().availableProcessors().let { if (it >= 8) 4 else (it - 1).coerceIn(1, 4) }

    /**
     * The model of a language pack, loaded when first asked for (a second or two; the very first time the bundled pack
     * is unpacked too). Kept until the app ends: the keyboard may be using one language and the app another.
     */
    @Synchronized
    fun model(c: Context, pack: String): Long = models.getOrPut(pack) {
        val d = Packs.ready(c, pack)
        load(File(d, "asr.tzf").path, File(d, "vad.onnx").path, File(d, "para.tpar").path, threads)
    }
}
