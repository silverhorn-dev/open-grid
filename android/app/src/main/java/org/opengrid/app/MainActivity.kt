package org.opengrid.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.Gravity
import android.view.ViewGroup
import android.view.WindowManager
import android.view.inputmethod.EditorInfo
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceError
import android.net.ConnectivityManager
import android.net.Network
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

// Huelle (documentation/ANDROID-APP.md, Phase 1): zeigt die PWA des eigenen Routers in einer WebView.
// Nur der Router-Ursprung wird hier geladen und bekommt Rechte und die Bruecke; alles andere oeffnet
// im Browser.
// FragmentActivity (statt ComponentActivity): BiometricPrompt braucht sie (App-Sperre).
class MainActivity : FragmentActivity(), Bridge.Handler {
    private var origin: String? = null
    private var webView: WebView? = null
    private var bridge: Bridge? = null
    private lateinit var shareInbox: ShareInbox
    private var updateChecked = false

    private var pendingPermission: PermissionRequest? = null
    private var pendingGeolocation: Pair<String, GeolocationPermissions.Callback>? = null
    private var fileCallback: ValueCallback<Array<Uri>>? = null

    private val mediaPermissions = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { granted ->
        CrashLog.event(this, "permission result: ${granted.entries.joinToString { "${it.key.substringAfterLast('.')}=${it.value}" }}")
        val request = pendingPermission ?: return@registerForActivityResult
        pendingPermission = null
        val allowed = request.resources.filter { resource ->
            androidPermissionsFor(resource).all { granted[it] == true || hasPermission(it) }
        }
        if (allowed.isEmpty()) request.deny() else request.grant(allowed.toTypedArray())
    }

