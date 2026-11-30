package sg.recova.app

import java.io.File
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import sg.recova.app.privacy.regexScrub

/** The same fictional fixtures the web scrub tests use. */
class RegexScrubTest {
    private val repo = File("../..").canonicalFile
    private val personal = Json.parseToJsonElement(File(repo, "shared/fixtures/privacy/fake-personal-values.json").readText()).jsonObject
    private val quote = regexScrub(File(repo, "shared/fixtures/privacy/fake-quote.txt").readText()).text

    @Test
    fun removesEveryPersonalValueInTheQuote() {
        val inQuote = listOf("Testa Fakename Binte Example", "S9912345A", "Blk 999 Imaginary Avenue 9 #99-99 Singapore 999999", "9123 4567", "Complete tear of anterior cruciate ligament")
        for (value in inQuote) assertFalse("still contains $value", quote.contains(value))
    }

    @Test
    fun keepsAmountsAndTheProcedureCode() {
        for (value in personal["mustSurvive"]!!.jsonArray.map { it.jsonPrimitive.content }) {
            if (value in listOf("$3,500", "10%", "15 Dec 2025", "Private hospital")) continue // policy-only values
            assertTrue("lost $value", quote.contains(value))
        }
        assertTrue(quote.contains("SB701K"))
    }
}
