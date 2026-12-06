package com.skillinnovex.ank777.upi

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val UPI_REQUEST = 31877

class AnkUpiModule : Module() {
  private var payment: Promise? = null

  override fun definition() = ModuleDefinition {
    Name("AnkUpi")

    AsyncFunction("startPayment") { url: String, packageName: String, promise: Promise ->
      val uri = Uri.parse(url)
      if (uri.scheme != "upi" || uri.host != "pay") {
        promise.reject("ERR_UPI_URL", "Invalid UPI payment link.", null)
        return@AsyncFunction
      }
      if (payment != null) {
        promise.reject("ERR_UPI_ACTIVE", "A payment is already open.", null)
        return@AsyncFunction
      }
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("ERR_UPI_ACTIVITY", "The payment screen is unavailable.", null)
        return@AsyncFunction
      }

      try {
        val intent = Intent(Intent.ACTION_VIEW, uri).setPackage(packageName)
        payment = promise
        activity.startActivityForResult(intent, UPI_REQUEST)
      } catch (error: ActivityNotFoundException) {
        payment = null
        promise.reject("ERR_UPI_APP", "The selected UPI app cannot open this payment.", error)
      } catch (error: SecurityException) {
        payment = null
        promise.reject("ERR_UPI_APP", "Android blocked the selected UPI app.", error)
      }
    }.runOnQueue(Queues.MAIN)

    OnActivityResult { _, result ->
      if (result.requestCode != UPI_REQUEST) return@OnActivityResult
      val currentPayment = payment
      payment = null
      currentPayment?.resolve(Bundle().apply {
        putInt("resultCode", result.resultCode)
        result.data?.dataString?.let { putString("data", it) }
        result.data?.extras?.let { putBundle("extra", it) }
      })
    }
  }
}
