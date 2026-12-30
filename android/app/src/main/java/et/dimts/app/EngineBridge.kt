package et.dimts.app

import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebView
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.Executors
import org.json.JSONArray
import org.json.JSONObject

/** What the page calls (app/src/engine/native.ts): DimtsNative.call(id, method, json, base64) -> dimtsReply(id, ok, json). */
class EngineBridge(private val a: MainActivity, private val web: WebView) {
    private companion object { val ASKS = setOf("remindAllow", "finger", "owner") }
    private val work = Executors.newSingleThreadExecutor() // everything in order
    private val ui = Handler(Looper.getMainLooper())
    private var model = 0L
    private var live = 0L
    private var file = 0L

    @JavascriptInterface
    fun call(id: Int, method: String, arg: String, data: String) {
        if (method == "update") { Thread { update(id) }.start(); return } // may take minutes: not in the way of the engine
        // the person may think about the question for a while: not in the way either
        (if (method in ASKS) java.util.concurrent.Executor { Thread(it).start() } else work).execute {
            val (ok, r) = try { true to run(method, if (arg.startsWith("{")) JSONObject(arg) else JSONObject(), data) }
            catch (e: Throwable) { false to (e.message ?: e.toString()) }
            ui.post { web.evaluateJavascript("dimtsReply($id,$ok,${JSONObject.quote(r)})", null) }
        }
    }

    @JavascriptInterface
    fun bars() = a.bars
    @JavascriptInterface
    fun barIcons(dark: Boolean) { ui.post { a.barIcons(dark) } }

    private fun update(id: Int) {
        var shown = 0L
        val (ok, r) = try {
            val u = Updater.get(a) { at, all ->
                if (at - shown > 50000) { shown = at; ui.post { web.evaluateJavascript("window.dimtsUpdate&&dimtsUpdate($at,$all)", null) } }
            }
            ui.post { a.install(u) }
            true to "null"
        } catch (e: java.io.IOException) { false to "network" } catch (e: Throwable) { false to (e.message ?: e.toString()) }
        ui.post { web.evaluateJavascript("dimtsReply($id,$ok,${JSONObject.quote(r)})", null) }
    }

    private fun words(o: JSONObject) = o.optJSONArray("words")?.let { w -> (0 until w.length()).joinToString(" ") { w.getString(it) } } ?: ""
    private fun pcm(data: String): ShortArray {
        val b = Base64.decode(data, Base64.NO_WRAP)
        return ShortArray(b.size / 2).also { ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(it) }
    }
    private fun endFile() { if (file != 0L) Engine.fileFree(file); file = 0L }
    private fun endLive(): String { val s = live; live = 0L; return if (s != 0L) Engine.liveFinish(s) else "[]" }

    private fun run(method: String, o: JSONObject, data: String): String {
        when (method) {
            "packs" -> return JSONArray(Packs.list(a)).toString()
            "packHost" -> return JSONObject.quote(BuildConfig.PACK_HOST)
            "packWrite" -> RandomAccessFile(Packs.incoming(a, o.getString("id")), "rw").use {
                val at = o.getLong("at")
                if (at == 0L) it.setLength(0)
                it.seek(at)
                it.write(Base64.decode(data, Base64.NO_WRAP))
            }
            "packInstall" -> Packs.install(a, o.getString("id"))
            "removePack" -> Packs.remove(a, o.getString("id"))
            "load" -> { model = Engine.model(a, o.getString("id")); return "{\"threads\":${Engine.threads}}" }
            "liveStart" -> { endLive(); live = Engine.liveNew(model, o.getString("lang"), words(o), if (o.optBoolean("lowPower")) 1 else 0) }
            "livePush" -> return pcm(data).let { if (live != 0L) Engine.livePush(live, it, it.size) else "[]" }
            "liveStop" -> return endLive()
            "fileStart" -> { endFile(); file = Engine.fileNew(model, o.getString("lang"), words(o), if (o.optBoolean("song")) 1 else 0) }
            "filePush" -> return pcm(data).let { if (file != 0L) Engine.filePush(file, it, it.size) else "[]" }
            "fileEnd" -> { val w = if (file != 0L) Engine.fileFinish(file) else "[]"; endFile(); return w }
            "fileCancel" -> endFile()
            // the keyboard uses the same words and language
            "prefs" -> a.getSharedPreferences("keyboard", 0).edit().putString("words", o.optString("words")).putString("fixes", o.optString("fixes")).apply { if (o.has("lang")) putString("lang", o.getString("lang")).putString("pack", o.getString("pack")) }.putString("langs", o.optString("langs")).apply()
            "shareText" -> ui.post { a.shareText(o.getString("text")) }
            "shareFile" -> {
                val u = OutProvider.add(a, o.getString("name"), o.getBoolean("first"), Base64.decode(data, Base64.NO_WRAP))
                if (o.getBoolean("last")) ui.post { a.shareFile(u, o.getString("type")) }
            }
            "sharePack" -> {
                val u = OutProvider.put(a, "dimts-${o.getString("id")}.dmt", Packs.open(a, o.getString("id")))
                ui.post { a.shareFile(u, "application/octet-stream") }
            }
            "remind" -> Reminders.put(a, o.getJSONArray("list"), o.getJSONObject("labels"))
            "remindDone" -> return Reminders.takeDone(a)
            "remindAllow" -> return a.allowNotes().toString()
            "canFinger" -> return Owner.canFinger(a).toString()
            "finger" -> return Owner.finger(a, o.getString("title"), o.getString("no")).toString()
            "owner" -> return a.owner(o.getString("title")).toString()
            "keyboard" -> return a.keyboardState()
            "keyboardSetup" -> ui.post { a.keyboardSetup() }
            else -> error("unknown: $method")
        }
        return "null"
    }
    fun close() { work.execute { endLive(); endFile() }; work.shutdown() }
}
