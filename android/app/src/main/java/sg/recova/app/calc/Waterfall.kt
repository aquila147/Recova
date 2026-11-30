package sg.recova.app.calc

import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToLong

/**
 * The payment waterfall, ported line for line from web/src/calc so both platforms give the same
 * numbers (the shared fixtures in shared/fixtures/waterfall.cases.json run on both). Exact
 * integer-cent arithmetic on the rules file; no AI is involved.
 */

fun dollarsToCents(dollars: Double): Long = Math.round(dollars * 100)

fun applyRate(amount: Long, rate: Double): Long = Math.round(amount * rate)

data class Charges(val hospital: Double, val surgeon: Double, val anaesthetist: Double, val attendance: Double)

data class Admission(val wardType: String, val days: Int, val tospTable: String, val charges: Charges)

data class RiderDetails(val purchasedOn: String?, val riderDesign: String?)

sealed interface Coverage {
    data object MediShieldLifeOnly : Coverage

    data class ShieldPlan(
        val wardEntitlement: String,
        val deductible: Double?,
        val coInsuranceRate: Double?,
        val outsideEntitlementProRation: Double?,
        val nonPanelWithoutPreAuthProRation: Double?,
        val rider: RiderDetails?,
    ) : Coverage
}

data class Claim(val panelDoctor: Boolean, val preAuthorised: Boolean)

data class WaterfallInput(
    val residency: String,
    val admission: Admission,
    val coverage: Coverage,
    val claim: Claim,
    val medisaveBalance: Double?,
)

data class Segments(val medishieldLife: Long, val integratedShieldPlan: Long, val rider: Long, val medisave: Long, val cash: Long)

data class WaterfallResult(val grossBill: Long, val segments: Segments, val youPayBeforeMedisave: Long, val assumptions: List<String>)

private val WARD_RANK = mapOf(
    "public-c" to 0, "day-public-subsidised" to 0, "public-b2" to 1, "public-b2plus" to 2, "public-b1" to 3,
    "public-a" to 4, "day-public-unsubsidised" to 4, "private" to 5, "day-private" to 5,
)

private fun isDaySurgery(ward: String) = ward.startsWith("day-")

private fun deductibleClass(ward: String) = when (ward) {
    "public-c" -> "classC"
    "public-b2", "public-b2plus", "public-b1" -> "classB"
    "public-a", "private" -> "classA"
    else -> "daySurgery"
}

class Calculator(private val rules: Rules) {

    private data class Insurer(val claimable: Long, val deductible: Long, val coInsurance: Long, val payout: Long)

    fun coInsurance(claimable: Long, deductible: Long): Long {
        val firstUpTo = dollarsToCents(rules.value("medishieldLife.coInsurance.firstBandUpTo"))
        val secondUpTo = dollarsToCents(rules.value("medishieldLife.coInsurance.secondBandUpTo"))
        val bands = listOf(
            Triple(0L, firstUpTo, rules.value("medishieldLife.coInsurance.firstBandRate")),
            Triple(firstUpTo, secondUpTo, rules.value("medishieldLife.coInsurance.secondBandRate")),
            Triple(secondUpTo, Long.MAX_VALUE, rules.value("medishieldLife.coInsurance.aboveSecondBandRate")),
        )
        return bands.sumOf { (from, to, rate) ->
            val overlap = min(claimable, to) - max(deductible, from)
            if (overlap > 0) applyRate(overlap, rate) else 0L
        }
    }

    private fun medishieldLife(input: WaterfallInput): Insurer {
        val (ward, days, table, charges) = input.admission
        val resident = if (input.residency == "citizen") "citizen" else "permanentResident"
        val wardRate = rules.table("medishieldLife.proRation.${resident}Ward", ward)
        val surgicalRate = rules.table("medishieldLife.proRation.${resident}Surgical", ward)
        val daily = dollarsToCents(charges.hospital + charges.attendance)
        val surgical = dollarsToCents(charges.surgeon + charges.anaesthetist)
        val dailyLimit = dollarsToCents(rules.value("medishieldLife.claimLimits.normalWardPerDay")) * days +
            dollarsToCents(rules.value("medishieldLife.claimLimits.firstTwoDaysExtraPerDay")) * min(days, 2)
        val dailyClaimable = min(applyRate(daily, wardRate), dailyLimit)
        val surgicalLimit = dollarsToCents(rules.table("medishieldLife.claimLimits.surgicalByTospTable", table))
        val surgicalClaimable = min(applyRate(surgical, surgicalRate), surgicalLimit)
        val claimable = min(dailyClaimable + surgicalClaimable, dollarsToCents(rules.value("medishieldLife.claimLimits.policyYear")))
        val deductible = min(claimable, dollarsToCents(rules.value("medishieldLife.deductible.${deductibleClass(ward)}")))
        val coIns = coInsurance(claimable, deductible)
        return Insurer(claimable, deductible, coIns, claimable - deductible - coIns)
    }

