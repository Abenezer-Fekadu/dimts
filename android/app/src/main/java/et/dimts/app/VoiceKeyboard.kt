package et.dimts.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.inputmethodservice.InputMethodService
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.view.Gravity
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.WindowInsets
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONArray
import org.json.JSONObject

/**
 * A voice keyboard: works in WhatsApp, Telegram, SMS and every other app that takes text. Words not sure yet are shown
 * underlined in the text field itself and settle as the sentence goes on. For typing letters, one key goes back to
 * the person's usual keyboard.
 */
class VoiceKeyboard : InputMethodService() {
    private val ui = Handler(Looper.getMainLooper())
    private lateinit var mic: TextView
    private lateinit var status: TextView
    private lateinit var lang: TextView
    /** The dictation in progress. A new object for each one, so a late result of the last can't land in another field. */
    private inner class Take { @Volatile var on = true; var space = false; var composing = false }
    private var take: Take? = null
    private var blocked = false
    /** Just switched to, from another keyboard: listen right away, without one more tap. */
    private var fresh = false

    override fun onCreate() {
        super.onCreate()
        // The mark is still there when the phone only restarted this keyboard: then nobody asked it to listen.
        val p = getSharedPreferences("keyboard", 0)
        fresh = !p.getBoolean("here", false)
        p.edit().putBoolean("here", true).apply()
    }
    override fun onDestroy() {
        drop()
        getSharedPreferences("keyboard", 0).edit().putBoolean("here", false).commit()
        super.onDestroy()
    }

    private val dark get() = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
    private fun round(color: Int, r: Int) = GradientDrawable().apply { setColor(color); cornerRadius = dp(r).toFloat() }

    @SuppressLint("ClickableViewAccessibility")
    private fun key(label: String, says: String, weight: Float, act: () -> Unit) = TextView(this).apply {
        text = label
        contentDescription = says
        textSize = 20f
        gravity = Gravity.CENTER
        setTextColor(if (dark) Color.WHITE else Color.BLACK)
        background = round(if (dark) 0xFF2B3832.toInt() else Color.WHITE, 8)
        isClickable = true
        setOnClickListener { act() }
        layoutParams = LinearLayout.LayoutParams(0, dp(48), weight).apply { setMargins(dp(3), dp(3), dp(3), dp(3)) }
    }
    private fun line(vararg v: View) = LinearLayout(this).apply { v.forEach { addView(it) } }

