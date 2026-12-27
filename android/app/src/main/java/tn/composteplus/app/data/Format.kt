package tn.composteplus.app.data

import java.text.NumberFormat
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

private val TUNIS: ZoneId = ZoneId.of("Africa/Tunis")
private val DATE: DateTimeFormatter = DateTimeFormatter.ofPattern("dd/MM/yyyy", Locale.FRANCE)
private val DATE_TIME: DateTimeFormatter get() = DateTimeFormatter.ofPattern(if (Lang.arabic) "dd/MM/yyyy HH:mm" else "dd/MM/yyyy 'à' HH:mm", Locale.FRANCE)

fun formatNumber(n: Double): String = NumberFormat.getNumberInstance(Locale.FRANCE).apply { maximumFractionDigits = 2 }.format(n).replace('\u202f', '\u00a0')
fun formatKg(n: Double?): String = if (n == null) "–" else "${formatNumber(n)}\u00a0${if (Lang.arabic) "كغ" else "kg"}"

/** Accepte une date simple (AAAA-MM-JJ) ou un horodatage ISO, affiché à l'heure tunisienne. */
fun formatDate(s: String?): String = when {
    s.isNullOrBlank() -> "–"
    s.length == 10 -> LocalDate.parse(s).format(DATE)
    else -> Instant.parse(s).atZone(TUNIS).format(DATE)
}
fun formatDateTime(s: String): String = Instant.parse(s).atZone(TUNIS).format(DATE_TIME)
fun today(): LocalDate = LocalDate.now(TUNIS)

/** Lit une quantité saisie avec une virgule ou un point. Renvoie null si elle est invalide. */
fun parseKg(s: String): Double? {
    val t = s.trim().replace(',', '.')
    if (!Regex("""\d{1,6}(\.\d{1,2})?""").matches(t)) return null
    return t.toDouble().takeIf { it > 0 && it <= 50_000 }
}
fun isValidPassword(s: String) = s.length >= 8 && s.any { it.isLetter() } && s.any { it.isDigit() }
fun reference(prefix: String, id: Int) = "$prefix-${id.toString().padStart(5, '0')}"
fun plural(n: Int, one: String, many: String = one + "s") = if (Lang.arabic) "$n ${tr(many)}" else "$n ${if (n < 2) one else many}"

val USER_TYPES = linkedMapOf(
    "CITOYEN" to "Citoyen", "MENAGE" to "Ménage", "RESTAURANT" to "Restaurant", "CAFE" to "Café", "MARCHE" to "Marché",
    "COMMERCE" to "Commerce", "ECOLE" to "École", "INSTITUTION" to "Institution", "AGRICULTEUR" to "Agriculteur (recevoir du compost)",
)
val ORGANIZATION_TYPES = setOf("RESTAURANT", "CAFE", "MARCHE", "COMMERCE", "ECOLE", "INSTITUTION")
val DECLARATION_STATUS = mapOf(
    "SOUMISE" to "Soumise", "VALIDEE" to "Validée", "REJETEE" to "Rejetée", "EN_COLLECTE" to "En collecte", "COLLECTEE" to "Collectée", "ANNULEE" to "Annulée",
)
val COLLECTION_STATUS = linkedMapOf(
    "EN_ATTENTE" to "En attente", "ACCEPTEE" to "Acceptée", "PLANIFIEE" to "Planifiée", "EN_COURS" to "En cours", "COLLECTEE" to "Collectée",
    "ANNULEE" to "Annulée", "REFUSEE" to "Refusée",
)
val ARTICLE_SECTIONS = mapOf(
    "DEFINITION" to "Définition", "COMPOSTABLES" to "Déchets compostables", "TRI" to "Tri", "PRINCIPES" to "Principes du compostage",
    "BONNES_PRATIQUES" to "Bonnes pratiques", "ERREURS" to "Erreurs fréquentes", "BENEFICES" to "Bénéfices environnementaux",
)
