package tn.composteplus.app.ui

import android.provider.Settings
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import kotlin.math.PI
import kotlin.math.sin
import kotlin.random.Random
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import tn.composteplus.app.AppViewModel
import tn.composteplus.app.Party
import tn.composteplus.app.R
import tn.composteplus.app.data.ApiException
import tn.composteplus.app.data.DawraState
import tn.composteplus.app.data.GoalBody
import tn.composteplus.app.data.apiCall
import tn.composteplus.app.data.formatKg
import tn.composteplus.app.data.formatNumber
import tn.composteplus.app.data.orThrow
import tn.composteplus.app.data.parseKg
import tn.composteplus.app.data.plural

private val IMAGES = mapOf(
    "dodo" to R.drawable.dawra_dodo, "eveil" to R.drawable.dawra_eveil, "germe" to R.drawable.dawra_germe, "sourire" to R.drawable.dawra_sourire,
    "salut" to R.drawable.dawra_salut, "saut" to R.drawable.dawra_saut, "seau" to R.drawable.dawra_seau,
)
private val BLINKS = mapOf("eveil" to R.drawable.dawra_eveil_clin, "germe" to R.drawable.dawra_germe_clin, "sourire" to R.drawable.dawra_clin)
private val STAGE_POSES = listOf("dodo", "eveil", "germe", "sourire")

