package tn.composteplus.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.ArrowDropDown
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import kotlinx.coroutines.launch
import tn.composteplus.app.data.ApiException
import tn.composteplus.app.data.apiCall
import tn.composteplus.app.data.formatDate
import tn.composteplus.app.data.today

// ---------- Chargement et envoi de données ----------
class Resource<T> {
    var data by mutableStateOf<T?>(null)
    var error by mutableStateOf<String?>(null)
    internal var attempt by mutableIntStateOf(0)
    fun retry() { error = null; attempt++ }
}

/** Charge des données, puis les recharge quand une clé change. L'ancien contenu reste visible pendant la mise à jour. */
@Composable
fun <T> rememberResource(vararg keys: Any?, load: suspend () -> T): Resource<T> {
    val resource = remember { Resource<T>() }
    LaunchedEffect(resource.attempt, *keys) {
        try {
            resource.data = apiCall { load() }
            resource.error = null
        } catch (e: ApiException) {
            resource.error = e.message
        }
    }
    return resource
}

@Composable
fun <T> ResourceView(resource: Resource<T>, content: @Composable (T) -> Unit) {
    val data = resource.data
    val error = resource.error
    when {
        data != null -> content(data)
        error != null -> ErrorState(error) { resource.retry() }
        else -> Box(Modifier.fillMaxSize().padding(48.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
    }
}

/** Envoi d'un formulaire : empêche le double envoi et garde les erreurs par champ. */
class Submission {
    var busy by mutableStateOf(false)
    var error by mutableStateOf<String?>(null)
    var fields by mutableStateOf<Map<String, String>>(emptyMap())
}

@Composable
fun rememberSubmitter(): Pair<Submission, (suspend () -> Unit) -> Unit> {
    val submission = remember { Submission() }
    val scope = rememberCoroutineScope()
    val submit: (suspend () -> Unit) -> Unit = { block ->
        if (!submission.busy) {
            submission.busy = true
            submission.error = null
            submission.fields = emptyMap()
            scope.launch {
                try {
                    apiCall { block() }
                } catch (e: ApiException) {
                    submission.fields = e.fields
                    submission.error = e.message
                } finally {
                    submission.busy = false
                }
            }
        }
    }
    return submission to submit
}

// ---------- Mise en page ----------
@Composable
fun Screen(title: String, onBack: (() -> Unit)? = null, action: (@Composable () -> Unit)? = null, content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxSize().imePadding()) {
        ScreenTitle(title, onBack, action)
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, bottom = 28.dp), verticalArrangement = Arrangement.spacedBy(14.dp), content = content)
    }
}

@Composable
fun ScreenTitle(title: String, onBack: (() -> Unit)? = null, action: (@Composable () -> Unit)? = null) {
    Row(Modifier.fillMaxWidth().heightIn(min = 64.dp).padding(start = if (onBack == null) 16.dp else 4.dp, end = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        if (onBack != null) IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Retour") }
        Text(title, Modifier.weight(1f), style = MaterialTheme.typography.headlineMedium)
        action?.invoke()
    }
}

@Composable
fun Panel(modifier: Modifier = Modifier, onClick: (() -> Unit)? = null, color: Color = Color.White, content: @Composable ColumnScope.() -> Unit) {
    val base = modifier.fillMaxWidth()
    Surface(shape = RoundedCornerShape(16.dp), color = color, modifier = base) {
        Column(Modifier.fillMaxWidth().let { if (onClick != null) it.clickable(onClick = onClick) else it }.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp), content = content)
    }
}

@Composable
fun Muted(text: String, modifier: Modifier = Modifier) = Text(text, modifier, color = Gris, style = MaterialTheme.typography.bodyMedium)

@Composable
fun Fact(label: String, value: String) {
    Row(Modifier.fillMaxWidth().padding(vertical = 3.dp), horizontalArrangement = Arrangement.SpaceBetween) {
        Muted(label, Modifier.padding(end = 16.dp))
        Text(value, Modifier.weight(1f), style = MaterialTheme.typography.labelLarge, textAlign = TextAlign.End)
    }
}

