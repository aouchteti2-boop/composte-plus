package tn.composteplus.app.ui

import android.graphics.BitmapFactory
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import tn.composteplus.app.AppViewModel
import tn.composteplus.app.data.ApiException
import tn.composteplus.app.data.Category
import tn.composteplus.app.data.DECLARATION_STATUS
import tn.composteplus.app.data.Declaration
import tn.composteplus.app.data.DeclarationBody
import tn.composteplus.app.data.Page
import tn.composteplus.app.data.User
import tn.composteplus.app.data.apiCall
import tn.composteplus.app.data.formatDate
import tn.composteplus.app.data.formatKg
import tn.composteplus.app.data.formatNumber
import tn.composteplus.app.data.newPhotoUri
import tn.composteplus.app.data.orThrow
import tn.composteplus.app.data.parseKg
import tn.composteplus.app.data.photoPart
import tn.composteplus.app.data.reference
import tn.composteplus.app.data.today

/** Liste paginée : la page suivante s'ajoute à la demande. */
@Composable
fun <T> PagedList(vm: AppViewModel, key: Any?, empty: @Composable () -> Unit, load: suspend (Int) -> Page<T>, card: @Composable (T) -> Unit) {
    var pages by remember(key) { mutableIntStateOf(1) }
    val resource = rememberResource(vm.revision, key, pages) {
        // Recharge toutes les pages visibles, pour qu'une modification n'entraîne ni doublon ni oubli.
        val all = (1..pages).map { load(it) }
        all.flatMap { it.items } to all.last().total
    }
    ResourceView(resource) { (list, total) ->
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (list.isEmpty()) item { empty() }
            items(list) { card(it) }
            if (list.size < total) item { SecondaryButton("Afficher la suite") { pages++ } }
        }
    }
}

@Composable
fun DeclarationsScreen(vm: AppViewModel, go: (String) -> Unit) {
    Column(Modifier.fillMaxSize()) {
        ScreenTitle("Déclarations", action = { Bell(vm, go) })
        PagedList(vm, Unit, { EmptyState("Aucune déclaration", "Indiquez ce que vous avez à composter : quelques kilos suffisent.") }, { vm.api.declarations(it) }) { d: Declaration ->
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) { DeclarationCard(d) { go("declaration/${d.id}") } }
        }
    }
}

@Composable
fun DeclarationCard(d: Declaration, onClick: (() -> Unit)? = null) = Panel(onClick = onClick) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(d.category, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
        StatusTag(d.status, DECLARATION_STATUS)
    }
    Text(if (d.collectedKg != null) "${formatKg(d.collectedKg)} collectés" else "${formatKg(d.estimatedKg)} estimés")
    Muted("${reference("DEC", d.id)}, le ${formatDate(d.createdAt)}")
}

@Composable
fun DeclarationScreen(vm: AppViewModel, id: Int, onBack: () -> Unit, go: (String) -> Unit) {
    val resource = rememberResource(vm.revision, id) { vm.api.declaration(id) }
    val (state, submit) = rememberSubmitter()
    var cancel by remember { mutableStateOf(false) }
    Screen(reference("DEC", id), onBack) {
        ResourceView(resource) { d ->
            Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                Row { StatusTag(d.status, DECLARATION_STATUS) }
                if (d.rejectionReason != null) Panel(color = Color(0xFFF9DFDB)) { Text("Motif du rejet", style = MaterialTheme.typography.labelLarge); Text(d.rejectionReason) }
                Panel {
                    Fact("Catégorie", d.category); Fact("Quantité estimée", formatKg(d.estimatedKg)); Fact("Quantité collectée", if (d.collectedKg == null) "Non confirmée" else formatKg(d.collectedKg))
                    Fact("Date souhaitée", formatDate(d.preferredDate)); Fact("Adresse", d.address); Fact("Déclarée le", formatDate(d.createdAt))
                    if (d.description.isNotBlank()) Fact("Description", d.description); if (d.extraInfo.isNotBlank()) Fact("Informations", d.extraInfo)
                }
                if (d.hasPhoto) RemotePhoto(vm, d.id)
                ErrorText(state.error)
                if (d.requestId != null) SecondaryButton("Voir la collecte") { go("collecte/${d.requestId}") }
                if (d.editable) {
                    PrimaryButton("Demander la collecte") { go("nouvelle-collecte?declaration=${d.id}") }
                    SecondaryButton("Modifier") { go("declaration/${d.id}/modifier") }
                    SecondaryButton("Annuler la déclaration", enabled = !state.busy) { cancel = true }
                }
            }
        }
    }
    if (cancel) ConfirmDialog("Annuler la déclaration ?", "Elle restera dans votre historique mais ne pourra plus être collectée.", "Annuler la déclaration", { cancel = false }) {
        submit { vm.api.cancelDeclaration(id); vm.changed("Déclaration annulée.") }
    }
}

