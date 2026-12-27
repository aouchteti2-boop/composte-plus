package tn.composteplus.app.ui

import android.Manifest
import android.app.Activity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import kotlinx.coroutines.launch
import tn.composteplus.app.AppViewModel
import tn.composteplus.app.R
import tn.composteplus.app.Reminders
import tn.composteplus.app.data.Lang
import tn.composteplus.app.data.PLACE_PERMISSIONS
import tn.composteplus.app.data.Rank
import tn.composteplus.app.data.canLocate
import tn.composteplus.app.data.formatKg
import tn.composteplus.app.data.locate
import tn.composteplus.app.data.plural
import tn.composteplus.app.data.tr

/** Code QR d'une collecte : l'agent le scanne pour ouvrir la fiche. */
@Composable
fun QrCode(text: String, size: Int = 190) {
    val matrix = remember(text) { QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 0, 0, mapOf(EncodeHintType.MARGIN to 1)) }
    val label = tr("Code QR")
    Canvas(Modifier.size(size.dp).background(Color.White).semantics { contentDescription = label }) {
        val cell = this.size.width / matrix.width
        for (y in 0 until matrix.height) for (x in 0 until matrix.width) if (matrix.get(x, y)) drawRect(Nuit, Offset(x * cell, y * cell), Size(cell + 0.6f, cell + 0.6f))
    }
}

/** Ajoute la position de l'appareil à une demande, seulement si l'utilisateur le demande. */
@Composable
fun PlaceButton(place: Pair<Double, Double>?, onPlace: (Pair<Double, Double>?) -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val read: () -> Unit = {
        busy = true; error = null
        scope.launch {
            val found = locate(context)
            busy = false
            if (found != null) onPlace(found.latitude to found.longitude) else error = "Position introuvable. Activez la localisation, ou continuez sans elle."
        }
    }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { if (it.values.any { ok -> ok }) read() else error = "Sans votre accord, la demande part avec l'adresse seulement." }
    if (place != null) Panel(color = Color(0xFFF1F7D8)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(painterResource(R.drawable.ic_map_pin), contentDescription = null, tint = Feuille)
            Text("Position ajoutée", Modifier.weight(1f).padding(start = 12.dp), style = MaterialTheme.typography.labelLarge)
            Text("Retirer", Modifier.clickable { onPlace(null) }.padding(8.dp), color = Rouge, style = MaterialTheme.typography.labelLarge)
        }
    } else {
        SecondaryButton(if (busy) "Recherche de votre position…" else "Ajouter ma position actuelle", enabled = !busy) { if (canLocate(context)) read() else ask.launch(PLACE_PERMISSIONS) }
        Muted("Utile seulement si vous êtes sur le lieu de collecte. L'agent vous trouvera plus vite.")
    }
    ErrorText(error)
}

/** Réglages de l'appareil : notifications et langue. */
@Composable
fun DeviceSettings(vm: AppViewModel) {
    val context = LocalContext.current
    var on by remember { mutableStateOf(Reminders.enabled(context)) }
    val start: () -> Unit = { Reminders.start(context.applicationContext); on = true }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { if (it) start() else vm.message = "Les notifications sont bloquées. Autorisez-les dans les réglages du téléphone." }
    Panel {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(painterResource(R.drawable.ic_bell), contentDescription = null)
            Column(Modifier.weight(1f).padding(horizontal = 16.dp)) { Text("Me prévenir", style = MaterialTheme.typography.labelLarge); Muted("Même quand l'application est fermée, avec un court délai.") }
            val label = tr("Me prévenir")
            Switch(checked = on, modifier = Modifier.semantics { contentDescription = label }, onCheckedChange = { want ->
                if (!want) { Reminders.stop(context.applicationContext); on = false }
                else if (Reminders.allowed(context)) start() else ask.launch(Manifest.permission.POST_NOTIFICATIONS)
            })
        }
    }
}

