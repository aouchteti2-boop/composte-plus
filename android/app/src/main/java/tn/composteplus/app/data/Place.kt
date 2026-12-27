package tn.composteplus.app.data

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.os.CancellationSignal
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import kotlin.coroutines.resume
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull

val PLACE_PERMISSIONS = arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
fun canLocate(context: Context) = PLACE_PERMISSIONS.any { ContextCompat.checkSelfPermission(context, it) == PackageManager.PERMISSION_GRANTED }

/** Une seule lecture de la position, uniquement quand l'utilisateur le demande. Renvoie null si elle est introuvable. */
@SuppressLint("MissingPermission")
suspend fun locate(context: Context): Location? {
    if (!canLocate(context)) return null
    val manager = context.getSystemService(LocationManager::class.java)
    val providers = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER).filter { it in manager.allProviders && manager.isProviderEnabled(it) }
    val fine = ContextCompat.checkSelfPermission(context, PLACE_PERMISSIONS[0]) == PackageManager.PERMISSION_GRANTED
    for (provider in providers) {
        if (provider == LocationManager.GPS_PROVIDER && !fine) continue
        val found = withTimeoutOrNull(15_000) {
            suspendCancellableCoroutine<Location?> { next ->
                val signal = CancellationSignal()
                next.invokeOnCancellation { signal.cancel() }
                LocationManagerCompat.getCurrentLocation(manager, provider, signal, ContextCompat.getMainExecutor(context)) { if (next.isActive) next.resume(it) }
            }
        }
        if (found != null) return found
    }
    return null
}
