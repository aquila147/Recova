package sg.recova.app.ui

import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** The same tokens as web/src/ui/tokens.css: statement paper, ink, one teal accent. */
object Tokens {
    val paper = Color(0xFFF5F4EF)
    val paperRaised = Color(0xFFFBFAF7)
    val ink = Color(0xFF1D2329)
    val inkMuted = Color(0xFF545B62)
    val rule = Color(0xFFD7D3C8)
    val ruleStrong = Color(0xFFA9A397)
    val accent = Color(0xFF0F5C5A)
    val accentWash = Color(0xFFE3EEEC)
    val amber = Color(0xFF8A5A00)
    val segment1 = Color(0xFF1D2329)
    val segment2 = Color(0xFF3E4A55)
    val segment3 = Color(0xFF5F6B75)
    val segment4 = Color(0xFF7C868E)
    val figures = FontFamily.Serif
}

@Composable
fun RecovaTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = lightColorScheme(
            primary = Tokens.accent,
            onPrimary = Tokens.paper,
            background = Tokens.paper,
            surface = Tokens.paper,
            onBackground = Tokens.ink,
            onSurface = Tokens.ink,
            outline = Tokens.ruleStrong,
        ),
        content = content,
    )
}

/** The quiet stamp on every AI result: where it ran. */
@Composable
fun Badge(text: String, onDevice: Boolean) {
    val colour = if (onDevice) Tokens.accent else Tokens.inkMuted
    Row(
        Modifier
            .border(1.dp, colour, RoundedCornerShape(3.dp))
            .padding(horizontal = 8.dp, vertical = 3.dp),
    ) {
        Text(text, color = colour, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
    }
}
