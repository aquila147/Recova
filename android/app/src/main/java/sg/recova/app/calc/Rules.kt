package sg.recova.app.calc

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/**
 * shared/rules/rules.v1.json, the same file the web app uses (copied into assets at build
 * time). Every figure there has a CPF or MOH source and a verified date.
 */
class Rules(json: String) {
    private val root: JsonObject = Json.parseToJsonElement(json).jsonObject

    private fun node(path: String): JsonObject =
        path.split('.').fold(root) { current, key ->
            current[key]?.jsonObject ?: error("Rule $path is missing")
        }

    /** The `value` of a figure, e.g. "medishieldLife.deductible.classA". */
    fun value(path: String): Double = node(path)["value"]!!.jsonPrimitive.content.toDouble()

    fun text(path: String): String = node(path)["value"]!!.jsonPrimitive.content

    /** One entry of a table figure, e.g. table("medisave.surgicalByTospTable", "5C"). */
    fun table(path: String, key: String): Double =
        node(path)["values"]!!.jsonObject[key]?.jsonPrimitive?.content?.toDouble()
            ?: error("Rule $path has no entry $key")
}
