package tn.composteplus.app

import android.app.Application
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.launch
import tn.composteplus.app.data.ApiException
import tn.composteplus.app.data.AuthResponse
import tn.composteplus.app.data.User
import tn.composteplus.app.data.apiCall

class Party(val pose: String, val title: String, val text: String)

sealed interface SessionState {
    data object Loading : SessionState
    data class Failed(val message: String) : SessionState
    data object SignedOut : SessionState
    data class SignedIn(val user: User) : SessionState
}

/** État partagé par tous les écrans : utilisateur connecté, notifications non lues et message affiché. */
class AppViewModel(application: Application) : AndroidViewModel(application) {
    val app = application as CompostePlusApp
    val api get() = app.api

    var state by mutableStateOf<SessionState>(SessionState.Loading)
        private set
    var unread by mutableIntStateOf(0)
        private set
    /** Incrémenté après chaque modification : les écrans visibles rechargent alors leurs données. */
    var revision by mutableIntStateOf(0)
        private set
    var message by mutableStateOf<String?>(null)
    /** Fête affichée par Kompi par-dessus l'écran en cours. */
    var party by mutableStateOf<Party?>(null)

    init {
        restore()
        viewModelScope.launch {
            app.sessionExpired.collect {
                if (state is SessionState.SignedIn) message = "Votre session a expiré. Reconnectez-vous."
                app.session.clear()
                state = SessionState.SignedOut
            }
        }
    }

    fun restore() {
        if (app.session.token == null) { state = SessionState.SignedOut; return }
        state = SessionState.Loading
        viewModelScope.launch {
            state = try {
                SessionState.SignedIn(apiCall { api.me() })
            } catch (e: ApiException) {
                if (e.status == 401) SessionState.SignedOut else SessionState.Failed(e.message.orEmpty())
            }
            refreshUnread()
        }
    }

    fun signIn(auth: AuthResponse) {
        app.session.save(auth.token)
        state = SessionState.SignedIn(auth.user)
        changed()
    }

    fun updateUser(user: User) { state = SessionState.SignedIn(user) }

    fun signOut() {
        viewModelScope.launch {
            // Hors connexion, la session est tout de même effacée de l'appareil.
            try { apiCall { api.logout() } } catch (_: ApiException) { }
            app.session.clear()
            Reminders.stop(app)
            unread = 0
            state = SessionState.SignedOut
        }
    }

    fun changed(text: String? = null) {
        revision++
        if (text != null) message = text
        refreshUnread()
    }

    fun refreshUnread() {
        if (app.session.token == null) return
        viewModelScope.launch {
            try { unread = apiCall { api.notifications(1, 1) }.unread } catch (_: ApiException) { }
        }
    }
}
