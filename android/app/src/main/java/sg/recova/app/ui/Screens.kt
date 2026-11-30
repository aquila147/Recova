package sg.recova.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import sg.recova.app.AppViewModel
import sg.recova.app.Screen
import sg.recova.app.calc.WaterfallResult
import sg.recova.app.calc.formatDollars
import sg.recova.app.calc.formatWholeDollars
import sg.recova.app.extraction.QUOTE_FIELDS

@Composable
fun RecovaApp(vm: AppViewModel) {
    Column(
        Modifier
            .fillMaxSize()
            .background(Tokens.paper)
            .padding(horizontal = 20.dp),
    ) {
        Spacer(Modifier.height(40.dp))
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(22.dp).background(Tokens.accent, androidx.compose.foundation.shape.RoundedCornerShape(5.dp)))
            Spacer(Modifier.width(8.dp))
            Text("Recova", fontFamily = Tokens.figures, fontSize = 22.sp, fontWeight = FontWeight.SemiBold, color = Tokens.ink)
            Spacer(Modifier.weight(1f))
            TextButton(onClick = { vm.screen = Screen.RECEIPT }) {
                Text("Reads on your device · ${vm.receipt.steps.size}", color = Tokens.accent, fontSize = 13.sp)
            }
        }
        HorizontalDivider(color = Tokens.rule)
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(vertical = 16.dp)) {
            when (vm.screen) {
                Screen.QUOTE -> QuoteScreen(vm)
                Screen.RESULT -> ResultScreen(vm)
                Screen.RECEIPT -> ReceiptScreen(vm)
            }
            Spacer(Modifier.height(24.dp))
            Text(
                "Recova is an independent tool, not affiliated with or endorsed by MOH, CPF or any insurer. Estimates only; not financial, medical or insurance advice. Source: Ministry of Health, Singapore — fee benchmarks and bill amount information, used under the Singapore Open Data Licence v1.0.",
                fontSize = 11.sp, color = Tokens.inkMuted,
            )
        }
    }
}

@Composable
private fun PrimaryButton(label: String, enabled: Boolean = true, onClick: () -> Unit) {
    Button(onClick = onClick, enabled = enabled, colors = ButtonDefaults.buttonColors(containerColor = Tokens.accent, contentColor = Tokens.paper)) {
        Text(label, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
private fun QuoteScreen(vm: AppViewModel) {
    Text("Step 1 of 2", fontSize = 12.sp, color = Tokens.inkMuted)
    Text("Your quote", fontFamily = Tokens.figures, fontSize = 28.sp, color = Tokens.ink)
    Spacer(Modifier.height(8.dp))
    Text("Paste the hospital's estimate. It is read on this phone; your name and NRIC are hidden first.", color = Tokens.inkMuted)
    Spacer(Modifier.height(12.dp))
    Text(vm.modelStatus, fontSize = 13.sp, color = if (vm.modelReady) Tokens.accent else Tokens.ink)
    Spacer(Modifier.height(12.dp))
    OutlinedTextField(
        value = vm.quoteText,
        onValueChange = { vm.quoteText = it },
        label = { Text("Quote text") },
        minLines = 6,
        modifier = Modifier.fillMaxWidth(),
    )
    Spacer(Modifier.height(8.dp))
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedButton(onClick = { vm.quoteText = vm.sampleQuote }) { Text("Try the sample ACL quote", color = Tokens.ink) }
        PrimaryButton(if (vm.reading) "Reading…" else "Read on this phone", enabled = !vm.reading && vm.quoteText.isNotBlank()) { vm.readQuote() }
    }
    if (vm.extracted) {
        Spacer(Modifier.height(16.dp))
        if (vm.readOnDevice) Badge("On this device · Gemini Nano", onDevice = true) else Text(vm.manualReason.orEmpty(), color = Tokens.ink, fontSize = 13.sp)
        Spacer(Modifier.height(8.dp))
        HorizontalDivider(color = Tokens.ink, thickness = 2.dp)
        QUOTE_FIELDS.forEach { field ->
            OutlinedTextField(
                value = vm.fields[field.key].orEmpty(),
                onValueChange = { vm.fields[field.key] = it },
                label = { Text(field.label) },
                singleLine = true,
                isError = vm.fields[field.key].isNullOrBlank() && field.key != "attendanceFee",
                modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp),
            )
        }
        vm.problem?.let { Text(it, color = Color(0xFFA4262C), fontSize = 13.sp) }
        Spacer(Modifier.height(12.dp))
        PrimaryButton("See what you'll pay") { vm.calculate() }
    }
}

@Composable
private fun WaterfallBar(result: WaterfallResult) {
    val parts = listOf(
        result.segments.medishieldLife to Tokens.segment1,
        result.segments.integratedShieldPlan to Tokens.segment2,
        result.segments.rider to Tokens.segment3,
        result.segments.medisave to Tokens.segment4,
        result.segments.cash to Tokens.accent,
    ).filter { it.first > 0 }
    Row(Modifier.fillMaxWidth().height(22.dp), horizontalArrangement = Arrangement.spacedBy(2.dp)) {
        parts.forEach { (amount, colour) -> Box(Modifier.weight(amount.toFloat()).height(22.dp).background(colour)) }
    }
}

@Composable
private fun LedgerRow(label: String, amount: Long, colour: Color = Tokens.ink, key: Color? = null) {
    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        if (key != null) {
            Box(Modifier.size(10.dp).background(key))
            Spacer(Modifier.width(8.dp))
        }
        Text(label, color = colour, modifier = Modifier.weight(1f))
        Text(formatDollars(amount), fontFamily = Tokens.figures, color = colour)
    }
}

