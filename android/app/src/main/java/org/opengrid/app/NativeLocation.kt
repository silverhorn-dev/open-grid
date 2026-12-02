package org.opengrid.app

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper

// Standort fuer "Standort verwenden" (Bridge `location`). Die WebView-Geolocation beendete nach dem Rechte-Dialog
// den Renderer (App stuerzte ab, wie frueher beim Mikrofon), darum fragt die App selbst. Nur grob (Netz bevorzugt):
// die PWA macht daraus sofort die Geohash-Zelle, der genaue Standort verlaesst das Geraet nie.
object NativeLocation {
    private const val MAX_AGE_MS = 10 * 60 * 1000L
    private const val TIMEOUT_MS = 10_000L

    fun permitted(context: Context): Boolean = granted(context, Manifest.permission.ACCESS_COARSE_LOCATION)
        || granted(context, Manifest.permission.ACCESS_FINE_LOCATION)

    private fun granted(context: Context, permission: String) =
        context.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED

    // done(null) = kein Standort (Ortung aus, kein Recht, Zeit abgelaufen). Antwort immer im Haupt-Thread, genau einmal.
    fun current(context: Context, done: (Location?) -> Unit) {
        val main = Handler(Looper.getMainLooper())
        val manager = context.getSystemService(LocationManager::class.java)
        if (manager == null || !permitted(context)) return done(null)
        val fine = granted(context, Manifest.permission.ACCESS_FINE_LOCATION)
        val providers = listOfNotNull(LocationManager.NETWORK_PROVIDER, if (fine) LocationManager.GPS_PROVIDER else null)
            .filter { runCatching { manager.isProviderEnabled(it) }.getOrDefault(false) }
        val known = (providers + LocationManager.PASSIVE_PROVIDER)
            .mapNotNull { provider -> runCatching { manager.getLastKnownLocation(provider) }.getOrNull() }
            .maxByOrNull { it.time }
        if (known != null && System.currentTimeMillis() - known.time < MAX_AGE_MS) return done(known)
        val provider = providers.firstOrNull() ?: return done(known)

        var finished = false
        var listener: LocationListener? = null
        fun finish(location: Location?) {
            if (finished) return
            finished = true
            listener?.let { runCatching { manager.removeUpdates(it) } }
            done(location ?: known)
        }
        main.postDelayed({ finish(null) }, TIMEOUT_MS)
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                manager.getCurrentLocation(provider, null, context.mainExecutor) { location -> finish(location) }
            } else {
                // Alle Methoden selbst: vor Android 11 sind sie im Interface nicht vorbelegt.
                val single = object : LocationListener {
                    override fun onLocationChanged(location: Location) = finish(location)
                    @Deprecated("Deprecated in Java")
                    override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
                    override fun onProviderEnabled(provider: String) {}
                    override fun onProviderDisabled(provider: String) = finish(null)
                }
                listener = single
                @Suppress("DEPRECATION")
                manager.requestSingleUpdate(provider, single, Looper.getMainLooper())
            }
        } catch (error: SecurityException) {
            finish(null)
        } catch (error: IllegalArgumentException) {
            finish(null)
        }
    }
}