/** Dawra vivante : elle flotte, cligne des yeux et saute quand on la touche. Elle reste immobile si l'appareil demande moins d'animations. */
@Composable
fun Dawra(pose: String, size: Int, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val still = remember { Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }
    var closed by remember(pose) { mutableStateOf(false) }
    val pop = remember { Animatable(if (still) 1f else 0.6f) }
    val jump = remember { Animatable(0f) }
    val scope = rememberCoroutineScope()
    val haptic = LocalHapticFeedback.current
    val drift = if (still) 0f else rememberInfiniteTransition(label = "flottement").animateFloat(0f, 1f, infiniteRepeatable(tween(2600, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "flottement").value
    LaunchedEffect(Unit) { if (!still) pop.animateTo(1f, spring(Spring.DampingRatioMediumBouncy, Spring.StiffnessLow)) }
    LaunchedEffect(pose) {
        if (!still && pose in BLINKS) while (true) { delay(2600L + Random.nextLong(2600)); closed = true; delay(140); closed = false }
    }
    Image(
        painterResource((if (closed) BLINKS[pose] else null) ?: IMAGES.getValue(pose)), contentDescription = "Dawra, la mascotte",
        modifier = modifier.size(size.dp).graphicsLayer {
            val j = jump.value
            val up = sin(j * PI).toFloat()
            val squash = if (j > .85f) sin((j - .85f) / .15f * PI).toFloat() * .09f else 0f
            transformOrigin = TransformOrigin(.5f, .92f)
            translationY = -5.dp.toPx() * drift - this.size.height * .2f * up
            rotationZ = if (j == 0f) 0f else sin(j * PI * 4).toFloat() * 5f * (1 - j)
            scaleX = pop.value * (1 + squash); scaleY = pop.value * (1 - squash)
        }.clickable(remember { MutableInteractionSource() }, indication = null, onClickLabel = "Faire sauter Dawra") {
            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
            if (!still) scope.launch { jump.snapTo(0f); jump.animateTo(1f, tween(700)); jump.snapTo(0f) }
        },
    )
}

/** Fenêtre de fête : badge gagné, déclaration ou demande envoyée. */
@Composable
fun DawraParty(party: Party, onClose: () -> Unit) = Dialog(onDismissRequest = onClose) {
    Surface(shape = RoundedCornerShape(30.dp), color = Color.White) {
        Column(Modifier.padding(horizontal = 22.dp, vertical = 20.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Dawra(party.pose, 210)
            Text(party.title, style = MaterialTheme.typography.titleLarge, textAlign = TextAlign.Center)
            Text(party.text, color = Gris, style = MaterialTheme.typography.bodyLarge, textAlign = TextAlign.Center)
            PrimaryButton("Continuer", modifier = Modifier.padding(top = 8.dp), onClick = onClose)
        }
    }
}

private val BADGES = mapOf(
    "premiere-declaration" to ("Première déclaration" to R.drawable.ic_sprout), "premiere-collecte" to ("Première collecte" to R.drawable.ic_truck), "collecte-10" to ("10 kg collectés" to R.drawable.ic_scale),
    "collecte-50" to ("50 kg collectés" to R.drawable.ic_scale), "collecte-100" to ("100 kg collectés" to R.drawable.ic_scale), "premier-compost" to ("Premier compost" to R.drawable.ic_layers),
    "lecteur" to ("3 articles lus" to R.drawable.ic_book_open), "serie-7" to ("7 jours de suite" to R.drawable.ic_calendar), "serie-30" to ("30 jours de suite" to R.drawable.ic_calendar),
)
private fun badge(key: String) = BADGES[key] ?: ("Objectif du mois" to R.drawable.ic_check)

private fun speech(s: DawraState): String = when {
    !s.onboarded && s.stage == 1 && s.declarations == 0 -> "Zzz… Une première déclaration, et je commence mon cycle !"
    s.stage == 1 -> "Je dors encore : je me réveillerai à votre première collecte confirmée."
    s.monthKg >= s.goalKg -> "Objectif du mois atteint. Bravo !"
    s.stage == 2 -> "Merci pour vos ${formatKg(s.collectedKg)} ! Bientôt, ils deviendront du compost."
    s.stage == 3 -> "Vos déchets sont en train de devenir de la terre. Je germe !"
    else -> "Je suis en fleur : vos déchets sont devenus du compost."
}
private fun stepLabel(key: String) = when (key) {
    "declaration" -> "Déclarer des déchets"; "demande" -> "Demander une collecte"; "article" -> "Lire un premier article"; else -> "Première collecte confirmée"
}

/** Carte de Dawra sur l'accueil : bulle, premiers pas, puis série de jours, objectif du mois et badges. */
@Composable
fun DawraCard(vm: AppViewModel, s: DawraState, go: (String) -> Unit) {
    var editing by remember { mutableStateOf(false) }
    LaunchedEffect(s.newBadges) {
        if (s.newBadges.isNotEmpty() && vm.party == null) {
            val (name, _) = badge(s.newBadges.last())
            vm.party = Party("saut", name, if (s.newBadges.size > 1) "Vous venez de gagner ${s.newBadges.size} badges. Continuez !" else "Vous venez de gagner un nouveau badge. Continuez !")
            try { apiCall { vm.api.dawraSeen().orThrow() } } catch (_: ApiException) { }
        }
    }
    Panel(color = Color(0xFFF5FADC)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Dawra(if (s.monthKg >= s.goalKg && s.stage == 4) "saut" else STAGE_POSES[(s.stage - 1).coerceIn(0, 3)], 124)
            Surface(Modifier.weight(1f).padding(start = 6.dp), color = Color.White, shape = RoundedCornerShape(topStart = 18.dp, topEnd = 18.dp, bottomEnd = 18.dp, bottomStart = 4.dp)) {
                Column(Modifier.padding(14.dp)) { Text("Dawra", color = Feuille, style = MaterialTheme.typography.labelMedium); Text(speech(s), style = MaterialTheme.typography.labelLarge) }
            }
        }
        if (!s.onboarded) {
            Bar(s.steps.count { it.done } / s.steps.size.toFloat())
            s.steps.forEach { step ->
                val route = when (step.key) { "declaration" -> "nouvelle-declaration"; "demande" -> "nouvelle-collecte"; "article" -> "articles"; else -> "collectes" }
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).clickable(enabled = !step.done) { go(route) }.padding(vertical = 9.dp), verticalAlignment = Alignment.CenterVertically) {
                    IconTile(if (step.done) R.drawable.ic_check else R.drawable.ic_sprout, if (step.done) Color(0xFFD6EEE1) else Color.White, if (step.done) Color(0xFF0B5A3A) else Gris, 32)
                    Text(stepLabel(step.key), Modifier.weight(1f).padding(start = 12.dp), color = if (step.done) Gris else Encre, style = MaterialTheme.typography.labelLarge)
                    if (!step.done) Icon(painterResource(R.drawable.ic_chevron_right), contentDescription = null, tint = Gris)
                }
            }
        } else Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Surface(color = Color.White, shape = RoundedCornerShape(16.dp)) {
                Column(Modifier.padding(horizontal = 16.dp, vertical = 12.dp)) { Text(s.streak.toString(), style = MaterialTheme.typography.titleLarge); Text(plural(s.streak, "jour").substringAfter(' ') + " de suite", color = Gris, style = MaterialTheme.typography.bodySmall) }
            }
            Surface(Modifier.weight(1f).clip(RoundedCornerShape(16.dp)).clickable(onClickLabel = "Modifier l'objectif") { editing = true }, color = Color.White) {
                Column(Modifier.padding(horizontal = 16.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) { Text("${formatNumber(s.monthKg)} / ${formatKg(s.goalKg)}", Modifier.weight(1f), style = MaterialTheme.typography.titleMedium); Icon(painterResource(R.drawable.ic_pencil), contentDescription = null, modifier = Modifier.size(16.dp), tint = Gris) }
                    Bar((s.monthKg / s.goalKg).toFloat())
                    Text("Collectés ce mois", color = Gris, style = MaterialTheme.typography.bodySmall)
                }
            }
        }
        if (s.badges.isNotEmpty()) Row(Modifier.horizontalScroll(rememberScrollState()).padding(top = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            s.badges.asReversed().forEach { key ->
                val (name, icon) = badge(key)
                Surface(color = Color.White, shape = RoundedCornerShape(50)) {
                    Row(Modifier.padding(horizontal = 12.dp, vertical = 7.dp), verticalAlignment = Alignment.CenterVertically) { Icon(painterResource(icon), contentDescription = null, modifier = Modifier.size(16.dp), tint = Feuille); Text(name, Modifier.padding(start = 7.dp), style = MaterialTheme.typography.labelMedium) }
                }
            }
        }
    }
    if (editing) GoalDialog(vm, s.goalKg) { editing = false }
}

