package tn.composteplus.app.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.ui.Alignment
import androidx.compose.ui.res.painterResource
import tn.composteplus.app.R
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import tn.composteplus.app.AppViewModel
import tn.composteplus.app.data.ARTICLE_SECTIONS
import tn.composteplus.app.data.Article
import tn.composteplus.app.data.PasswordBody
import tn.composteplus.app.data.ProfileBody
import tn.composteplus.app.data.ReadBody
import tn.composteplus.app.data.USER_TYPES
import tn.composteplus.app.data.User
import tn.composteplus.app.data.formatDateTime
import tn.composteplus.app.data.isValidPassword
import tn.composteplus.app.data.orThrow

// ---------- Contenu éducatif ----------
@Composable
fun ArticleCard(a: Article, onClick: () -> Unit) = Panel(onClick = onClick) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        SectionTile(a.section, 52)
        Column(Modifier.weight(1f).padding(start = 14.dp)) { Text(a.title, style = MaterialTheme.typography.titleMedium); Muted(a.summary) }
    }
}

@Composable
fun ArticlesScreen(vm: AppViewModel, go: (String) -> Unit) {
    val resource = rememberResource(vm.revision) { vm.api.articles() }
    Screen("Apprendre", action = { Bell(vm, go = go) }) {
        ResourceView(resource) { list ->
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (list.isEmpty()) EmptyState("Aucun article", "Les conseils sur le tri et le compostage apparaîtront ici.")
                list.groupBy { it.section }.forEach { (section, articles) ->
                    Text(ARTICLE_SECTIONS[section] ?: section, Modifier.padding(top = 6.dp), style = MaterialTheme.typography.labelLarge, color = Feuille)
                    articles.forEach { ArticleCard(it) { go("article/${it.id}") } }
                }
            }
        }
    }
}

@Composable
fun ArticleScreen(vm: AppViewModel, id: Int, onBack: () -> Unit) {
    // Sans clé de révision : chaque ouverture ne compte que pour une consultation.
    val resource = rememberResource(id) { vm.api.article(id) }
    Screen(resource.data?.let { ARTICLE_SECTIONS[it.section] } ?: "Article", onBack) {
        ResourceView(resource) { a ->
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                SectionTile(a.section, 68)
                Text(a.title, style = MaterialTheme.typography.headlineMedium)
                a.content.orEmpty().lines().forEach { line ->
                    when {
                        line.isBlank() -> Unit
                        line.startsWith("- ") -> Row(Modifier.padding(start = 6.dp)) { Text("•", Modifier.padding(end = 10.dp), color = Feuille); Text(line.drop(2), style = MaterialTheme.typography.bodyLarge) }
                        else -> Text(line, style = MaterialTheme.typography.bodyLarge)
                    }
                }
            }
        }
    }
}

// ---------- Notifications ----------
@Composable
fun NotificationsScreen(vm: AppViewModel, producer: Boolean, onBack: () -> Unit, go: (String) -> Unit) {
    var pages by remember { mutableIntStateOf(1) }
    val resource = rememberResource(vm.revision, pages) { val all = (1..pages).map { vm.api.notifications(it) }; all.flatMap { it.items } to all.last() }
    val (state, submit) = rememberSubmitter()
    Screen("Notifications", onBack) {
        ErrorText(state.error)
        ResourceView(resource) { (list, last) ->
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (list.isEmpty()) EmptyState("Aucune notification", "Le suivi de vos déclarations et de vos collectes apparaîtra ici.")
                if (last.unread > 0) TextButton(onClick = { submit { vm.api.markRead(ReadBody()).orThrow(); vm.changed() } }) { Text("Tout marquer comme lu") }
                list.forEach { n ->
                    val target = if (!producer || n.entityId == null) null else when (n.entityType) { "declaration" -> "declaration/${n.entityId}"; "collection" -> "collecte/${n.entityId}"; else -> null }
                    val open: () -> Unit = { submit { if (n.readAt == null) { vm.api.markRead(ReadBody(listOf(n.id))).orThrow(); vm.changed() }; if (target != null) go(target) } }
                    Panel(onClick = open.takeIf { target != null || n.readAt == null }, color = if (n.readAt == null) Color(0xFFF1F7D8) else Color.White) {
                        Text(n.title, style = MaterialTheme.typography.labelLarge); Text(n.message, style = MaterialTheme.typography.bodyMedium); Muted(formatDateTime(n.createdAt))
                    }
                }
                if (list.size < last.total) SecondaryButton("Afficher la suite") { pages++ }
            }
        }
    }
}

