# Credential Manager finds its Google Play services provider by reflection; keep it in release builds.
-if class androidx.credentials.CredentialManager
-keep class androidx.credentials.playservices.** {
  *;
}
