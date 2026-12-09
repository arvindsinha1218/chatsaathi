/**
 * Where the app finds the ChatSaathi API.
 *
 * Local development: the default http://localhost:18080 works on a USB-connected phone and on the
 * emulator after running   adb reverse tcp:18080 tcp:18080   (scripts/android-dev.ps1 does this).
 * Production: set this to your HTTPS API, e.g. https://api.yourbrand.in, before building the release APK.
 */
export const API_URL = 'http://localhost:18080';

/**
 * The ChatSaathi web app. Used for steps that need a desktop browser, such as "Connect with Facebook"
 * (Facebook does not allow its login inside apps' web views).
 */
export const WEB_APP_URL = 'http://localhost:18081';
