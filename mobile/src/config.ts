/**
 * Where the app finds ChatSaathi.
 *
 * 'local'      : the API and web app on this PC. Works on a USB-connected phone and on the emulator after
 *                adb reverse tcp:18080 tcp:18080 (scripts/android-dev.ps1 does this).
 * 'production' : your live HTTPS servers. Use this for the Play Store build; `gradlew bundleRelease`
 *                refuses to build while this is 'local'.
 */
const APP_TARGET = 'local' as 'local' | 'production';

const TARGETS = {
  // connectWeb: Facebook's signup popup only works over HTTPS on a domain allowed in the Meta app, so in local
  // development "Connect with Facebook" opens the web app through an HTTPS tunnel (ngrok http 18081) instead of localhost.
  local: { api: 'http://localhost:18080', web: 'http://localhost:18081', connectWeb: 'https://discuss-bodacious-justness.ngrok-free.dev' },
  // TODO before publishing: your real HTTPS addresses.
  production: { api: 'https://api.yourdomain.in', web: 'https://app.yourdomain.in', connectWeb: 'https://app.yourdomain.in' },
};

export const API_URL = TARGETS[APP_TARGET].api;

/**
 * The ChatSaathi web app. Used for steps that need a desktop browser, such as "Connect with Facebook"
 * (Facebook does not allow its login inside apps' web views), referral links and the privacy policy.
 */
export const WEB_APP_URL = TARGETS[APP_TARGET].web;

/** Where "Open Connect with Facebook" sends the user: the web app on an HTTPS address Facebook accepts. */
export const CONNECT_WEB_URL = TARGETS[APP_TARGET].connectWeb;

export const PRIVACY_URL = `${WEB_APP_URL}/privacy`;
export const DELETE_ACCOUNT_URL = `${WEB_APP_URL}/delete-account`;
