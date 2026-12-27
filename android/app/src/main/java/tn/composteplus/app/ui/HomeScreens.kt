package tn.composteplus.app.ui

import android.app.Activity
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsTopHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.DisposableEffect
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextAlign
import androidx.core.view.WindowCompat
import tn.composteplus.app.R
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import tn.composteplus.app.data.tr
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import tn.composteplus.app.AppViewModel
import tn.composteplus.app.data.Article
import tn.composteplus.app.data.COLLECTION_STATUS
import tn.composteplus.app.data.CollectionRequest
import tn.composteplus.app.data.CompostStock
import tn.composteplus.app.data.KompiState
import tn.composteplus.app.data.Contribution
import tn.composteplus.app.data.ReceivedCompost
import tn.composteplus.app.data.USER_TYPES
import tn.composteplus.app.data.User
import tn.composteplus.app.data.formatDate
import tn.composteplus.app.data.formatKg
import tn.composteplus.app.data.plural
import tn.composteplus.app.data.reference

private class HomeData(val kompi: KompiState, val contribution: Contribution, val open: List<CollectionRequest>, val articles: List<Article>)

@Composable
fun Bell(vm: AppViewModel, tint: Color = Encre, go: (String) -> Unit) {
    IconButton(onClick = { go("notifications") }) {
        BadgedBox(badge = { if (vm.unread > 0) Badge { Text(if (vm.unread > 99) "99+" else vm.unread.toString()) } }) {
            Icon(painterResource(R.drawable.ic_bell), tint = tint, contentDescription = tr("Notifications, ${vm.unread} non lues"))
        }
    }
}

@Composable
private fun Section(title: String, link: String? = null, onLink: () -> Unit = {}) {
    Row(Modifier.fillMaxWidth().padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(title, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
        if (link != null) TextButton(onClick = onLink) { Text(link) }
    }
}

/** Page défilante dont la barre d'état reste sombre, pour que l'heure reste lisible. */
@Composable
private fun HeroPage(content: @Composable ColumnScope.() -> Unit) {
    Box(Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), content = content)
        Spacer(Modifier.fillMaxWidth().windowInsetsTopHeight(WindowInsets.statusBars).background(Nuit))
    }
}

/** Bandeau sombre qui monte sous la barre d'état. */
@Composable
private fun Hero(vm: AppViewModel, user: User, go: (String) -> Unit, content: @Composable ColumnScope.() -> Unit) {
    val view = LocalView.current
    DisposableEffect(view) {
        val controller = (view.context as? Activity)?.window?.let { WindowCompat.getInsetsController(it, view) }
        controller?.isAppearanceLightStatusBars = false
        onDispose { controller?.isAppearanceLightStatusBars = true }
    }
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(bottomStart = 34.dp, bottomEnd = 34.dp)).background(Nuit).statusBarsPadding().padding(20.dp), verticalArrangement = Arrangement.spacedBy(20.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Avatar(user.fullName)
            Column(Modifier.weight(1f).padding(start = 12.dp)) {
                Text("Bonjour ${user.fullName.substringBefore(' ')}", color = Color.White, style = MaterialTheme.typography.titleLarge)
                Text(user.organization ?: USER_TYPES[user.userType]?.substringBefore(" (") ?: user.roleLabel, color = Color(0xFFA9C3B2), style = MaterialTheme.typography.bodyMedium)
            }
            Bell(vm, Color.White, go)
        }
        content()
    }
}

