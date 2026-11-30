package sg.recova.app.privacy

/**
 * Port of web/src/privacy/regexScrub.ts: labelled names, addresses, dates of birth, diagnoses
 * and policy numbers, then NRIC/FIN, phones, emails, postcodes and policy-style IDs, each
 * replaced by a placeholder such as [NRIC_1]. Originals stay in memory on this device only.
 * MOH procedure codes (e.g. SB701K) are shielded first; they are public and needed later.
 */
data class Finding(val kind: String, val placeholder: String, val original: String)

data class ScrubResult(val text: String, val findings: List<Finding>)

private data class Rule(val kind: String, val pattern: Regex, val group: Int)

private const val LABEL_END = """\s*(?:[:\-–]|\bis\b)\s*"""

private fun labelled(labels: String) =
    Regex("""(?im)^([^\S\r\n]*(?:$labels)$LABEL_END)([^\r\n]*\S)""")

private val RULES = listOf(
    Rule("name", labelled("""(?:full\s+)?name(?:\s+of\s+(?:insured|patient|life\s+assured))?|insured(?:\s+person)?|life\s+assured|policy\s*holder|proposer|patient(?:\s+name)?"""), 2),
    Rule("address", labelled("""(?:mailing\s+|residential\s+|home\s+|correspondence\s+)?address"""), 2),
    Rule("dateOfBirth", labelled("""date\s+of\s+birth|d\.?o\.?b\.?|birth\s+date"""), 2),
    Rule("diagnosis", labelled("""diagnosis|(?:pre-?existing\s+)?(?:medical\s+)?condition|indication|clinical\s+history|reason\s+for\s+admission"""), 2),
    Rule("policyNumber", Regex("""(?i)\b((?:policy|certificate|member(?:ship)?|contract|plan|claim|account)\s*(?:no\.?|number|#|id)\s*[:.]?\s*)([A-Z0-9][A-Z0-9-]{4,})"""), 2),
    Rule("email", Regex("""(?i)\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b"""), 0),
    Rule("nric", Regex("""(?i)\b[STFGM]\s?(?:\d{7}|[X*•]{3,5}\d{2,4})\s?[A-Z]\b"""), 0),
    Rule("phone", Regex("""(?:\+65[\s-]?)?\b[3689]\d{3}[\s-]?\d{4}\b"""), 0),
    Rule("postcode", Regex("""(?i)(?<![\d$.,])(?<!SGD\s?)(?<!S\$\s?)\b\d{6}\b(?![.,]\d)"""), 0),
    Rule("policyNumber", Regex("""\b[A-Z]{1,4}-?\d{6,12}\b(?![A-Z])"""), 0),
)

private val PLACEHOLDER_NAMES = mapOf(
    "name" to "NAME", "address" to "ADDRESS", "dateOfBirth" to "DOB", "diagnosis" to "DIAGNOSIS",
    "policyNumber" to "POLICY_NO", "email" to "EMAIL", "nric" to "NRIC", "phone" to "PHONE", "postcode" to "POSTCODE",
)

private val TOSP_CODE = Regex("""\bS[A-Z]\d{3}[A-Z]\b""")
private val PLACEHOLDER = Regex("""\[[A-Z_]+_\d+]""")

fun regexScrub(text: String): ScrubResult {
    val findings = mutableListOf<Finding>()
    val byKey = mutableMapOf<String, String>()
    val counts = mutableMapOf<String, Int>()

    fun key(kind: String, original: String): String {
        var normal = original.trim().lowercase()
        if (kind in setOf("phone", "nric", "postcode")) normal = normal.replace(Regex("""[\s-]"""), "")
        if (kind == "phone") normal = normal.removePrefix("+65")
        return "$kind:$normal"
    }

    fun placeholderFor(kind: String, original: String): String =
        byKey.getOrPut(key(kind, original)) {
            val count = (counts[kind] ?: 0) + 1
            counts[kind] = count
            "[${PLACEHOLDER_NAMES.getValue(kind)}_$count]".also { findings += Finding(kind, it, original.trim()) }
        }

    val codes = mutableListOf<String>()
    var scrubbed = TOSP_CODE.replace(text) { codes += it.value; "⁣${codes.size - 1}⁣" }
    for (rule in RULES) {
        scrubbed = rule.pattern.replace(scrubbed) { match ->
            val value = if (rule.group == 0) match.value else match.groupValues[rule.group]
            if (value.isBlank() || PLACEHOLDER.containsMatchIn(value)) return@replace match.value
            val placeholder = placeholderFor(rule.kind, value)
            if (rule.group == 0) placeholder else match.groupValues[1] + placeholder
        }
    }
    scrubbed = Regex("⁣(\\d+)⁣").replace(scrubbed) { codes[it.groupValues[1].toInt()] }
    return ScrubResult(scrubbed, findings)
}
