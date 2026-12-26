package tn.composteplus.app.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.MenuBook
import androidx.compose.material.icons.outlined.Grass
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.LocalShipping
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.Recycling
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.style.TextOverflow
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import tn.composteplus.app.AppViewModel
import tn.composteplus.app.SessionState
import tn.composteplus.app.data.User

private class Destination(val route: String, val label: String, val icon: ImageVector)

@Composable
fun App(vm: AppViewModel = viewModel()) {
    val snackbar = remember { SnackbarHostState() }
    LaunchedEffect(vm.message) {
        vm.message?.let { snackbar.showSnackbar(it); vm.message = null }
    }
    when (val state = vm.state) {
        SessionState.Loading -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
        is SessionState.Failed -> Box(Modifier.fillMaxSize().safeDrawingPadding(), contentAlignment = Alignment.Center) { ErrorState(state.message) { vm.restore() } }
        SessionState.SignedOut -> Scaffold(snackbarHost = { SnackbarHost(snackbar) }) { Box(Modifier.padding(it)) { AuthFlow(vm) } }
        is SessionState.SignedIn -> when (state.user.role) {
            "PRODUCTEUR", "BENEFICIAIRE" -> MainFlow(vm, state.user, snackbar)
            else -> Box(Modifier.fillMaxSize().safeDrawingPadding(), contentAlignment = Alignment.Center) {
                EmptyState("Votre espace est sur le web", "Les administrateurs, agents et gestionnaires utilisent l'application web avec le même compte.", "Se déconnecter") { vm.signOut() }
            }
        }
    }
}

@Composable
private fun MainFlow(vm: AppViewModel, user: User, snackbar: SnackbarHostState) {
    val nav = rememberNavController()
    val producer = user.role == "PRODUCTEUR"
    val tabs = remember(producer) {
        if (producer) listOf(
            Destination("accueil", "Accueil", Icons.Outlined.Home), Destination("declarations", "Déchets", Icons.Outlined.Recycling), Destination("collectes", "Collectes", Icons.Outlined.LocalShipping),
            Destination("articles", "Apprendre", Icons.AutoMirrored.Outlined.MenuBook), Destination("profil", "Profil", Icons.Outlined.Person),
        ) else listOf(Destination("compost", "Compost", Icons.Outlined.Grass), Destination("articles", "Apprendre", Icons.AutoMirrored.Outlined.MenuBook), Destination("profil", "Profil", Icons.Outlined.Person))
    }
    val entry by nav.currentBackStackEntryAsState()
    val route = entry?.destination?.route
    LaunchedEffect(route) { vm.refreshUnread() }
    Scaffold(
        snackbarHost = { SnackbarHost(snackbar) },
        bottomBar = {
            if (tabs.any { it.route == route }) NavigationBar {
                tabs.forEach { tab ->
                    NavigationBarItem(
                        selected = route == tab.route, onClick = { nav.openTab(tab.route) }, icon = { Icon(tab.icon, contentDescription = null) },
                        label = { Text(tab.label, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                    )
                }
            }
        },
    ) { padding ->
        val back: () -> Unit = { nav.popBackStack() }
        val id = listOf(navArgument("id") { type = NavType.IntType })
        NavHost(nav, startDestination = tabs.first().route, modifier = Modifier.padding(padding)) {
            composable("accueil") { HomeScreen(vm, user) { nav.open(it) } }
            composable("declarations") { DeclarationsScreen(vm) { nav.navigate(it) } }
            composable("nouvelle-declaration") { DeclarationFormScreen(vm, user, null, back) { created -> nav.popBackStack(); nav.navigate("declaration/$created") } }
            composable("declaration/{id}", id) { DeclarationScreen(vm, it.arguments!!.getInt("id"), back) { r -> nav.navigate(r) } }
            composable("declaration/{id}/modifier", id) { DeclarationFormScreen(vm, user, it.arguments!!.getInt("id"), back) { nav.popBackStack() } }
            composable("collectes") { CollectionsScreen(vm) { nav.navigate(it) } }
            composable("nouvelle-collecte?declaration={id}", listOf(navArgument("id") { type = NavType.IntType; defaultValue = 0 })) {
                CollectionFormScreen(vm, user, it.arguments!!.getInt("id"), back) { created -> nav.popBackStack(); nav.navigate("collecte/$created") }
            }
            composable("collecte/{id}", id) { CollectionScreen(vm, it.arguments!!.getInt("id"), back) { r -> nav.navigate(r) } }
            composable("contribution") { ContributionScreen(vm, back) }
            composable("compost") { CompostScreen(vm, user) { nav.navigate(it) } }
            composable("articles") { ArticlesScreen(vm) { nav.navigate(it) } }
            composable("article/{id}", id) { ArticleScreen(vm, it.arguments!!.getInt("id"), back) }
            composable("notifications") { NotificationsScreen(vm, producer, back) { nav.navigate(it) } }
            composable("profil") { ProfileScreen(vm, user) { nav.navigate(it) } }
            composable("profil/modifier") { ProfileFormScreen(vm, user, back) }
            composable("profil/mot-de-passe") { PasswordScreen(vm, back) }
        }
    }
}

private val TAB_ROUTES = setOf("accueil", "declarations", "collectes", "articles", "profil", "compost")

/** Depuis l'accueil, un lien vers un onglet doit changer d'onglet et non empiler un écran. */
private fun NavHostController.open(route: String) = if (route in TAB_ROUTES) openTab(route) else navigate(route)
private fun NavHostController.openTab(route: String) = navigate(route) {
    popUpTo(graph.findStartDestination().id) { saveState = true }
    launchSingleTop = true
    restoreState = true
}
