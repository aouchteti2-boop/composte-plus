package tn.composteplus.app.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import tn.composteplus.app.AppViewModel
import tn.composteplus.app.data.Article
import tn.composteplus.app.data.COLLECTION_STATUS
import tn.composteplus.app.data.CollectionRequest
import tn.composteplus.app.data.CompostStock
import tn.composteplus.app.data.Contribution
import tn.composteplus.app.data.ReceivedCompost
import tn.composteplus.app.data.USER_TYPES
import tn.composteplus.app.data.User
import tn.composteplus.app.data.formatDate
import tn.composteplus.app.data.formatKg
import tn.composteplus.app.data.plural
import tn.composteplus.app.data.reference

private class HomeData(val contribution: Contribution, val open: List<CollectionRequest>, val articles: List<Article>)

@Composable
fun Bell(vm: AppViewModel, go: (String) -> Unit) {
    IconButton(onClick = { go("notifications") }) {
        BadgedBox(badge = { if (vm.unread > 0) Badge { Text(if (vm.unread > 99) "99+" else vm.unread.toString()) } }) {
            Icon(Icons.Outlined.Notifications, contentDescription = "Notifications, ${vm.unread} non lues")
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

@Composable
fun MatterPath(c: Contribution) {
    val max = maxOf(c.declaredKg, c.collectedKg, c.processedKg, 1.0)
    Surface(shape = RoundedCornerShape(16.dp), color = Color.White, modifier = Modifier.fillMaxWidth()) {
        Column {
            Stratum("Déclaré", "Vos estimations", formatKg(c.declaredKg), (c.declaredKg / max).toFloat(), Color(0xFFF4F7DF), Color(0xFF9DB52F))
            Stratum("Collecté", "Pesé et confirmé par l'agent", formatKg(c.collectedKg), (c.collectedKg / max).toFloat(), Color(0xFFDCEBD9), Color(0xFF0F7A4F))
            Stratum("Traité", "Entré en compostage", formatKg(c.processedKg), (c.processedKg / max).toFloat(), Color(0xFFDCCDB6), Color(0xFF7B5A2C))
        }
    }
}

@Composable
fun HomeScreen(vm: AppViewModel, user: User, go: (String) -> Unit) {
    val resource = rememberResource(vm.revision) { HomeData(vm.api.contribution(), vm.api.collections(1, true, 3).items, vm.api.articles()) }
    Screen("Bonjour ${user.fullName.substringBefore(' ')}", action = { Bell(vm, go) }) {
        Muted(listOfNotNull(user.organization ?: USER_TYPES[user.userType], user.address).joinToString(", "))
        PrimaryButton("Déclarer des déchets") { go("nouvelle-declaration") }
        ResourceView(resource) { d ->
            Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                Section("Votre contribution", "Détails") { go("contribution") }
                MatterPath(d.contribution)
                Section("Vos collectes", "Tout voir") { go("collectes") }
                if (d.contribution.requests == 0) Panel { Text("Aucune demande pour le moment", style = MaterialTheme.typography.labelLarge); Muted("Déclarez vos déchets, puis demandez leur collecte.") }
                else Panel {
                    COLLECTION_STATUS.keys.forEach { s ->
                        val n = d.contribution.byStatus.firstOrNull { it.status == s }?.n ?: 0
                        if (n > 0) Row(Modifier.fillMaxWidth().padding(vertical = 2.dp), horizontalArrangement = Arrangement.SpaceBetween) { StatusTag(s, COLLECTION_STATUS); Text(n.toString(), style = MaterialTheme.typography.labelLarge) }
                    }
                }
                d.open.forEach { CollectionCard(it) { go("collecte/${it.id}") } }
                if (d.articles.isNotEmpty()) {
                    Section("Apprendre", "Tout voir") { go("articles") }
                    d.articles.take(2).forEach { ArticleCard(it) { go("article/${it.id}") } }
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
                MatterPath(c)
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
    Screen("Bonjour ${user.fullName.substringBefore(' ')}", action = { Bell(vm, go) }) {
        ResourceView(resource) { d ->
            Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                Section("Compost disponible")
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
