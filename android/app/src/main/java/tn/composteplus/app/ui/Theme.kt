package tn.composteplus.app.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import tn.composteplus.app.R

// Mêmes couleurs et mêmes polices que l'application web.
val Nuit = Color(0xFF0E2F22)
val Canopee = Color(0xFF14402C)
val Feuille = Color(0xFF147A4C)
val Pousse = Color(0xFFD4E86B)
val Brume = Color(0xFFF3F6EE)
val Encre = Color(0xFF13231A)
val Gris = Color(0xFF55655B)
val Trait = Color(0xFFE1E8DC)
val Rouge = Color(0xFFA62B1F)

private val Titres = FontFamily(Font(R.font.bricolage_bold, FontWeight.Bold))
private val Texte = FontFamily(Font(R.font.instrument_regular, FontWeight.Normal), Font(R.font.instrument_semibold, FontWeight.SemiBold))

private val Colors = lightColorScheme(
    primary = Feuille, onPrimary = Color.White, primaryContainer = Pousse, onPrimaryContainer = Canopee,
    secondary = Canopee, onSecondary = Color.White, secondaryContainer = Pousse, onSecondaryContainer = Canopee,
    background = Brume, onBackground = Encre, surface = Color.White, onSurface = Encre,
    surfaceVariant = Brume, onSurfaceVariant = Gris, surfaceContainer = Color.White, surfaceContainerHigh = Color.White, surfaceContainerHighest = Brume, surfaceContainerLow = Color.White,
    outline = Color(0xFF7E8F82), outlineVariant = Trait, error = Rouge, onError = Color.White,
)

private val Type = Typography(
    headlineMedium = TextStyle(fontFamily = Titres, fontWeight = FontWeight.Bold, fontSize = 28.sp, lineHeight = 32.sp, letterSpacing = (-0.5).sp),
    titleLarge = TextStyle(fontFamily = Titres, fontWeight = FontWeight.Bold, fontSize = 21.sp, lineHeight = 26.sp),
    titleMedium = TextStyle(fontFamily = Titres, fontWeight = FontWeight.Bold, fontSize = 18.sp, lineHeight = 23.sp),
    bodyLarge = TextStyle(fontFamily = Texte, fontSize = 16.sp, lineHeight = 24.sp),
    bodyMedium = TextStyle(fontFamily = Texte, fontSize = 15.sp, lineHeight = 21.sp),
    bodySmall = TextStyle(fontFamily = Texte, fontSize = 13.sp, lineHeight = 18.sp),
    labelLarge = TextStyle(fontFamily = Texte, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, lineHeight = 20.sp),
    labelMedium = TextStyle(fontFamily = Texte, fontWeight = FontWeight.SemiBold, fontSize = 13.sp, lineHeight = 17.sp),
    labelSmall = TextStyle(fontFamily = Texte, fontSize = 12.sp, lineHeight = 16.sp),
)

@Composable
fun CompostePlusTheme(content: @Composable () -> Unit) = MaterialTheme(colorScheme = Colors, typography = Type, content = content)
