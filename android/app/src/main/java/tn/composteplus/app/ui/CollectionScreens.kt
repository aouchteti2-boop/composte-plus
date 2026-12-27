package tn.composteplus.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Checkbox
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import tn.composteplus.app.AppViewModel
import tn.composteplus.app.Party
import tn.composteplus.app.data.COLLECTION_STATUS
import tn.composteplus.app.data.CollectionBody
import tn.composteplus.app.data.CollectionRequest
import tn.composteplus.app.data.Declaration
import tn.composteplus.app.data.User
import tn.composteplus.app.data.formatDate
import tn.composteplus.app.data.formatDateTime
import tn.composteplus.app.data.formatKg
import tn.composteplus.app.data.plural
import tn.composteplus.app.data.reference
import tn.composteplus.app.data.today

@Composable
fun CollectionCard(c: CollectionRequest, onClick: () -> Unit) = Panel(onClick = onClick) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(reference("COL", c.id), Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
        StatusTag(c.status, COLLECTION_STATUS)
    }
    Text(when {
        c.collectedOn != null -> "${formatKg(c.collectedKg)} collectés le ${formatDate(c.collectedOn)}"
        c.scheduledOn != null && c.status != "ANNULEE" -> "Prévue le ${formatDate(c.scheduledOn)}"
        else -> "Souhaitée le ${formatDate(c.preferredDate)}"
    })
    Muted("${plural(c.declarationsCount, "déclaration")}, ${formatKg(c.estimatedKg)} estimés")
    CollectionProgress(c.status)
}

@Composable
fun CollectionsScreen(vm: AppViewModel, go: (String) -> Unit) {
    var tab by rememberSaveable { mutableIntStateOf(0) }
    Box(Modifier.fillMaxSize()) { Column(Modifier.fillMaxSize()) {
        ScreenTitle("Collectes", action = { Bell(vm, go = go) })
        TabRow(selectedTabIndex = tab, modifier = Modifier.padding(bottom = 14.dp), containerColor = Brume) {
            Tab(selected = tab == 0, onClick = { tab = 0 }, text = { Text("En cours") })
            Tab(selected = tab == 1, onClick = { tab = 1 }, text = { Text("Historique complet") })
        }
        PagedList(vm, tab, { EmptyState(if (tab == 0) "Aucune collecte en cours" else "Aucune demande", "Demandez la collecte des déchets que vous avez déclarés.") }, { vm.api.collections(it, if (tab == 0) true else null) }) { c: CollectionRequest ->
            CollectionCard(c) { go("collecte/${c.id}") }
        }
    }
        AddButton("Demander", Modifier.align(Alignment.BottomEnd)) { go("nouvelle-collecte") }
    }
}

@Composable
fun CollectionScreen(vm: AppViewModel, id: Int, onBack: () -> Unit, go: (String) -> Unit) {
    val resource = rememberResource(vm.revision, id) { vm.api.collection(id) }
    val (state, submit) = rememberSubmitter()
    var cancel by remember { mutableStateOf(false) }
    Screen(reference("COL", id), onBack) {
        ResourceView(resource) { c ->
            Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                Panel { Row { StatusTag(c.status, COLLECTION_STATUS) }; CollectionProgress(c.status) }
                Panel {
                    if (c.collectedOn != null) { Fact("Quantité collectée", formatKg(c.collectedKg)); Fact("Collectée le", formatDate(c.collectedOn)) }
                    else { Fact("Date souhaitée", formatDate(c.preferredDate)); Fact("Date prévue", c.scheduledOn?.let(::formatDate) ?: "À confirmer") }
                    Fact("Adresse", c.address); Fact("Agent", c.collector ?: "À désigner")
                    if (c.centre != null) Fact("Centre de compostage", c.centre)
                    if (!c.closingReason.isNullOrBlank()) Fact("Motif", c.closingReason)
                }
                Text("Déchets", style = MaterialTheme.typography.titleMedium)
                Panel {
                    c.items.orEmpty().forEachIndexed { i, item ->
                        if (i > 0) HorizontalDivider()
                        Fact(item.category, if (item.collectedKg != null) "${formatKg(item.collectedKg)} sur ${formatKg(item.estimatedKg)}" else "${formatKg(item.estimatedKg)} estimés")
                    }
                }
                Text("Suivi", style = MaterialTheme.typography.titleMedium)
                Panel {
                    c.history.orEmpty().asReversed().forEach { h ->
                        Row(Modifier.padding(vertical = 5.dp)) {
                            Box(Modifier.padding(top = 6.dp, end = 12.dp).size(10.dp).background(Feuille, CircleShape))
                            Column { Text(COLLECTION_STATUS[h.status] ?: h.status, style = MaterialTheme.typography.labelLarge); Muted(formatDateTime(h.createdAt)); if (h.comment.isNotBlank()) Text(h.comment, style = MaterialTheme.typography.bodyMedium) }
                        }
                    }
                }
                if (c.status in listOf("ACCEPTEE", "PLANIFIEE", "EN_COURS")) Panel {
                    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        QrCode("${vm.app.siteUrl}/collectes/${c.id}")
                        Text("Montrez ce code à l'agent", style = MaterialTheme.typography.titleMedium)
                        Muted("Il ouvrira directement votre demande.")
                    }
                }
                ErrorText(state.error)
                if (c.cancellable) SecondaryButton("Annuler la demande", enabled = !state.busy) { cancel = true }
                if (c.status == "COLLECTEE") SecondaryButton("Voir ma contribution") { go("contribution") }
            }
        }
    }
    if (cancel) ConfirmDialog("Annuler la demande ?", "Vos déclarations resteront disponibles pour une nouvelle demande.", "Annuler la demande", { cancel = false }) {
        submit { vm.api.cancelCollection(id); vm.changed("Demande annulée.") }
    }
}

