package tn.composteplus.app.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.BiasAlignment
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import tn.composteplus.app.R
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import tn.composteplus.app.AppViewModel
import tn.composteplus.app.BuildConfig
import tn.composteplus.app.data.EmailBody
import tn.composteplus.app.data.LoginBody
import tn.composteplus.app.data.ORGANIZATION_TYPES
import tn.composteplus.app.data.RegisterBody
import tn.composteplus.app.data.ResetBody
import tn.composteplus.app.data.USER_TYPES
import tn.composteplus.app.data.isValidPassword

private const val PASSWORD_HINT = "Au moins 8 caractères, avec une lettre et un chiffre."

@Composable
fun AuthFlow(vm: AppViewModel) {
    var step by rememberSaveable { mutableStateOf("connexion") }
    var email by rememberSaveable { mutableStateOf("") }
    BackHandler(enabled = step != "connexion") { step = "connexion" }
    when (step) {
        "inscription" -> RegisterScreen(vm) { step = "connexion" }
        "oubli" -> ForgotScreen(vm, email, onBack = { step = "connexion" }) { email = it; step = "code" }
        "code" -> ResetScreen(vm, email) { step = "connexion" }
        "serveur" -> ServerScreen(vm) { step = "connexion" }
        else -> LoginScreen(vm, email, { email = it }) { step = it }
    }
}

@Composable
private fun LoginScreen(vm: AppViewModel, email: String, onEmail: (String) -> Unit, go: (String) -> Unit) {
    var password by remember { mutableStateOf("") }
    val (state, submit) = rememberSubmitter()
    Column(Modifier.fillMaxSize().background(Color.White).imePadding().verticalScroll(rememberScrollState())) {
      Box(Modifier.fillMaxWidth().height(300.dp).clip(RoundedCornerShape(bottomStart = 36.dp, bottomEnd = 36.dp))) {
        Image(painterResource(R.drawable.soil), null, Modifier.fillMaxWidth(), contentScale = ContentScale.Crop, alignment = BiasAlignment(0f, -0.62f))
        Kompi("salut", 250, Modifier.align(Alignment.BottomCenter))
      }
      Column(Modifier.navigationBarsPadding().padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("COMPOSTE PLUS", style = MaterialTheme.typography.headlineMedium, color = Nuit)
        Text("Vos déchets d'aujourd'hui, la terre de demain.", style = MaterialTheme.typography.bodyLarge, color = Gris, modifier = Modifier.padding(bottom = 6.dp))
        Input(email, onEmail, "Adresse e-mail", state.fields["email"], keyboard = KeyboardType.Email)
        Input(password, { password = it }, "Mot de passe", state.fields["password"], password = true)
        if (state.fields.isEmpty()) ErrorText(state.error)
        PrimaryButton("Se connecter", state.busy, email.isNotBlank() && password.isNotEmpty()) { submit { vm.signIn(vm.api.login(LoginBody(email.trim(), password))) } }
        SecondaryButton("Créer un compte") { go("inscription") }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) { TextButton(onClick = { go("oubli") }) { Text("Mot de passe oublié ?") } }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) { LanguageButton() }
        if (BuildConfig.DEBUG) TextButton(onClick = { go("serveur") }) { Text("Version de développement : ${vm.app.serverUrl}") }
      }
    }
}