@Composable
private fun Bar(fraction: Float) = Box(Modifier.fillMaxWidth().height(8.dp).background(Color(0xFFDFE8CB), RoundedCornerShape(4.dp))) {
    Box(Modifier.fillMaxWidth(fraction.coerceIn(0.02f, 1f)).height(8.dp).background(Feuille, RoundedCornerShape(4.dp)))
}

@Composable
private fun GoalDialog(vm: AppViewModel, current: Double, onClose: () -> Unit) {
    var value by remember { mutableStateOf(formatNumber(current).filterNot(Char::isWhitespace)) }
    val (state, submit) = rememberSubmitter()
    val kg = parseKg(value)?.takeIf { it >= 1 }
    AlertDialog(
        onDismissRequest = onClose, title = { Text("Objectif du mois") },
        text = { Column { Muted("Seuls les kilos pesés et confirmés par l'agent comptent."); Input(value, { value = it }, "Kilogrammes", state.error ?: "Saisissez au moins 1 kg.".takeIf { kg == null }, keyboard = KeyboardType.Decimal) } },
        confirmButton = { TextButton(enabled = kg != null && !state.busy, onClick = { submit { vm.api.dawraGoal(GoalBody(kg!!)).orThrow(); vm.changed("Objectif enregistré."); onClose() } }) { Text("Enregistrer") } },
        dismissButton = { TextButton(onClick = onClose) { Text("Fermer") } },
    )
}