    private var microphoneCallback: ((Boolean) -> Unit)? = null
    private val microphonePermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        CrashLog.event(this, "permission result: RECORD_AUDIO=$granted (native recorder)")
        microphoneCallback?.invoke(granted)
        microphoneCallback = null
    }

    private var notificationCallback: ((Boolean) -> Unit)? = null
    private val notificationPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        val callback = notificationCallback
        notificationCallback = null
        callback?.invoke(granted)
    }
    // Chat aus einer Benachrichtigung, bevor die Seite fertig geladen ist.
    private var pendingOpenChat: String? = null
    private var pageReady = false

    private var locationCallback: ((Boolean) -> Unit)? = null
    private val locationPermission = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { granted ->
        val allowed = granted.values.any { it }
        locationCallback?.let { done ->
            locationCallback = null
            done(allowed)
        }
        val (requestOrigin, callback) = pendingGeolocation ?: return@registerForActivityResult
        pendingGeolocation = null
        callback.invoke(requestOrigin, allowed, false)
    }

    // "Speichern unter" (Bridge saveFile): Inhalt bis zur Auswahl im Speicher, dann in die gewaehlte Datei.
    private var pendingSave: Pair<ByteArray, (Boolean) -> Unit>? = null
    private val documentSaver = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val (bytes, done) = pendingSave ?: return@registerForActivityResult
        pendingSave = null
        val uri = result.data?.data
        if (result.resultCode != RESULT_OK || uri == null) return@registerForActivityResult done(false)
        val saved = runCatching { contentResolver.openOutputStream(uri)?.use { it.write(bytes) } != null }.getOrDefault(false)
        done(saved)
    }

    private val fileChooser = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val callback = fileCallback ?: return@registerForActivityResult
        fileCallback = null
        callback.onReceiveValue(pickedUris(result.resultCode, result.data))
    }

    // Mehrfachauswahl (Galerie, <input multiple>) kommt als ClipData; parseResult kennt nur ein einzelnes Bild.
    private fun pickedUris(resultCode: Int, data: Intent?): Array<Uri>? {
        if (resultCode != RESULT_OK || data == null) return null
        val clip = data.clipData
        if (clip != null && clip.itemCount > 0) {
            return (0 until clip.itemCount).mapNotNull { clip.getItemAt(it)?.uri }.toTypedArray().takeIf { it.isNotEmpty() }
        }
        return WebChromeClient.FileChooserParams.parseResult(resultCode, data)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        shareInbox = ShareInbox(contentResolver)
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                // Modals der PWA haengen an der History (client/app/router.js): Zurueck schliesst sie.
                val view = webView
                if (view != null && view.canGoBack()) view.goBack() else finish()
            }
        })
        val saved = RouterAddress.load(this)
        if (saved == null) {
            showSetup(RouterAddress.fromDeepLink(intent.data))
            return
        }
        startWebApp(saved, savedInstanceState)
        handleIntent(intent, fresh = savedInstanceState == null)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIntent(intent, fresh = false)
    }

    private fun handleIntent(intent: Intent, fresh: Boolean) {
        val current = origin ?: return
        intent.getStringExtra(Notifications.EXTRA_OPEN_CHAT)?.let { peerId ->
            intent.removeExtra(Notifications.EXTRA_OPEN_CHAT)
            if (pageReady) bridge?.sendEvent("openChat", JSONObject().put("peerId", peerId)) else pendingOpenChat = peerId
            return
        }
        if (shareInbox.accept(intent)) {
            // Laeuft die Seite schon, holt sie den Inhalt sofort ab; sonst beim Start (handleNativeShare).
            if (!fresh) bridge?.sendEvent("shareReady")
            return
        }
        val linked = RouterAddress.fromDeepLink(intent.data)
        val target = intent.data?.takeIf { it.scheme == "https" }?.toString() ?: linked ?: return
        if (RouterAddress.sameOrigin(target, current)) {
            webView?.loadUrl(target)
            return
        }
        val other = RouterAddress.normalize(target) ?: return
        if (intent.data?.host == "connect") confirmRouterSwitch(other)
    }

    // ----- Einrichtung -----

    private fun showSetup(prefill: String?) {
        val padding = (24 * resources.displayMetrics.density).toInt()
        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(padding, padding, padding, padding)
        }
        val title = TextView(this).apply {
            setText(R.string.setup_title)
            textSize = 22f
        }
        val help = TextView(this).apply {
            setText(R.string.setup_help)
            setPadding(0, padding / 2, 0, padding / 2)
        }
        val input = EditText(this).apply {
            setHint(R.string.setup_hint)
            setSingleLine()
            inputType = EditorInfo.TYPE_CLASS_TEXT or EditorInfo.TYPE_TEXT_VARIATION_URI
            imeOptions = EditorInfo.IME_ACTION_GO
            setText(prefill.orEmpty())
        }
        val error = TextView(this).apply { setTextColor(getColor(R.color.accent)) }
        val connect = Button(this).apply { setText(R.string.setup_connect) }
        val submit = {
            val normalized = RouterAddress.normalize(input.text.toString())
            if (normalized == null) {
                error.setText(R.string.setup_invalid)
            } else {
                RouterAddress.save(this, normalized)
                startWebApp(normalized, null)
            }
        }
        connect.setOnClickListener { submit() }
        input.setOnEditorActionListener { _, _, _ -> submit(); true }
        listOf(title, help, input, error, connect).forEach {
            layout.addView(it, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        }
        setContentView(layout)
    }

    private fun confirmRouterSwitch(next: String) {
        if (next == origin) return
        AlertDialog.Builder(this)
            .setTitle(R.string.setup_confirm_title)
            .setMessage("$next\n\n${getString(R.string.setup_confirm_switch)}")
            .setPositiveButton(R.string.action_switch_router) { _, _ ->
                RouterAddress.save(this, next)
                recreate()
            }
            .setNegativeButton(R.string.action_cancel, null)
            .show()
    }

    // ----- WebView -----

    @SuppressLint("SetJavaScriptEnabled")
    private fun startWebApp(routerOrigin: String, savedInstanceState: Bundle?) {
        origin = routerOrigin
        Notifications.ensureChannels(this)
        // Kern auf Abruf (CoreHost) zuerst: die Oberflaeche findet ihn beim Start und baut keine eigene Verbindung auf.
        CoreHost.setUiAttached(this, true, routerOrigin)
        InboxService.start(this)
        val view = WebView(this)
        val appBridge = Bridge(routerOrigin, this)
        webView = view
        bridge = appBridge
        appBridge.handler = this
        pageReady = false
        configureWebView(view, appBridge)
        attachClients(view, routerOrigin)
        setContentView(view)
        if (savedInstanceState == null || view.restoreState(savedInstanceState) == null) view.loadUrl(routerOrigin)
        askNotificationsOnce()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView(view: WebView, appBridge: Bridge) {
        view.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            setSupportMultipleWindows(false)
            setGeolocationEnabled(true)
            // Kennung fuer die PWA (zusaetzlich zur Bruecke), z. B. fuer Statistik im Debug-Log.
            // OpenGridCore: in der App gibt es einen Kern; die Oberflaeche wartet beim Start auf ihn (core-link.js).
            userAgentString = "$userAgentString OpenGridApp/${BuildConfig.VERSION_NAME}" + if (BackgroundSettings.enabled(this@MainActivity)) " OpenGridCore/1" else ""
        }
        Bridge.install(view, appBridge)
    }

    // Rueckrufe haengen am Fenster (Rechte-Dialoge, Dateiauswahl): bei jedem Anzeigen neu setzen.
    private fun attachClients(view: WebView, routerOrigin: String) {
        view.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val url = request.url
                if (RouterAddress.sameOrigin(url.toString(), routerOrigin)) return false
                if (RouterAddress.isAccessLogin(url.toString())) return false
                openExternal(url)
                return true
            }

            // Seite selbst nicht ladbar (offline, Router weg, ohne Offline-Kopie): statt der Fehlerseite der WebView
            // (ohne Neuladen) eine eigene Ansicht mit "Erneut versuchen"; kommt das Netz wieder, laedt sie selbst.
            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame && view == webView) showOffline(routerOrigin)
            }

            // Renderer abgestuerzt oder vom System beendet (Speicher): alle WebViews der App teilen ihn. Nicht die
            // ganze App mitreissen, sondern die Oberflaeche neu aufbauen (der Kern startet sich selbst neu).
            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                CrashLog.rendererGone(this@MainActivity, "ui", detail.didCrash(), detail.rendererPriorityAtExit())
                if (view == webView) recreateWebApp(routerOrigin)
                return true
            }

            // Erst wenn der Router selbst geladen ist (nach einer Anmeldung bei Cloudflare Access), nach Updates fragen.
            override fun onPageFinished(view: WebView, url: String?) {
                if (!RouterAddress.sameOrigin(url, routerOrigin)) return
                pageReady = true
                checkForUpdate(routerOrigin)
                pendingOpenChat?.let { peerId ->
                    pendingOpenChat = null
                    // Kurz warten, bis die PWA ihre Bruecke eingerichtet hat.
                    view.postDelayed({ bridge?.sendEvent("openChat", JSONObject().put("peerId", peerId)) }, 1500)
                }
            }
        }
        view.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                runOnUiThread { handlePermissionRequest(request, routerOrigin) }
            }

            override fun onGeolocationPermissionsShowPrompt(requestOrigin: String, callback: GeolocationPermissions.Callback) {
                if (!RouterAddress.sameOrigin(requestOrigin, routerOrigin)) {
                    callback.invoke(requestOrigin, false, false)
                    return
                }
                val permissions = arrayOf(Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION)
                if (permissions.any { hasPermission(it) }) {
                    callback.invoke(requestOrigin, true, false)
                    return
                }
                pendingGeolocation = requestOrigin to callback
                locationPermission.launch(permissions)
            }

            override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                return try {
                    fileChooser.launch(params.createIntent())
                    true
                } catch (_: ActivityNotFoundException) {
                    fileCallback = null
                    false
                }
            }
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView?.saveState(outState)
    }

    // Fenster zu: die Oberflaeche wird entladen; der Kern bleibt nur, solange etwas passiert (CoreHost),
    // der Posteingang (InboxService) weckt ihn bei Bedarf wieder.
    // Lebenszyklus fuer die Fehlersuche (CrashLog-Spur, im Debug-Log nach einem Renderer-Ausfall).
    override fun onPause() {
        CrashLog.event(this, "activity paused")
        super.onPause()
    }

    override fun onStop() {
        CrashLog.event(this, "activity stopped")
        // App-Sperre (app-lock.js): die WebView bleibt "sichtbar", darum sagt die App selbst Bescheid.
        bridge?.sendEvent("appVisibility", JSONObject().put("visible", false))
        super.onStop()
    }

    override fun onStart() {
        super.onStart()
        bridge?.sendEvent("appVisibility", JSONObject().put("visible", true))
    }

    override fun onResume() {
        super.onResume()
        CrashLog.event(this, "activity resumed")
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        CrashLog.event(this, "trim memory level $level")
    }

    override fun onDestroy() {
        CrashLog.event(this, "activity destroyed${if (isChangingConfigurations) " (configuration change)" else ""}")
        // Fenster weg: eine laufende Aufnahme nicht im Hintergrund weiterlaufen lassen.
        if (!isChangingConfigurations) VoiceRecorder.cancel()
        bridge?.handler = null
        webView?.let {
            (it.parent as? ViewGroup)?.removeView(it)
            it.destroy()
        }
        webView = null
        if (!isChangingConfigurations) CoreHost.setUiAttached(this, false, origin)
        super.onDestroy()
    }

    private var offlineCallback: ConnectivityManager.NetworkCallback? = null

    private fun showOffline(routerOrigin: String) {
        val padding = (24 * resources.displayMetrics.density).toInt()
        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(padding, padding, padding, padding)
        }
        val text = TextView(this).apply {
            setText(R.string.offline_text)
            gravity = Gravity.CENTER
            setPadding(0, 0, 0, padding / 2)
        }
        val retry = Button(this).apply { setText(R.string.offline_retry) }
        retry.setOnClickListener { leaveOffline(routerOrigin) }
        layout.addView(text)
        layout.addView(retry)
        (webView?.parent as? ViewGroup)?.removeView(webView)
        setContentView(layout)
        // Netz wieder da: selbst neu laden.
        val manager = getSystemService(ConnectivityManager::class.java) ?: return
        if (offlineCallback != null) return
        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                runOnUiThread { leaveOffline(routerOrigin) }
            }
        }
        try {
            manager.registerDefaultNetworkCallback(callback)
            offlineCallback = callback
        } catch (_: Exception) {
        }
    }

    private fun leaveOffline(routerOrigin: String) {
        offlineCallback?.let { getSystemService(ConnectivityManager::class.java)?.unregisterNetworkCallback(it) }
        offlineCallback = null
        val view = webView ?: return recreateWebApp(routerOrigin)
        if (view.parent == null) setContentView(view)
        view.loadUrl(routerOrigin)
    }

    private fun recreateWebApp(routerOrigin: String) {
        bridge?.handler = null
        webView?.let {
            (it.parent as? ViewGroup)?.removeView(it)
            it.destroy()
        }
        webView = null
        startWebApp(routerOrigin, null)
    }

    // Einmal beim ersten Start nach dem Recht fuer Benachrichtigungen fragen (Android 13+).
    private fun askNotificationsOnce() {
        if (Build.VERSION.SDK_INT < 33 || Notifications.allowed(this)) return
        val prefs = getSharedPreferences("opengrid", MODE_PRIVATE)
        if (prefs.getBoolean("notifications-asked", false)) return
        requestNotificationPermission { }
    }

    private fun openExternal(uri: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE))
        } catch (_: ActivityNotFoundException) {
            // Kein Browser: Link bleibt ungeoeffnet.
        }
    }

    // ----- Rechte (nur fuer den Router) -----

    private fun androidPermissionsFor(resource: String): List<String> = when (resource) {
        PermissionRequest.RESOURCE_VIDEO_CAPTURE -> listOf(Manifest.permission.CAMERA)
        PermissionRequest.RESOURCE_AUDIO_CAPTURE -> listOf(Manifest.permission.RECORD_AUDIO)
        else -> emptyList()
    }

    private fun hasPermission(permission: String) = checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED

    private fun handlePermissionRequest(request: PermissionRequest, routerOrigin: String) {
        val supported = setOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE, PermissionRequest.RESOURCE_AUDIO_CAPTURE)
        if (!RouterAddress.sameOrigin(request.origin.toString(), routerOrigin) || request.resources.none { it in supported }) {
            request.deny()
            return
        }
        val resources = request.resources.filter { it in supported }
        val missing = resources.flatMap { androidPermissionsFor(it) }.filterNot { hasPermission(it) }
        if (missing.isEmpty()) {
            request.grant(resources.toTypedArray())
            return
        }
        pendingPermission?.deny()
        pendingPermission = request
        CrashLog.event(this, "permission dialog: ${missing.joinToString { it.substringAfterLast('.') }}")
        mediaPermissions.launch(missing.toTypedArray())
    }

    // ----- Bridge.Handler -----

    override fun setSecureScreen(on: Boolean) {
        // Snaps, Alben, Bilder, Profile aus dem Grid und Flirt-Chats: keine Bildschirmfotos/-aufnahmen.
        if (on) window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        else window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
    }

    override fun requestNotificationPermission(done: (Boolean) -> Unit) {
        if (Notifications.allowed(this)) {
            done(true)
            return
        }
        if (Build.VERSION.SDK_INT < 33) {
            // Vor Android 13 gibt es keinen Dialog: Einstellungen der App oeffnen.
            openNotificationSettings()
            done(false)
            return
        }
        // Nach zweimal Ablehnen zeigt Android keinen Dialog mehr: dann die Einstellungen oeffnen.
        val prefs = getSharedPreferences("opengrid", MODE_PRIVATE)
        val askedBefore = prefs.getBoolean("notifications-asked", false)
        if (askedBefore && !shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)
            && prefs.getBoolean("notifications-asked-twice", false)
        ) {
            openNotificationSettings()
            done(false)
            return
        }
        prefs.edit().putBoolean("notifications-asked", true).putBoolean("notifications-asked-twice", askedBefore).apply()
        notificationCallback = done
        notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
    }

    private fun openNotificationSettings() {
        try {
            startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName))
        } catch (_: ActivityNotFoundException) {
        }
    }

    @SuppressLint("BatteryLife")
    // ----- App-Sperre: Fingerabdruck/Gesicht (BiometricPrompt, schwach = auch Gesicht ohne Tiefensensor) -----
    private val biometricKinds = BiometricManager.Authenticators.BIOMETRIC_WEAK

    override fun biometricAvailable(): Boolean =
        BiometricManager.from(this).canAuthenticate(biometricKinds) == BiometricManager.BIOMETRIC_SUCCESS

    override fun authenticateBiometric(title: String, cancel: String, done: (Boolean) -> Unit) {
        if (!biometricAvailable()) return done(false)
        var answered = false
        val answer = { ok: Boolean -> if (!answered) { answered = true; done(ok) } }
        val prompt = BiometricPrompt(this, ContextCompat.getMainExecutor(this), object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) = answer(true)
            override fun onAuthenticationError(errorCode: Int, errString: CharSequence) = answer(false)
        })
        val info = BiometricPrompt.PromptInfo.Builder()
            .setTitle(title.take(80).ifBlank { "OpenGrid" })
            .setNegativeButtonText(cancel.take(40).ifBlank { "PIN" })
            .setAllowedAuthenticators(biometricKinds)
            .build()
        prompt.authenticate(info)
    }

    override fun saveDocument(name: String, mime: String, bytes: ByteArray, done: (Boolean) -> Unit) {
        pendingSave?.second?.invoke(false)
        pendingSave = Pair(bytes, done)
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE, name)
        try {
            documentSaver.launch(intent)
        } catch (_: ActivityNotFoundException) {
            pendingSave = null
            done(false)
        }
    }

    override fun requestDigitalCredential(requestJson: String, done: (String?, String?) -> Unit) {
        DigitalCredentials.request(this, requestJson, done)
    }

    override fun requestLocationPermission(done: (Boolean) -> Unit) {
        if (NativeLocation.permitted(this)) return done(true)
        locationCallback?.invoke(false)
        locationCallback = done
        locationPermission.launch(arrayOf(Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION))
    }

    override fun requestMicrophonePermission(done: (Boolean) -> Unit) {
        if (hasPermission(Manifest.permission.RECORD_AUDIO)) return done(true)
        microphoneCallback?.invoke(false)
        microphoneCallback = done
        CrashLog.event(this, "permission dialog: RECORD_AUDIO (native recorder)")
        microphonePermission.launch(Manifest.permission.RECORD_AUDIO)
    }

    override fun askBatteryExemption() {
        if (BackgroundSettings.batteryUnrestricted(this)) return
        try {
            startActivity(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$packageName")))
        } catch (_: ActivityNotFoundException) {
            try {
                startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
            } catch (_: ActivityNotFoundException) {
            }
        }
    }

    override fun takeShare(): JSONObject? = shareInbox.take()

    // ----- Update vom Router (/api/config -> android.versionCode) -----

    private fun checkForUpdate(routerOrigin: String) {
        if (updateChecked) return
        updateChecked = true
        thread(name = "update-check", isDaemon = true) {
            val android = try {
                val connection = URL("$routerOrigin/api/config").openConnection() as HttpURLConnection
                connection.connectTimeout = 10000
                connection.readTimeout = 10000
                // Hinter Cloudflare Access: Anmelde-Cookie der WebView mitschicken; Umleitung zur Anmeldung = kein Ergebnis.
                CookieManager.getInstance().getCookie(routerOrigin)?.let { connection.setRequestProperty("Cookie", it) }
                connection.instanceFollowRedirects = false
                if (connection.responseCode != HttpURLConnection.HTTP_OK) null
                else connection.inputStream.bufferedReader().use { JSONObject(it.readText()) }.optJSONObject("android")
            } catch (_: Exception) {
                null
            } ?: return@thread
            val versionCode = android.optInt("versionCode", 0)
            if (!android.optBoolean("available") || versionCode <= BuildConfig.VERSION_CODE) return@thread
            val versionName = android.optString("versionName").ifBlank { versionCode.toString() }
            runOnUiThread {
                if (isFinishing) return@runOnUiThread
                AlertDialog.Builder(this)
                    .setTitle(R.string.update_title)
                    .setMessage(getString(R.string.update_message, versionName))
                    .setPositiveButton(R.string.update_download) { _, _ -> openExternal(Uri.parse("$routerOrigin/app/opengrid.apk")) }
                    .setNegativeButton(R.string.update_later, null)
                    .show()
            }
        }
    }
}