@Composable
private fun QuickAction(icon: Int, label: String, background: Color, tint: Color, modifier: Modifier, onClick: () -> Unit) {
    Surface(modifier.clip(RoundedCornerShape(20.dp)).clickable(onClick = onClick), color = Color.White, shape = RoundedCornerShape(20.dp)) {
        Column(Modifier.padding(vertical = 14.dp, horizontal = 6.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
            IconTile(icon, background, tint, 48)
            Text(label, style = MaterialTheme.typography.labelLarge, textAlign = TextAlign.Center)
        }
    }
}

@Composable
fun HomeScreen(vm: AppViewModel, user: User, go: (String) -> Unit) {
    val resource = rememberResource(vm.revision) { HomeData(vm.api.kompi(), vm.api.contribution(), vm.api.collections(1, true, 3).items, vm.api.articles()) }
    HeroPage {
        Hero(vm, user, go) {
            val d = resource.data
            if (d != null) Column(Modifier.clickable(onClickLabel = tr("Voir votre contribution")) { go("contribution") }) { MatterFlow(d.contribution) }
        }
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                QuickAction(R.drawable.ic_plus, "Déclarer", Pousse, Nuit, Modifier.weight(1f)) { go("nouvelle-declaration") }
                QuickAction(R.drawable.ic_truck, "Collecter", Color(0xFFDAEFDF), Color(0xFF14693F), Modifier.weight(1f)) { go("nouvelle-collecte") }
                QuickAction(R.drawable.ic_scale, "Contribution", Color(0xFFEADDD0), Color(0xFF6B431F), Modifier.weight(1f)) { go("contribution") }
            }
            ResourceView(resource) { d ->
                Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    KompiCard(vm, d.kompi, go)
                    Section("Vos collectes en cours", "Tout voir") { go("collectes") }
                    if (d.open.isEmpty()) Panel(onClick = { go("nouvelle-declaration") }) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            IconTile(R.drawable.ic_truck, Color(0xFFE7F1C0), Color(0xFF4D5F0C))
                            Column(Modifier.padding(start = 14.dp)) { Text("Rien à collecter", style = MaterialTheme.typography.labelLarge); Muted("Déclarez vos déchets, puis demandez leur collecte.") }
                        }
                    }
                    d.open.forEach { CollectionCard(it) { go("collecte/${it.id}") } }
                    if (d.contribution.requests > 0) Panel {
                        Text("Toutes vos demandes", style = MaterialTheme.typography.titleMedium)
                        COLLECTION_STATUS.keys.forEach { s ->
                            val n = d.contribution.byStatus.firstOrNull { it.status == s }?.n ?: 0
                            if (n > 0) Row(Modifier.fillMaxWidth().padding(vertical = 3.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) { StatusTag(s, COLLECTION_STATUS); Text(n.toString(), style = MaterialTheme.typography.titleMedium) }
                        }
                    }
                    Panel(onClick = { go("classement") }) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            IconTile(R.drawable.ic_trophy, Pousse, Nuit)
                            Column(Modifier.weight(1f).padding(start = 14.dp)) { Text("Classement des quartiers", style = MaterialTheme.typography.labelLarge); Muted("Chaque kilo confirmé fait avancer votre quartier.") }
                            Icon(painterResource(R.drawable.ic_chevron_right), contentDescription = null, tint = Gris)
                        }
                    }
                    if (d.articles.isNotEmpty()) {
                        Section("Apprendre", "Tout voir") { go("articles") }
                        d.articles.take(2).forEach { ArticleCard(it) { go("article/${it.id}") } }
                    }
                }
            }
        }
    }
}

@Composable
fun ContributionScreen(vm: AppViewModel, onBack: () -> Unit) {
    val resource = rememberResource(vm.revision) { vm.api.contribution() }
    Screen("Votre contribution", onBack) {
        ResourceView(resource) { c ->
            Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                Surface(shape = RoundedCornerShape(26.dp), color = Nuit) { MatterFlow(c, Modifier.padding(20.dp)) }
                Muted("Seules les quantités collectées et traitées sont vérifiées. Les quantités déclarées sont des estimations.")
                Panel { Fact("Déclarations", c.declarations.toString()); Fact("Demandes de collecte", c.requests.toString()); Fact("Collectes réalisées", c.completed.toString()) }
                Section("Historique")
                if (c.history.isEmpty()) EmptyState("Aucune collecte confirmée", "Votre historique commencera après la première collecte.")
                c.history.forEach { h ->
                    Panel {
                        Text("${reference("COL", h.requestId)}, le ${formatDate(h.collectedOn)}", style = MaterialTheme.typography.titleMedium)
                        Muted(h.centre)
                        HorizontalDivider(Modifier.padding(vertical = 4.dp))
                        Fact("Déclaré", formatKg(h.declaredKg)); Fact("Collecté", formatKg(h.collectedKg)); Fact("Traité", if (h.processedKg > 0) formatKg(h.processedKg) else "Pas encore")
                    }
                }
            }
        }
    }
}

private class CompostData(val stock: List<CompostStock>, val received: List<ReceivedCompost>)

/** Accueil des bénéficiaires : compost disponible et compost reçu. */
@Composable
fun CompostScreen(vm: AppViewModel, user: User, go: (String) -> Unit) {
    val resource = rememberResource(vm.revision) { CompostData(vm.api.compostAvailable(), vm.api.compostReceived()) }
    HeroPage {
        Hero(vm, user, go) {
            Column {
                Text("Compost disponible", color = Color(0xFFDCEBDF), style = MaterialTheme.typography.bodyMedium)
                Text(resource.data?.let { d -> formatKg(d.stock.sumOf { it.remainingKg }) } ?: "–", color = Pousse, style = MaterialTheme.typography.headlineMedium)
            }
        }
        ResourceView(resource) { d ->
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                Section("Par centre")
                if (d.stock.isEmpty()) EmptyState("Aucun compost disponible", "Les centres publient leur stock lorsqu'un lot est terminé.")
                d.stock.forEach { Panel { Text(it.centre, style = MaterialTheme.typography.titleMedium); Muted(it.address); Fact("Disponible", formatKg(it.remainingKg)); if (it.phone != null) Fact("Téléphone", it.phone) } }
                if (d.stock.isNotEmpty()) Muted("Contactez le centre pour convenir d'une remise.")
                Section("Compost reçu")
                if (d.received.isEmpty()) EmptyState("Rien pour le moment", "Les remises enregistrées à votre nom apparaîtront ici.")
                else Muted("${formatKg(d.received.sumOf { it.quantityKg })} en ${plural(d.received.size, "remise")}")
                d.received.forEach { Panel { Text(formatKg(it.quantityKg), style = MaterialTheme.typography.titleMedium); Muted("Le ${formatDate(it.distributedOn)}, ${it.centre}, lot ${it.reference}") } }
            }
        }
    }
}
