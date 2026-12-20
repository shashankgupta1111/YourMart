package com.yourmart.app

import android.media.AudioAttributes
import android.media.Ringtone
import android.media.RingtoneManager
import android.os.Build
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class OrderRingtoneModule(
    private val reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext) {

    @Volatile
    private var activeRingtone: Ringtone? = null

    override fun getName(): String = "OrderRingtone"

    @ReactMethod
    fun startRinging() {
        stopRinging()
        try {
            val uri =
                RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
                    ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
                    ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
                    ?: return

            val ringtone = RingtoneManager.getRingtone(reactContext, uri) ?: return

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                ringtone.audioAttributes =
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                ringtone.isLooping = true
            }

            activeRingtone = ringtone
            ringtone.play()
        } catch (_: Throwable) {
            // Gracefully ignore audio focus / hardware failures; JS vibration fallback still runs
        }
    }

    @ReactMethod
    fun stopRinging() {
        try {
            activeRingtone?.let { ringtone ->
                if (ringtone.isPlaying) {
                    ringtone.stop()
                }
            }
        } catch (_: Throwable) {
            // Ignore cleanup errors
        } finally {
            activeRingtone = null
        }
    }

    override fun invalidate() {
        stopRinging()
        super.invalidate()
    }
}
