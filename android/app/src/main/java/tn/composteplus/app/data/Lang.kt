package tn.composteplus.app.data

import android.content.Context
import com.google.gson.Gson
import com.google.gson.JsonParseException
import com.google.gson.reflect.TypeToken
import java.io.IOException
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap

/** Traduction : le français écrit dans le code sert de clé. Le dictionnaire arabe est celui du site (web/public/i18n/ar.json). */
object Lang {
    @Volatile var arabic = false
        private set
    private var exact: Map<String, String> = emptyMap()
    private var rules: List<Pair<Regex, String>> = emptyList()
    private val memo = ConcurrentHashMap<String, String>()
    private val hole = Regex("""\{(\d?)\}""")

    /** {} accepte n'importe quelle valeur, {#} seulement une quantité ou une date. */
    private val slot = Regex("""\{#?\}""")
    private fun pattern(key: String): Regex {
        val out = StringBuilder("^")
        var at = 0
        for (m in slot.findAll(key)) {
            out.append(Regex.escape(key.substring(at, m.range.first))).append(if (m.value == "{}") "(.+?)" else """([\d\s.,/%–\u0600-\u06ff]+?(?: kg)?)""")
            at = m.range.last + 1
        }
        return Regex(out.append(Regex.escape(key.substring(at))).append("$").toString())
    }

    val locale: Locale get() = if (arabic) Locale("ar", "TN") else Locale.FRANCE

    private fun prefs(context: Context) = context.getSharedPreferences("reglages", Context.MODE_PRIVATE)
    fun load(context: Context) {
        val saved = prefs(context).getString("langue", null)
        arabic = saved == "ar" || (saved == null && android.content.res.Resources.getSystem().configuration.locales[0].language == "ar")
        if (arabic && exact.isEmpty()) try {
            val raw: Map<String, String> = context.assets.open("ar.json").reader().use { Gson().fromJson(it, object : TypeToken<Map<String, String>>() {}.type) }
            install(raw)
        } catch (_: IOException) { arabic = false } catch (_: JsonParseException) { arabic = false }
    }
    fun change(context: Context, toArabic: Boolean) {
        prefs(context).edit().putString("langue", if (toArabic) "ar" else "fr").commit()
        memo.clear(); load(context)
    }

    private fun clean(s: String) = s.replace('’', '\'').replace('\u00a0', ' ').replace('\u202f', ' ').replace(Regex("""\s+"""), " ").trim()
    internal fun install(raw: Map<String, String>) {
        memo.clear()
        exact = raw.filterKeys { !slot.containsMatchIn(it) }.mapKeys { clean(it.key) }
        rules = raw.filterKeys { slot.containsMatchIn(it) }.map { (k, v) -> pattern(clean(k)) to v }.sortedByDescending { it.first.pattern.length }
    }
    fun translate(s: String): String {
        if (s.none { it in 'A'..'Z' || it in 'a'..'z' }) return s
        return memo.getOrPut(s) {
            val n = clean(s)
            exact[n]?.let { return@getOrPut it }
            for ((rule, value) in rules) {
                val m = rule.find(n) ?: continue
                var i = 1
                return@getOrPut hole.replace(value) { h -> translate(m.groupValues.getOrElse(h.groupValues[1].toIntOrNull() ?: i++) { "" }) }
            }
            s
        }
    }
}

fun tr(s: String): String = if (Lang.arabic) Lang.translate(s) else s
