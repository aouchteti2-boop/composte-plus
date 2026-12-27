package tn.composteplus.app

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit
import tn.composteplus.app.data.ApiException
import tn.composteplus.app.data.apiCall
import tn.composteplus.app.data.tr

/** Prévient l'utilisateur quand l'application est fermée : Android interroge le serveur environ toutes les 15 minutes. */
object Reminders {
    private const val WORK = "notifications"
    private const val CHANNEL = "suivi"
    private fun prefs(context: Context) = context.getSharedPreferences("reglages", Context.MODE_PRIVATE)

    fun allowed(context: Context) = Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
    fun enabled(context: Context) = prefs(context).getBoolean("notifications", false) && allowed(context)

    fun start(context: Context) {
        prefs(context).edit().putBoolean("notifications", true).apply()
        val request = PeriodicWorkRequestBuilder<NotificationWorker>(15, TimeUnit.MINUTES).setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()).build()
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.UPDATE, request)
    }
    /** À la déconnexion, rien ne doit rester du compte précédent. */
    fun stop(context: Context) {
        prefs(context).edit().putBoolean("notifications", false).remove("derniere").apply()
        WorkManager.getInstance(context).cancelUniqueWork(WORK)
        NotificationManagerCompat.from(context).cancelAll()
    }

    suspend fun check(app: CompostePlusApp) {
        if (app.session.token == null || !enabled(app)) return
        val last = prefs(app).getInt("derniere", 0)
        val fresh = apiCall { app.api.notifications(1, 20) }.items.filter { it.readAt == null && it.id > last }
        if (fresh.isEmpty()) return
        val manager = app.getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(NotificationChannel(CHANNEL, tr("Suivi de vos déchets"), NotificationManager.IMPORTANCE_DEFAULT))
        val open = PendingIntent.getActivity(app, 0, Intent(app, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE)
        fresh.take(5).asReversed().forEach { n ->
            val text = tr(n.message)
            manager.notify(n.id, NotificationCompat.Builder(app, CHANNEL).setSmallIcon(R.drawable.ic_sprout).setColor(0xFF147A4C.toInt()).setContentTitle(tr(n.title)).setContentText(text)
                .setStyle(NotificationCompat.BigTextStyle().bigText(text)).setContentIntent(open).setAutoCancel(true).build())
        }
        prefs(app).edit().putInt("derniere", fresh.maxOf { it.id }).apply()
    }
}

class NotificationWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result = try {
        Reminders.check(applicationContext as CompostePlusApp)
        Result.success()
    } catch (e: ApiException) {
        // Serveur endormi ou réseau perdu : le prochain passage réessaiera.
        if (e.status in 400..499) Result.success() else Result.retry()
    }
}
