/**
 * Where the app finds the ChatSaathi API.
 *
 * Local development: the default http://localhost:18080 works on a USB-connected phone and on the
 * emulator after running   adb reverse tcp:18080 tcp:18080   (scripts/android-dev.ps1 does this).
 * Production: set this to your HTTPS API, e.g. https://api.yourbrand.in, before building the release APK.
 */
export const API_URL = 'http://localhost:18080';
