package com.lightlist.app

import android.content.Context
import android.text.format.DateFormat
import androidx.compose.foundation.layout.offset
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.input.key.key
import java.util.Calendar
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.Date
import java.util.TimeZone
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.key
import org.json.JSONObject

class Translations {
    private var dict by mutableStateOf(JSONObject())
    private var strings by mutableStateOf<Map<String, String>>(emptyMap())
    private var currentLanguage by mutableStateOf("ja")

    companion object {
        val supported = listOf("ja","en","es","de","fr","ko","zh-CN","hi","ar","pt-BR","id")
        fun isSupported(language: String): Boolean = supported.contains(language)
        @Volatile
        private var allLocales: JSONObject? = null

        fun preload(context: Context) {
            loadLocales(context)
        }

        private fun loadLocales(context: Context): JSONObject {
            allLocales?.let { return it }
            return synchronized(this) {
                allLocales ?: try {
                    context.assets.open("locales.json").bufferedReader().use {
                        JSONObject(it.readText())
                    }
                } catch (_: Exception) {
                    JSONObject()
                }.also { allLocales = it }
            }
        }

        private fun flatten(node: JSONObject, prefix: String, result: HashMap<String, String>) {
            val keys = node.keys()
            while (keys.hasNext()) {
                val key = keys.next()
                when (val value = node.get(key)) {
                    is String -> result[prefix + key] = value
                    is JSONObject -> flatten(value, "$prefix$key.", result)
                }
            }
        }

        fun from(context: Context, language: String): Translations =
            Translations().apply { load(context, language) }

        private val relativePatternsCache = java.util.concurrent.ConcurrentHashMap<String, List<TaskDatePattern>>()

        fun getRelativePatterns(language: String): List<TaskDatePattern> {
            val lang = if (isSupported(language)) language else "ja"
            relativePatternsCache[lang]?.let { return it }
            val locale = allLocales?.optJSONObject(lang) ?: return emptyList()
            return getRelativePatternsFromDict(locale).also { relativePatternsCache[lang] = it }
        }

        private fun getRelativePatternsFromDict(dict: JSONObject): List<TaskDatePattern> {
            val datePatterns = dict.optJSONObject("datePatterns") ?: return emptyList()
            val relative = datePatterns.optJSONArray("relative") ?: return emptyList()
            val weekdays = datePatterns.optJSONObject("weekdays") ?: JSONObject()

            return List(relative.length()) { i ->
                val p = relative.getJSONObject(i)
                val pattern = p.getString("pattern")
                val options = if (p.optString("options").contains("i")) setOf(RegexOption.IGNORE_CASE) else emptySet()

                TaskDatePattern(Regex(pattern, options)) { match ->
                    if (p.has("offset")) {
                        return@TaskDatePattern makeTaskOffsetDate(p.getInt("offset"))
                    }
                    if (p.has("offsetGroup")) {
                        val groupIndex = p.getInt("offsetGroup")
                        val offset = match.groupValues.getOrNull(groupIndex)?.toIntOrNull()
                        if (offset != null) return@TaskDatePattern makeTaskOffsetDate(offset)
                    }
                    if (p.has("weekdayGroup")) {
                        val groupIndex = p.getInt("weekdayGroup")
                        val key = match.groupValues.getOrNull(groupIndex)
                        if (key != null) {
                            return@TaskDatePattern resolveWeekdayDate(key, weekdays)
                        }
                    }
                    null
                }
            }
        }

        private fun resolveWeekdayDate(key: String, weekdays: JSONObject): Date? {
            val target = if (weekdays.has(key)) weekdays.getInt(key) else findWeekday(key, weekdays)
            val current = currentGregorianCalendar().get(Calendar.DAY_OF_WEEK) - 1
            return target?.let { makeTaskOffsetDate(nextTaskWeekdayOffset(it, current)) }
        }

        private fun findWeekday(key: String, weekdays: JSONObject): Int? {
            val lowerKey = key.lowercase(Locale.ROOT)
            val keys = weekdays.keys()
            while (keys.hasNext()) {
                val candidate = keys.next()
                if (candidate.lowercase(Locale.ROOT) == lowerKey) return weekdays.getInt(candidate)
            }
            return null
        }
    }

    private var cachedPinPrefixes: List<String>? = null

    fun load(context: Context, language: String) {
        val lang = if (isSupported(language)) language else "ja"
        val locale = loadLocales(context).optJSONObject(lang) ?: JSONObject()
        currentLanguage = lang
        dict = locale
        strings = HashMap<String, String>().also { flatten(locale, "", it) }
        cachedPinPrefixes = null
    }

    fun languageTag(): String = currentLanguage

    fun t(key: String, vars: Map<String, String> = emptyMap()): String {
        var result = strings[key] ?: return key
        vars.forEach { (k, v) -> result = result.replace("{{$k}}", v) }
        return result
    }

    fun getPinPrefixes(): List<String> {
        cachedPinPrefixes?.let { return it }
        val prefixes = dict.optJSONArray("pinPrefixes")
        val list = mutableListOf<String>()
        if (prefixes != null) {
            for (i in 0 until prefixes.length()) {
                list.add(prefixes.getString(i))
            }
        }
        return (listOf("pin", "pinned") + list).distinct().sortedByDescending { it.length }
            .also { cachedPinPrefixes = it }
    }

    fun getRelativePatterns(): List<TaskDatePattern> {
        return Translations.getRelativePatterns(currentLanguage)
    }
}

val LocalTranslations = compositionLocalOf { Translations() }

fun calendarWeekStart(languageTag: String): Int = when (languageTag) {
    "es", "de", "fr", "zh-CN", "id" -> Calendar.MONDAY
    "ar" -> Calendar.SATURDAY
    else -> Calendar.SUNDAY
}

fun normalizeLanguageCode(language: String): String {
    return if (Translations.isSupported(language)) language else "ja"
}

fun resolveDeviceLanguage(context: Context): String {
    val locale = context.resources.configuration.locales[0] ?: return "ja"
    val language = locale.language
    return when {
        language == "zh" -> "zh-CN"
        language == "pt" -> "pt-BR"
        language == "in" -> "id"
        Translations.isSupported(language) -> language
        else -> "ja"
    }
}

fun resolveStartupLanguage(
    context: Context,
    userId: String?,
    settingsLanguage: String
): String {
    return if (userId == null) {
        resolveDeviceLanguage(context)
    } else {
        normalizeLanguageCode(settingsLanguage)
    }
}

fun localeForLanguage(languageTag: String): Locale {
    return when (languageTag) {
        "zh-CN" -> Locale.SIMPLIFIED_CHINESE
        "pt-BR" -> Locale.Builder().setLanguage("pt").setRegion("BR").build()
        else -> Locale.forLanguageTag(languageTag).takeIf { it.language.isNotBlank() } ?: Locale.JAPANESE
    }
}

fun formatDateForLocale(
    dateKey: String,
    languageTag: String,
    skeleton: String
): String {
    return try {
        val date = parseTaskInputDate(dateKey) ?: return dateKey
        synchronized(localeDateFormats) {
            localeDateFormats.getOrPut("$languageTag|$skeleton") {
                val locale = localeForLanguage(languageTag)
                SimpleDateFormat(DateFormat.getBestDateTimePattern(locale, skeleton), locale)
            }.apply { timeZone = TimeZone.getDefault() }.format(date)
        }
    } catch (_: Exception) {
        dateKey
    }
}

private val localeDateFormats = HashMap<String, SimpleDateFormat>()
