package com.chatsaathi.app

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList = PackageList(this).packages.apply { add(InAppBrowserPackage()) },
    )
  }

  override fun onCreate() {
    super.onCreate()
    createNotificationChannel()
    loadReactNative(this)
  }

  /** The backend sends every notification on channel "default"; high importance makes them pop up. */
  private fun createNotificationChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val channel = NotificationChannel("default", getString(R.string.notification_channel_name), NotificationManager.IMPORTANCE_HIGH)
    channel.description = getString(R.string.notification_channel_description)
    channel.enableVibration(true)
    getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
  }
}