// ---------- Profil ----------
@Composable
fun ProfileScreen(vm: AppViewModel, user: User, go: (String) -> Unit) {
    var leave by remember { mutableStateOf(false) }
    Screen("Profil", action = { Bell(vm, go = go) }) {
        Panel {
            Row(Modifier.padding(bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) { Avatar(user.fullName, 64); Column(Modifier.padding(start = 14.dp)) { Text(user.fullName, style = MaterialTheme.typography.titleLarge); Muted(USER_TYPES[user.userType]?.substringBefore(" (") ?: user.roleLabel) } }
            if (user.organization != null) Fact("Établissement", user.organization)
            Fact("E-mail", user.email); Fact("Téléphone", user.phone); Fact("Adresse", user.address)
            if (!user.district.isNullOrBlank()) Fact("Quartier", user.district)
        }
        DeviceSettings(vm)
        Surface(shape = RoundedCornerShape(22.dp), color = Color.White) {
            Column {
                if (user.role == "PRODUCTEUR") MenuRow(R.drawable.ic_scale, "Voir ma contribution") { go("contribution") }
                if (user.role == "PRODUCTEUR") MenuRow(R.drawable.ic_trophy, "Classement des quartiers") { go("classement") }
                MenuRow(R.drawable.ic_pencil, "Modifier mes informations") { go("profil/modifier") }
                MenuRow(R.drawable.ic_lock, "Modifier mon mot de passe") { go("profil/mot-de-passe") }
                MenuRow(R.drawable.ic_log_out, "Se déconnecter", Rouge) { leave = true }
            }
        }
        LanguageButton()
    }
    if (leave) ConfirmDialog("Se déconnecter ?", "Vous devrez saisir votre mot de passe pour revenir.", "Se déconnecter", { leave = false }) { vm.signOut() }
}

@Composable
private fun MenuRow(icon: Int, label: String, tint: Color = Encre, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(onClick = onClick).padding(horizontal = 18.dp, vertical = 17.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(painterResource(icon), contentDescription = null, tint = tint)
        Text(label, Modifier.weight(1f).padding(start = 16.dp), color = tint, style = MaterialTheme.typography.labelLarge)
        Icon(painterResource(R.drawable.ic_chevron_right), contentDescription = null, tint = Gris)
    }
}

@Composable
fun ProfileFormScreen(vm: AppViewModel, user: User, onBack: () -> Unit) {
    var name by rememberSaveable { mutableStateOf(user.fullName) }
    var phone by rememberSaveable { mutableStateOf(user.phone) }
    var address by rememberSaveable { mutableStateOf(user.address) }
    var district by rememberSaveable { mutableStateOf(user.district.orEmpty()) }
    val (state, submit) = rememberSubmitter()
    Screen("Mes informations", onBack) {
        Input(name, { name = it }, "Nom complet", state.fields["full_name"])
        Input(phone, { phone = it }, "Téléphone", state.fields["phone"], keyboard = KeyboardType.Phone)
        Input(address, { address = it }, "Adresse", state.fields["address"])
        if (user.role == "PRODUCTEUR") DistrictInput(vm, district, state.fields["district"]) { district = it }
        if (state.fields.isEmpty()) ErrorText(state.error)
        PrimaryButton("Enregistrer", state.busy) { submit { vm.updateUser(vm.api.updateProfile(ProfileBody(name.trim(), phone.trim(), address.trim(), district.trim()))); vm.changed("Profil modifié."); onBack() } }
    }
}

@Composable
fun PasswordScreen(vm: AppViewModel, onBack: () -> Unit) {
    var current by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    val (state, submit) = rememberSubmitter()
    Screen("Mot de passe", onBack) {
        Muted("Vos autres appareils seront déconnectés.")
        Input(current, { current = it }, "Mot de passe actuel", state.fields["current_password"], password = true)
        Input(password, { password = it }, "Nouveau mot de passe", state.fields["password"], "Au moins 8 caractères, avec une lettre et un chiffre.", password = true)
        if (state.fields.isEmpty()) ErrorText(state.error)
        PrimaryButton("Modifier le mot de passe", state.busy, current.isNotEmpty() && isValidPassword(password)) { submit { vm.message = vm.api.changePassword(PasswordBody(current, password)).message; onBack() } }
    }
}
