@file:OptIn(PublicPreviewAPI::class)

package sg.recova.app

import android.app.Application
import android.util.Log
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.google.firebase.ai.DownloadStatus
import com.google.firebase.ai.OnDeviceModelStatus
import com.google.firebase.ai.type.PublicPreviewAPI
import kotlinx.coroutines.launch
import sg.recova.app.ai.OnDeviceReader
import sg.recova.app.calc.Admission
import sg.recova.app.calc.Benchmarks
import sg.recova.app.calc.Calculator
import sg.recova.app.calc.Charges
import sg.recova.app.calc.Claim
import sg.recova.app.calc.Coverage
import sg.recova.app.calc.FeeCheck
import sg.recova.app.calc.RiderDetails
import sg.recova.app.calc.Rules
import sg.recova.app.calc.WaterfallInput
import sg.recova.app.calc.WaterfallResult
import sg.recova.app.calc.formatDollars
import sg.recova.app.extraction.QUOTE_FIELDS
import sg.recova.app.extraction.buildPrompt
import sg.recova.app.extraction.parseReply
import sg.recova.app.extraction.prefill
import sg.recova.app.privacy.Receipt
import sg.recova.app.privacy.regexScrub

enum class Screen { QUOTE, RESULT, RECEIPT }

/** The sample policy's parameters (shared/fixtures/extraction/policy-1.txt); Android does not read policies yet. */
private val SAMPLE_POLICY = Coverage.ShieldPlan(
    wardEntitlement = "private",
    deductible = 3500.0,
    coInsuranceRate = 0.1,
    outsideEntitlementProRation = null,
    nonPanelWithoutPreAuthProRation = 0.85,
    rider = RiderDetails(purchasedOn = "2026-05-04", riderDesign = null),
)

class AppViewModel(app: Application) : AndroidViewModel(app) {
    private fun asset(name: String) = getApplication<Application>().assets.open(name).bufferedReader().use { it.readText() }

    private val rules = Rules(asset("rules.v1.json"))
    private val calculator = Calculator(rules)
    private val benchmarks = Benchmarks(asset("benchmarks.sample.json"), rules)
    private val promptMarkdown = asset("t3-read-quote.v1.md")
    val sampleQuote = asset("sample-quote.txt")
    private val reader = OnDeviceReader()
    val receipt = Receipt()

    var screen by mutableStateOf(Screen.QUOTE)
    var modelStatus by mutableStateOf("Checking the on-device model…")
    var modelReady by mutableStateOf(false)
    var statusName by mutableStateOf("")
    var quoteText by mutableStateOf("")
    var reading by mutableStateOf(false)
    var extracted by mutableStateOf(false)
    var readOnDevice by mutableStateOf(false)
    var manualReason by mutableStateOf<String?>(null)
    val fields = mutableStateMapOf<String, String>()
    var result by mutableStateOf<WaterfallResult?>(null)
    var feeChecks by mutableStateOf<List<FeeCheck>>(emptyList())
    var problem by mutableStateOf<String?>(null)

    init {
        viewModelScope.launch { prepareModel() }
    }

    /**
     * checkStatus, then download if needed, then warmUp; every state is shown and logged.
     * Logged at error level because Honor phones hide lower levels from third-party apps.
     */
    private suspend fun prepareModel() {
        try {
            val status = reader.status()
            Log.e("Recova", "Gemini Nano status: $status")
            statusName = status.toString()
            when (status) {
                OnDeviceModelStatus.AVAILABLE -> Unit
                OnDeviceModelStatus.UNAVAILABLE -> {
                    modelStatus = "Gemini Nano is not available on this device (status: UNAVAILABLE). Quotes will be pre-filled from labelled lines."
                    return
                }
                else -> {
                    modelStatus = "Downloading Gemini Nano… (checkStatus: $status)"
                    reader.download().collect { progress ->
                        Log.e("Recova", "Gemini Nano download: $progress")
                        modelStatus = when (progress) {
                            is DownloadStatus.DownloadInProgress -> "Downloading Gemini Nano… ${progress.totalBytesDownloaded / 1_000_000} MB"
                            is DownloadStatus.DownloadCompleted -> "Gemini Nano downloaded."
                            is DownloadStatus.DownloadFailed -> "Gemini Nano download failed: ${progress.exception.message}"
                            else -> "Gemini Nano download: $progress"
                        }
                    }
                }
            }
            modelStatus = "Warming up Gemini Nano…"
            reader.warmUp()
            modelReady = true
            modelStatus = "Gemini Nano is ready on this device."
            Log.e("Recova", "Gemini Nano ready")
        } catch (error: Exception) {
            Log.e("Recova", "On-device model could not start", error)
            modelStatus = "The on-device model could not start (${error.message}). Quotes will be pre-filled from labelled lines."
        }
    }

