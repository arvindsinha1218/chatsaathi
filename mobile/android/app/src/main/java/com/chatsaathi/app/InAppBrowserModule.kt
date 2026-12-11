package com.chatsaathi.app

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import androidx.browser.customtabs.CustomTabColorSchemeParams
import androidx.browser.customtabs.CustomTabsIntent
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/**
 * Opens a web page in a Chrome Custom Tab: a browser sheet on top of the app, sharing the phone browser's
 * Facebook login. Used for Connect with Facebook, which Meta only offers as a web page. The page returns to the
 * app with a chatsaathi:// link; MainActivity is singleTask, so coming back also closes the sheet.
 */
class InAppBrowserModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName() = "InAppBrowser"

  @ReactMethod
  fun open(url: String, promise: Promise) {
    val uri = Uri.parse(url)
    if (uri.scheme != "https" && uri.scheme != "http") {
      promise.reject("E_URL", "Only web addresses can be opened")
      return
    }
    val activity = context.currentActivity
    try {
      if (activity != null) {
        val toolbar = CustomTabColorSchemeParams.Builder().setToolbarColor(0xFF0B634B.toInt()).build()
        CustomTabsIntent.Builder()
          .setDefaultColorSchemeParams(toolbar)
          .setShowTitle(true)
          .build()
          .launchUrl(activity, uri)
      } else {
        context.startActivity(Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
      promise.resolve(true)
    } catch (e: ActivityNotFoundException) {
      promise.reject("E_NO_BROWSER", "No web browser is installed on this phone", e)
    }
  }
}
