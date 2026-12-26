package tn.composteplus.app

import android.content.Context
import android.content.res.Configuration
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import java.util.Locale
import tn.composteplus.app.ui.App
import tn.composteplus.app.ui.CompostePlusTheme

class MainActivity : ComponentActivity() {
    /** Interface entièrement en français, y compris les calendriers fournis par Android. */
    override fun attachBaseContext(newBase: Context) {
        Locale.setDefault(Locale.FRANCE)
        val config = Configuration(newBase.resources.configuration).apply { setLocale(Locale.FRANCE) }
        super.attachBaseContext(newBase.createConfigurationContext(config))
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent { CompostePlusTheme { App() } }
    }
}