    fun readQuote() {
        if (quoteText.isBlank()) return
        reading = true
        problem = null
        viewModelScope.launch {
            val scrub = regexScrub(quoteText)
            receipt.record("Hid personal details in your quote", "${scrub.findings.size} details replaced with placeholders such as [NRIC_1].", "On this device · patterns")
            var values: Map<String, String?>? = null
            if (modelReady) {
                val prompt = buildPrompt(promptMarkdown, scrub.text)
                repeat(2) { attempt ->
                    if (values != null) return@repeat
                    try {
                        val answer = reader.read(prompt)
                        Log.e("Recova", "T3 reply (attempt ${attempt + 1}, onDevice=${answer.onDevice}): ${answer.text}")
                        if (answer.onDevice) values = parseReply(answer.text, scrub.text)
                    } catch (error: Exception) {
                        Log.e("Recova", "T3 failed", error)
                    }
                }
            }
            val extractedValues = values
            fields.clear()
            if (extractedValues != null) {
                readOnDevice = true
                manualReason = null
                val fallback = prefill(scrub.text)
                QUOTE_FIELDS.forEach { field -> (extractedValues[field.key] ?: fallback[field.key])?.let { fields[field.key] = it } }
                receipt.record("Read your quote", "${QUOTE_FIELDS.size} fields read by Gemini Nano; values not in the text were dropped.", "On this device · Gemini Nano")
            } else {
                readOnDevice = false
                manualReason = if (modelReady) "Gemini Nano gave no usable answer, so the form is pre-filled from labelled lines. Nothing left this device." else "Gemini Nano is not ready here, so the form is pre-filled from labelled lines. Nothing left this device."
                prefill(scrub.text).forEach { (key, value) -> value?.let { fields[key] = it } }
                receipt.record("Read your quote", "Pre-filled from labelled lines for you to check; no model ran.", "On this device · patterns")
            }
            extracted = true
            reading = false
        }
    }

    fun calculate() {
        val code = fields["tospCode"]
        val table = code?.let { benchmarks.tableFor(it) }
        val ward = fields["wardType"]
        if (table == null || ward == null) {
            problem = "Add the ward type and an MOH procedure code from the sample list (for example SB701K)."
            return
        }
        fun money(key: String) = fields[key]?.toDoubleOrNull() ?: 0.0
        val admission = Admission(
            wardType = ward,
            days = fields["lengthOfStayDays"]?.toIntOrNull() ?: 1,
            tospTable = table,
            charges = Charges(money("hospitalCharges"), money("surgeonFee"), money("anaesthetistFee"), money("attendanceFee")),
        )
        val input = WaterfallInput(
            residency = "citizen",
            admission = admission,
            coverage = SAMPLE_POLICY,
            claim = Claim(fields["panelDoctor"] == "true", fields["preAuthorised"] == "true"),
            medisaveBalance = null,
        )
        val computed = calculator.calculate(input)
        result = computed
        feeChecks = benchmarks.check(code, admission)
        receipt.record("Worked out who pays what", "MediShield Life, plan, rider and MediSave with the CPF and MOH rules. You pay ${formatDollars(computed.segments.cash)} in cash.", "On this device · exact code")
        receipt.record("Checked each fee against MOH benchmarks", "$code ranges from the MOH sample built into the app.", "On this device · exact code")
        problem = null
        screen = Screen.RESULT
    }
}
