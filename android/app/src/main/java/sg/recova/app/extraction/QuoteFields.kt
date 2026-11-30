package sg.recova.app.extraction

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/**
 * The T3 quote fields (same keys as web/src/extraction/fields.ts) with "null, never a guess":
 * every amount, code and length of stay the model returns must appear in the document text.
 */
enum class Kind { TEXT, TOSP, WARD, INTEGER, MONEY, BOOLEAN }

data class Field(val key: String, val label: String, val kind: Kind)

val QUOTE_FIELDS = listOf(
    Field("procedure", "Procedure", Kind.TEXT),
    Field("tospCode", "MOH procedure code", Kind.TOSP),
    Field("hospitalName", "Hospital", Kind.TEXT),
    Field("wardType", "Ward type", Kind.WARD),
    Field("lengthOfStayDays", "Length of stay (days)", Kind.INTEGER),
    Field("hospitalCharges", "Hospital charges", Kind.MONEY),
    Field("surgeonFee", "Surgeon fee", Kind.MONEY),
    Field("anaesthetistFee", "Anaesthetist fee", Kind.MONEY),
    Field("attendanceFee", "Doctor attendance fees", Kind.MONEY),
    Field("totalEstimate", "Estimated total", Kind.MONEY),
    Field("panelDoctor", "Panel doctor", Kind.BOOLEAN),
    Field("preAuthorised", "Pre-authorised", Kind.BOOLEAN),
)

val WARD_TYPES = listOf("private", "public-a", "public-b1", "public-b2plus", "public-b2", "public-c", "day-private", "day-public-unsubsidised", "day-public-subsidised")

/** Pulls the ```prompt block out of shared/prompts/t3-read-quote.v1.md and fills the document. */
fun buildPrompt(markdown: String, document: String): String {
    val start = markdown.indexOf("```prompt").let { markdown.indexOf('\n', it) + 1 }
    val end = markdown.indexOf("```", start)
    return markdown.substring(start, end).trimEnd().replace("{{TEXT}}", document)
}

private fun cleanNumber(raw: String): Double? = raw.replace(Regex("""S\$|SGD|\$|,|\s"""), "").toDoubleOrNull()

/** Reads one model value into the field's type; null when blank or unreadable. */
fun readValue(field: Field, raw: String?): String? {
    if (raw == null || raw.isBlank() || raw.equals("null", ignoreCase = true)) return null
    return when (field.kind) {
        Kind.MONEY -> cleanNumber(raw)?.takeIf { it >= 0 }?.let { "%.2f".format(it) }
        Kind.INTEGER -> Regex("""\d+""").find(raw)?.value
        Kind.TOSP -> raw.trim().uppercase().takeIf { Regex("""^S[A-Z]\d{3}[A-Z]$""").matches(it) }
        Kind.WARD -> raw.trim().lowercase().takeIf { it in WARD_TYPES }
        Kind.BOOLEAN -> when (raw.trim().lowercase()) { "true", "yes" -> "true"; "false", "no" -> "false"; else -> null }
        Kind.TEXT -> raw.trim().take(150)
    }
}

/** True when the value can be found in the document (or cannot be checked this way). */
fun isGrounded(field: Field, value: String, document: String): Boolean {
    val text = document.lowercase()
    return when (field.kind) {
        Kind.MONEY -> {
            val amount = value.toDouble()
            val whole = amount.toLong()
            val forms = listOf("%,d".format(whole), whole.toString(), "%,.2f".format(amount))
            forms.any { Regex("""(?<![\d.,])${Regex.escape(it)}(?![\d]|,\d)""").containsMatchIn(text) }
        }
        Kind.TOSP -> text.contains(value.lowercase())
        Kind.INTEGER -> (value == "1" && text.contains("day surgery")) || Regex("""(?<![\d.])$value\s*(?:day|night)""").containsMatchIn(text)
        else -> true
    }
}

/** Parses the model's JSON reply into grounded field values; values not in the document are dropped. */
fun parseReply(reply: String, document: String): Map<String, String?>? {
    val start = reply.indexOf('{')
    val end = reply.lastIndexOf('}')
    if (start < 0 || end < start) return null
    val json: JsonObject = runCatching { Json.parseToJsonElement(reply.substring(start, end + 1)).jsonObject }.getOrNull() ?: return null
    return QUOTE_FIELDS.associate { field ->
        val element = json[field.key]
        val raw = if (element == null || element is JsonNull) null else element.jsonPrimitive.content
        val value = readValue(field, raw)?.takeIf { isGrounded(field, it, document) }
        field.key to value
    }
}

/** Without Gemini Nano: pre-fill from clearly labelled lines (port of the web prefill, simplified). */
fun prefill(document: String): Map<String, String?> {
    fun money(label: String) = Regex("""(?im)^[^\S\r\n]*(?:$label)(?![A-Za-z])[^\r\n]*?(?:S\$|SGD|\$)\s?([\d,]+(?:\.\d{1,2})?)""")
        .find(document)?.groupValues?.get(1)?.let { readValue(Field("", "", Kind.MONEY), it) }
    val isPrivate = Regex("""(?i)\bprivate\b|single-bed|1-bed""").containsMatchIn(document)
    val isDay = Regex("""(?i)\bday\s+surgery\b""").containsMatchIn(document)
    return mapOf(
        "procedure" to Regex("""(?im)^[^\S\r\n]*(?:procedure|operation)\s*[:\-–]\s*([^\r\n(]+)""").find(document)?.groupValues?.get(1)?.trim(),
        "tospCode" to Regex("""\b(S[A-Z]\d{3}[A-Z])\b""").find(document)?.groupValues?.get(1),
        "hospitalName" to Regex("""(?m)^[^\S\r\n]*((?:[A-Z][\w'&.-]*[^\S\r\n]+){1,5}(?:Hospital|Medical Centre|Clinic))\b""").find(document)?.groupValues?.get(1),
        "wardType" to when {
            isDay && isPrivate -> "day-private"
            isDay -> "day-public-subsidised"
            isPrivate -> "private"
            else -> null
        },
        "lengthOfStayDays" to (Regex("""(?i)(\d+)\s*(?:day|night)""").find(document)?.groupValues?.get(1) ?: if (isDay) "1" else null),
        "hospitalCharges" to money("""(?:estimated\s+)?hospital\s+(?:charges|fees?)"""),
        "surgeonFee" to money("""surgeon(?:'s)?\s+fees?"""),
        "anaesthetistFee" to money("""ana?esthetist(?:'s)?\s+fees?|ana?esthesia\s+fees?"""),
        "attendanceFee" to money("""(?:inpatient\s+|daily\s+)?attendance"""),
        "totalEstimate" to money("""(?:estimated\s+)?total"""),
        "panelDoctor" to when {
            Regex("""(?i)non-?panel""").containsMatchIn(document) -> "false"
            Regex("""(?i)panel[^\r\n]*\byes\b""").containsMatchIn(document) -> "true"
            else -> null
        },
        "preAuthorised" to when {
            Regex("""(?i)pre-?auth\w*[^\r\n]*(?:not|none|pending)""").containsMatchIn(document) -> "false"
            Regex("""(?i)(?:pre-?auth\w*|letter of guarantee)[^\r\n]*(?:obtained|approved|yes)""").containsMatchIn(document) -> "true"
            else -> null
        },
    )
}
