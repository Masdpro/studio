# Closebuy phone app (Android and iPhone)

A native app built with React Native and Expo. It talks to the Closebuy server (`https://cbuyapp.com`)
through the same APIs as the website, so orders, bookings, wallets and accounts are shared.

Everyone uses one app:

- **Customers**: the Shop side (products, shops, markets, cart, checkout from the wallet, order tracking
  with the delivery code, errands) and the Book side (service businesses, photos of their work, booking a
  time, the end-of-job code, cancelling and changing the time). The Shop/Book switch flips the whole app.
- **Shops**: orders (accept, prepare, ready), products (photos, prices, Awoof deals, stock, pause),
  store details, earnings and withdrawals.
- **Service businesses**: bookings (accept, finish with the customer's code, no-show), services and
  portfolio photos, opening hours and days off, business details.
- **Riders**: available deliveries, collecting, entering the customer's code, sharing location with the
  customer while delivering, errand quotes.
- **Admins**: dashboard, verifications (documents and selfie photos), payouts, orders, bookings, users.
  Less common admin tools open the website.
- **Everyone**: sign-up (with the email code), verification documents and the live selfie, notifications,
  profile and password, and deleting the account (required by Apple and Google).

## Server it needs

The app signs in with `POST /api/mobile/session` and loads the home screens from `GET /api/mobile/catalog`.
Both are in this repo; **the live site must be deployed with them before the app can sign in.**

## Try it

- **Android phone**: open GitHub → Actions → *Phone app* → the latest run → download
  **closebuy-android-apk**, unzip, open `app-release.apk` on the phone (allow "Install unknown apps").
- **Local development** (needs Node 22):
  ```bash
  cd native
  npm install
  npx expo start            # then open it in a development build on your phone
  ```
  To use a local server instead of cbuyapp.com: `EXPO_PUBLIC_API_URL=http://<your-computer-ip>:3000 npx expo start`.
  The app uses camera, location and secure storage, so test on a phone with a development build
  (`npx expo run:android` or `npx expo run:ios`) rather than Expo Go.

## Publish on Google Play

1. Create a Google Play developer account (one-time US$25).
2. Create an upload key on your own computer (keep it and its passwords safe; never commit them):
   `keytool -genkey -v -keystore closebuy-upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias closebuy`
3. Add GitHub repository secrets: `ANDROID_KEYSTORE_BASE64` (`base64 -w0 closebuy-upload.jks`),
   `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`closebuy`), `ANDROID_KEY_PASSWORD`.
   The next run also produces **closebuy-android-play-bundle** (`app-release.aab`) to upload to Play.
4. Fill in the store listing, privacy policy (`https://cbuyapp.com/privacy`), Data safety form and content
   rating. New personal developer accounts must run a closed test (12 testers, 14 days) before going public.

## Publish on the App Store

1. Join the Apple Developer Program (US$99/year).
2. Build and upload with Expo's build service (`npx eas-cli build -p ios`, needs a free Expo account) or on a
   Mac (`npx expo run:ios --configuration Release`, then archive in Xcode).
3. In App Store Connect add the listing, screenshots, privacy policy and App Privacy answers, and give the
   reviewers demo accounts (customer and shop).

## Not done yet (needs your accounts first)

- **Opening cbuyapp.com links in the app**: needs the Play signing fingerprint and Apple Team ID.

## Push notifications

Every Closebuy notification (new order, rider assigned, booking, payout…) is pushed to the phones signed
in to that account, and also emailed. Tapping one opens the matching screen. The app asks for permission
right after sign-in. To switch it on:

1. **Expo** (free account at expo.dev): run `npx eas-cli init` in `native/` (or create the project on
   expo.dev) and put the project id in `app.json` → `extra.eas.projectId`.
2. **Android**: create a Firebase project, add an Android app with package `com.cbuyapp.closebuy`, and download
   `google-services.json`. Add its contents as the GitHub secret `GOOGLE_SERVICES_JSON`. In Firebase →
   Project settings → Service accounts, generate a private key and upload it on expo.dev → the project →
   Credentials → Android → FCM V1 service account key.
3. **iPhone** (needs the Apple Developer Program): `npx eas-cli credentials` creates the Apple push key.

Until these are set the app works as before and notifications arrive by email. The server sends through
Expo's push service (`src/lib/services/push.ts`); `PUSH_NOTIFICATIONS=off` turns sending off.

## Changing the app

- Name, bundle id (`com.cbuyapp.closebuy`; can't change after publishing), permissions text: `app.json`.
- Icon and splash: replace `public/logo-mark-orange.png` with a high-resolution logo and run
  `node scripts/make-app-icons.mjs` from the repo root.
- Screens are in `src/app` (one file per screen); shared pieces in `src/components` and `src/lib`.
- The `android/` and `ios/` folders are generated by `npx expo prebuild`; don't edit or commit them.

## Over-the-air updates

Installed apps update themselves (Expo Updates, project `cbuy/closebuy`, channel `production`).

- Every push that changes `native/` publishes the new app code from GitHub Actions ("update" job), once the
  `EXPO_TOKEN` secret is set (an access token from expo.dev → Account settings → Access tokens).
- Apps check for a new version each time they open and use it on the next start, or straight away when they
  come back after more than 10 minutes in the background.
- Code, screens, text and images go over the air. Native changes do not: a new package with native code, a
  new permission, plugin, icon or Expo upgrade. For those, raise `"version"` in `app.json` (for example
  1.0.0 → 1.1.0) and ship a new build. Updates only reach builds with the same version, so older installs
  never load code they can't run. The workflow skips the update when `package.json`, `app.json`,
  `plugins/` or `modules/` change.