@Composable
private fun ResultScreen(vm: AppViewModel) {
    val result = vm.result ?: return
    Text("Step 2 of 2", fontSize = 12.sp, color = Tokens.inkMuted)
    Text("What you'll pay", fontFamily = Tokens.figures, fontSize = 28.sp, color = Tokens.ink)
    Text("With the sample policy: private Shield plan, new-design rider.", fontSize = 13.sp, color = Tokens.inkMuted)
    Spacer(Modifier.height(16.dp))
    Text("You pay", color = Tokens.inkMuted)
    Text(formatWholeDollars(result.segments.cash), fontFamily = Tokens.figures, fontSize = 48.sp, color = Tokens.accent)
    Text("in cash, after ${formatWholeDollars(result.segments.medisave)} from MediSave", color = Tokens.inkMuted, fontSize = 13.sp)
    Spacer(Modifier.height(16.dp))
    WaterfallBar(result)
    Spacer(Modifier.height(12.dp))
    LedgerRow("MediShield Life (in your Shield plan)", result.segments.medishieldLife, key = Tokens.segment1)
    LedgerRow("Integrated Shield Plan", result.segments.integratedShieldPlan, key = Tokens.segment2)
    LedgerRow("Rider", result.segments.rider, key = Tokens.segment3)
    LedgerRow("MediSave", result.segments.medisave, key = Tokens.segment4)
    LedgerRow("You pay in cash", result.segments.cash, Tokens.accent, Tokens.accent)
    HorizontalDivider(color = Tokens.ink)
    LedgerRow("Total bill", result.grossBill)
    Spacer(Modifier.height(20.dp))
    Text("Your fees against MOH benchmarks", fontFamily = Tokens.figures, fontSize = 20.sp, color = Tokens.ink)
    vm.feeChecks.forEach { check ->
        Column(Modifier.padding(vertical = 6.dp)) {
            Row { Text(check.label, Modifier.weight(1f)); Text(formatDollars(check.quoted), fontFamily = Tokens.figures) }
            val above = check.verdict == "Above"
            Text(
                if (check.verdict == null) "MOH publishes no benchmark for this fee."
                else "${check.verdict} MOH's range of ${formatWholeDollars(check.min!!)} to ${formatWholeDollars(check.max!!)}, including GST",
                fontSize = 12.sp, color = if (above) Tokens.amber else Tokens.inkMuted,
            )
        }
    }
    Spacer(Modifier.height(16.dp))
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedButton(onClick = { vm.screen = Screen.QUOTE }) { Text("Back to your quote", color = Tokens.ink) }
        PrimaryButton("Privacy receipt") { vm.screen = Screen.RECEIPT }
    }
}

@Composable
private fun ReceiptScreen(vm: AppViewModel) {
    Text("Privacy receipt", fontFamily = Tokens.figures, fontSize = 28.sp, color = Tokens.ink)
    Spacer(Modifier.height(12.dp))
    Box(Modifier.fillMaxWidth().background(Tokens.accentWash).padding(12.dp)) {
        Text(
            "${vm.receipt.steps.size - vm.receipt.cloudCalls} steps on this device · ${vm.receipt.cloudCalls} sent to the cloud · 0 personal details shared",
            fontFamily = Tokens.figures, fontSize = 18.sp, color = Tokens.accent,
        )
    }
    Spacer(Modifier.height(8.dp))
    if (vm.receipt.steps.isEmpty()) Text("Nothing has run yet.", color = Tokens.inkMuted)
    vm.receipt.steps.forEach { step ->
        Column(Modifier.padding(vertical = 8.dp)) {
            Text(step.label, fontWeight = FontWeight.SemiBold, color = Tokens.ink)
            Spacer(Modifier.height(4.dp))
            Badge(step.where, onDevice = step.where.startsWith("On this device"))
            Text(step.detail, fontSize = 12.sp, color = Tokens.inkMuted)
        }
        HorizontalDivider(color = Tokens.rule)
    }
    Spacer(Modifier.height(12.dp))
    OutlinedButton(onClick = { vm.screen = if (vm.result != null) Screen.RESULT else Screen.QUOTE }) { Text("Back", color = Tokens.ink) }
}
