package et.dimts.app

import android.app.Activity
import android.hardware.biometrics.BiometricManager
import android.hardware.biometrics.BiometricPrompt
import android.os.Build
import android.os.CancellationSignal
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** Fingerprint or face, for private texts. Android 10 and later; older phones use the PIN. */
object Owner {
    @Suppress("DEPRECATION")
    fun canFinger(a: Activity) = Build.VERSION.SDK_INT >= 29 && a.getSystemService(BiometricManager::class.java).canAuthenticate() == BiometricManager.BIOMETRIC_SUCCESS

    /** Waits for the finger; not on the main thread. */
    fun finger(a: Activity, title: String, no: String): Boolean {
        if (Build.VERSION.SDK_INT < 29 || !canFinger(a)) return false
        val over = CountDownLatch(1)
        var ok = false
        a.runOnUiThread {
            BiometricPrompt.Builder(a).setTitle(title).setNegativeButton(no, a.mainExecutor) { _, _ -> over.countDown() }.build()
                .authenticate(CancellationSignal(), a.mainExecutor, object : BiometricPrompt.AuthenticationCallback() {
                    override fun onAuthenticationSucceeded(r: BiometricPrompt.AuthenticationResult?) { ok = true; over.countDown() }
                    override fun onAuthenticationError(code: Int, s: CharSequence?) { over.countDown() }
                })
        }
        return over.await(90, TimeUnit.SECONDS) && ok
    }
}
