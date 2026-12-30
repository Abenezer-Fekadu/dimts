package et.dimts.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.provider.Settings
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.view.inputmethod.InputMethodManager
import android.webkit.GeolocationPermissions
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.window.OnBackInvokedDispatcher
import java.io.ByteArrayInputStream
import org.json.JSONArray
import org.json.JSONObject

/** Shows the app's pages from its own files (nothing is loaded from the internet) and gives them the native engine. */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var bridge: EngineBridge
    private var asking: PermissionRequest? = null
    private var picking: ValueCallback<Array<Uri>>? = null
    @Volatile private var shared: List<Uri> = emptyList()

    private companion object {
        const val HOST = "dimts.app.local"
        const val HOME = "https://$HOST/index.html"
        const val MIC = 1
        const val PICK = 2
        const val NOTE = 3
        const val OWNER = 4
        const val PLACE = 5
        @Suppress("DEPRECATION")
        const val UNDER_BARS = View.SYSTEM_UI_FLAG_LAYOUT_STABLE or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        web = WebView(this)
        web.setBackgroundColor(Color.TRANSPARENT)
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mediaPlaybackRequiresUserGesture = false
            textZoom = (resources.configuration.fontScale * 100).toInt()
        }
        bridge = EngineBridge(this, web)
        web.addJavascriptInterface(bridge, "DimtsNative")
        web.webViewClient = Pages()
        web.webChromeClient = Chrome()
        setContentView(web)
        insets()
        // Android 16 no longer calls onBackPressed: without this, Back would close the app from anywhere
        if (Build.VERSION.SDK_INT >= 33) onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT) { goBack() }
        val again = saved != null
        if (!again) take(intent)
        web.loadUrl(HOME + if (shared.isNotEmpty()) "?shared=1" else "")
        if (intent.getBooleanExtra("mic", false) && !again) requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), MIC)
    }

    /** Height of the status bar and of the navigation bar, in the page's pixels. */
    @Volatile var bars = "0,0"; private set

    /** The page fills the whole screen, under the phone's bars too, and keeps its own text clear of them (--high, --low). */
    @Suppress("DEPRECATION")
    private fun insets() {
        val w = window
        w.statusBarColor = Color.TRANSPARENT
        // before Android 8 the bar's buttons are always white: keep something dark behind them
        w.navigationBarColor = if (Build.VERSION.SDK_INT >= 26) Color.TRANSPARENT else 0x66000000
        if (Build.VERSION.SDK_INT >= 28) w.attributes.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
        if (Build.VERSION.SDK_INT >= 29) { w.isNavigationBarContrastEnforced = false; w.isStatusBarContrastEnforced = false }
        if (Build.VERSION.SDK_INT >= 30) w.setDecorFitsSystemWindows(false)
        else w.decorView.systemUiVisibility = UNDER_BARS
        w.decorView.setOnApplyWindowInsetsListener { _, i ->
            val dp = resources.displayMetrics.density
            val l: Int; val t: Int; val r: Int; var b: Int; var typing = 0
            if (Build.VERSION.SDK_INT >= 30) {
                val x = i.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
                l = x.left; t = x.top; r = x.right; b = x.bottom
                typing = i.getInsets(WindowInsets.Type.ime()).bottom
            } else {
                l = i.systemWindowInsetLeft; t = i.systemWindowInsetTop; r = i.systemWindowInsetRight; b = i.systemWindowInsetBottom
                if (b > 120 * dp) typing = b
            }
            if (typing > 0) b = 0 // the page ends at the keyboard
            (web.parent as View).setPadding(l, 0, r, typing)
            bars = "${(t / dp).toInt()},${(b / dp).toInt()}"
            web.evaluateJavascript("window.dimtsBars&&dimtsBars('$bars')", null)
            if (Build.VERSION.SDK_INT >= 30) WindowInsets.CONSUMED else i.consumeSystemWindowInsets()
        }
    }
    /** Dark or white clock and icons, whichever can be read on what the page shows there. */
    @Suppress("DEPRECATION")
    fun barIcons(dark: Boolean) {
        if (Build.VERSION.SDK_INT >= 30) {
            val both = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
            window.insetsController?.setSystemBarsAppearance(if (dark) both else 0, both)
        } else window.decorView.systemUiVisibility = UNDER_BARS or
            (if (dark) View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or (if (Build.VERSION.SDK_INT >= 26) View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR else 0) else 0)
    }

    /** One step back on the page. On the first screen the page answers false only when Back was pressed twice. */
    private fun goBack() = web.evaluateJavascript("window.dimtsBack?dimtsBack():false") { if (it != "true") finish() }

    override fun onNewIntent(i: Intent) {
        super.onNewIntent(i)
        setIntent(i)
        take(i)
        if (shared.isNotEmpty()) web.evaluateJavascript("dispatchEvent(new Event('dimts-shared'))", null)
        if (i.getBooleanExtra("mic", false)) requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), MIC)
    }

    @Suppress("DEPRECATION")
    private fun take(i: Intent) {
        val all = when (i.action) {
            Intent.ACTION_SEND -> listOfNotNull(i.getParcelableExtra<Uri>(Intent.EXTRA_STREAM))
            Intent.ACTION_SEND_MULTIPLE -> i.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM).orEmpty()
            else -> return
        }
        // only what another app handed over, never a path into this app's own files
        shared = all.filter { it.scheme == "content" && it.authority != "$packageName.out" }
    }

    private inner class Pages : WebViewClient() {
        override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): WebResourceResponse? {
            if (r.url.host != HOST) return null
            val path = r.url.path.orEmpty().trimStart('/').ifEmpty { "index.html" }
            return try { if (path.startsWith("shared/")) shared(path.substringAfter('/')) else asset(path) }
            catch (e: Exception) { WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), ByteArrayInputStream(ByteArray(0))) }
        }
        override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
            if (r.url.host == HOST) return false
            try { startActivity(Intent(Intent.ACTION_VIEW, r.url)) } catch (_: ActivityNotFoundException) {}
            return true
        }
    }

    private fun asset(path: String): WebResourceResponse {
        val type = when (path.substringAfterLast('.')) {
            "html" -> "text/html"; "js" -> "text/javascript"; "css" -> "text/css"; "svg" -> "image/svg+xml"; "png" -> "image/png"
            "webmanifest" -> "application/manifest+json"; else -> "application/octet-stream"
        }
        return WebResourceResponse(type, if (type.startsWith("image/png")) null else "utf-8", assets.open("www/$path"))
    }

    private fun shared(what: String): WebResourceResponse {
        val body = when (what) {
            "list" -> JSONArray(shared.mapIndexed { n, u ->
                JSONObject().put("url", "https://$HOST/shared/$n").put("name", nameOf(u)).put("type", contentResolver.getType(u) ?: "")
            }).toString().byteInputStream()
            "clear" -> { shared = emptyList(); "ok".byteInputStream() }
            else -> contentResolver.openInputStream(shared[what.toInt()])
        }
        return WebResourceResponse("application/octet-stream", null, body)
    }
    private fun nameOf(u: Uri): String =
        contentResolver.query(u, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null } ?: "voice"

    private inner class Chrome : WebChromeClient() {
        override fun onPermissionRequest(r: PermissionRequest) {
            if (r.origin.host != HOST || PermissionRequest.RESOURCE_AUDIO_CAPTURE !in r.resources) { r.deny(); return }
            if (hasMic()) r.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
            else { asking = r; requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), MIC) }
        }
        override fun onGeolocationPermissionsShowPrompt(origin: String, done: GeolocationPermissions.Callback) {
            if (Uri.parse(origin).host != HOST) { done.invoke(origin, false, false); return }
            if (hasPlace()) { done.invoke(origin, true, false); return }
            placing?.invoke(false)
            placing = { done.invoke(origin, it, false) }
            requestPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION), PLACE)
        }
        override fun onShowFileChooser(v: WebView, done: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean {
            picking?.onReceiveValue(null)
            picking = done
            val i = Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.mode == FileChooserParams.MODE_OPEN_MULTIPLE)
            val types = p.acceptTypes.filter { '/' in it }
            if (types.isNotEmpty()) i.putExtra(Intent.EXTRA_MIME_TYPES, (types + "application/ogg").toTypedArray())
            // a photo: the camera stands next to the pictures already on the phone
            val image = types.isNotEmpty() && types.all { it.startsWith("image/") }
            snap = if (image) OutProvider.photo(this@MainActivity) else null
            val go = snap?.let { u ->
                val cam = Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, u)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
                cam.clipData = android.content.ClipData.newRawUri("", u)
                i.setType("image/*").removeExtra(Intent.EXTRA_MIME_TYPES)
                Intent.createChooser(i, null).putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(cam))
            } ?: i
            return try { startActivityForResult(go, PICK); true } catch (_: ActivityNotFoundException) { picking = null; false }
        }
    }
    /** The photo the camera was asked for. */
    private var snap: Uri? = null
    private var placing: ((Boolean) -> Unit)? = null
    private fun hasPlace() = checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
    private fun hasMic() = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    override fun onRequestPermissionsResult(code: Int, p: Array<String>, r: IntArray) {
        if (code == NOTE) { answered.release(); return }
        if (code == PLACE) { placing?.invoke(hasPlace()); placing = null; return }
        asking?.let { if (hasMic()) it.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) else it.deny() }
        asking = null
    }
    @Deprecated("the only way without a library")
    override fun onActivityResult(code: Int, result: Int, d: Intent?) {
        if (code == OWNER) { mine = result == RESULT_OK; answered.release(); return }
        if (code != PICK) return
        val photo = snap?.takeIf { d?.data == null && d?.clipData == null && OutProvider.hasPhoto(this) }
        snap = null
        if (photo != null && result == RESULT_OK) { picking?.onReceiveValue(arrayOf(photo)); picking = null; return }
        val many = d?.clipData?.let { c -> Array(c.itemCount) { c.getItemAt(it).uri } }
        picking?.onReceiveValue(if (result == RESULT_OK) many ?: d?.data?.let { arrayOf(it) } else null)
        picking = null
    }

    private val answered = java.util.concurrent.Semaphore(0)
    /** Whether reminders may be shown. Asks when that was never decided, and waits for the answer; not on the main thread. */
    fun allowNotes(): Boolean {
        val m = getSystemService(android.app.NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= 33 && !m.areNotificationsEnabled()) {
            answered.drainPermits()
            runOnUiThread { requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), NOTE) }
            answered.tryAcquire(60, java.util.concurrent.TimeUnit.SECONDS)
        }
        return m.areNotificationsEnabled()
    }

    @Volatile private var mine = false
    /** Asks for whatever unlocks the phone. False too when it has no lock. */
    @Suppress("DEPRECATION")
    fun owner(title: String): Boolean {
        val i = getSystemService(android.app.KeyguardManager::class.java).createConfirmDeviceCredentialIntent(title, null) ?: return false
        mine = false
        answered.drainPermits()
        runOnUiThread { startActivityForResult(i, OWNER) }
        return answered.tryAcquire(120, java.util.concurrent.TimeUnit.SECONDS) && mine
    }

    fun shareText(s: String) = startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, s), null))
    fun shareFile(u: Uri, type: String) {
        val i = Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        i.clipData = android.content.ClipData.newRawUri("", u)
        startActivity(Intent.createChooser(i, null))
    }

    fun install(u: Uri) = startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(u, "application/vnd.android.package-archive")
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))

    /** "off": not allowed in the phone's settings yet, "on": allowed, "chosen": the one in use. */
    fun keyboardState(): String {
        val m = getSystemService(InputMethodManager::class.java)
        if (m.enabledInputMethodList.none { it.packageName == packageName }) return "\"off\""
        val now = Settings.Secure.getString(contentResolver, Settings.Secure.DEFAULT_INPUT_METHOD).orEmpty()
        return if (now.startsWith("$packageName/")) "\"chosen\"" else "\"on\""
    }
    fun keyboardSetup() {
        if (!hasMic()) requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), MIC)
        if (keyboardState() == "\"off\"") startActivity(Intent(Settings.ACTION_INPUT_METHOD_SETTINGS))
        else getSystemService(InputMethodManager::class.java).showInputMethodPicker()
    }

    override fun onResume() { super.onResume(); window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS) }
    @Deprecated("the only way without a library")
    override fun onBackPressed() = goBack()
    override fun onDestroy() { bridge.close(); web.destroy(); super.onDestroy() }
}