@Composable
fun CollectionFormScreen(vm: AppViewModel, user: User, declarationId: Int, onBack: () -> Unit, onSaved: (Int) -> Unit) {
    val available = rememberResource(vm.revision) { vm.api.declarations(1, true, 50).items }
    Screen("Demander une collecte", onBack) { ResourceView(available) { CollectionForm(vm, user, it, declarationId, onSaved) } }
}

@Composable
private fun CollectionForm(vm: AppViewModel, user: User, available: List<Declaration>, preselected: Int, onSaved: (Int) -> Unit) {
    val first = available.firstOrNull { it.id == preselected } ?: available.singleOrNull()
    var chosen by rememberSaveable { mutableStateOf(listOfNotNull(first?.id)) }
    var address by rememberSaveable { mutableStateOf(first?.address ?: user.address) }
    var date by rememberSaveable { mutableStateOf(first?.preferredDate?.takeIf { it > today().toString() } ?: today().plusDays(1).toString()) }
    var notes by rememberSaveable { mutableStateOf("") }
    var latitude by rememberSaveable { mutableStateOf<Double?>(null) }
    var longitude by rememberSaveable { mutableStateOf<Double?>(null) }
    val (state, submit) = rememberSubmitter()
    if (available.isEmpty()) { EmptyState("Aucun déchet à collecter", "Déclarez d'abord vos déchets, puis revenez demander leur collecte."); return }
    val selected = available.filter { it.id in chosen }
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Déclarations à collecter", style = MaterialTheme.typography.titleMedium)
        Panel {
            available.forEach { d ->
                val on = d.id in chosen
                Row(Modifier.fillMaxWidth().toggleable(value = on, role = Role.Checkbox) { chosen = if (on) chosen - d.id else chosen + d.id }.padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    CategoryTile(d.category)
                    Column(Modifier.weight(1f).padding(start = 12.dp)) { Text(d.category, style = MaterialTheme.typography.labelLarge); Muted("${formatKg(d.estimatedKg)}, ${reference("DEC", d.id)}") }
                    Checkbox(checked = on, onCheckedChange = null)
                }
            }
        }
        if (state.fields["declaration_ids"] != null) ErrorText(state.fields["declaration_ids"])
        Input(address, { address = it }, "Adresse de collecte", state.fields["address"], "Vérifiez qu'elle est exacte.")
        PlaceButton(latitude?.let { a -> longitude?.let { o -> a to o } }) { latitude = it?.first; longitude = it?.second }
        DateInput(date, "Date souhaitée", state.fields["preferred_date"]) { date = it }
        Input(notes, { notes = it }, "Informations pour l'agent (facultatif)", state.fields["notes"], lines = 2)
        if (state.fields.isEmpty()) ErrorText(state.error)
        PrimaryButton(if (selected.isEmpty()) "Sélectionnez une déclaration" else "Demander la collecte de ${formatKg(selected.sumOf { it.estimatedKg })}", state.busy, selected.isNotEmpty() && address.isNotBlank()) {
            submit { val c = vm.api.createCollection(CollectionBody(selected.map { it.id }, address.trim(), date, notes.trim(), latitude, longitude)); vm.changed(); vm.party = Party("salut", "Demande envoyée", "Vous serez averti dès que la date de collecte sera fixée."); onSaved(c.id) }
        }
    }
}
