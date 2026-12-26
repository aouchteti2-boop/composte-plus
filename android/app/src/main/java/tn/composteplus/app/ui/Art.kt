package tn.composteplus.app.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import tn.composteplus.app.R
import tn.composteplus.app.data.COLLECTION_STATUS
import tn.composteplus.app.data.Contribution
import tn.composteplus.app.data.formatKg

private class Look(val icon: Int, val background: Color, val tint: Color)

private fun categoryLook(label: String): Look {
    val l = label.lowercase()
    return when {
        "fruit" in l || "légume" in l -> Look(R.drawable.ic_apple, Color(0xFFFBE0DC), Color(0xFFA03A2C))
        "café" in l || "thé" in l -> Look(R.drawable.ic_coffee, Color(0xFFEADDD0), Color(0xFF6B431F))
        "coquille" in l || "œuf" in l -> Look(R.drawable.ic_egg, Color(0xFFF8EFD9), Color(0xFF82601A))
        "feuille" in l -> Look(R.drawable.ic_leaf, Color(0xFFDAEFDF), Color(0xFF14693F))
        "agricole" in l || "paille" in l -> Look(R.drawable.ic_wheat, Color(0xFFF8ECC0), Color(0xFF775805))
        "herbe" in l || "plante" in l -> Look(R.drawable.ic_sprout, Color(0xFFE7F1C0), Color(0xFF4D5F0C))
        "aliment" in l || "cuisine" in l -> Look(R.drawable.ic_cooking_pot, Color(0xFFDFE9F0), Color(0xFF2A5470))
        else -> Look(R.drawable.ic_recycle, Color(0xFFDAEFDF), Color(0xFF14693F))
    }
}

@Composable
fun CategoryTile(label: String, size: Int = 44) = categoryLook(label).let { IconTile(it.icon, it.background, it.tint, size) }

private fun sectionLook(section: String): Look = when (section) {
    "DEFINITION" -> Look(R.drawable.ic_info, Color(0xFFDFE9F0), Color(0xFF2A5470))
    "COMPOSTABLES" -> Look(R.drawable.ic_apple, Color(0xFFFBE0DC), Color(0xFFA03A2C))
    "TRI" -> Look(R.drawable.ic_list_checks, Color(0xFFE7F1C0), Color(0xFF4D5F0C))
    "PRINCIPES" -> Look(R.drawable.ic_layers, Color(0xFFEADDD0), Color(0xFF6B431F))
    "BONNES_PRATIQUES" -> Look(R.drawable.ic_check, Color(0xFFDAEFDF), Color(0xFF14693F))
    "ERREURS" -> Look(R.drawable.ic_triangle_alert, Color(0xFFF8ECC0), Color(0xFF775805))
    else -> Look(R.drawable.ic_sprout, Color(0xFFDAEFDF), Color(0xFF14693F))
}

@Composable
fun SectionTile(section: String, size: Int = 44) = sectionLook(section).let { IconTile(it.icon, it.background, it.tint, size) }

@Composable
fun Avatar(name: String, size: Int = 46) {
    val initials = name.trim().split(Regex("\\s+")).take(2).mapNotNull { it.firstOrNull()?.uppercase() }.joinToString("")
    Box(Modifier.size(size.dp).background(Pousse, CircleShape), contentAlignment = Alignment.Center) {
        Text(initials, style = if (size > 50) MaterialTheme.typography.titleLarge else MaterialTheme.typography.labelLarge, color = Nuit)
    }
}

private val FLOW_COLORS = listOf(Color(0xFFD4E86B), Color(0xFF4FB56F), Color(0xFFB5823A))

/** Racine dont la largeur suit chaque quantité mesurée. Même principe visuel que le tableau de bord web. */
@Composable
fun MatterFlow(c: Contribution, modifier: Modifier = Modifier) {
    val stages = listOf(Triple("Déclaré", "Vos estimations", c.declaredKg), Triple("Collecté", "Pesé et confirmé par l'agent", c.collectedKg), Triple("Traité", "Entré en compostage", c.processedKg))
    val max = maxOf(stages.maxOf { it.third }, 1.0)
    val reveal = remember { Animatable(0f) }
    LaunchedEffect(Unit) { reveal.animateTo(1f, tween(700)) }
    Row(modifier.fillMaxWidth().height(246.dp)) {
        Canvas(Modifier.width(84.dp).fillMaxHeight()) {
            val segment = size.height / stages.size
            val middle = size.width / 2
            val half = stages.map { if (it.third > 0) maxOf(2.5.dp.toPx(), (it.third / max).toFloat() * middle) else 1.dp.toPx() }
            val path = Path().apply {
                moveTo(middle - half[0], 0f)
                half.forEachIndexed { i, h ->
                    val flat = i * segment + segment * 0.5f
                    if (i < half.lastIndex) {
                        val next = (i + 1) * segment; val m = (flat + next) / 2
                        lineTo(middle - h, flat); cubicTo(middle - h, m, middle - half[i + 1], m, middle - half[i + 1], next)
                    } else lineTo(middle - h, size.height)
                }
                half.indices.reversed().forEach { i ->
                    val h = half[i]; val flat = i * segment + segment * 0.5f
                    if (i == half.lastIndex) lineTo(middle + h, size.height)
                    else { val next = (i + 1) * segment; val m = (flat + next) / 2; cubicTo(middle + half[i + 1], m, middle + h, m, middle + h, flat) }
                    lineTo(middle + h, i * segment)
                }
                close()
            }
            clipRect(bottom = size.height * reveal.value) { drawPath(path, Brush.verticalGradient(0.12f to FLOW_COLORS[0], 0.48f to FLOW_COLORS[1], 0.85f to FLOW_COLORS[2])) }
        }
        Column(Modifier.weight(1f).padding(start = 20.dp)) {
            stages.forEachIndexed { i, (label, detail, value) ->
                Column(Modifier.weight(1f)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(10.dp).background(FLOW_COLORS[i], CircleShape))
                        Text(label, Modifier.padding(start = 8.dp), color = Color(0xFFDCEBDF), style = MaterialTheme.typography.bodyMedium)
                    }
                    Text(formatKg(value), color = Color.White, style = MaterialTheme.typography.headlineMedium)
                    Text(detail, color = Color(0xFFA9C3B2), style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}

private val COLLECTION_STEPS = listOf("EN_ATTENTE", "ACCEPTEE", "PLANIFIEE", "EN_COURS", "COLLECTEE")

/** Avancement d'une collecte, en cinq segments. */
@Composable
fun CollectionProgress(status: String) {
    val at = COLLECTION_STEPS.indexOf(status)
    if (at < 0) return
    Column(Modifier.fillMaxWidth().padding(top = 8.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
        Row(Modifier.fillMaxWidth().semantics { contentDescription = "Étape ${at + 1} sur ${COLLECTION_STEPS.size}" }, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
            COLLECTION_STEPS.indices.forEach { i -> Box(Modifier.weight(1f).height(7.dp).background(if (i < at || at == COLLECTION_STEPS.lastIndex) Feuille else if (i == at) Color(0xFF9DB52F) else Trait, RoundedCornerShape(4.dp))) }
        }
        if (at < COLLECTION_STEPS.lastIndex) Text("Prochaine étape : ${COLLECTION_STATUS[COLLECTION_STEPS[at + 1]]?.lowercase()}", color = Gris, style = MaterialTheme.typography.bodySmall)
    }
}