    @SuppressLint("ClickableViewAccessibility")
    override fun onCreateInputView(): View {
        mic = TextView(this).apply {
            textSize = 30f
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            isClickable = true
            setOnClickListener { toggle() }
            layoutParams = LinearLayout.LayoutParams(dp(76), dp(76)).apply { gravity = Gravity.CENTER; setMargins(0, dp(6), 0, dp(8)) }
        }
        status = TextView(this).apply {
            gravity = Gravity.CENTER
            textSize = 15f
            setTextColor(if (dark) Color.LTGRAY else Color.DKGRAY)
            setPadding(0, dp(8), 0, 0)
        }
        val del = key("⌫", getString(R.string.backspace), 1.4f) { delete() }
        // held down: goes on deleting
        val again = object : Runnable { override fun run() { delete(); ui.postDelayed(this, 70) } }
        del.setOnLongClickListener { ui.post(again); true }
        del.setOnTouchListener { _, e -> if (e.action == MotionEvent.ACTION_UP || e.action == MotionEvent.ACTION_CANCEL) ui.removeCallbacks(again); false }
        lang = key("", getString(R.string.language), 1.5f) { nextLanguage() }.apply { textSize = 15f }
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(if (dark) 0xFF0C1210.toInt() else 0xFFE4EAE7.toInt())
            setPadding(dp(4), 0, dp(4), dp(6))
            addView(status)
            addView(mic)
            addView(line(*listOf("።", "፣", "፤", "?", "!").map { m -> key(m, m, 1f) { mark(m) } }.toTypedArray(), del))
            addView(line(key("⌨ ABC", getString(R.string.other_keyboard), 2f) { leave() }.apply { textSize = 15f }, lang,
                key(getString(R.string.space), getString(R.string.space), 3.3f) { type(" ") },
                key("↵", getString(R.string.enter), 1.3f) { enter() }))
        }
        if (Build.VERSION.SDK_INT >= 35) root.setOnApplyWindowInsetsListener { v, i ->
            v.setPadding(dp(4), 0, dp(4), dp(6) + i.getInsets(WindowInsets.Type.navigationBars()).bottom); i
        }
        show(false, R.string.tap)
        showLanguage()
        return root
    }

    /** The languages on this phone, as the app lists them: [{code, name, pack}]. The key is there when there is a choice. */
    private fun languages(): List<JSONObject> = try {
        val a = JSONArray(getSharedPreferences("keyboard", 0).getString("langs", "[]"))
        (0 until a.length()).map { a.getJSONObject(it) }
    } catch (_: org.json.JSONException) { emptyList() }
    private fun showLanguage() {
        val all = languages()
        val now = getSharedPreferences("keyboard", 0).getString("lang", "am")
        lang.visibility = if (all.size > 1) View.VISIBLE else View.GONE
        lang.text = all.firstOrNull { it.getString("code") == now }?.getString("name")?.take(4) ?: ""
    }
    private fun nextLanguage() {
        if (take != null) return
        val all = languages()
        val p = getSharedPreferences("keyboard", 0)
        val next = all.getOrNull((all.indexOfFirst { it.getString("code") == p.getString("lang", "am") } + 1) % maxOf(1, all.size)) ?: return
        p.edit().putString("lang", next.getString("code")).putString("pack", next.getString("pack")).apply()
        showLanguage()
    }

    private fun show(on: Boolean, text: Int) {
        mic.background = round(if (on) 0xFFC8402A.toInt() else 0xFF00684A.toInt(), 38)
        mic.text = if (on) "■" else "🎤"
        mic.contentDescription = getString(if (on) R.string.stop else R.string.start)
        status.setText(text)
    }

    override fun onStartInputView(info: EditorInfo, restarting: Boolean) {
        super.onStartInputView(info, restarting)
        val v = info.inputType and InputType.TYPE_MASK_VARIATION
        blocked = info.inputType and InputType.TYPE_MASK_CLASS == InputType.TYPE_CLASS_TEXT &&
            (v == InputType.TYPE_TEXT_VARIATION_PASSWORD || v == InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD || v == InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD)
        showLanguage()
        if (take == null) show(false, if (blocked) R.string.no_password else R.string.tap)
        if (fresh && !blocked && !restarting) {
            fresh = false
            if (allowed() && pack() in Packs.list(this)) toggle()
        }
    }
    private fun allowed() = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
    private fun pack() = getSharedPreferences("keyboard", 0).getString("pack", null) ?: "am"
    override fun onFinishInput() { drop(); super.onFinishInput() }
    override fun onFinishInputView(finishing: Boolean) { drop(); super.onFinishInputView(finishing) }

    /** The field is gone: stop listening and forget what was not written yet. */
    private fun drop() {
        val t = take ?: return
        t.on = false
        take = null
        currentInputConnection?.finishComposingText()
        if (::mic.isInitialized) show(false, R.string.tap)
    }

    private fun toggle() {
        take?.let { if (it.on) { it.on = false; show(false, R.string.finishing) }; return }
        if (blocked) return
        val mustAsk = !allowed()
        val prefs = getSharedPreferences("keyboard", 0)
        val pack = pack()
        if (mustAsk || pack !in Packs.list(this)) {
            show(false, if (mustAsk) R.string.need_mic else R.string.need_pack)
            startActivity(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("mic", mustAsk))
            return
        }
        val t = Take()
        take = t
        val before = currentInputConnection?.getTextBeforeCursor(1, 0)
        t.space = !before.isNullOrEmpty() && !before.last().isWhitespace()
        show(true, R.string.loading)
        fixes = try { JSONObject(prefs.getString("fixes", "{}").orEmpty().ifEmpty { "{}" }) } catch (_: org.json.JSONException) { JSONObject() }
        val lang = prefs.getString("lang", null) ?: "am"
        val words = prefs.getString("words", "").orEmpty().replace('\n', ' ').trim()
        Thread({ listen(t, pack, lang, words) }, "voice").start()
    }

    @SuppressLint("MissingPermission")
    private fun listen(t: Take, pack: String, lang: String, words: String) {
        var rec: AudioRecord? = null
        var session = 0L
        try {
            // two minutes of room is not needed: 20 s covers the model's loading, so no first words are lost
            val room = 16000 * 2 * 20
            rec = AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, 16000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, room)
            check(rec.state == AudioRecord.STATE_INITIALIZED) { "no microphone" }
            rec.startRecording()
            val low = Runtime.getRuntime().availableProcessors() <= 4
            session = Engine.liveNew(Engine.model(this, pack), lang, words, if (low) 1 else 0)
            ui.post { if (take === t && t.on) show(true, R.string.listening) }
            val buf = ShortArray(1600)
            var quiet = 0
            while (t.on) {
                val n = rec.read(buf, 0, buf.size)
                if (n <= 0) break
                val ev = JSONArray(Engine.livePush(session, buf, n))
                quiet = if (ev.length() > 0) 0 else quiet + n
                if (quiet > 16000 * 15) t.on = false // nothing said for 15 s: save the battery
                write(t, ev)
            }
            rec.stop()
            write(t, JSONArray(Engine.liveFinish(session).also { session = 0L }))
            ui.post { if (take === t) { take = null; if (t.composing) currentInputConnection?.finishComposingText(); show(false, R.string.tap) } }
        } catch (e: Throwable) {
            android.util.Log.e("dimts", "voice typing", e)
            ui.post { if (take === t) { take = null; currentInputConnection?.finishComposingText(); show(false, R.string.failed) } }
        } finally {
            rec?.release()
            if (session != 0L) Engine.liveFinish(session)
        }
    }

    /** Words the person corrected in the app before are written right here too. */
    private var fixes = JSONObject()
    private fun right(s: String): String {
        val a = s.indexOfFirst { it.isLetterOrDigit() }
        val b = s.indexOfLast { it.isLetterOrDigit() }
        return if (a < 0) s else fixes.optString(s.substring(a, b + 1)).ifEmpty { return s }.let { s.substring(0, a) + it + s.substring(b + 1) }
    }
    private fun join(w: JSONArray): String = buildString {
        for (i in 0 until w.length()) {
            val o = w.getJSONObject(i)
            val s = o.getString("text")
            if (s.isBlank()) continue
            if (isNotEmpty() && !o.optBoolean("join")) append(' ')
            append(right(s))
        }
    }

    private fun write(t: Take, ev: JSONArray) {
        if (ev.length() == 0) return
        val now = ArrayList<Pair<Boolean, String>>() // (final, text)
        for (i in 0 until ev.length()) {
            val e = ev.getJSONObject(i)
            when (e.getString("type")) {
                "commit" -> now.add(true to join(e.getJSONArray("words")))
                "partial" -> now.add(false to (join(e.getJSONArray("open")) + " " + join(e.getJSONArray("tail"))).trim())
            }
        }
        if (now.isEmpty()) return
        ui.post {
            val c = currentInputConnection
            if (take !== t || c == null) return@post
            c.beginBatchEdit()
            for ((final, s) in now) {
                val text = if (t.space && s.isNotEmpty()) " $s" else s
                if (final) {
                    if (s.isNotEmpty()) { c.commitText(text, 1); t.space = true; t.composing = false }
                } else if (s.isNotEmpty() || t.composing) { c.setComposingText(text, 1); t.composing = s.isNotEmpty() }
            }
            c.endBatchEdit()
        }
    }

    private fun type(s: String) { currentInputConnection?.commitText(s, 1); take?.space = false }
    /** A mark goes right after the word, in place of a space. */
    private fun mark(m: String) {
        val c = currentInputConnection ?: return
        c.finishComposingText()
        if (c.getTextBeforeCursor(1, 0) == " ") c.deleteSurroundingText(1, 0)
        c.commitText("$m ", 1)
        take?.space = false
    }
    private fun delete() {
        val c = currentInputConnection ?: return
        if (!c.getSelectedText(0).isNullOrEmpty()) c.commitText("", 1) else sendDownUpKeyEvents(KeyEvent.KEYCODE_DEL)
    }
    private fun enter() { if (!sendDefaultEditorAction(true)) sendKeyChar('\n') }
    private fun leave() {
        drop()
        val ok = if (Build.VERSION.SDK_INT >= 28) switchToPreviousInputMethod() || switchToNextInputMethod(false) else false
        if (!ok) getSystemService(InputMethodManager::class.java).showInputMethodPicker()
    }
}