@Composable
fun LanguageButton(modifier: Modifier = Modifier) {
    val context = LocalContext.current
    Row(modifier.clickable { Lang.change(context.applicationContext, !Lang.arabic); (context as? Activity)?.recreate() }.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(painterResource(R.drawable.ic_languages), contentDescription = null, tint = Feuille)
        // Le nom de chaque langue reste écrit dans cette langue.
        Text(if (Lang.arabic) "Français" else "العربية", Modifier.padding(start = 10.dp), color = Feuille, style = MaterialTheme.typography.labelLarge)
    }
}

/** Quartier, avec les noms déjà utilisés pour éviter les doublons. */
@Composable
fun DistrictInput(vm: AppViewModel, value: String, error: String?, onChange: (String) -> Unit) {
    val known = rememberResource { vm.api.districts() }.data.orEmpty().filter { it.contains(value.trim(), ignoreCase = true) && !it.equals(value.trim(), ignoreCase = true) }.take(6)
    Input(value, onChange, "Quartier (facultatif)", error, "Pour participer au classement des quartiers.")
    if (known.isNotEmpty()) Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) { known.forEach { name -> FilterChip(selected = false, onClick = { onChange(name) }, label = { Text(name) }) } }
}

@Composable
fun RankingScreen(vm: AppViewModel, onBack: () -> Unit, go: (String) -> Unit) {
    var by by rememberSaveable { mutableIntStateOf(0) }
    var period by rememberSaveable { mutableIntStateOf(0) }
    val resource = rememberResource(vm.revision, by, period) { vm.api.ranking(if (by == 0) "quartier" else "ecole", if (period == 0) "mois" else "tout") }
    Screen("Classement", onBack) {
        Muted("Seuls les kilos pesés et confirmés par un agent comptent.")
        TabRow(selectedTabIndex = by, containerColor = Brume) { listOf("Quartiers", "Écoles").forEachIndexed { i, label -> Tab(selected = by == i, onClick = { by = i }, text = { Text(label) }) } }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { listOf("Ce mois", "Depuis le début").forEachIndexed { i, label -> FilterChip(selected = period == i, onClick = { period = i }, label = { Text(label) }) } }
        ResourceView(resource) { r ->
            Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                if (by == 0 && !r.hasPlace) Panel(onClick = { go("profil/modifier") }, color = Color(0xFFF5FADC)) { Text("Indiquez votre quartier", style = MaterialTheme.typography.titleMedium); Muted("Vos prochaines collectes confirmées feront avancer votre quartier.") }
                if (r.items.isEmpty()) EmptyState("Pas encore de classement", if (by == 0) "Un quartier apparaît quand au moins deux participants ont une collecte confirmée." else "Une école apparaît après sa première collecte confirmée.")
                else Panel {
                    Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { Kompi("saut", 140) }
                    r.items.forEach { RankRow(it, r.items.first().kg) }
                }
            }
        }
    }
}

@Composable
private fun RankRow(r: Rank, best: Double) = Row(Modifier.fillMaxWidth().background(if (r.mine) Color(0xFFF1F7D8) else Color.Transparent, RoundedCornerShape(16.dp)).padding(horizontal = 8.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
    val tone = when (r.rank) { 1 -> Pousse; 2 -> Color(0xFFB9DCC4); 3 -> Color(0xFFECD7C2); else -> Color(0xFFE6EAE5) }
    Box(Modifier.size(38.dp).background(tone, CircleShape), contentAlignment = Alignment.Center) { Text(r.rank.toString(), style = MaterialTheme.typography.titleMedium, color = Nuit) }
    Column(Modifier.weight(1f).padding(horizontal = 12.dp)) {
        Text(r.name, style = MaterialTheme.typography.labelLarge); Muted(plural(r.people, "participant"))
        Box(Modifier.padding(top = 5.dp).fillMaxWidth().height(7.dp).background(Color(0xFFEDF2E8), CircleShape)) { Box(Modifier.fillMaxWidth((r.kg / best).toFloat().coerceIn(0.03f, 1f)).height(7.dp).background(Feuille, CircleShape)) }
    }
    Text(formatKg(r.kg), style = MaterialTheme.typography.titleMedium)
}
