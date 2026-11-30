@file:OptIn(PublicPreviewAPI::class)

package sg.recova.app.ai

import com.google.firebase.Firebase
import com.google.firebase.ai.DownloadStatus
import com.google.firebase.ai.InferenceMode
import com.google.firebase.ai.InferenceSource
import com.google.firebase.ai.OnDeviceConfig
import com.google.firebase.ai.OnDeviceModelStatus
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.GenerativeBackend
import com.google.firebase.ai.type.PublicPreviewAPI
import kotlinx.coroutines.flow.Flow

/**
 * T3 · Read the hospital quote, on Android.
 *
 * Mode: ONLY_ON_DEVICE (Gemini Nano through Firebase AI Logic). A quote describes a person's
 * treatment, so it is read only on the device, from text already scrubbed by the regex pass.
 * If Gemini Nano is not available, the app shows the manual form instead; nothing goes to the
 * cloud from here.
 */
class OnDeviceReader {
    private val model = Firebase.ai(backend = GenerativeBackend.googleAI()).generativeModel(
        modelName = "gemini-3.5-flash-lite",
        onDeviceConfig = OnDeviceConfig(mode = InferenceMode.ONLY_ON_DEVICE, maxOutputTokens = 256),
    )

    /** Present whenever onDeviceConfig is set; missing only if firebase-ai-ondevice is not on the classpath. */
    private val device get() = checkNotNull(model.onDeviceExtension) { "firebase-ai-ondevice is missing" }

    suspend fun status(): OnDeviceModelStatus = device.checkStatus()

    fun download(): Flow<DownloadStatus> = device.download()

    suspend fun warmUp() = device.warmUp()

    data class Answer(val text: String, val onDevice: Boolean)

    suspend fun read(prompt: String): Answer {
        val response = model.generateContent(prompt)
        return Answer(response.text.orEmpty(), response.inferenceSource == InferenceSource.ON_DEVICE)
    }
}