@Composable
private fun RemotePhoto(vm: AppViewModel, id: Int) {
    val photo = rememberResource(vm.revision, id) { vm.api.photo(id).bytes().let { BitmapFactory.decodeByteArray(it, 0, it.size) } }
    photo.data?.let { Image(it.asImageBitmap(), "Photo jointe à la déclaration", Modifier.fillMaxWidth().heightIn(max = 280.dp), contentScale = ContentScale.Fit) }
    if (photo.error != null) Muted("La photo n'a pas pu être chargée.")
}

@Composable
fun DeclarationFormScreen(vm: AppViewModel, user: User, id: Int?, onBack: () -> Unit, onSaved: (Int) -> Unit) {
    val categories = rememberResource { vm.api.categories() }
    val existing = rememberResource(id) { if (id == null) null to true else vm.api.declaration(id) to true }
    Screen(if (id == null) "Déclarer des déchets" else "Modifier la déclaration", onBack) {
        ResourceView(categories) { list -> ResourceView(existing) { (d, _) -> DeclarationForm(vm, user, d, list, onSaved) } }
    }
}

@Composable
private fun DeclarationForm(vm: AppViewModel, user: User, initial: Declaration?, categories: List<Category>, onSaved: (Int) -> Unit) {
    val context = LocalContext.current
    var category by rememberSaveable { mutableStateOf(initial?.categoryId) }
    var quantity by rememberSaveable { mutableStateOf(initial?.let { formatNumber(it.estimatedKg).filterNot(Char::isWhitespace) }.orEmpty()) }
    var address by rememberSaveable { mutableStateOf(initial?.address ?: user.address) }
    var date by rememberSaveable { mutableStateOf(initial?.preferredDate ?: today().plusDays(1).toString()) }
    var description by rememberSaveable { mutableStateOf(initial?.description.orEmpty()) }
    var extra by rememberSaveable { mutableStateOf(initial?.extraInfo.orEmpty()) }
    var photo by rememberSaveable { mutableStateOf<Uri?>(null) }
    var pending by rememberSaveable { mutableStateOf<Uri?>(null) }
    // Si la photo échoue après la création, un nouvel essai ne doit pas créer une seconde déclaration.
    var savedId by rememberSaveable { mutableStateOf(initial?.id) }
    var checked by rememberSaveable { mutableStateOf(false) }
    val (state, submit) = rememberSubmitter()
    val gallery = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri -> if (uri != null) photo = uri }
    val camera = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok -> if (ok) photo = pending }
    val kg = parseKg(quantity)
    val selected = categories.firstOrNull { it.id == category }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Panel(color = Color(0xFFFDEFC6)) {
            Text("À ne pas déclarer", style = MaterialTheme.typography.labelLarge)
            Text("Viande, poisson, produits laitiers, huiles, plastique, verre, métal et plantes traitées.", style = MaterialTheme.typography.bodyMedium)
        }
        Choice(category, categories.map { it.id to it.label }, "Catégorie", state.fields["category_id"] ?: "Choisissez une catégorie.".takeIf { checked && category == null }, selected?.guidance) { category = it }
        Input(quantity, { quantity = it }, "Quantité estimée (kg)", state.fields["estimated_kg"] ?: "Saisissez un nombre supérieur à 0, avec deux décimales au plus.".takeIf { checked && kg == null }, "L'agent pèsera la quantité réelle.", KeyboardType.Decimal)
        Input(address, { address = it }, "Adresse de collecte", state.fields["address"] ?: "Saisissez une adresse.".takeIf { checked && address.isBlank() })
        DateInput(date, "Date souhaitée", state.fields["preferred_date"]) { date = it }
        Input(description, { description = it }, "Description (facultatif)", state.fields["description"], lines = 2)
        Input(extra, { extra = it }, "Informations pour l'agent (facultatif)", state.fields["extra_info"], "Étage, portail, horaires…", lines = 2)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            SecondaryButton("Prendre une photo", modifier = Modifier.weight(1f)) { val uri = newPhotoUri(context); pending = uri; camera.launch(uri) }
            SecondaryButton("Galerie", modifier = Modifier.weight(1f)) { gallery.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }
        }
        if (photo != null) Muted("Photo prête à être envoyée.") else if (initial?.hasPhoto == true) Muted("Une photo est déjà jointe. En choisir une autre la remplacera.")
        ErrorText(state.error)
        PrimaryButton(if (initial == null) "Enregistrer la déclaration" else "Enregistrer les modifications", state.busy) {
            checked = true
            val chosen = category
            if (chosen != null && kg != null && address.isNotBlank()) submit {
                val body = DeclarationBody(chosen, kg, description.trim(), address.trim(), date, extra.trim())
                val current = savedId
                val saved = if (current == null) vm.api.createDeclaration(body) else vm.api.updateDeclaration(current, body)
                savedId = saved.id
                photo?.let { uri ->
                    try { apiCall { vm.api.uploadPhoto(saved.id, photoPart(context, uri)).orThrow() } } catch (e: ApiException) {
                        throw ApiException("Déclaration enregistrée, mais la photo n'a pas été envoyée. ${e.message}", e.status)
                    }
                }
                vm.changed(if (initial == null) "Déclaration enregistrée." else "Déclaration modifiée.")
                onSaved(saved.id)
            }
        }
    }
}
