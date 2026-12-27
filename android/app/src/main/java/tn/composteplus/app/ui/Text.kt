package tn.composteplus.app.ui

import androidx.compose.material3.LocalTextStyle
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import tn.composteplus.app.data.Lang
import tn.composteplus.app.data.tr

/** Tous les textes de l'application passent ici : ils sont traduits au moment de l'affichage. */
@Composable
fun Text(
    text: String, modifier: Modifier = Modifier, color: Color = Color.Unspecified, style: TextStyle = LocalTextStyle.current,
    textAlign: TextAlign? = null, maxLines: Int = Int.MAX_VALUE, overflow: TextOverflow = TextOverflow.Clip,
) = androidx.compose.material3.Text(
    tr(text), modifier, color = color, textAlign = textAlign, maxLines = maxLines, overflow = overflow,
    style = if (Lang.arabic) style.copy(letterSpacing = androidx.compose.ui.unit.TextUnit.Unspecified) else style,
)
