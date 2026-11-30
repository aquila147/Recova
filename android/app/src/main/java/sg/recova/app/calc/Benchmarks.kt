package sg.recova.app.calc

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.double
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/**
 * MOH fee benchmarks from the bundled sample (shared/data/sample/benchmarks.sample.json), used
 * under the Singapore Open Data Licence v1.0. Ranges exclude GST, so they are raised by the GST
 * rate before comparing with a quote. Same logic as web/src/benchmarks/feeCheck.ts.
 */
data class FeeCheck(val label: String, val quoted: Long, val min: Long?, val max: Long?) {
    val verdict: String? get() = if (min == null || max == null) null else when {
        quoted < min -> "Below"
        quoted > max -> "Above"
        else -> "Within"
    }
}

class Benchmarks(json: String, private val rules: Rules) {
    private val root: JsonObject = Json.parseToJsonElement(json).jsonObject
    private val procedures = root["procedures"]!!.jsonArray.map { it.jsonObject }

    fun tableFor(code: String): String? = procedures.firstOrNull { it["tospCode"]!!.jsonPrimitive.content == code }?.get("table")?.jsonPrimitive?.content

    private fun range(node: JsonObject?, multiplier: Double = 1.0): Pair<Long, Long>? {
        if (node == null) return null
        val factor = 1 + rules.value("gst.rate")
        return applyRate(dollarsToCents(node["min"]!!.jsonPrimitive.double * multiplier), factor) to
            applyRate(dollarsToCents(node["max"]!!.jsonPrimitive.double * multiplier), factor)
    }

    fun check(code: String, admission: Admission): List<FeeCheck> {
        val procedure = procedures.firstOrNull { it["tospCode"]!!.jsonPrimitive.content == code }
        fun obj(key: String) = procedure?.get(key)?.takeIf { it !is JsonNull }?.jsonObject
        val setting = if (admission.wardType.startsWith("day-")) "day-surgery" else "inpatient"
        val hospital = procedure?.get("hospital")?.jsonArray?.map { it.jsonObject }
            ?.let { list -> list.firstOrNull { it["careSetting"]!!.jsonPrimitive.content == setting } ?: list.firstOrNull() }
        val attendance = root["inpatientAttendance"]!!.jsonArray.map { it.jsonObject }
            .firstOrNull { it["wardType"]!!.jsonPrimitive.content.contains("General Ward") }?.get("officeHoursPerDay")?.jsonObject
        val c = admission.charges
        return listOf(
            Triple("Hospital charges", c.hospital, range(hospital?.get("fee")?.jsonObject)),
            Triple("Surgeon fee", c.surgeon, range(obj("surgeon"))),
            Triple("Anaesthetist fee", c.anaesthetist, range(obj("anaesthetist"))),
            Triple("Doctor attendance fees", c.attendance, range(attendance, admission.days.toDouble())),
        ).filter { it.second > 0 }.map { (label, amount, r) -> FeeCheck(label, dollarsToCents(amount), r?.first, r?.second) }
    }
}
