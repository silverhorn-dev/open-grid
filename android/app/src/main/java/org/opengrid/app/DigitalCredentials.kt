package org.opengrid.app

import android.app.Activity
import android.os.CancellationSignal
import androidx.core.content.ContextCompat
import androidx.credentials.CredentialManager
import androidx.credentials.CredentialManagerCallback
import androidx.credentials.DigitalCredential
import androidx.credentials.ExperimentalDigitalCredentialApi
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetCredentialResponse
import androidx.credentials.GetDigitalCredentialOption
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException

// Altersnachweis aus einer Wallet (EU-Wallet, Google Wallet/Sparkasse): Die WebView kennt die Digital
// Credentials API nicht, darum fragt die App ueber den Credential Manager. requestJson ist dieselbe
// Anfrage wie im Browser ({ "requests": [{ "protocol", "data" }] }); die Antwort (credentialJson,
// { "protocol", "data" }) geht unveraendert an die Seite. Herkunft fuer die Wallet ist die App selbst
// (android:apk-key-hash:...), der Router kennt sie aus den App-Signern.
@OptIn(ExperimentalDigitalCredentialApi::class)
object DigitalCredentials {
    const val MAX_REQUEST_CHARS = 64 * 1024

    fun request(activity: Activity, requestJson: String, done: (credentialJson: String?, error: String?) -> Unit) {
        val manager = CredentialManager.create(activity)
        val request = GetCredentialRequest(listOf(GetDigitalCredentialOption(requestJson)))
        manager.getCredentialAsync(
            activity,
            request,
            CancellationSignal(),
            ContextCompat.getMainExecutor(activity),
            object : CredentialManagerCallback<GetCredentialResponse, GetCredentialException> {
                override fun onResult(result: GetCredentialResponse) {
                    val credential = result.credential
                    if (credential is DigitalCredential) done(credential.credentialJson, null)
                    else done(null, "Unexpected credential type")
                }

                override fun onError(e: GetCredentialException) {
                    done(null, if (e is GetCredentialCancellationException) "cancelled" else e.type)
                }
            }
        )
    }
}
