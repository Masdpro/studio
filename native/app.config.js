// Adds the settings that come from your accounts on top of app.json:
// - Android push notifications need Firebase's google-services.json next to this file. The GitHub build
//   writes it from the GOOGLE_SERVICES_JSON secret; locally, download it from the Firebase console.
//   (It is not a password, but it is kept out of git.)
// - EXPO_PROJECT_ID overrides the Expo project id in app.json (extra.eas.projectId), used for push tokens.
const fs = require('node:fs');
const path = require('node:path');

module.exports = ({ config }) => {
  const googleServices = path.join(__dirname, 'google-services.json');
  if (fs.existsSync(googleServices)) config.android = { ...config.android, googleServicesFile: './google-services.json' };
  if (process.env.EXPO_PROJECT_ID) config.extra = { ...config.extra, eas: { ...config.extra?.eas, projectId: process.env.EXPO_PROJECT_ID } };
  return config;
};
