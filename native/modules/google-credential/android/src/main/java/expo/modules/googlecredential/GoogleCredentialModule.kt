package expo.modules.googlecredential

import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * "Continue with Google" inside the app: Android's own Google account sheet slides up over Closebuy, the
 * person picks an account, and Google hands back an ID token for the server to check. Nothing leaves the app.
 * Every failure becomes an error the app can show; none of them can crash it.
 */
class GoogleCredentialModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("GoogleCredential")

    // Resolves { idToken, name, email }, or null if the person closed the sheet.
    AsyncFunction("signIn") Coroutine { webClientId: String ->
      val activity = appContext.currentActivity
        ?: throw CodedException("NO_ACTIVITY", "Closebuy isn't ready yet. Try again.", null)
      val request = GetCredentialRequest.Builder()
        .addCredentialOption(GetSignInWithGoogleOption.Builder(webClientId).build())
        .build()
      try {
        val credential = CredentialManager.create(activity).getCredential(activity, request).credential
        if (credential !is CustomCredential || credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
          throw CodedException("UNEXPECTED", "Google sent back something unexpected. Try again.", null)
        }
        val google = GoogleIdTokenCredential.createFrom(credential.data)
        mapOf("idToken" to google.idToken, "name" to google.displayName, "email" to google.id)
      } catch (e: GetCredentialCancellationException) {
        null
      } catch (e: NoCredentialException) {
        throw CodedException("NO_ACCOUNT", "There's no Google account on this phone. Add one in Settings, then try again.", e)
      } catch (e: GetCredentialException) {
        throw CodedException("GOOGLE_FAILED", "Google sign-in didn't finish (${e.type}). Try again.", e)
      } catch (e: CodedException) {
        throw e
      } catch (e: Exception) {
        throw CodedException("GOOGLE_FAILED", "Google sign-in didn't finish. Try again.", e)
      }
    }
  }
}
