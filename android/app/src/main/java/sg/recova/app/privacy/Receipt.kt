package sg.recova.app.privacy

import androidx.compose.runtime.mutableStateListOf

/** The privacy receipt: every step this app ran, and where. Memory only. */
data class ReceiptStep(val label: String, val detail: String, val where: String)

class Receipt {
    val steps = mutableStateListOf<ReceiptStep>()
    fun record(label: String, detail: String, where: String) {
        steps += ReceiptStep(label, detail, where)
    }
    val cloudCalls: Int get() = steps.count { it.where.startsWith("Cloud") }
}
