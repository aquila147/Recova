package sg.recova.app

import java.io.File
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.double
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import sg.recova.app.calc.Admission
import sg.recova.app.calc.Calculator
import sg.recova.app.calc.Charges
import sg.recova.app.calc.Claim
import sg.recova.app.calc.Coverage
import sg.recova.app.calc.RiderDetails
import sg.recova.app.calc.Rules
import sg.recova.app.calc.WaterfallInput
import sg.recova.app.calc.dollarsToCents

/** Runs shared/fixtures/waterfall.cases.json, the same cases the web tests run. */
class WaterfallFixturesTest {
    private val repo = File("../..").canonicalFile
    private val calculator = Calculator(Rules(File(repo, "shared/rules/rules.v1.json").readText()))
    private val cases = Json.parseToJsonElement(File(repo, "shared/fixtures/waterfall.cases.json").readText())
        .jsonObject["cases"]!!.jsonArray.map { it.jsonObject }

    private fun JsonElement?.doubleOrNull(): Double? = if (this == null || this is JsonNull) null else jsonPrimitive.double
    private fun JsonElement?.stringOrNull(): String? = if (this == null || this is JsonNull) null else jsonPrimitive.content

    private fun inputOf(json: JsonObject): WaterfallInput {
        val admission = json["admission"]!!.jsonObject
        val charges = admission["charges"]!!.jsonObject
        val coverage = json["coverage"]!!.jsonObject
        val claim = json["claim"]!!.jsonObject
        return WaterfallInput(
            residency = json["residency"]!!.jsonPrimitive.content,
            admission = Admission(
                wardType = admission["wardType"]!!.jsonPrimitive.content,
                days = admission["days"]!!.jsonPrimitive.int,
                tospTable = admission["tospTable"]!!.jsonPrimitive.content,
                charges = Charges(
                    charges["hospital"]!!.jsonPrimitive.double,
                    charges["surgeon"]!!.jsonPrimitive.double,
                    charges["anaesthetist"]!!.jsonPrimitive.double,
                    charges["attendance"]!!.jsonPrimitive.double,
                ),
            ),
            coverage = if (coverage["kind"]!!.jsonPrimitive.content == "medishield-life-only") {
                Coverage.MediShieldLifeOnly
            } else {
                val rider = coverage["rider"]
                Coverage.ShieldPlan(
                    wardEntitlement = coverage["wardEntitlement"]!!.jsonPrimitive.content,
                    deductible = coverage["deductible"].doubleOrNull(),
                    coInsuranceRate = coverage["coInsuranceRate"].doubleOrNull(),
                    outsideEntitlementProRation = coverage["outsideEntitlementProRation"].doubleOrNull(),
                    nonPanelWithoutPreAuthProRation = coverage["nonPanelWithoutPreAuthProRation"].doubleOrNull(),
                    rider = if (rider == null || rider is JsonNull) null else RiderDetails(
                        rider.jsonObject["purchasedOn"].stringOrNull(),
                        rider.jsonObject["riderDesign"].stringOrNull(),
                    ),
                )
            },
            claim = Claim(claim["panelDoctor"]!!.jsonPrimitive.boolean, claim["preAuthorised"]!!.jsonPrimitive.boolean),
            medisaveBalance = json["medisaveBalance"].doubleOrNull(),
        )
    }

    @Test
    fun everySharedFixtureMatchesTheWebNumbersToTheCent() {
        assertTrue("expected at least 15 shared cases", cases.size >= 15)
        for (case in cases) {
            val name = case["name"]!!.jsonPrimitive.content
            val expected = case["expected"]!!.jsonObject
            val result = calculator.calculate(inputOf(case["input"]!!.jsonObject))
            fun cents(key: String) = dollarsToCents(expected[key]!!.jsonPrimitive.double)
            assertEquals("$name grossBill", cents("grossBill"), result.grossBill)
            assertEquals("$name medishieldLife", cents("medishieldLife"), result.segments.medishieldLife)
            assertEquals("$name integratedShieldPlan", cents("integratedShieldPlan"), result.segments.integratedShieldPlan)
            assertEquals("$name rider", cents("rider"), result.segments.rider)
            assertEquals("$name medisave", cents("medisave"), result.segments.medisave)
            assertEquals("$name cash", cents("cash"), result.segments.cash)
            assertEquals("$name youPayBeforeMedisave", cents("youPayBeforeMedisave"), result.youPayBeforeMedisave)
            expected["assumptionCount"]?.let { assertEquals("$name assumptions", it.jsonPrimitive.int, result.assumptions.size) }
        }
    }

    @Test
    fun aiaWorkedExampleNewRiderPanelPaysNineThousandFiveHundred() {
        val aia = cases.first { it["name"]!!.jsonPrimitive.content == "AIA \$200,000, new rider, panel" }
        assertEquals(dollarsToCents(9500.0), calculator.calculate(inputOf(aia["input"]!!.jsonObject)).segments.cash)
    }
}
