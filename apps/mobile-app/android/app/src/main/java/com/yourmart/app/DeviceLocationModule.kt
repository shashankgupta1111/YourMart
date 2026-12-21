package com.yourmart.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.util.concurrent.atomic.AtomicBoolean

class DeviceLocationModule(
    private val reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "DeviceLocation"

    private fun hasLocationPermission(): Boolean {
        val fine =
            ContextCompat.checkSelfPermission(
                reactContext,
                Manifest.permission.ACCESS_FINE_LOCATION,
            ) == PackageManager.PERMISSION_GRANTED
        val coarse =
            ContextCompat.checkSelfPermission(
                reactContext,
                Manifest.permission.ACCESS_COARSE_LOCATION,
            ) == PackageManager.PERMISSION_GRANTED
        return fine || coarse
    }

    private fun toResultMap(location: Location) =
        Arguments.createMap().apply {
            putDouble("latitude", location.latitude)
            putDouble("longitude", location.longitude)
            putDouble("accuracy", location.accuracy.toDouble())
        }

    @SuppressLint("MissingPermission")
    private fun getBestLastKnownLocation(
        locationManager: LocationManager,
        maxAgeMs: Long,
    ): Location? {
        val providers = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            providers.add(LocationManager.FUSED_PROVIDER)
        }
        providers.add(LocationManager.GPS_PROVIDER)
        providers.add(LocationManager.NETWORK_PROVIDER)
        providers.add(LocationManager.PASSIVE_PROVIDER)

        val now = System.currentTimeMillis()
        var best: Location? = null

        for (provider in providers) {
            try {
                val candidate = locationManager.getLastKnownLocation(provider) ?: continue
                val age = now - candidate.time
                if (age > maxAgeMs) {
                    continue
                }
                if (best == null) {
                    best = candidate
                } else {
                    val candidateNewer = candidate.time > best.time + 15_000L
                    val candidateMoreAccurate =
                        candidate.accuracy < best.accuracy &&
                            (now - candidate.time) <= (now - best.time) + 30_000L
                    if (candidateNewer || candidateMoreAccurate) {
                        best = candidate
                    }
                }
            } catch (_: Throwable) {
                // Provider may not exist on this device
            }
        }
        return best
    }

    @SuppressLint("MissingPermission")
    @ReactMethod
    fun getCurrentPosition(timeoutMs: Double, promise: Promise) {
        if (!hasLocationPermission()) {
            promise.reject("PERMISSION_DENIED", "Location permission is not granted")
            return
        }

        val locationManager =
            reactContext.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
        if (locationManager == null) {
            promise.reject("UNAVAILABLE", "LocationManager service is unavailable")
            return
        }

        // Fast-path: return a very fresh, accurate cached fix immediately (<= 20s old, <= 80m)
        val freshCached = getBestLastKnownLocation(locationManager, 20_000L)
        if (freshCached != null && freshCached.accuracy in 0.1f..80f) {
            promise.resolve(toResultMap(freshCached))
            return
        }

        val effectiveTimeout = timeoutMs.toLong().coerceIn(2_000L, 15_000L)
        val settled = AtomicBoolean(false)
        val mainHandler = Handler(Looper.getMainLooper())
        val cancellationSignals = mutableListOf<CancellationSignal>()
        val legacyListeners = mutableListOf<LocationListener>()

        fun cleanup() {
            for (signal in cancellationSignals) {
                try {
                    signal.cancel()
                } catch (_: Throwable) {
                }
            }
            cancellationSignals.clear()

            for (listener in legacyListeners) {
                try {
                    locationManager.removeUpdates(listener)
                } catch (_: Throwable) {
                }
            }
            legacyListeners.clear()
        }

        val timeoutRunnable = Runnable {
            if (settled.compareAndSet(false, true)) {
                cleanup()
                val fallback = getBestLastKnownLocation(locationManager, 24L * 60L * 60L * 1000L)
                if (fallback != null) {
                    promise.resolve(toResultMap(fallback))
                } else {
                    promise.reject("TIMEOUT", "Timed out waiting for a GPS fix")
                }
            }
        }

        fun resolveWith(location: Location) {
            if (settled.compareAndSet(false, true)) {
                mainHandler.removeCallbacks(timeoutRunnable)
                cleanup()
                promise.resolve(toResultMap(location))
            }
        }

        val candidateProviders = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            candidateProviders.add(LocationManager.FUSED_PROVIDER)
        }
        candidateProviders.add(LocationManager.GPS_PROVIDER)
        candidateProviders.add(LocationManager.NETWORK_PROVIDER)

        val enabledProviders =
            candidateProviders.filter { provider ->
                try {
                    locationManager.isProviderEnabled(provider)
                } catch (_: Throwable) {
                    false
                }
            }

        if (enabledProviders.isEmpty()) {
            val fallback = getBestLastKnownLocation(locationManager, 24L * 60L * 60L * 1000L)
            if (fallback != null) {
                promise.resolve(toResultMap(fallback))
            } else {
                promise.reject("LOCATION_DISABLED", "Device location services are disabled")
            }
            return
        }

        mainHandler.postDelayed(timeoutRunnable, effectiveTimeout)

        mainHandler.post {
            if (settled.get()) {
                return@post
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                val executor = ContextCompat.getMainExecutor(reactContext)
                for (provider in enabledProviders) {
                    try {
                        val signal = CancellationSignal()
                        cancellationSignals.add(signal)
                        locationManager.getCurrentLocation(provider, signal, executor) { loc ->
                            if (loc != null) {
                                resolveWith(loc)
                            }
                        }
                    } catch (_: Throwable) {
                        // Try remaining providers
                    }
                }
            } else {
                for (provider in enabledProviders) {
                    try {
                        val listener =
                            object : LocationListener {
                                override fun onLocationChanged(location: Location) {
                                    resolveWith(location)
                                }

                                @Deprecated("Deprecated in Android API")
                                override fun onStatusChanged(
                                    providerName: String?,
                                    status: Int,
                                    extras: Bundle?,
                                ) {}

                                override fun onProviderEnabled(providerName: String) {}

                                override fun onProviderDisabled(providerName: String) {}
                            }
                        legacyListeners.add(listener)
                        @Suppress("DEPRECATION")
                        locationManager.requestSingleUpdate(provider, listener, Looper.getMainLooper())
                    } catch (_: Throwable) {
                        // Try remaining providers
                    }
                }
            }
        }
    }
}