@Composable
private fun RegisterScreen(vm: AppViewModel, onBack: () -> Unit) {
    var type by rememberSaveable { mutableStateOf("CITOYEN") }
    var organization by rememberSaveable { mutableStateOf("") }
    var name by rememberSaveable { mutableStateOf("") }
    var email by rememberSaveable { mutableStateOf("") }
    var phone by rememberSaveable { mutableStateOf("") }
    var address by rememberSaveable { mutableStateOf("") }
    var district by rememberSaveable { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    val (state, submit) = rememberSubmitter()
    val withOrganization = type in ORGANIZATION_TYPES
    Screen("Créer un compte", onBack) {
        Choice(type, USER_TYPES.toList(), "Vous êtes", state.fields["user_type"]) { type = it }
        if (withOrganization) Input(organization, { organization = it }, "Nom de l'établissement", state.fields["organization_name"])
        Input(name, { name = it }, "Nom complet", state.fields["full_name"])
        Input(email, { email = it }, "Adresse e-mail", state.fields["email"], keyboard = KeyboardType.Email)
        Input(phone, { phone = it }, "Téléphone", state.fields["phone"], keyboard = KeyboardType.Phone)
        Input(address, { address = it }, "Adresse", state.fields["address"], "Utilisée par défaut pour vos collectes.")
        if (type != "AGRICULTEUR") Input(district, { district = it }, "Quartier (facultatif)", state.fields["district"], "Pour participer au classement des quartiers.")
        Input(password, { password = it }, "Mot de passe", state.fields["password"], PASSWORD_HINT, password = true)
        ErrorText(state.error)
        PrimaryButton("Créer mon compte", state.busy) {
            submit { vm.signIn(vm.api.register(RegisterBody(name.trim(), email.trim(), phone.trim(), password, type, address.trim(), district.trim().ifEmpty { null }, organization.trim().takeIf { withOrganization && it.isNotEmpty() }))) }
        }
    }
}

@Composable
private fun ForgotScreen(vm: AppViewModel, initial: String, onBack: () -> Unit, onSent: (String) -> Unit) {
    var email by rememberSaveable { mutableStateOf(initial) }
    val (state, submit) = rememberSubmitter()
    Screen("Mot de passe oublié", onBack) {
        Muted("Saisissez votre adresse e-mail pour recevoir un code de récupération.")
        Input(email, { email = it }, "Adresse e-mail", state.fields["email"], keyboard = KeyboardType.Email)
        if (state.fields.isEmpty()) ErrorText(state.error)
        PrimaryButton("Envoyer le code", state.busy, email.isNotBlank()) { submit { vm.message = vm.api.forgotPassword(EmailBody(email.trim())).message; onSent(email.trim()) } }
    }
}

@Composable
private fun ResetScreen(vm: AppViewModel, email: String, onDone: () -> Unit) {
    var code by rememberSaveable { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    val (state, submit) = rememberSubmitter()
    Screen("Nouveau mot de passe", onDone) {
        Muted("Saisissez le code à 6 chiffres envoyé à $email. Il est valable 15 minutes.")
        Input(code, { code = it.filter(Char::isDigit).take(6) }, "Code de récupération", state.fields["code"], keyboard = KeyboardType.Number)
        Input(password, { password = it }, "Nouveau mot de passe", state.fields["password"], PASSWORD_HINT, password = true)
        if (state.fields.isEmpty()) ErrorText(state.error)
        PrimaryButton("Modifier le mot de passe", state.busy, code.length == 6 && isValidPassword(password)) { submit { vm.message = vm.api.resetPassword(ResetBody(email, code, password)).message; onDone() } }
    }
}

/** Visible uniquement dans la version de développement. */
@Composable
private fun ServerScreen(vm: AppViewModel, onDone: () -> Unit) {
    var url by rememberSaveable { mutableStateOf(vm.app.serverUrl) }
    val valid = Regex("""https?://[^\s/]+(/\S*)?/api/?""").matches(url.trim())
    Screen("Adresse du serveur", onDone) {
        Muted("Sur un vrai téléphone, saisissez l'adresse de l'ordinateur sur le même réseau Wi-Fi, par exemple http://192.168.1.20:4000/api/.")
        Input(url, { url = it }, "Adresse de l'API", if (valid) null else "L'adresse doit commencer par http et finir par /api/.", keyboard = KeyboardType.Uri)
        PrimaryButton("Utiliser cette adresse", enabled = valid) { vm.app.changeServer(url.trim().trimEnd('/') + "/"); onDone() }
    }
}
