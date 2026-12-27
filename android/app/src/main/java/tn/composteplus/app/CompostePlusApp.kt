package tn.composteplus.app

import android.app.Application
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.flow.MutableSharedFlow
import tn.composteplus.app.data.ComposteApi
import tn.composteplus.app.data.Lang
import tn.composteplus.app.data.SessionStore
import tn.composteplus.app.data.createApi

/** Point d'accès unique à la session et à l'API pour toute l'application. */
class CompostePlusApp : Application() {
    lateinit var session: SessionStore
        private set
    lateinit var api: ComposteApi
        private set
    val sessionExpired = MutableSharedFlow<Unit>(extraBufferCapacity = 1, onBufferOverflow = BufferOverflow.DROP_OLDEST)

    override fun onCreate() {
        super.onCreate()
        Lang.load(this)
        session = SessionStore(this)
        connect()
    }

    val serverUrl: String get() = session.serverUrl ?: BuildConfig.API_URL

    /** Version de développement uniquement : permet de viser un autre serveur sans recompiler. */
    fun changeServer(url: String) {
        session.serverUrl = url
        connect()
    }

    /** Adresse du site, utilisée dans les codes QR. */
    val siteUrl: String get() = serverUrl.trimEnd('/').removeSuffix("/api")

    private fun connect() {
        api = createApi(serverUrl, { session.token }, { sessionExpired.tryEmit(Unit) })
    }
}
