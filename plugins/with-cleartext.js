const { withAndroidManifest } = require('@expo/config-plugins');

/**
 * Local config plugin: allow cleartext HTTP in the Android manifest.
 *
 * `P2-T13` needs local preview builds to reach the Compose gateway over `http://localhost:8000`
 * (adb reverse). Android blocks cleartext by default for targetSdk 28+, and the app config has no
 * first-class key for it in SDK 58, so the manifest attribute is set here.
 *
 * Only added to the plugin list when `EXPO_PUBLIC_ALLOW_HTTP=1` (the `preview` EAS profile);
 * production builds never get this attribute.
 */
module.exports = function withCleartextTraffic(config) {
  return withAndroidManifest(config, (config) => {
    const application = config.modResults.manifest.application?.[0];
    if (application) {
      application.$['android:usesCleartextTraffic'] = 'true';
    }
    return config;
  });
};