    private fun shieldPlan(input: WaterfallInput, plan: Coverage.ShieldPlan, gross: Long, assumptions: MutableList<String>): Insurer {
        var factor = 1.0
        val ward = input.admission.wardType
        if (WARD_RANK.getValue(ward) > WARD_RANK.getValue(plan.wardEntitlement)) {
            if (plan.outsideEntitlementProRation == null) {
                assumptions += "Your ward is above your plan's entitlement, but no pro-ration factor was found, so none was applied."
            } else {
                factor *= plan.outsideEntitlementProRation
            }
        }
        if (!input.claim.panelDoctor && !input.claim.preAuthorised && plan.nonPanelWithoutPreAuthProRation != null) {
            factor *= plan.nonPanelWithoutPreAuthProRation
        }
        val claimable = applyRate(gross, factor)
        val deductibleDollars = plan.deductible ?: rules.value("medishieldLife.deductible.${deductibleClass(ward)}").also {
            assumptions += "Your policy deductible was not found, so the MediShield Life deductible for this ward was used."
        }
        val deductible = min(claimable, dollarsToCents(deductibleDollars))
        val rate = plan.coInsuranceRate ?: rules.value("integratedShieldPlan.defaultCoInsuranceRate").also {
            assumptions += "Your policy co-insurance was not found, so the typical rate was used."
        }
        val coIns = applyRate(claimable - deductible, rate)
        return Insurer(claimable, deductible, coIns, claimable - deductible - coIns)
    }

    /** Rider share of the deductible and co-insurance; returns what the rider pays. */
    private fun riderPays(rider: RiderDetails?, capApplies: Boolean, plan: Insurer, assumptions: MutableList<String>): Long {
        if (rider == null) return 0L
        val cutoff = rules.text("rider.newRiderSoldFrom")
        val design = rider.riderDesign ?: rider.purchasedOn?.let { if (it >= cutoff) "new" else "legacy" } ?: "legacy".also {
            assumptions += "Your rider's purchase date and design were not found, so it was treated as an existing-design rider."
        }
        fun capped(base: Long, rate: Double, cap: Long): Long = applyRate(base, rate).let { if (capApplies) min(it, cap) else it }
        return if (design == "legacy") {
            val share = plan.deductible + plan.coInsurance
            val coPayment = min(share, capped(plan.claimable, rules.value("rider.legacyCoPaymentRate"), dollarsToCents(rules.value("rider.legacyCoPaymentCapPerYear"))))
            share - coPayment
        } else {
            val coPayment = min(plan.coInsurance, capped(plan.claimable - plan.deductible, rules.value("rider.newCoPaymentRate"), dollarsToCents(rules.value("rider.newCoPaymentCapPerYear"))))
            plan.coInsurance - coPayment
        }
    }

    private fun medisaveLimit(admission: Admission): Long {
        val hospital = if (isDaySurgery(admission.wardType)) {
            dollarsToCents(rules.value("medisave.daySurgeryPerDay")) * admission.days
        } else {
            dollarsToCents(rules.value("medisave.inpatientFirstTwoDaysPerDay")) * min(admission.days, 2) +
                dollarsToCents(rules.value("medisave.inpatientAfterTwoDaysPerDay")) * max(admission.days - 2, 0)
        }
        return hospital + dollarsToCents(rules.table("medisave.surgicalByTospTable", admission.tospTable))
    }

    fun calculate(input: WaterfallInput): WaterfallResult {
        val c = input.admission.charges
        val gross = listOf(c.hospital, c.surgeon, c.anaesthetist, c.attendance).sumOf { dollarsToCents(it) }
        val assumptions = mutableListOf<String>()
        val msl = medishieldLife(input)
        var mslSegment = msl.payout
        var planSegment = 0L
        var riderSegment = 0L
        val coverage = input.coverage
        if (coverage is Coverage.ShieldPlan) {
            val plan = shieldPlan(input, coverage, gross, assumptions)
            // A Shield plan includes MediShield Life, so it never pays less than MediShield Life alone.
            val insurerPays = max(plan.payout, msl.payout)
            if (msl.payout > plan.payout) assumptions += "MediShield Life alone pays more than your plan's terms here, so its payout was used."
            val rider = riderPays(coverage.rider, input.claim.panelDoctor || input.claim.preAuthorised, plan, assumptions)
            riderSegment = min(rider, gross - insurerPays)
            mslSegment = msl.payout
            planSegment = insurerPays - msl.payout
        }
        val youPay = gross - mslSegment - planSegment - riderSegment
        val balance = input.medisaveBalance?.let { dollarsToCents(it) } ?: Long.MAX_VALUE
        val medisave = minOf(youPay, medisaveLimit(input.admission), balance)
        return WaterfallResult(
            grossBill = gross,
            segments = Segments(mslSegment, planSegment, riderSegment, medisave, youPay - medisave),
            youPayBeforeMedisave = youPay,
            assumptions = assumptions,
        )
    }
}

fun formatDollars(cents: Long): String {
    val sign = if (cents < 0) "-" else ""
    val abs = kotlin.math.abs(cents)
    return "${sign}S$${"%,d".format(abs / 100)}.${(abs % 100).toString().padStart(2, '0')}"
}

fun formatWholeDollars(cents: Long): String = formatDollars((cents / 100.0).roundToLong() * 100).removeSuffix(".00")
