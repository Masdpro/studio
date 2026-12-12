import { requireOptionalNativeModule } from 'expo';

type GoogleCredentialModule = {
  signIn(webClientId: string): Promise<{ idToken: string; name: string | null; email: string } | null>;
};

/** Android's in-app Google account sheet (null on iPhone/web, or in an app built before it existed). */
export const GoogleCredential = requireOptionalNativeModule<GoogleCredentialModule>('GoogleCredential');
