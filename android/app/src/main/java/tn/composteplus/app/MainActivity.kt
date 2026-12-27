package tn.composteplus.app

import android.content.Context
import android.content.res.Configuration
import android.os.Bundle
import android.graphics.Color
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import java.util.Locale
import tn.composteplus.app.data.Lang
import tn.composteplus.app.ui.App
import tn.composteplus.app.ui.CompostePlusTheme

class MainActivity : ComponentActivity() {
    /** Interface en français ou en arabe, y compris les calendriers fournis par Android et le sens de lecture. */
    override fun attachBaseContext(newBase: Context) {
        Lang.load(newBase)
        Locale.setDefault(Lang.locale)
        val config = Configuration(newBase.resources.configuration).apply { setLocale(Lang.locale); setLayoutDirection(Lang.locale) }
        super.attachBaseContext(newBase.createConfigurationContext(config))
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // L'interface est toujours claire, même si le téléphone est en mode sombre.
        val bars = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
        enableEdgeToEdge(bars, bars)
        setContent { CompostePlusTheme { App() } }
    }
}
