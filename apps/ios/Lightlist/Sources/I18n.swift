import Foundation
import SwiftUI

@MainActor
final class Translations: ObservableObject {
    @Published private(set) var language: String = "ja"
    private var dict: [String: Any] = [:]
    private var strings: [String: String] = [:]

    private static let supported = ["ja", "en", "es", "de", "fr", "ko", "zh-CN", "hi", "ar", "pt-BR", "id"]
    private static var allLocales: [String: Any]?

    init() {
        load(language: UserDefaults.standard.string(forKey: cachedLanguageKey) ?? resolveDeviceLanguage())
    }

    private static func loadAllLocales() -> [String: Any] {
        if let allLocales {
            return allLocales
        }
        guard let url = Bundle.main.url(forResource: "locales", withExtension: "json"),
            let data = try? Data(contentsOf: url),
            let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
        else {
            allLocales = [:]
            return [:]
        }
        allLocales = json
        return json
    }

    func load(language: String) {
        let lang = Self.supported.contains(language) ? language : "ja"
        guard lang != self.language || strings.isEmpty else { return }
        guard let locale = Self.loadAllLocales()[lang] as? [String: Any] else {
            dict = [:]
            strings = [:]
            return
        }
        dict = locale
        var flattened: [String: String] = [:]
        Self.flatten(locale, prefix: "", into: &flattened)
        strings = flattened
        self.language = lang
    }

    private static func flatten(_ node: [String: Any], prefix: String, into result: inout [String: String]) {
        for (key, value) in node {
            if let text = value as? String {
                result[prefix + key] = text
            } else if let child = value as? [String: Any] {
                flatten(child, prefix: prefix + key + ".", into: &result)
            }
        }
    }

    func t(_ key: String, _ vars: [String: String] = [:]) -> String {
        guard var result = strings[key] else { return key }
        for (k, v) in vars {
            result = result.replacingOccurrences(of: "{{\(k)}}", with: v)
        }
        return result
    }

    func getRawDict() -> [String: Any] {
        return dict
    }

    static func initialTaskListName(for language: String) -> String {
        let lang = supported.contains(language) ? language : "ja"
        let app = (loadAllLocales()[lang] as? [String: Any])?["app"] as? [String: Any]
        return app?["initialTaskListName"] as? String ?? "app.initialTaskListName"
    }

    private static var relativePatternsCache: [String: [TaskDatePattern]] = [:]

    func getRelativePatterns() -> [TaskDatePattern] {
        Self.getRelativePatterns(for: language)
    }

    static func getRelativePatterns(for language: String) -> [TaskDatePattern] {
        let lang = supported.contains(language) ? language : "ja"
        if let cached = relativePatternsCache[lang] {
            return cached
        }
        guard let locale = loadAllLocales()[lang] as? [String: Any] else {
            return []
        }
        let patterns = getRelativePatterns(from: locale)
        relativePatternsCache[lang] = patterns
        return patterns
    }

    private static func getRelativePatterns(from dict: [String: Any]) -> [TaskDatePattern] {
        let datePatterns = dict["datePatterns"] as? [String: Any]
        let relative = datePatterns?["relative"] as? [[String: Any]] ?? []
        let weekdays = datePatterns?["weekdays"] as? [String: Int] ?? [:]

        return relative.compactMap { p in
            guard let pattern = p["pattern"] as? String else { return nil }
            let optionsStr = p["options"] as? String ?? ""
            var options: NSRegularExpression.Options = []
            if optionsStr.contains("i") { options.insert(.caseInsensitive) }

            return TaskDatePattern(pattern: pattern, options: options) { groups in
                if let offset = p["offset"] as? Int {
                    return makeTaskOffsetDate(offset)
                }
                if let groupIndex = p["offsetGroup"] as? Int, groups.indices.contains(groupIndex), let offset = Int(groups[groupIndex]) {
                    return makeTaskOffsetDate(offset)
                }
                if let groupIndex = p["weekdayGroup"] as? Int, groups.indices.contains(groupIndex) {
                    let key = groups[groupIndex]
                    return resolveWeekdayDate(key: key, weekdays: weekdays)
                }
                return nil
            }
        }
    }

    private static func resolveWeekdayDate(key: String, weekdays: [String: Int]) -> Date? {
        let target = weekdays[key] ?? weekdays.first { $0.key.lowercased() == key.lowercased() }?.value
        guard let target else { return nil }
        let current = currentGregorianCalendar().component(.weekday, from: Date())
        return makeTaskOffsetDate(nextTaskWeekdayOffset(targetDay: target + 1, currentDay: current))
    }
}

func isSupportedLanguage(_ language: String) -> Bool {
    supportedLanguages.contains { $0.code == language }
}

func normalizeLanguageCode(_ language: String) -> String {
    isSupportedLanguage(language) ? language : "ja"
}

func resolveDeviceLanguage() -> String {
    let primary = Locale.preferredLanguages.first?.split(separator: "-").first.map { $0.lowercased() } ?? "ja"
    switch primary {
    case "zh": return "zh-CN"
    case "pt": return "pt-BR"
    case "in": return "id"
    default: return normalizeLanguageCode(primary)
    }
}

func localeIdentifier(for language: String) -> String {
    switch normalizeLanguageCode(language) {
    case "en":
        return "en_US"
    case "es":
        return "es_ES"
    case "de":
        return "de_DE"
    case "fr":
        return "fr_FR"
    case "ko":
        return "ko_KR"
    case "zh-CN":
        return "zh_CN"
    case "hi":
        return "hi_IN"
    case "ar":
        return "ar"
    case "pt-BR":
        return "pt_BR"
    case "id":
        return "id_ID"
    default:
        return "ja_JP"
    }
}

func firstWeekday(for language: String) -> Int {
    switch language {
    case "es", "de", "fr", "zh-CN", "id":
        return 2
    case "ar":
        return 7
    default:
        return 1
    }
}