@Composable
fun EmptyState(title: String, text: String, action: String? = null, onAction: () -> Unit = {}) {
    Column(Modifier.fillMaxWidth().padding(vertical = 40.dp, horizontal = 20.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(title, style = MaterialTheme.typography.titleMedium, textAlign = TextAlign.Center)
        Text(text, color = Gris, style = MaterialTheme.typography.bodyMedium, textAlign = TextAlign.Center)
        if (action != null) Button(onClick = onAction, modifier = Modifier.padding(top = 8.dp)) { Text(action) }
    }
}

@Composable
fun ErrorState(text: String, retry: () -> Unit) = EmptyState("Chargement impossible", text, "Réessayer", retry)

@Composable
fun ErrorText(text: String?) {
    if (text != null) Surface(color = Color(0xFFF9DFDB), shape = RoundedCornerShape(10.dp), modifier = Modifier.fillMaxWidth()) {
        Text(text, Modifier.padding(12.dp), color = Color(0xFF8C2015), style = MaterialTheme.typography.bodyMedium)
    }
}

private fun statusColors(status: String): Pair<Color, Color> = when (status) {
    "SOUMISE", "EN_ATTENTE" -> Color(0xFFFDEFC6) to Color(0xFF6A4A00)
    "VALIDEE", "ACCEPTEE", "PLANIFIEE" -> Color(0xFFDCEAF5) to Color(0xFF1B4C70)
    "EN_COLLECTE", "EN_COURS" -> Color(0xFFE8F0BF) to Color(0xFF46550A)
    "COLLECTEE" -> Color(0xFFD6EEE1) to Color(0xFF0B5A3A)
    "REJETEE", "REFUSEE" -> Color(0xFFF9DFDB) to Color(0xFF8C2015)
    else -> Color(0xFFE6EAE5) to Color(0xFF4C5850)
}

@Composable
fun StatusTag(status: String, labels: Map<String, String>) {
    val (background, foreground) = statusColors(status)
    Text(labels[status] ?: status, Modifier.background(background, RoundedCornerShape(50)).padding(horizontal = 10.dp, vertical = 3.dp), color = foreground, style = MaterialTheme.typography.labelMedium)
}

@Composable
fun PrimaryButton(text: String, busy: Boolean = false, enabled: Boolean = true, modifier: Modifier = Modifier, onClick: () -> Unit) {
    Button(onClick = onClick, enabled = enabled && !busy, modifier = modifier.fillMaxWidth().heightIn(min = 50.dp), shape = RoundedCornerShape(12.dp)) {
        if (busy) { CircularProgressIndicator(Modifier.size(18.dp), color = Color.White, strokeWidth = 2.dp); Spacer(Modifier.width(10.dp)) }
        Text(text)
    }
}

@Composable
fun SecondaryButton(text: String, enabled: Boolean = true, modifier: Modifier = Modifier, onClick: () -> Unit) {
    OutlinedButton(onClick = onClick, enabled = enabled, modifier = modifier.fillMaxWidth().heightIn(min = 50.dp), shape = RoundedCornerShape(12.dp)) { Text(text) }
}

// ---------- Champs ----------
@Composable
fun Input(
    value: String, onChange: (String) -> Unit, label: String, error: String? = null, hint: String? = null,
    keyboard: KeyboardType = KeyboardType.Text, password: Boolean = false, lines: Int = 1,
) {
    OutlinedTextField(
        value = value, onValueChange = onChange, label = { Text(label) }, modifier = Modifier.fillMaxWidth(), isError = error != null,
        supportingText = (error ?: hint)?.let { { Text(it) } }, singleLine = lines == 1, minLines = lines,
        keyboardOptions = KeyboardOptions(keyboardType = if (password) KeyboardType.Password else keyboard),
        visualTransformation = if (password) PasswordVisualTransformation() else VisualTransformation.None, shape = RoundedCornerShape(12.dp),
    )
}

/** Champ en lecture seule qui ouvre un menu ou un calendrier. */
@Composable
private fun PickerField(value: String, label: String, error: String?, hint: String?, icon: @Composable () -> Unit, onOpen: () -> Unit) {
    Box(Modifier.fillMaxWidth()) {
        OutlinedTextField(
            value = value, onValueChange = {}, readOnly = true, label = { Text(label) }, modifier = Modifier.fillMaxWidth(), isError = error != null,
            supportingText = (error ?: hint)?.let { { Text(it) } }, trailingIcon = icon, shape = RoundedCornerShape(12.dp),
        )
        Box(Modifier.matchParentSize().clickable(onClickLabel = "Choisir : $label", onClick = onOpen))
    }
}

@Composable
fun <K> Choice(value: K?, options: List<Pair<K, String>>, label: String, error: String? = null, hint: String? = null, onChange: (K) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box {
        PickerField(options.firstOrNull { it.first == value }?.second.orEmpty(), label, error, hint, { Icon(Icons.Filled.ArrowDropDown, contentDescription = null) }) { open = true }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            options.forEach { (key, text) -> DropdownMenuItem(text = { Text(text) }, onClick = { onChange(key); open = false }) }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DateInput(value: String, label: String, error: String? = null, onChange: (String) -> Unit) {
    var open by rememberSaveable { mutableStateOf(false) }
    PickerField(formatDate(value), label, error, null, { Icon(Icons.Filled.DateRange, contentDescription = null) }) { open = true }
    if (open) {
        // Le calendrier Material travaille en UTC.
        val first = today().atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()
        val state = rememberDatePickerState(
            initialSelectedDateMillis = LocalDate.parse(value).atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli(),
            selectableDates = object : SelectableDates {
                override fun isSelectableDate(utcTimeMillis: Long) = utcTimeMillis >= first
            },
        )
        DatePickerDialog(
            onDismissRequest = { open = false },
            confirmButton = { TextButton(onClick = { state.selectedDateMillis?.let { onChange(Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate().toString()) }; open = false }) { Text("Choisir") } },
            dismissButton = { TextButton(onClick = { open = false }) { Text("Fermer") } },
        ) { DatePicker(state = state) }
    }
}

@Composable
fun ConfirmDialog(title: String, text: String, confirm: String, onDismiss: () -> Unit, onConfirm: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss, title = { Text(title) }, text = { Text(text) },
        confirmButton = { TextButton(onClick = { onDismiss(); onConfirm() }) { Text(confirm, color = Rouge) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Fermer") } },
    )
}

/** Couche du parcours de la matière : même principe visuel que le tableau de bord web. */
@Composable
fun Stratum(label: String, detail: String, value: String, fraction: Float, background: Color, bar: Color) {
    Column(Modifier.fillMaxWidth().background(background).padding(horizontal = 16.dp, vertical = 11.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(label, style = MaterialTheme.typography.labelLarge)
                Text(detail, style = MaterialTheme.typography.bodySmall)
            }
            Text(value, style = MaterialTheme.typography.titleLarge)
        }
        Box(Modifier.fillMaxWidth(fraction.coerceIn(0.01f, 1f)).height(9.dp).background(bar, RoundedCornerShape(topEnd = 5.dp, bottomEnd = 5.dp)))
    }
}
