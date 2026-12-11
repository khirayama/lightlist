import CoreImage.CIFilterBuiltins
import CryptoKit
import FirebaseAnalytics
@preconcurrency import FirebaseAuth
import FirebaseCore
import FirebaseCrashlytics
@preconcurrency import FirebaseFirestore
import FirebaseMessaging
import Foundation
import Network
import Security
import SwiftUI
import UIKit
import UserNotifications
import os

private let authSignInTimeoutSeconds: TimeInterval = 10
private let shareCodeCharacters = Array("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789")
private let shareCodePattern = #"^[A-Z0-9]{8}$"#

nonisolated private func appError(_ description: String? = nil) -> NSError {
    NSError(domain: "com.lightlist", code: -1, userInfo: description.map { [NSLocalizedDescriptionKey: $0] })
}

nonisolated private func isSafeId(_ id: String) -> Bool {
    id.range(of: #"^[A-Za-z0-9_-]{1,128}$"#, options: .regularExpression) != nil
        && id != "__proto__" && id != "constructor" && id != "prototype"
}

private func normalizedShareCode(_ rawValue: String) -> String? {
    let shareCode = rawValue.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
    guard shareCode.range(of: shareCodePattern, options: .regularExpression) != nil else {
        return nil
    }
    return shareCode
}

private func normalizedShareCodeInput(_ rawValue: String) -> String? {
    let input = rawValue.trimmingCharacters(in: .whitespacesAndNewlines)
    guard let components = URLComponents(string: input), components.scheme != nil else {
        return normalizedShareCode(input)
    }
    return normalizedShareCode(components.queryItems?.first(where: { $0.name == "code" })?.value ?? "")
}

private func generateRandomShareCode() throws -> String {
    let characterCount = shareCodeCharacters.count
    let largestAcceptableByte = UInt8.max - (UInt8.max % UInt8(characterCount))
    var result = ""
    result.reserveCapacity(8)

    while result.count < 8 {
        var byte: UInt8 = 0
        let status = SecRandomCopyBytes(kSecRandomDefault, 1, &byte)
        guard status == errSecSuccess else {
            throw NSError(domain: "com.lightlist", code: Int(status), userInfo: [NSLocalizedDescriptionKey: "共有コードの生成に失敗しました"])
        }
        guard byte < largestAcceptableByte else { continue }
        result.append(shareCodeCharacters[Int(byte) % characterCount])
    }
    return result
}

enum PendingDeepLink: Equatable {
    case shareCode(String)
    case taskList(String)
}

private func parseDeepLink(_ url: URL) -> PendingDeepLink? {
    let scheme = url.scheme?.lowercased()
    let host = url.host?.lowercased()
    let pathComponents = url.pathComponents.filter { $0 != "/" }
    let queryItems = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems

    if scheme == "https", host == "lightlist.app", url.port == nil || url.port == 443 {
        if let taskListId = queryItems?.first(where: { $0.name == "taskListId" })?.value,
            isSafeId(taskListId)
        {
            return .taskList(taskListId)
        }
        if pathComponents.count == 1,
            pathComponents[0].lowercased() == "sharecodes",
            let shareCode = normalizedShareCode(queryItems?.first(where: { $0.name == "code" })?.value ?? "")
        {
            return .shareCode(shareCode)
        }
    }

    return nil
}

nonisolated private func dynamicColor(
    _ light: UInt32,
    _ dark: UInt32,
    lightOpacity: CGFloat = 1,
    darkOpacity: CGFloat = 1
) -> Color {
    Color(
        UIColor { traits in
            let isDark = traits.userInterfaceStyle == .dark
            let hex = isDark ? dark : light
            return UIColor(
                red: CGFloat((hex >> 16) & 0xFF) / 255,
                green: CGFloat((hex >> 8) & 0xFF) / 255,
                blue: CGFloat(hex & 0xFF) / 255,
                alpha: isDark ? darkOpacity : lightOpacity
            )
        })
}

private enum AppPalette {
    static let pageBackground = Color("AppPalettePageBackground")
    static let cardSurface = Color("AppPaletteCardSurface")
    static let mutedText = Color("AppPaletteMutedText")
    static let primary = dynamicColor(0x111827, 0xF9FAFB)
    static let onPrimary = dynamicColor(0xF9FAFB, 0x111827)
    static let toggleTint = dynamicColor(0x111827, 0x6B7280)
    static let border = dynamicColor(0xD1D5DB, 0x374151)
    static let inputBorder = dynamicColor(0x6B7280, 0x6B7280)
    static let inputBorderOnColor = dynamicColor(0x374151, 0x374151)
    static let fieldBackground = dynamicColor(0xFFFFFF, 0x030712)
    static let fieldLabel = dynamicColor(0x374151, 0xD1D5DB)
    static let placeholder = dynamicColor(0x111827, 0xF9FAFB, lightOpacity: 0.64, darkOpacity: 0.68)
    static let subtleIcon = dynamicColor(0x111827, 0xF9FAFB, lightOpacity: 0.5, darkOpacity: 0.55)
    static let subtleText = dynamicColor(0x111827, 0xF9FAFB, lightOpacity: 0.64, darkOpacity: 0.68)
    static let subtleIconOnColor = dynamicColor(0x111827, 0x111827, lightOpacity: 0.66, darkOpacity: 0.66)
    static let subtleTextOnColor = dynamicColor(0x111827, 0x111827, lightOpacity: 0.84, darkOpacity: 0.84)
    static let rowHover = dynamicColor(0x111827, 0xF9FAFB, lightOpacity: 0.05, darkOpacity: 0.06)
    static let rowActive = dynamicColor(0x111827, 0xF9FAFB, lightOpacity: 0.07, darkOpacity: 0.10)
    static let todayRing = dynamicColor(0x6B7280, 0x6B7280)
    static let outsideDay = subtleText
    static let danger = dynamicColor(0xDC2626, 0xF87171)
}

private enum AppMetrics {
    static let controlHeight: CGFloat = 44
    static let controlCornerRadius: CGFloat = 12
    static let sheetCalendarCornerRadius: CGFloat = 16
    static let pageHorizontalPadding: CGFloat = 16
    static let regularPageHorizontalPadding: CGFloat = 24
    static let regularPageTopPadding: CGFloat = 40
    static let settingsMaxWidth: CGFloat = 640
    static let taskColumnMaxWidth: CGFloat = 672
    static let authCardMaxWidth: CGFloat = 576
    static let listDotSize: CGFloat = 10
    static let regularLayoutMinWidth: CGFloat = 840
}

private enum AppTypography {
    static let body: Font = .custom("GenInterfaceJP-Regular", size: 17, relativeTo: .body)
    static let bodyMedium: Font = .custom("GenInterfaceJP-Medium", size: 17, relativeTo: .body)
    static let bodyBold: Font = .custom("GenInterfaceJP-Bold", size: 17, relativeTo: .body)
    static let subheadline: Font = .custom("GenInterfaceJP-Regular", size: 15, relativeTo: .subheadline)
    static let subheadlineMedium: Font = .custom("GenInterfaceJP-Medium", size: 15, relativeTo: .subheadline)
    static let subheadlineSemibold: Font = .custom("GenInterfaceJP-SemiBold", size: 15, relativeTo: .subheadline)
    static let caption: Font = .custom("GenInterfaceJP-Regular", size: 12, relativeTo: .caption)
    static let footnoteMedium: Font = .custom("GenInterfaceJP-Medium", size: 13, relativeTo: .footnote)
    static let captionSemibold: Font = .custom("GenInterfaceJP-SemiBold", size: 12, relativeTo: .caption)
    static let sectionTitle: Font = .custom("GenInterfaceJPDisplay-Bold", size: 20, relativeTo: .title3)
    static let captionMedium: Font = .custom("GenInterfaceJP-Medium", size: 12, relativeTo: .caption)
    static let footnoteSemibold: Font = .custom("GenInterfaceJP-SemiBold", size: 13, relativeTo: .footnote)
    static let bodySemibold: Font = .custom("GenInterfaceJP-SemiBold", size: 17, relativeTo: .body)
    static let pageTitle: Font = .custom("GenInterfaceJPDisplay-Bold", size: 26, relativeTo: .title)
    static let brand: Font = .custom("GenInterfaceJPDisplay-Bold", size: 19, relativeTo: .title3)
}

private enum AppButtonVariant {
    case primary
    case secondary
    case tonal
    case ghost
    case danger
}

private enum AppMotion {
    static let pressIn = Animation.easeOut(duration: 0.08)
    static let release = Animation.spring(response: 0.32, dampingFraction: 0.55)
    static let taskEnter = Animation.timingCurve(0.22, 1, 0.36, 1, duration: 0.24)

    static func press(_ isPressed: Bool, reduceMotion: Bool) -> Animation? {
        reduceMotion ? nil : (isPressed ? pressIn : release)
    }
}

private struct CompletionPressStyle: ButtonStyle {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed && !reduceMotion ? 0.78 : 1)
            .animation(AppMotion.press(configuration.isPressed, reduceMotion: reduceMotion), value: configuration.isPressed)
    }
}

private struct CompletionRipple: View {
    let completed: Bool
    let reduceMotion: Bool

    private struct Frame {
        var scale: CGFloat = 1
        var opacity: Double = 0
    }

    var body: some View {
        Circle()
            .fill(Color.primary)
            .keyframeAnimator(initialValue: Frame(), trigger: completed) { content, frame in
                content
                    .scaleEffect(frame.scale)
                    .opacity(frame.opacity)
            } keyframes: { _ in
                KeyframeTrack(\.scale) {
                    MoveKeyframe(1)
                    CubicKeyframe(2, duration: 0.36)
                }
                KeyframeTrack(\.opacity) {
                    MoveKeyframe(completed && !reduceMotion ? 0.25 : 0)
                    LinearKeyframe(0, duration: 0.36)
                }
            }
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }
}

private struct StrikethroughText: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let text: String
    let font: Font
    let foreground: Color
    let strikeColor: Color
    let isStruck: Bool

    var body: some View {
        Text(text)
            .font(font)
            .foregroundStyle(foreground)
            .overlay {
                Text(text)
                    .font(font)
                    .foregroundStyle(Color.clear)
                    .strikethrough(true, color: strikeColor)
                    .mask {
                        GeometryReader { proxy in
                            Rectangle()
                                .frame(width: isStruck ? proxy.size.width : 0)
                                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                        }
                    }
                    .animation(reduceMotion ? nil : .timingCurve(0.22, 1, 0.36, 1, duration: 0.15), value: isStruck)
                    .accessibilityHidden(true)
            }
    }
}

private struct TaskStateNotice: View {
    @EnvironmentObject var translations: Translations
    let icon: String
    let titleKey: String
    var hintKey: String? = nil
    var color: Color = AppPalette.mutedText

    var body: some View {
        VStack(spacing: 8) {
            Image(systemName: icon)
                .font(.system(size: 24, weight: .regular))
                .frame(width: 48, height: 48)
                .background(color.opacity(0.08), in: Circle())
                .padding(.bottom, 4)
                .accessibilityHidden(true)
            Text(translations.t(titleKey))
                .font(AppTypography.subheadlineSemibold)
            if let hintKey {
                Text(translations.t(hintKey))
                    .font(AppTypography.subheadline)
                    .frame(maxWidth: 320)
            }
        }
        .foregroundStyle(color)
        .multilineTextAlignment(.center)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity)
        .padding(.horizontal, 16)
        .padding(.vertical, 32)
        .accessibilityElement(children: .combine)
    }
}

private struct AllTasksCompletedNotice: View {
    let color: Color

    var body: some View {
        TaskStateNotice(
            icon: "checkmark",
            titleKey: "pages.tasklist.allCompleted",
            hintKey: "pages.tasklist.allCompletedHint",
            color: color
        )
    }
}

private struct TaskLoadingPlaceholder: View {
    @EnvironmentObject var translations: Translations
    var detail = false

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            VStack(alignment: .leading, spacing: 16) {
                if detail {
                    RoundedRectangle(cornerRadius: 4).frame(width: 160, height: 24)
                    RoundedRectangle(cornerRadius: 14).frame(height: 44)
                    Color.clear.frame(height: 28)
                }
                ForEach(0..<3) { index in
                    HStack(spacing: 12) {
                        Circle().frame(width: 20, height: 20)
                        RoundedRectangle(cornerRadius: 4).frame(width: index == 2 ? 128 : 160, height: 16)
                        Spacer(minLength: 0)
                    }
                    .frame(height: 44)
                }
            }
            .foregroundStyle(AppPalette.border.opacity(0.55))
            .accessibilityHidden(true)
            Text(translations.t("common.loading"))
                .font(AppTypography.subheadline)
                .foregroundStyle(AppPalette.mutedText)
                .frame(maxWidth: .infinity)
        }
        .padding(.horizontal, detail ? 16 : 12)
        .padding(.top, detail ? 40 : 8)
        .frame(maxWidth: AppMetrics.taskColumnMaxWidth)
        .frame(maxWidth: .infinity, maxHeight: detail ? .infinity : nil, alignment: .top)
        .background(detail ? AppPalette.pageBackground : Color.clear)
    }
}

private struct AppButtonStyle: ButtonStyle {
    let variant: AppButtonVariant
    var fullWidth = false
    var cornerRadius: CGFloat = AppMetrics.controlCornerRadius
    var horizontalPadding: CGFloat? = nil
    @Environment(\.isEnabled) private var isEnabled
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func makeBody(configuration: Configuration) -> some View {
        let shape = RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
        return configuration.label
            .font(AppTypography.subheadlineSemibold)
            .multilineTextAlignment(.center)
            .padding(.horizontal, horizontalPadding ?? (variant == .ghost || variant == .danger ? 12 : 16))
            .frame(maxWidth: fullWidth ? .infinity : nil, minHeight: AppMetrics.controlHeight)
            .foregroundStyle(foregroundColor)
            .background(backgroundColor(isPressed: configuration.isPressed), in: shape)
            .overlay {
                if variant == .secondary {
                    shape.strokeBorder(AppPalette.border, lineWidth: 1)
                }
            }
            .contentShape(shape)
            .opacity(isEnabled ? 1 : 0.45)
            .scaleEffect(configuration.isPressed && !reduceMotion ? 0.97 : 1)
            .animation(AppMotion.press(configuration.isPressed, reduceMotion: reduceMotion), value: configuration.isPressed)
    }

    private var foregroundColor: Color {
        switch variant {
        case .primary: return AppPalette.onPrimary
        case .secondary, .tonal: return .primary
        case .ghost: return AppPalette.mutedText
        case .danger: return AppPalette.danger
        }
    }

    private func backgroundColor(isPressed: Bool) -> Color {
        switch variant {
        case .primary: return AppPalette.primary.opacity(isPressed ? 0.88 : 1)
        case .secondary: return isPressed ? AppPalette.pageBackground : AppPalette.cardSurface
        case .tonal: return isPressed ? AppPalette.rowActive.opacity(1.6) : AppPalette.rowActive
        case .ghost, .danger: return isPressed ? AppPalette.rowHover : .clear
        }
    }
}

private struct AppIconButtonStyle: ButtonStyle {
    var size: CGFloat = AppMetrics.controlHeight
    @Environment(\.isEnabled) private var isEnabled
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .frame(width: size, height: size)
            .contentShape(Rectangle())
            .opacity(isEnabled ? 1 : 0.45)
            .scaleEffect(configuration.isPressed && !reduceMotion ? 0.94 : 1)
            .animation(AppMotion.press(configuration.isPressed, reduceMotion: reduceMotion), value: configuration.isPressed)
    }
}

private struct AppFieldModifier: ViewModifier {
    var monospaced = false

    func body(content: Content) -> some View {
        content
            .font(monospaced ? .system(.body, design: .monospaced) : AppTypography.body)
            .padding(.horizontal, 14)
            .padding(.vertical, 8)
            .frame(maxWidth: .infinity, minHeight: AppMetrics.controlHeight, alignment: .leading)
            .background(AppPalette.fieldBackground, in: RoundedRectangle(cornerRadius: AppMetrics.controlCornerRadius, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: AppMetrics.controlCornerRadius, style: .continuous)
                    .strokeBorder(AppPalette.border, lineWidth: 1)
            }
    }
}

private extension View {
    func appField(monospaced: Bool = false) -> some View {
        modifier(AppFieldModifier(monospaced: monospaced))
    }
}

private struct AppFormField<Content: View>: View {
    let label: String
    var error: String? = nil
    @ViewBuilder let content: () -> Content

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label)
                .font(AppTypography.subheadlineMedium)
                .foregroundStyle(AppPalette.fieldLabel)
            content()
            if let error {
                Text(error)
                    .font(AppTypography.caption)
                    .foregroundStyle(AppPalette.danger)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

private enum AppAlertVariant {
    case error
    case success
}

private struct AppAlert: View {
    let message: String
    var variant: AppAlertVariant = .error

    var body: some View {
        Text(message)
            .font(AppTypography.subheadline)
            .foregroundStyle(foregroundColor)
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
            .background(backgroundColor, in: RoundedRectangle(cornerRadius: AppMetrics.controlCornerRadius, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: AppMetrics.controlCornerRadius, style: .continuous)
                    .strokeBorder(borderColor, lineWidth: 1)
            }
            .accessibilityAddTraits(.updatesFrequently)
    }

    private var foregroundColor: Color {
        variant == .error ? dynamicColor(0x7F1D1D, 0xFEE2E2) : dynamicColor(0x064E3B, 0xD1FAE5)
    }

    private var backgroundColor: Color {
        variant == .error
            ? dynamicColor(0xFEF2F2, 0x7F1D1D, darkOpacity: 0.2)
            : dynamicColor(0xECFDF5, 0x064E3B, darkOpacity: 0.2)
    }

    private var borderColor: Color {
        variant == .error
            ? dynamicColor(0xFECACA, 0x7F1D1D, darkOpacity: 0.4)
            : dynamicColor(0xA7F3D0, 0x064E3B, darkOpacity: 0.4)
    }
}

private struct AppDialogAction {
    let title: String
    var disabled = false
    let action: () -> Void
}

private struct AppDialog<Content: View>: View {
    let title: String
    var description: String? = nil
    let cancel: AppDialogAction
    var confirm: AppDialogAction? = nil
    @ViewBuilder let content: () -> Content
    @State private var contentHeight: CGFloat = 240

    var body: some View {
        let chromeHeight: CGFloat = confirm == nil ? 88 : 144
        return VStack(spacing: 12) {
            AppActionSheetHeader(title: title, closeDisabled: cancel.disabled, onClose: cancel.action)
                .padding(.horizontal, 16)

            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    if let description {
                        Text(description)
                            .font(AppTypography.subheadline)
                            .foregroundStyle(AppPalette.mutedText)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    content()
                }
                .padding(.horizontal, 16)
                .padding(.bottom, confirm == nil ? 8 : 0)
                .frame(maxWidth: .infinity, alignment: .topLeading)
                .onGeometryChange(for: CGFloat.self) { proxy in
                    proxy.size.height
                } action: { height in
                    contentHeight = height
                }
            }
            .scrollBounceBehavior(.basedOnSize)

            if let confirm {
                Button(confirm.title, action: confirm.action)
                    .buttonStyle(AppButtonStyle(variant: .primary, fullWidth: true))
                    .disabled(confirm.disabled)
                    .padding(.horizontal, 16)
            }
        }
        .padding(.top, 16)
        .padding(.bottom, 16)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .background(AppPalette.cardSurface.ignoresSafeArea())
        .presentationDetents([.height(contentHeight + chromeHeight), .large])
        .presentationBackground(AppPalette.cardSurface)
        .presentationCornerRadius(28)
        .modifier(FittedPresentationSizing())
    }
}

private struct FittedSheetModifier: ViewModifier {
    @State private var contentHeight: CGFloat = 320

    func body(content: Content) -> some View {
        content
            .fixedSize(horizontal: false, vertical: true)
            .onGeometryChange(for: CGFloat.self) { proxy in
                proxy.size.height
            } action: { height in
                contentHeight = height
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
            .background(AppPalette.cardSurface.ignoresSafeArea())
            .presentationDetents([.height(contentHeight)])
            .presentationBackground(AppPalette.cardSurface)
            .presentationCornerRadius(28)
            .modifier(FittedPresentationSizing())
    }
}

private struct TaskToolbarButtonStyle: ButtonStyle {
    var hasColoredBackground = false
    @Environment(\.isEnabled) private var isEnabled
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(AppTypography.subheadlineMedium)
            .foregroundStyle(
                configuration.isPressed
                    ? Color.primary
                    : (hasColoredBackground ? AppPalette.subtleTextOnColor : AppPalette.subtleText)
            )
            .frame(minHeight: AppMetrics.controlHeight)
            .contentShape(Rectangle())
            .opacity(isEnabled ? 1 : 0.5)
            .scaleEffect(configuration.isPressed && !reduceMotion ? 0.97 : 1)
            .animation(AppMotion.press(configuration.isPressed, reduceMotion: reduceMotion), value: configuration.isPressed)
    }
}

private func shareCodeURLString(_ code: String) -> String {
    "https://lightlist.app/sharecodes/?code=\(code)"
}

@MainActor private var shareQRCodeCache: [String: UIImage] = [:]
@MainActor private let shareQRCodeContext = CIContext()

@MainActor private func shareQRCodeImage(_ code: String) -> UIImage? {
    if let cached = shareQRCodeCache[code] {
        return cached
    }
    let filter = CIFilter.qrCodeGenerator()
    filter.message = Data(shareCodeURLString(code).utf8)
    filter.correctionLevel = "M"
    guard let outputImage = filter.outputImage?.transformed(by: CGAffineTransform(scaleX: 8, y: 8)),
        let cgImage = shareQRCodeContext.createCGImage(outputImage, from: outputImage.extent)
    else {
        return nil
    }
    let image = UIImage(cgImage: cgImage)
    shareQRCodeCache[code] = image
    return image
}

private struct FittedPresentationSizing: ViewModifier {
    func body(content: Content) -> some View {
        if #available(iOS 18.0, *) {
            content.presentationSizing(.form.fitted(horizontal: false, vertical: true))
        } else {
            content
        }
    }
}

private struct AppActionSheetHeader: View {
    @EnvironmentObject var translations: Translations
    let title: String
    var closeDisabled = false
    let onClose: () -> Void

    var body: some View {
        HStack(spacing: 12) {
            Text(title)
                .font(AppTypography.bodySemibold)
                .lineLimit(1)
                .accessibilityAddTraits(.isHeader)
            Spacer(minLength: 0)
            Button(translations.t("common.close"), action: onClose)
                .buttonStyle(AppButtonStyle(variant: .ghost))
                .disabled(closeDisabled)
                .padding(.trailing, -12)
        }
        .frame(minHeight: AppMetrics.controlHeight)
    }
}

private struct AppPageTitle: View {
    let title: String

    var body: some View {
        Text(title)
            .font(AppTypography.pageTitle)
            .foregroundStyle(.primary)
            .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
            .accessibilityAddTraits(.isHeader)
    }
}

private extension View {
    func plainListRow(top: CGFloat = 0, bottom: CGFloat = 0, horizontal: CGFloat = 16) -> some View {
        listRowInsets(EdgeInsets(top: top, leading: horizontal, bottom: bottom, trailing: horizontal))
            .listRowSeparator(.hidden)
            .listRowBackground(Color.clear)
    }
}

private struct BrandLogoShape: Shape {
    nonisolated func path(in rect: CGRect) -> Path {
        let scale = min(rect.width, rect.height) / 1024
        func point(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
            CGPoint(x: rect.minX + x * scale, y: rect.minY + y * scale)
        }
        var path = Path()
        path.move(to: point(744, 272))
        path.addCurve(to: point(836, 503), control1: point(810, 332), control2: point(842, 416))
        path.addCurve(to: point(688, 749), control1: point(830, 596), control2: point(776, 686))
        path.addCurve(to: point(375, 804), control1: point(595, 816), control2: point(474, 840))
        path.addCurve(to: point(192, 601), control1: point(285, 772), control2: point(217, 695))
        path.addCurve(to: point(248, 338), control1: point(168, 512), control2: point(187, 415))
        path.addCurve(to: point(517, 204), control1: point(310, 260), control2: point(411, 211))
        path.addCurve(to: point(744, 272), control1: point(606, 198), control2: point(687, 221))
        path.closeSubpath()
        return path
    }
}

private struct BrandLogo: View {
    var size: CGFloat = 24

    var body: some View {
        BrandLogoShape()
            .fill(
                LinearGradient(
                    stops: [
                        .init(color: Color(red: 0.949, green: 0.949, blue: 0.949), location: 0),
                        .init(color: Color(red: 0.741, green: 0.741, blue: 0.741), location: 0.45),
                        .init(color: Color(red: 0.373, green: 0.373, blue: 0.373), location: 1),
                    ],
                    startPoint: UnitPoint(x: 220.0 / 1024, y: 180.0 / 1024),
                    endPoint: UnitPoint(x: 790.0 / 1024, y: 850.0 / 1024)
                )
            )
            .frame(width: size, height: size)
            .accessibilityHidden(true)
    }
}

private struct ListColorDot: View {
    let background: String?
    var size: CGFloat = AppMetrics.listDotSize

    var body: some View {
        Group {
            if let background, let color = Color(hex: background) {
                Circle().fill(color)
            } else {
                Circle().strokeBorder(AppPalette.todayRing, lineWidth: 1.5)
            }
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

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

    fileprivate func getRelativePatterns() -> [TaskDatePattern] {
        Self.getRelativePatterns(for: language)
    }

    fileprivate static func getRelativePatterns(for language: String) -> [TaskDatePattern] {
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

private let appLogger = Logger(subsystem: "app.lightlist.ios", category: "runtime")

private func log(_ eventName: String, _ params: [String: Any]? = nil) {
    #if DEBUG
        appLogger.debug("analytics event: \(eventName, privacy: .public)")
    #endif
    Analytics.logEvent(eventName, parameters: params)
}

private func syncErrorCategory(_ error: Error) -> String {
    "code_\((error as NSError).code)"
}

private func logSyncListenerError(source: String, error: Error) {
    let category = syncErrorCategory(error)
    log("app_sync_listener_error", ["source": source, "error_category": category])
    let crashError = NSError(domain: "com.lightlist.sync.\(source)", code: (error as NSError).code, userInfo: nil)
    Crashlytics.crashlytics().record(error: crashError)
}

private func nowMillis() -> Int64 {
    Int64(Date().timeIntervalSince1970 * 1000)
}

@MainActor
private enum InitialUserData {
    private static var requests: [String: Task<Void, Error>] = [:]

    static func ensure(uid: String, language: String) async throws {
        if let request = requests[uid] {
            return try await request.value
        }
        let request = Task { @MainActor in
            defer { requests[uid] = nil }
            try await createIfMissing(uid: uid, language: language)
        }
        requests[uid] = request
        try await request.value
    }

    private static func createIfMissing(uid: String, language: String) async throws {
        let db = Firestore.firestore()
        let settingsRef = db.collection("settings").document(uid)
        let taskListOrderRef = db.collection("taskListOrder").document(uid)
        let settingsSnapshot = try await settingsRef.getDocument(source: .server)
        guard !settingsSnapshot.exists else { return }
        let taskListOrderSnapshot = try await taskListOrderRef.getDocument(source: .server)
        let now = nowMillis()
        let normalizedLanguage = normalizeLanguageCode(language)
        let batch = db.batch()
        batch.setData(
            [
                "theme": "system",
                "language": normalizedLanguage,
                "taskInsertPosition": "top",
                "autoSort": true,
                "notifySharedListUpdates": false,
                "notifyReminders": false,
                "hapticsEnabled": false,
                "startupView": "taskList",
                "createdAt": now,
                "updatedAt": now,
            ], forDocument: settingsRef)
        if !taskListOrderSnapshot.exists {
            let taskListId = db.collection("taskLists").document().documentID
            setNewTaskList(
                batch: batch, db: db, uid: uid, taskListId: taskListId,
                name: Translations.initialTaskListName(for: normalizedLanguage), background: nil, now: now)
            appendToTaskListOrder(batch: batch, ref: taskListOrderRef, orderData: nil, taskListId: taskListId, now: now)
        }
        try await batch.commit()
    }
}

private func ensureInitialUserData(uid: String, language: String) async {
    do {
        try await InitialUserData.ensure(uid: uid, language: language)
    } catch {
        logException(operation: "initial_user_data", errorCategory: syncErrorCategory(error))
    }
}

func logAppEvent(_ eventName: String, _ params: [String: Any]? = nil) {
    log("app_\(eventName)", params)
}

func logException(operation: String, errorCategory: String? = nil) {
    var params: [String: Any] = ["operation": operation]
    if let errorCategory {
        params["error_category"] = errorCategory
    }
    log("app_exception", params)
    let error = NSError(domain: "com.lightlist.\(operation)", code: 0, userInfo: nil)
    Crashlytics.crashlytics().record(error: error)
}

enum AppRoute: Hashable {
    case taskList(taskListId: String)
    case settings
    case calendar
    case reminders

    static var initialPath: [AppRoute] {
        [.taskList(taskListId: "__initial__")]
    }

    static func startupPath(startupView: String?) -> [AppRoute] {
        switch normalizedStartupView(startupView) {
        case "calendar":
            return [.calendar]
        case "taskLists":
            return []
        default:
            return initialPath
        }
    }
}

private enum RootPresentation: Identifiable {
    case auth
    case sharePreview(String)

    var id: String {
        switch self {
        case .auth:
            return "auth"
        case .sharePreview(let code):
            return "sharePreview:\(code)"
        }
    }
}

func normalizedStartupView(_ value: String?) -> String {
    guard let value, value == "calendar" || value == "taskLists" else { return "taskList" }
    return value
}

private struct TaskSummary: Identifiable, Hashable {
    let id: String
    let text: String
    let completed: Bool
    let date: String
    let order: Double
    let pinned: Bool

    func updating(
        text: String? = nil,
        completed: Bool? = nil,
        date: String? = nil,
        order: Double? = nil,
        pinned: Bool? = nil
    ) -> TaskSummary {
        TaskSummary(
            id: id,
            text: text ?? self.text,
            completed: completed ?? self.completed,
            date: date ?? self.date,
            order: order ?? self.order,
            pinned: pinned ?? self.pinned
        )
    }
}

private func stringValue(_ value: Any?) -> String? {
    if let value = value as? String {
        return value
    }
    if let value = value as? NSString {
        return value as String
    }
    return nil
}

private func stringAnyDictionary(_ value: Any?) -> [String: Any]? {
    if let value = value as? [String: Any] {
        return value
    }
    guard let value = value as? NSDictionary else { return nil }
    var result: [String: Any] = [:]
    for (key, item) in value {
        guard let key = stringValue(key) else { return nil }
        result[key] = item
    }
    return result
}

// 共有メンバーが書いた文字列以外の要素でリスト全体を捨てないよう、要素単位で除外する
private func filteredStringArray(_ value: Any?) -> [String]? {
    (value as? NSArray)?.compactMap { stringValue($0) }
}

private func stringArray(_ value: Any?) -> [String]? {
    if let value = value as? [String] {
        return value
    }
    guard let value = value as? NSArray else { return nil }
    var result: [String] = []
    for item in value {
        guard let item = stringValue(item) else { return nil }
        result.append(item)
    }
    return result
}

nonisolated private func boolValue(_ value: Any?) -> Bool? {
    guard let number = value as? NSNumber, CFGetTypeID(number) == CFBooleanGetTypeID() else { return nil }
    return number.boolValue
}

nonisolated private func numberValue(_ value: Any?) -> Double? {
    guard let number = value as? NSNumber, CFGetTypeID(number) != CFBooleanGetTypeID() else { return nil }
    return number.doubleValue
}

private struct FirestoreTaskRecord {
    let id: String?
    let text: String?
    let completed: Bool?
    let date: String?
    let order: Double?
    let pinned: Bool?

    init(data: [String: Any]) {
        id = stringValue(data["id"])
        text = stringValue(data["text"])
        completed = boolValue(data["completed"])
        date = stringValue(data["date"])
        order = numberValue(data["order"])
        pinned = boolValue(data["pinned"])
    }

    nonisolated func taskSummary(taskId: String) -> TaskSummary? {
        guard isSafeId(taskId),
            id == taskId,
            let text,
            let completed,
            let date,
            let order,
            order.isFinite
        else {
            return nil
        }
        let resolvedPinned = pinned ?? false
        let normalizedDate = date.isEmpty || parseTaskInputDate(date) != nil ? date : ""
        guard hasTaskContent(text: text, date: normalizedDate, pinned: resolvedPinned) else { return nil }
        return TaskSummary(
            id: taskId,
            text: text,
            completed: completed,
            date: normalizedDate,
            order: order,
            pinned: resolvedPinned
        )
    }
}

private struct FirestoreTaskListRecord {
    let name: String?
    let tasks: [String: FirestoreTaskRecord]?
    let history: [String]?
    let memberCount: Int?
    let background: String?
    let shareCode: String?

    init(data: [String: Any]) {
        name = stringValue(data["name"])
        tasks = stringAnyDictionary(data["tasks"])?.compactMapValues { value in
            guard let task = stringAnyDictionary(value) else { return nil }
            return FirestoreTaskRecord(data: task)
        }
        history = filteredStringArray(data["history"])
        memberCount = numberValue(data["memberCount"]).map { Int($0) }
        background = stringValue(data["background"])
        shareCode = stringValue(data["shareCode"])
    }

    nonisolated func taskSummaries() -> [TaskSummary] {
        (tasks ?? [:]).compactMap { taskId, task in
            task.taskSummary(taskId: taskId)
        }
        .sorted(by: isTaskOrderedBefore)
    }

    nonisolated func incompleteTaskCount() -> Int {
        (tasks ?? [:]).reduce(0) { count, entry in
            guard let summary = entry.value.taskSummary(taskId: entry.key), !summary.completed else {
                return count
            }
            return count + 1
        }
    }
}

private struct FirestoreSettingsRecord: Decodable {
    var theme: String? = nil
    var language: String? = nil
    var taskInsertPosition: String? = nil
    var autoSort: Bool? = nil
    var notifySharedListUpdates: Bool? = nil
    var notifyReminders: Bool? = nil
    var hapticsEnabled: Bool? = nil
    var startupView: String? = nil

    private enum CodingKeys: String, CodingKey {
        case theme, language, taskInsertPosition, autoSort, notifySharedListUpdates, notifyReminders, hapticsEnabled,
            startupView
    }
}

extension FirestoreSettingsRecord {
    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        theme = try container.decodeIfPresent(String.self, forKey: .theme)
        language = try container.decodeIfPresent(String.self, forKey: .language)
        taskInsertPosition = try container.decodeIfPresent(String.self, forKey: .taskInsertPosition)
        autoSort = try container.decodeIfPresent(Bool.self, forKey: .autoSort)
        // 通知設定は不正な型を false として扱う
        notifySharedListUpdates = (try? container.decodeIfPresent(Bool.self, forKey: .notifySharedListUpdates)) ?? false
        notifyReminders = (try? container.decodeIfPresent(Bool.self, forKey: .notifyReminders)) ?? false
        hapticsEnabled = (try? container.decodeIfPresent(Bool.self, forKey: .hapticsEnabled)) ?? false
        startupView = try? container.decodeIfPresent(String.self, forKey: .startupView)
    }
}

private func isOptionalStringValue(_ value: Any?) -> Bool {
    value == nil || value is NSNull || stringValue(value) != nil
}

private func isOptionalNumberValue(_ value: Any?) -> Bool {
    guard let value else { return true }
    if value is NSNull { return true }
    return numberValue(value) != nil
}

private func isValidTaskListRecordData(
    _ data: [String: Any],
    requireTaskListFields: Bool = false
) -> Bool {
    let nameValid = isOptionalStringValue(data["name"])
    let tasksValid = data["tasks"].map { $0 is NSNull || stringAnyDictionary($0) != nil } ?? true
    let historyValid = data["history"].map { $0 is NSNull || $0 is NSArray } ?? true
    let memberCountValid = isOptionalNumberValue(data["memberCount"])
    let backgroundValid = isOptionalStringValue(data["background"])
    let shareCodeValid = isOptionalStringValue(data["shareCode"])
    guard nameValid && tasksValid && historyValid && memberCountValid && backgroundValid && shareCodeValid
    else { return false }
    guard requireTaskListFields else { return true }
    guard data["id"] is String,
        data["name"] is String,
        stringAnyDictionary(data["tasks"]) != nil,
        data["history"] is NSArray,
        let memberCount = numberValue(data["memberCount"]), memberCount >= 1,
        stringArray(data["memberKeys"]) != nil,
        numberValue(data["createdAt"]) != nil,
        numberValue(data["updatedAt"]) != nil
    else { return false }
    return true
}

private func decodeTaskListRecord(from document: DocumentSnapshot, data: [String: Any]? = nil) -> FirestoreTaskListRecord? {
    guard document.exists,
        isSafeId(document.documentID),
        let data = data ?? document.data(),
        (data["id"] as? String) == document.documentID,
        isValidTaskListRecordData(data, requireTaskListFields: true)
    else { return nil }
    return FirestoreTaskListRecord(data: data)
}

private func decodeSettingsRecord(from snapshot: DocumentSnapshot?) -> FirestoreSettingsRecord? {
    guard let snapshot else { return nil }
    guard snapshot.exists else { return FirestoreSettingsRecord() }
    return try? snapshot.data(as: FirestoreSettingsRecord.self)
}

private func taskDisplayGroup(_ task: TaskSummary) -> Int {
    if task.completed { return 2 }
    return task.pinned ? 0 : 1
}

nonisolated private func hasTaskContent(text: String, date: String, pinned: Bool) -> Bool {
    !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || !date.isEmpty || pinned
}

nonisolated private func hasTaskContent(_ task: TaskSummary) -> Bool {
    hasTaskContent(text: task.text, date: task.date, pinned: task.pinned)
}

private func canReorderTasks(_ first: TaskSummary, _ second: TaskSummary, autoSort: Bool) -> Bool {
    !autoSort || (taskDisplayGroup(first) == taskDisplayGroup(second) && first.date == second.date)
}

nonisolated private func isTaskOrderedBefore(_ lhs: TaskSummary, _ rhs: TaskSummary) -> Bool {
    lhs.order == rhs.order ? lhs.id < rhs.id : lhs.order < rhs.order
}

private func taskDateSortKey(_ date: String) -> String {
    date.isEmpty ? "9999-12-31" : date
}

private func getDisplayOrderedTasks(_ tasks: [TaskSummary]) -> [TaskSummary] {
    tasks.filter(hasTaskContent).sorted { lhs, rhs in
        let lhsGroup = taskDisplayGroup(lhs)
        let rhsGroup = taskDisplayGroup(rhs)
        if lhsGroup != rhsGroup { return lhsGroup < rhsGroup }
        return isTaskOrderedBefore(lhs, rhs)
    }
}

private func getOrderOrderedTasks(_ tasks: [TaskSummary]) -> [TaskSummary] {
    tasks.filter(hasTaskContent).sorted(by: isTaskOrderedBefore)
}

private func getAutoSortedTasks(_ tasks: [TaskSummary]) -> [TaskSummary] {
    renumberTasks(
        tasks.filter(hasTaskContent).sorted { lhs, rhs in
            let lhsGroup = taskDisplayGroup(lhs)
            let rhsGroup = taskDisplayGroup(rhs)
            if lhsGroup != rhsGroup { return lhsGroup < rhsGroup }
            let lhsDate = taskDateSortKey(lhs.date)
            let rhsDate = taskDateSortKey(rhs.date)
            if lhsDate != rhsDate { return lhsDate < rhsDate }
            return isTaskOrderedBefore(lhs, rhs)
        })
}

private func insertTask(_ task: TaskSummary, into tasks: [TaskSummary], position: String) -> [TaskSummary] {
    if position == "bottom" {
        return tasks + [task.updating(order: (tasks.last?.order ?? 0) + 1)]
    }
    return [task.updating(order: (tasks.first?.order ?? 1) - 1)] + tasks
}

private func renumberTasks(_ tasks: [TaskSummary]) -> [TaskSummary] {
    tasks.enumerated().map { index, task in
        task.updating(order: Double(index + 1))
    }
}

private func normalizeTasks(_ tasks: [TaskSummary], autoSort: Bool) -> [TaskSummary] {
    autoSort ? getAutoSortedTasks(tasks) : renumberTasks(tasks.filter(hasTaskContent))
}

private func buildTaskUpdateData(
    previousTasks: [TaskSummary],
    tasks: [TaskSummary]
) -> [String: Any] {
    var updates: [String: Any] = ["updatedAt": nowMillis()]
    let previousById = Dictionary(uniqueKeysWithValues: previousTasks.map { ($0.id, $0) })
    let nextTaskIds = Set(tasks.map(\.id))
    for task in previousTasks where !nextTaskIds.contains(task.id) {
        updates["tasks.\(task.id)"] = FieldValue.delete()
    }
    for task in tasks {
        guard let previous = previousById[task.id] else {
            updates["tasks.\(task.id).id"] = task.id
            updates["tasks.\(task.id).text"] = task.text
            updates["tasks.\(task.id).completed"] = task.completed
            updates["tasks.\(task.id).date"] = task.date
            updates["tasks.\(task.id).order"] = task.order
            updates["tasks.\(task.id).pinned"] = task.pinned
            continue
        }
        if previous.text != task.text { updates["tasks.\(task.id).text"] = task.text }
        if previous.completed != task.completed { updates["tasks.\(task.id).completed"] = task.completed }
        if previous.date != task.date { updates["tasks.\(task.id).date"] = task.date }
        if previous.order != task.order { updates["tasks.\(task.id).order"] = task.order }
        if previous.pinned != task.pinned { updates["tasks.\(task.id).pinned"] = task.pinned }
    }
    return updates
}

private func buildHistory(
    newText: String,
    history: [String],
    oldText: String? = nil,
    normalizeWhenEmpty: Bool = false
) -> [String] {
    let candidate = newText.trimmingCharacters(in: .whitespacesAndNewlines)
    if candidate.isEmpty && !normalizeWhenEmpty { return history }
    let trimmedOldText = oldText?.trimmingCharacters(in: .whitespacesAndNewlines)
    var result: [String] = []
    var seen = Set<String>()
    for entry in (candidate.isEmpty ? history : [candidate] + history) {
        let trimmed = entry.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty { continue }
        if let trimmedOldText, trimmed == trimmedOldText { continue }
        let normalized = trimmed.lowercased()
        if !seen.insert(normalized).inserted { continue }
        result.append(trimmed)
        if result.count >= 300 { break }
    }
    return result
}

private struct ActionSheetState: Identifiable, Equatable {
    let taskId: String

    var id: String { taskId }
}

private struct TaskListSummary: Identifiable, Hashable {
    let id: String
    let name: String
    let remainingTaskCount: Int
    let background: String?
}

private struct ManualLicense: Decodable, Identifiable {
    let id: String
    let name: String
    let license: String
    let source: String?
    let text: String
}

private struct GeneratedLicense: Identifiable {
    let id: String
    let title: String
    let text: String
}

private func loadManualLicenses() -> [ManualLicense] {
    guard let url = Bundle.main.url(forResource: "manual-licenses", withExtension: "json"),
        let data = try? Data(contentsOf: url),
        let licenses = try? JSONDecoder().decode([ManualLicense].self, from: data)
    else {
        return []
    }
    return licenses
}

private func loadGeneratedLicenses() -> [GeneratedLicense] {
    guard let url = Bundle.main.url(forResource: "Acknowledgements", withExtension: "plist", subdirectory: "Acknowledgements"),
        let data = try? Data(contentsOf: url),
        let plist = try? PropertyListSerialization.propertyList(from: data, format: nil) as? [String: Any],
        let specifiers = plist["PreferenceSpecifiers"] as? [[String: Any]]
    else {
        return []
    }
    return specifiers.compactMap { item in
        guard let title = item["Title"] as? String,
            let text = item["FooterText"] as? String
        else {
            return nil
        }
        return GeneratedLicense(id: title, title: title, text: text)
    }
}

private struct TaskListDetail: Identifiable, Hashable {
    let id: String
    let name: String
    let tasks: [TaskSummary]
    let history: [String]
    let background: String?
    let shareCode: String?

    var summary: TaskListSummary {
        TaskListSummary(
            id: id,
            name: name,
            remainingTaskCount: tasks.filter { !$0.completed }.count,
            background: background
        )
    }
}

@MainActor
private final class TaskListMutationQueue {
    private var pendingCount = 0
    private var idleHandlers: [@MainActor () -> Void] = []

    func enqueue(
        _ operation: (@escaping @Sendable (Error?) -> Void) -> Void,
        reportsFailure: Bool = true,
        onError: @escaping @MainActor @Sendable () -> Void = {},
        onIdle: @escaping @MainActor @Sendable () -> Void = {}
    ) {
        pendingCount += 1
        idleHandlers.append(onIdle)
        operation { error in
            Task { @MainActor in
                if error != nil {
                    if reportsFailure { SyncFailureCenter.shared.report() }
                    onError()
                }
                self.pendingCount -= 1
                if self.pendingCount == 0 {
                    let handlers = self.idleHandlers
                    self.idleHandlers = []
                    for handler in handlers { handler() }
                }
            }
        }
    }
}

@MainActor
private enum TaskListMutationQueues {
    private static var queues: [String: TaskListMutationQueue] = [:]

    static func queue(for taskListId: String) -> TaskListMutationQueue {
        if let queue = queues[taskListId] {
            return queue
        }
        let queue = TaskListMutationQueue()
        queues[taskListId] = queue
        return queue
    }

    static func enqueue(
        for taskListIds: [String],
        _ operation: (@escaping @Sendable (Error?) -> Void) -> Void,
        onError: @escaping @MainActor @Sendable () -> Void = {},
        onIdle: @escaping @MainActor @Sendable () -> Void = {}
    ) {
        let ids = Array(Set(taskListIds)).sorted()
        guard !ids.isEmpty else {
            operation { error in
                Task { @MainActor in
                    if error != nil {
                        SyncFailureCenter.shared.report()
                        onError()
                    }
                    onIdle()
                }
            }
            return
        }
        var remainingIdleQueues = ids.count
        func handleQueueIdle() {
            remainingIdleQueues -= 1
            if remainingIdleQueues == 0 {
                onIdle()
            }
        }
        func submit(_ index: Int, completion: @escaping @Sendable (Error?) -> Void) {
            guard index < ids.count else {
                operation(completion)
                return
            }
            queue(for: ids[index]).enqueue(
                { finished in
                    submit(index + 1) { error in
                        finished(error)
                        completion(error)
                    }
                },
                reportsFailure: index == 0,
                onError: { if index == 0 { onError() } },
                onIdle: handleQueueIdle
            )
        }
        submit(0) { _ in }
    }

    static func remove(for taskListId: String) {
        queues.removeValue(forKey: taskListId)
    }
}

private func makeTaskListMembershipRemovalBatch(
    db: Firestore,
    taskListOrderRef: DocumentReference,
    taskListId: String,
    taskListSnapshot: DocumentSnapshot
) throws -> WriteBatch {
    let taskListRef = taskListSnapshot.reference
    guard let uid = Auth.auth().currentUser?.uid else {
        throw appError("Missing user ID")
    }
    let batch = db.batch()
    batch.updateData(
        [
            taskListId: FieldValue.delete(),
            "updatedAt": nowMillis(),
        ], forDocument: taskListOrderRef)
    batch.deleteDocument(taskListRef.collection("members").document(uid))
    guard let record = decodeTaskListRecord(from: taskListSnapshot),
        let memberCount = record.memberCount,
        memberCount >= 1
    else {
        throw appError("Task list data is invalid")
    }
    if memberCount <= 1 {
        deleteShareCodeDocument(batch: batch, db: db, shareCode: taskListSnapshot.data()?["shareCode"])
        batch.deleteDocument(taskListRef)
    } else {
        batch.updateData(
            [
                "memberCount": FieldValue.increment(Int64(-1)),
                "memberKeys": FieldValue.arrayRemove([memberKey(uid: uid)]),
                "updatedAt": nowMillis(),
            ], forDocument: taskListRef)
    }
    return batch
}

// cache だけの snapshot や未送信の書き込みを含む snapshot は、サーバーとの同期を示さない
extension SnapshotMetadata {
    nonisolated fileprivate var isServerConfirmed: Bool { !isFromCache && !hasPendingWrites }
}

private func cacheFirstDocument(_ reference: DocumentReference) async throws -> DocumentSnapshot {
    if let snapshot = try? await reference.getDocument(source: .cache) {
        return snapshot
    }
    return try await reference.getDocument()
}

nonisolated private func commitReportingFailure(_ batch: WriteBatch) {
    batch.commit { error in
        guard error != nil else { return }
        Task { @MainActor in SyncFailureCenter.shared.report() }
    }
}

private let pendingWritesCheckNanoseconds: UInt64 = 1_000_000_000

@MainActor
private final class PendingWritesCheck {
    private var continuation: CheckedContinuation<Bool, Never>?

    init(_ continuation: CheckedContinuation<Bool, Never>) {
        self.continuation = continuation
    }

    func finish(_ hasPendingWrites: Bool) {
        continuation?.resume(returning: hasPendingWrites)
        continuation = nil
    }
}

@MainActor
private func hasPendingWrites() async -> Bool {
    await withCheckedContinuation { (continuation: CheckedContinuation<Bool, Never>) in
        let check = PendingWritesCheck(continuation)
        Firestore.firestore().waitForPendingWrites { _ in
            Task { @MainActor in check.finish(false) }
        }
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: pendingWritesCheckNanoseconds)
            check.finish(true)
        }
    }
}

private struct CalendarTask: Identifiable {
    var id: String { "\(taskListId):\(taskId)" }
    let taskListId: String
    let taskListName: String
    let taskListBackground: String?
    let taskId: String
    let text: String
    let completed: Bool
    let date: String
    let dateValue: Date?
    let pinned: Bool
    let taskListIndex: Int
    let taskIndex: Int
}

private let cachedThemeKey = "lightlist.theme"
private let cachedLanguageKey = "lightlist.language"
let cachedStartupViewKey = "lightlist.startupView"

@MainActor
private final class AutoSortOverrideStore: ObservableObject {
    static let shared = AutoSortOverrideStore()

    @Published private var values: [String: Bool] = [:]

    func value(for uid: String?, fallback: Bool) -> Bool {
        guard let uid else { return fallback }
        return values[uid] ?? fallback
    }

    func set(_ value: Bool, for uid: String) {
        values[uid] = value
    }

    func clear(for uid: String) {
        values.removeValue(forKey: uid)
    }

    func clearAll() {
        values.removeAll()
    }
}

private enum LoadStatus {
    case idle
    case loading
    case ready
    case error
}

private func taskListOrderEntries(from data: [String: Any]?) -> [(taskListId: String, order: Double)] {
    (data ?? [:]).compactMap { key, value in
        guard key != "createdAt", key != "updatedAt", isSafeId(key),
            let order = numberValue((value as? [String: Any])?["order"]),
            order.isFinite
        else { return nil }
        return (key, order)
    }
}

private func orderedTaskListIds(from data: [String: Any]?) -> [String] {
    taskListOrderEntries(from: data)
        .sorted { $0.order == $1.order ? $0.taskListId < $1.taskListId : $0.order < $1.order }
        .map(\.taskListId)
}

private func nextTaskListOrder(from data: [String: Any]?) -> Double {
    (taskListOrderEntries(from: data).map(\.order).max() ?? 0) + 1
}

private func setNewTaskList(
    batch: WriteBatch,
    db: Firestore,
    uid: String,
    taskListId: String,
    name: String,
    background: String?,
    now: Int64
) {
    let taskListRef = db.collection("taskLists").document(taskListId)
    batch.setData(
        [
            "id": taskListId,
            "name": name,
            "tasks": [String: Any](),
            "history": [Any](),
            "shareCode": NSNull(),
            "background": background.map { $0 as Any } ?? NSNull(),
            "memberCount": 1,
            "memberKeys": [memberKey(uid: uid)],
            "createdAt": now,
            "updatedAt": now,
        ], forDocument: taskListRef)
    batch.setData(["joinedAt": now, "joinCode": NSNull()], forDocument: taskListRef.collection("members").document(uid))
}

// taskListOrder 文書がまだなければ作成時刻も書き、末尾に taskList を追加する
private func appendToTaskListOrder(
    batch: WriteBatch,
    ref: DocumentReference,
    orderData: [String: Any]?,
    taskListId: String,
    now: Int64
) {
    var updates: [String: Any] = [taskListId: ["order": nextTaskListOrder(from: orderData)], "updatedAt": now]
    if orderData == nil {
        updates["createdAt"] = now
    }
    batch.setData(updates, forDocument: ref, merge: true)
}

nonisolated private func memberKey(uid: String) -> String {
    sha256Hex("lightlist-member:\(uid)")
}

private func memberTaskListsQuery(db: Firestore, uid: String) -> Query {
    db.collection("taskLists").whereField("memberKeys", arrayContains: memberKey(uid: uid))
}

private func isCompleteTaskData(taskId: String, value: Any) -> Bool {
    guard let task = value as? [String: Any],
        isSafeId(taskId),
        task["id"] as? String == taskId,
        task["text"] is String,
        boolValue(task["completed"]) != nil,
        task["date"] is String,
        let order = numberValue(task["order"]),
        order.isFinite,
        task["pinned"] == nil || task["pinned"] is NSNull || boolValue(task["pinned"]) != nil
    else { return false }
    return true
}

private func malformedTaskIds(from data: [String: Any]) -> [String] {
    let tasks = data["tasks"] as? [String: Any] ?? [:]
    return tasks.compactMap { taskId, value in
        taskId.isEmpty || isCompleteTaskData(taskId: taskId, value: value) ? nil : taskId
    }.sorted()
}

@MainActor private var malformedTaskCleanupKeys: Set<String> = []

@MainActor
private func scheduleMalformedTaskCleanup(taskListId: String, taskIds: [String]) {
    guard !taskIds.isEmpty else { return }
    let cleanupKey = "\(taskListId):\(taskIds.joined(separator: "|"))"
    guard malformedTaskCleanupKeys.insert(cleanupKey).inserted else { return }
    var updates: [AnyHashable: Any] = ["updatedAt": nowMillis()]
    for taskId in taskIds { updates[FieldPath(["tasks", taskId])] = FieldValue.delete() }
    TaskListMutationQueues.queue(for: taskListId).enqueue(
        { completion in
            Firestore.firestore().collection("taskLists").document(taskListId).updateData(updates, completion: completion)
        },
        reportsFailure: false,
        onError: {
            malformedTaskCleanupKeys.remove(cleanupKey)
        },
        onIdle: {
            malformedTaskCleanupKeys.remove(cleanupKey)
        })
}

nonisolated private func mapTaskListSummary(id: String, data: FirestoreTaskListRecord) -> TaskListSummary {
    let name = (data.name ?? "").precomposedStringWithCanonicalMapping
    let background = data.background

    return TaskListSummary(
        id: id,
        name: name,
        remainingTaskCount: data.incompleteTaskCount(),
        background: background
    )
}

nonisolated private func mapTaskListDetail(id: String, data: FirestoreTaskListRecord) -> TaskListDetail {
    let name = (data.name ?? "").precomposedStringWithCanonicalMapping
    let background = data.background
    let history = (data.history ?? []).map {
        $0.precomposedStringWithCanonicalMapping
    }
    let tasks = data.taskSummaries()

    return TaskListDetail(
        id: id,
        name: name,
        tasks: tasks,
        history: history,
        background: background,
        shareCode: data.shareCode
    )
}

@MainActor
private final class ListenerRetryScheduler {
    private var task: Task<Void, Never>?
    private var delayNanoseconds: UInt64 = 1_000_000_000
    private var reportedError = false

    func fail(source: String, error: Error, retry: @escaping @MainActor () -> Void) {
        if !reportedError {
            logSyncListenerError(source: source, error: error)
            reportedError = true
        }
        guard task == nil else { return }
        let delay = delayNanoseconds
        delayNanoseconds = min(delayNanoseconds * 2, 30_000_000_000)
        task = Task { @MainActor [weak self] in
            do { try await Task.sleep(nanoseconds: delay) } catch { return }
            guard let self, !Task.isCancelled else { return }
            self.task = nil
            retry()
        }
    }

    func markHealthy() {
        delayNanoseconds = 1_000_000_000
        reportedError = false
    }

    func cancel() {
        task?.cancel()
        task = nil
        markHealthy()
    }
}

// 同一 uid の taskListOrder / taskLists を 1 組の listener で購読し、一覧・詳細・カレンダー・リマインダーへ配る。
// RootView が認証状態に合わせて bind する
@MainActor private final class TaskListsSource {
    struct State {
        var uid: String?
        var orderedIds: [String] = []
        var records: [String: FirestoreTaskListRecord] = [:]
        // record を再デコードするたびに増える番号。view model はこれで map 結果を再利用する
        var recordRevisions: [String: Int] = [:]
        var orderLoaded = false
        var taskListsLoaded = false
        var orderFailed = false
        var taskListsFailed = false
    }

    static let shared = TaskListsSource()

    private(set) var state = State()
    private let db = Firestore.firestore()
    private var taskListOrderListener: ListenerRegistration?
    private var taskListsListener: ListenerRegistration?
    private let orderRetry = ListenerRetryScheduler()
    private let taskListsRetry = ListenerRetryScheduler()
    private var listenerGeneration = 0
    private var recordRevision = 0
    // handler は購読を続ける間 true を返す（view model の解放後は false で取り除く）
    private var subscribers: [(State) -> Bool] = []

    func bind(uid: String?) {
        guard state.uid != uid else { return }
        orderRetry.cancel()
        taskListsRetry.cancel()
        listenerGeneration += 1
        taskListOrderListener?.remove()
        taskListOrderListener = nil
        taskListsListener?.remove()
        taskListsListener = nil
        state = State(uid: uid)
        if let uid {
            installTaskListsListener(uid: uid)
            installOrderListener(uid: uid)
        }
        emit()
    }

    func subscribe(_ handler: @escaping (State) -> Bool) {
        if handler(state) {
            subscribers.append(handler)
        }
    }

    private func emit() {
        subscribers = subscribers.filter { $0(state) }
    }

    private func installOrderListener(uid: String) {
        taskListOrderListener?.remove()
        let generation = listenerGeneration
        taskListOrderListener = db.collection("taskListOrder").document(uid).addSnapshotListener(includeMetadataChanges: true) {
            [weak self] snapshot, error in
            guard let self, generation == self.listenerGeneration else { return }
            if let error {
                self.taskListOrderListener?.remove()
                self.taskListOrderListener = nil
                self.state.orderFailed = true
                self.orderRetry.fail(source: "task_list_order", error: error) { [weak self] in
                    self?.installOrderListener(uid: uid)
                }
                self.emit()
                return
            }
            self.state.orderedIds = orderedTaskListIds(from: snapshot?.data())
            self.state.orderLoaded = true
            if snapshot?.metadata.isServerConfirmed == true {
                self.state.orderFailed = false
                self.orderRetry.markHealthy()
            }
            self.emit()
        }
    }

    private func installTaskListsListener(uid: String) {
        taskListsListener?.remove()
        let generation = listenerGeneration
        // documentChanges は同じ listener の前回 snapshot との差分なので、cache は購読ごとに作り直す
        var decoded: [String: (record: FirestoreTaskListRecord?, malformedTaskIds: [String], revision: Int)] = [:]
        var hasSnapshot = false
        taskListsListener = memberTaskListsQuery(db: db, uid: uid)
            .addSnapshotListener(includeMetadataChanges: true) { [weak self] snapshot, error in
                guard let self, generation == self.listenerGeneration else { return }
                if let error {
                    self.taskListsListener?.remove()
                    self.taskListsListener = nil
                    self.state.taskListsFailed = true
                    self.taskListsRetry.fail(source: "task_lists", error: error) { [weak self] in
                        self?.installTaskListsListener(uid: uid)
                    }
                    self.emit()
                    return
                }
                let changes = snapshot?.documentChanges ?? []
                for change in changes {
                    decoded[change.document.documentID] = nil
                }
                var records: [String: FirestoreTaskListRecord] = [:]
                var recordRevisions: [String: Int] = [:]
                for document in snapshot?.documents ?? [] {
                    let taskListId = document.documentID
                    let entry: (record: FirestoreTaskListRecord?, malformedTaskIds: [String], revision: Int)
                    if let cached = decoded[taskListId] {
                        entry = cached
                    } else {
                        let data = document.data()
                        self.recordRevision += 1
                        entry = (decodeTaskListRecord(from: document, data: data), malformedTaskIds(from: data), self.recordRevision)
                        decoded[taskListId] = entry
                    }
                    if document.metadata.isServerConfirmed {
                        scheduleMalformedTaskCleanup(taskListId: taskListId, taskIds: entry.malformedTaskIds)
                    }
                    if let record = entry.record {
                        records[taskListId] = record
                        recordRevisions[taskListId] = entry.revision
                    }
                }
                let wasFailed = self.state.taskListsFailed
                self.state.records = records
                self.state.recordRevisions = recordRevisions
                self.state.taskListsLoaded = true
                if snapshot?.metadata.isServerConfirmed == true {
                    self.state.taskListsFailed = false
                    self.taskListsRetry.markHealthy()
                }
                // metadata だけの snapshot では subscriber へ流さない
                if !hasSnapshot || !changes.isEmpty || wasFailed != self.state.taskListsFailed {
                    hasSnapshot = true
                    self.emit()
                }
            }
    }
}

@MainActor private class OrderedTaskListViewModel<Item: Equatable>: ObservableObject {
    @Published private(set) var taskLists: [Item] = []
    @Published private(set) var status: LoadStatus = .idle
    private let mapper: (String, FirestoreTaskListRecord) -> Item
    private var mappedItems: [String: (revision: Int, item: Item)] = [:]
    private var currentUid: String?
    private var subscriptionGeneration = 0

    init(mapper: @escaping (String, FirestoreTaskListRecord) -> Item) {
        self.mapper = mapper
    }

    func bind(uid: String?) {
        guard currentUid != uid else { return }
        reset()
        currentUid = uid
        guard let uid else { return }
        status = .loading
        let generation = subscriptionGeneration
        TaskListsSource.shared.subscribe { [weak self] state in
            guard let self, generation == self.subscriptionGeneration else { return false }
            // RootView の bind より先に購読した場合は、同じ uid の状態が届くまで待つ
            if state.uid == uid {
                self.publishTaskLists(state)
            }
            return true
        }
    }

    func reset() {
        subscriptionGeneration += 1
        currentUid = nil
        mappedItems = [:]
        taskLists = []
        status = .idle
    }

    private func publishTaskLists(_ state: TaskListsSource.State) {
        var nextMappedItems: [String: (revision: Int, item: Item)] = [:]
        let nextTaskLists = state.orderedIds.compactMap { id -> Item? in
            guard let record = state.records[id], let revision = state.recordRevisions[id] else { return nil }
            let item = mappedItems[id].flatMap { $0.revision == revision ? $0.item : nil } ?? mapper(id, record)
            nextMappedItems[id] = (revision, item)
            return item
        }
        mappedItems = nextMappedItems
        if nextTaskLists != taskLists {
            taskLists = nextTaskLists
        }
        let nextStatus: LoadStatus
        if state.orderFailed || (state.taskListsFailed && taskLists.isEmpty) {
            nextStatus = .error
        } else if (state.orderLoaded && state.taskListsLoaded) || !taskLists.isEmpty {
            nextStatus = .ready
        } else {
            nextStatus = status
        }
        if nextStatus != status {
            status = nextStatus
        }
    }
}

private final class CalendarViewModel: OrderedTaskListViewModel<TaskListDetail> {

    @Published private(set) var calendarError: String?
    @Published private var settlingTaskIds: Set<String> = []
    private let db = Firestore.firestore()
    private var pendingTaskArrays: [String: [TaskSummary]] = [:]
    private var pendingTaskArrayRevisions: [String: Int] = [:]
    private var pendingHistories: [String: [String]] = [:]
    private var pendingHistoryRevisions: [String: Int] = [:]
    private var mutationRevision = 0

    init() {
        super.init(mapper: mapTaskListDetail)
    }

    override func reset() {
        super.reset()
        pendingTaskArrays = [:]
        pendingTaskArrayRevisions = [:]
        pendingHistories = [:]
        pendingHistoryRevisions = [:]
        calendarError = nil
    }

    func clearError() {
        calendarError = nil
    }

    private func fail(_ translations: Translations, _ onFailure: @MainActor () -> Void) {
        calendarError = translations.t("common.error")
        onFailure()
    }

    private func displayedTasks(for taskList: TaskListDetail) -> [TaskSummary] {
        (pendingTaskArrays[taskList.id] ?? taskList.tasks).sorted(by: isTaskOrderedBefore)
    }

    private func displayedHistory(for taskList: TaskListDetail) -> [String] {
        pendingHistories[taskList.id] ?? taskList.history
    }

    private func makeCalendarTask(
        taskList: TaskListDetail,
        task: TaskSummary,
        taskListIndex: Int,
        taskIndex: Int
    ) -> CalendarTask {
        CalendarTask(
            taskListId: taskList.id,
            taskListName: taskList.name,
            taskListBackground: taskList.background,
            taskId: task.id,
            text: task.text,
            completed: task.completed,
            date: task.date,
            dateValue: task.date.isEmpty ? nil : parseTaskInputDate(task.date),
            pinned: task.pinned,
            taskListIndex: taskListIndex,
            taskIndex: taskIndex
        )
    }

    var calendarTasks: [CalendarTask] {
        taskLists.enumerated().flatMap { taskListEntry in
            let taskListIndex = taskListEntry.offset
            let taskList = taskListEntry.element
            return displayedTasks(for: taskList).enumerated().filter {
                !$0.element.completed || settlingTaskIds.contains("\(taskList.id):\($0.element.id)")
            }
            .map { taskEntry in
                makeCalendarTask(
                    taskList: taskList,
                    task: taskEntry.element,
                    taskListIndex: taskListIndex,
                    taskIndex: taskEntry.offset
                )
            }
        }
        .sorted {
            if $0.pinned != $1.pinned { return $0.pinned && !$1.pinned }
            let leftDate = taskDateSortKey($0.date)
            let rightDate = taskDateSortKey($1.date)
            if leftDate != rightDate { return leftDate < rightDate }
            if $0.taskListIndex != $1.taskListIndex { return $0.taskListIndex < $1.taskListIndex }
            if $0.taskIndex != $1.taskIndex { return $0.taskIndex < $1.taskIndex }
            return $0.id < $1.id
        }
    }

    private func beginPending(
        _ taskLists: [String: [TaskSummary]],
        histories: [String: [String]]
    ) -> (revisions: [String: Int], historyRevisions: [String: Int]) {
        mutationRevision += 1
        let operationRevision = mutationRevision
        var revisions: [String: Int] = [:]
        for (taskListId, tasks) in taskLists {
            pendingTaskArrayRevisions[taskListId] = operationRevision
            pendingTaskArrays[taskListId] = tasks
            revisions[taskListId] = operationRevision
        }
        var historyRevisions: [String: Int] = [:]
        for (taskListId, history) in histories {
            pendingHistoryRevisions[taskListId] = operationRevision
            pendingHistories[taskListId] = history
            historyRevisions[taskListId] = operationRevision
        }
        for taskListId in taskLists.keys where historyRevisions[taskListId] == nil {
            guard let history = pendingHistories[taskListId] else { continue }
            pendingHistoryRevisions[taskListId] = operationRevision
            pendingHistories[taskListId] = history
            historyRevisions[taskListId] = operationRevision
        }
        if calendarError != nil {
            calendarError = nil
        }
        objectWillChange.send()
        return (revisions, historyRevisions)
    }

    private func finishPending(_ revisions: [String: Int], histories: [String: Int]) {
        for (taskListId, revision) in revisions where pendingTaskArrayRevisions[taskListId] == revision {
            pendingTaskArrayRevisions.removeValue(forKey: taskListId)
            pendingTaskArrays.removeValue(forKey: taskListId)
        }
        for (taskListId, revision) in histories where pendingHistoryRevisions[taskListId] == revision {
            pendingHistoryRevisions.removeValue(forKey: taskListId)
            pendingHistories.removeValue(forKey: taskListId)
        }
        objectWillChange.send()
    }

    private func enqueueMutation(
        taskLists nextTaskLists: [String: [TaskSummary]],
        histories nextHistories: [String: [String]] = [:],
        operation: @escaping (@escaping @Sendable (Error?) -> Void) -> Void,
        onSuccess: @escaping @MainActor @Sendable () -> Void = {}
    ) {
        let pending = beginPending(nextTaskLists, histories: nextHistories)
        TaskListMutationQueues.enqueue(
            for: Array(nextTaskLists.keys),
            operation,
            onIdle: { [weak self] in
                self?.finishPending(pending.revisions, histories: pending.historyRevisions)
            }
        )
        onSuccess()
    }

    func addTask(
        taskListId: String,
        rawText: String,
        dateStr: String,
        pinned: Bool,
        taskInsertPosition: String,
        autoSort: Bool,
        translations: Translations,
        onSuccess: @escaping @MainActor @Sendable () -> Void = {},
        onFailure: @escaping @MainActor @Sendable () -> Void = {}
    ) {
        let trimmed = rawText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard hasTaskContent(text: trimmed, date: dateStr, pinned: pinned),
            let taskListIndex = taskLists.firstIndex(where: { $0.id == taskListId })
        else {
            return fail(translations, onFailure)
        }

        let taskList = taskLists[taskListIndex]
        let input = resolveTaskSheetInput(trimmed, date: dateStr, pinned: pinned, translations: translations)
        guard hasTaskContent(text: input.text, date: input.date, pinned: input.pinned) else {
            return fail(translations, onFailure)
        }
        let orderedTasks = displayedTasks(for: taskList)
        let insertedTask = TaskSummary(
            id: UUID().uuidString,
            text: input.text,
            completed: false,
            date: input.date,
            order: 0,
            pinned: input.pinned
        )
        let nextTasks = normalizeTasks(
            insertTask(insertedTask, into: orderedTasks, position: taskInsertPosition),
            autoSort: autoSort
        )
        var updates = buildTaskUpdateData(previousTasks: orderedTasks, tasks: nextTasks)
        var nextHistories: [String: [String]] = [:]
        if !input.text.isEmpty {
            let nextHistory = buildHistory(
                newText: input.text,
                history: displayedHistory(for: taskList)
            )
            updates["history"] = nextHistory
            nextHistories[taskList.id] = nextHistory
        }
        enqueueMutation(
            taskLists: [taskList.id: nextTasks],
            histories: nextHistories,
            operation: { [db] completion in
                db.collection("taskLists").document(taskList.id).updateData(updates, completion: completion)
            },
            onSuccess: onSuccess
        )
        logAppEvent("task_add", ["has_date": !input.date.isEmpty])
    }

    func saveTask(
        _ task: CalendarTask,
        taskListId: String,
        rawText: String,
        pinned: Bool,
        dateStr: String,
        taskInsertPosition: String,
        autoSort: Bool,
        translations: Translations,
        onSuccess: @escaping @MainActor @Sendable () -> Void = {},
        onFailure: @escaping @MainActor @Sendable () -> Void = {}
    ) {
        let trimmed = rawText.trimmingCharacters(in: .whitespacesAndNewlines)
        if taskListId != task.taskListId && hasTaskContent(text: trimmed, date: dateStr, pinned: pinned) {
            moveTask(
                task,
                toTaskListId: taskListId,
                rawText: trimmed,
                pinned: pinned,
                dateStr: dateStr,
                taskInsertPosition: taskInsertPosition,
                autoSort: autoSort,
                translations: translations,
                onSuccess: onSuccess,
                onFailure: onFailure
            )
            return
        }
        logAppEvent("task_update", ["fields": "text,date,pinned"])
        mutateTask(
            taskListId: task.taskListId, taskId: task.taskId, autoSort: autoSort, translations: translations, onSuccess: onSuccess,
            onFailure: onFailure
        ) { current, taskList in
            let input = resolveTaskSheetInput(
                trimmed, date: dateStr, pinned: pinned, translations: translations, currentTask: current)
            var additionalUpdates: [String: Any] = [:]
            if input.text != current.text {
                additionalUpdates["history"] = buildHistory(
                    newText: input.text,
                    history: displayedHistory(for: taskList),
                    oldText: current.text
                )
            }
            return (current.updating(text: input.text, date: input.date, pinned: input.pinned), additionalUpdates)
        }
    }

    private func moveTask(
        _ task: CalendarTask,
        toTaskListId targetTaskListId: String,
        rawText: String,
        pinned: Bool,
        dateStr: String,
        taskInsertPosition: String,
        autoSort: Bool,
        translations: Translations,
        onSuccess: @escaping @MainActor @Sendable () -> Void = {},
        onFailure: @escaping @MainActor @Sendable () -> Void = {}
    ) {
        guard let sourceTaskList = taskLists.first(where: { $0.id == task.taskListId }),
            let targetTaskList = taskLists.first(where: { $0.id == targetTaskListId })
        else {
            return fail(translations, onFailure)
        }
        let sourceTasks = displayedTasks(for: sourceTaskList)
        let targetTasks = displayedTasks(for: targetTaskList)
        guard let currentTask = sourceTasks.first(where: { $0.id == task.taskId }) else {
            return fail(translations, onFailure)
        }
        let input = resolveTaskSheetInput(
            rawText, date: dateStr, pinned: pinned, translations: translations, currentTask: currentTask)
        let nextText = input.text
        let movedTask = currentTask.updating(text: nextText, date: input.date, pinned: input.pinned)
        let nextSourceTasks = normalizeTasks(sourceTasks.filter { $0.id != task.taskId }, autoSort: autoSort)
        let nextTargetTasks = normalizeTasks(
            insertTask(movedTask, into: targetTasks, position: taskInsertPosition),
            autoSort: autoSort
        )
        var sourceUpdates = buildTaskUpdateData(previousTasks: sourceTasks, tasks: nextSourceTasks)
        var targetUpdates = buildTaskUpdateData(previousTasks: targetTasks, tasks: nextTargetTasks)
        let targetHistory = buildHistory(
            newText: nextText,
            history: displayedHistory(for: targetTaskList),
            normalizeWhenEmpty: true
        )
        targetUpdates["history"] = targetHistory
        sourceUpdates["updatedAt"] = nowMillis()
        let sourceTaskListId = task.taskListId
        logAppEvent("task_update", ["fields": "text,date,pinned,taskList"])
        enqueueMutation(
            taskLists: [sourceTaskListId: nextSourceTasks, targetTaskListId: nextTargetTasks],
            histories: [targetTaskListId: targetHistory],
            operation: { [db] completion in
                let batch = db.batch()
                batch.updateData(sourceUpdates, forDocument: db.collection("taskLists").document(sourceTaskListId))
                batch.updateData(targetUpdates, forDocument: db.collection("taskLists").document(targetTaskListId))
                batch.commit(completion: completion)
            },
            onSuccess: onSuccess
        )
    }

    func completeTask(_ task: CalendarTask, autoSort: Bool, translations: Translations, animated: Bool) {
        guard !task.completed else { return }
        logAppEvent("task_update", ["fields": "completed"])
        settlingTaskIds.insert(task.id)
        mutateTask(taskListId: task.taskListId, taskId: task.taskId, autoSort: autoSort, translations: translations) { current, _ in
            (current.updating(completed: true), [:])
        }
        Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: completionSettleNanoseconds)
            withAnimation(animated ? .easeOut(duration: 0.12) : .none) {
                _ = self?.settlingTaskIds.remove(task.id)
            }
        }
    }

    private func mutateTask(
        taskListId: String,
        taskId: String,
        autoSort: Bool,
        translations: Translations,
        onSuccess: @escaping @MainActor @Sendable () -> Void = {},
        onFailure: @escaping @MainActor @Sendable () -> Void = {},
        transform: (TaskSummary, TaskListDetail) -> (TaskSummary, [String: Any])?
    ) {
        guard let taskList = taskLists.first(where: { $0.id == taskListId }) else {
            return fail(translations, onFailure)
        }
        let orderedTasks = displayedTasks(for: taskList)
        guard let currentTask = orderedTasks.first(where: { $0.id == taskId }),
            let (nextTask, additionalUpdates) = transform(currentTask, taskList)
        else {
            return fail(translations, onFailure)
        }
        let updatedTasks = orderedTasks.map { $0.id == taskId ? nextTask : $0 }
        let nextTasks = normalizeTasks(updatedTasks, autoSort: autoSort)
        var updates = buildTaskUpdateData(previousTasks: orderedTasks, tasks: nextTasks)
        for (key, value) in additionalUpdates { updates[key] = value }
        let nextHistory = additionalUpdates["history"] as? [String]
        enqueueMutation(
            taskLists: [taskListId: nextTasks],
            histories: nextHistory.map { [taskListId: $0] } ?? [:],
            operation: { [db] completion in
                db.collection("taskLists").document(taskListId).updateData(updates, completion: completion)
            },
            onSuccess: onSuccess
        )
    }
}

private enum AuthScreen: Int, CaseIterable, Identifiable {
    case signIn
    case signUp
    case reset

    var id: Int { rawValue }
}

private func isSupportedLanguage(_ language: String) -> Bool {
    supportedLanguages.contains { $0.code == language }
}

private func normalizeLanguageCode(_ language: String) -> String {
    isSupportedLanguage(language) ? language : "ja"
}

private func resolveDeviceLanguage() -> String {
    let primary = Locale.preferredLanguages.first?.split(separator: "-").first.map { $0.lowercased() } ?? "ja"
    switch primary {
    case "zh": return "zh-CN"
    case "pt": return "pt-BR"
    case "in": return "id"
    default: return normalizeLanguageCode(primary)
    }
}

private func localeIdentifier(for language: String) -> String {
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

private struct ParsedTaskInput {
    let text: String
    let date: String?
    let dateFromInput: String?
    let pinned: Bool
    let pinnedChanged: Bool
    let pinnedFromInput: Bool
}

private struct TaskDatePattern {
    let regex: NSRegularExpression?
    let resolveDate: ([String]) -> Date?

    init(pattern: String, options: NSRegularExpression.Options, resolveDate: @escaping ([String]) -> Date?) {
        regex = try? NSRegularExpression(pattern: pattern, options: options)
        self.resolveDate = resolveDate
    }
}

private let numericTaskDatePatterns: [TaskDatePattern] = [
    .init(pattern: #"^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\#(taskDateSpaceOrEndPattern)"#, options: []) { groups in
        guard let year = Int(groups[1]), let month = Int(groups[2]), let day = Int(groups[3]) else { return nil }
        return taskInputDateFrom(year: year, month: month, day: day)
    },
    .init(pattern: #"^(\d{1,2})[-/.](\d{1,2})\#(taskDateSpaceOrEndPattern)"#, options: []) { groups in
        guard let month = Int(groups[1]), let day = Int(groups[2]) else { return nil }
        let calendar = currentGregorianCalendar()
        let currentYear = calendar.component(.year, from: Date())
        guard let date = taskInputDateFrom(year: currentYear, month: month, day: day) else { return nil }
        if date < calendar.startOfDay(for: Date()) {
            return taskInputDateFrom(year: currentYear + 1, month: month, day: day)
        }
        return date
    },
]

private let taskDateSpaceOrEndPattern = #"(?:[\s　]|$)"#

private let taskDateDigitMap: [Character: Character] = [
    "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4",
    "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
    "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4",
    "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
    "०": "0", "१": "1", "२": "2", "३": "3", "४": "4",
    "५": "5", "६": "6", "७": "7", "८": "8", "९": "9",
]

private func normalizeTaskDateDigits(_ value: String) -> String {
    String(value.map { taskDateDigitMap[$0] ?? $0 })
}

nonisolated private func currentGregorianCalendar(locale: Locale? = nil) -> Calendar {
    var calendar = Calendar(identifier: .gregorian)
    calendar.locale = locale
    calendar.timeZone = .autoupdatingCurrent
    return calendar
}

nonisolated private func formatTaskInputDate(_ date: Date) -> String {
    let components = currentGregorianCalendar().dateComponents([.year, .month, .day], from: date)
    return String(format: "%04d-%02d-%02d", components.year ?? 0, components.month ?? 0, components.day ?? 0)
}

private let taskListColorOptions: [String?] = [nil, "#F87171", "#FBBF24", "#34D399", "#38BDF8", "#818CF8", "#A78BFA"]

@MainActor private let lightImpactGenerator = UIImpactFeedbackGenerator(style: .light)
@MainActor private let mediumImpactGenerator = UIImpactFeedbackGenerator(style: .medium)
@MainActor private let selectionFeedbackGenerator = UISelectionFeedbackGenerator()
@MainActor private let notificationFeedbackGenerator = UINotificationFeedbackGenerator()
@MainActor private var isHapticsEnabled = false
@MainActor private var lastReorderFeedbackTime: TimeInterval = 0

private let reorderFeedbackMinimumInterval: TimeInterval = 0.05

@MainActor private func triggerLightImpact() {
    guard isHapticsEnabled, !UIAccessibility.isReduceMotionEnabled else { return }
    lightImpactGenerator.impactOccurred()
    lightImpactGenerator.prepare()
}

@MainActor private func triggerMediumImpact() {
    guard isHapticsEnabled, !UIAccessibility.isReduceMotionEnabled else { return }
    mediumImpactGenerator.impactOccurred()
    mediumImpactGenerator.prepare()
}

@MainActor private func triggerSelectionFeedback() {
    guard isHapticsEnabled, !UIAccessibility.isReduceMotionEnabled else { return }
    selectionFeedbackGenerator.selectionChanged()
    selectionFeedbackGenerator.prepare()
}

@MainActor private func triggerReorderFeedback() {
    guard isHapticsEnabled, !UIAccessibility.isReduceMotionEnabled else { return }
    let now = ProcessInfo.processInfo.systemUptime
    guard now - lastReorderFeedbackTime >= reorderFeedbackMinimumInterval else { return }
    lastReorderFeedbackTime = now
    selectionFeedbackGenerator.selectionChanged()
    selectionFeedbackGenerator.prepare()
}

@MainActor private func triggerWarningFeedback() {
    guard isHapticsEnabled, !UIAccessibility.isReduceMotionEnabled else { return }
    notificationFeedbackGenerator.notificationOccurred(.warning)
    notificationFeedbackGenerator.prepare()
}

@MainActor private func triggerSuccessFeedback() {
    guard isHapticsEnabled, !UIAccessibility.isReduceMotionEnabled else { return }
    notificationFeedbackGenerator.notificationOccurred(.success)
    notificationFeedbackGenerator.prepare()
}

private let completionSettleNanoseconds: UInt64 = 200_000_000

private func holdTaskPositions(_ tasks: [TaskSummary], heldIndexes: [String: Int]) -> [TaskSummary] {
    guard !heldIndexes.isEmpty else { return tasks }
    let heldTasks = tasks.compactMap { task in
        heldIndexes[task.id].map { (task: task, index: $0) }
    }
    .sorted { $0.index < $1.index }
    guard !heldTasks.isEmpty else { return tasks }
    var result = tasks.filter { heldIndexes[$0.id] == nil }
    for held in heldTasks {
        result.insert(held.task, at: min(held.index, result.count))
    }
    return result
}

nonisolated private func taskInputDateFrom(year: Int, month: Int, day: Int) -> Date? {
    guard year >= 1 else { return nil }
    var components = DateComponents()
    components.year = year
    components.month = month
    components.day = day
    components.hour = 12
    let calendar = currentGregorianCalendar()
    guard let date = calendar.date(from: components) else { return nil }
    let resolved = calendar.dateComponents([.year, .month, .day], from: date)
    guard resolved.year == year, resolved.month == month, resolved.day == day else { return nil }
    return date
}

nonisolated private func parseTaskInputDate(_ value: String) -> Date? {
    let parts = value.split(separator: "-", omittingEmptySubsequences: false)
    guard parts.count == 3,
        parts[0].count == 4,
        parts[1].count == 2,
        parts[2].count == 2,
        parts.allSatisfy({ $0.allSatisfy { ("0"..."9").contains($0) } }),
        let year = Int(parts[0]),
        let month = Int(parts[1]),
        let day = Int(parts[2])
    else { return nil }
    return taskInputDateFrom(year: year, month: month, day: day)
}

private func nextTaskWeekdayOffset(targetDay: Int, currentDay: Int) -> Int {
    let diff = targetDay - currentDay
    return diff >= 0 ? diff : diff + 7
}

private func makeTaskOffsetDate(_ offset: Int) -> Date? {
    currentGregorianCalendar().date(byAdding: .day, value: offset, to: Date())
}

private func resolveTaskDate(from source: String, patterns: [TaskDatePattern]) -> (date: Date, matchedLength: Int)? {
    let nsSource = source as NSString
    for pattern in patterns {
        guard let regex = pattern.regex else { continue }
        let range = NSRange(location: 0, length: nsSource.length)
        guard let match = regex.firstMatch(in: source, options: [], range: range), match.range.location == 0 else { continue }
        var groups: [String] = []
        for index in 0..<match.numberOfRanges {
            let groupRange = match.range(at: index)
            groups.append(groupRange.location == NSNotFound ? "" : nsSource.substring(with: groupRange))
        }
        if let date = pattern.resolveDate(groups) {
            return (date, match.range.length)
        }
    }
    return nil
}

@MainActor private var localizedPinPrefixesCache: [String: [String]] = [:]

@MainActor
private func localizedPinPrefixes(translations: Translations) -> [String] {
    if let cached = localizedPinPrefixesCache[translations.language] {
        return cached
    }
    let bundle = translations.getRawDict()
    let localized = bundle["pinPrefixes"] as? [String] ?? []
    let result = Array(Set(["pin", "pinned"] + localized)).sorted { $0.count > $1.count }
    localizedPinPrefixesCache[translations.language] = result
    return result
}

@MainActor
private func parsePinPrefix(_ text: String, translations: Translations) -> (text: String, pinnedFromInput: Bool) {
    let source = text.trimmingCharacters(in: .whitespacesAndNewlines)
    if source.isEmpty {
        return (source, false)
    }

    for token in localizedPinPrefixes(translations: translations) {
        guard source.count >= token.count else { continue }
        let endIndex = source.index(source.startIndex, offsetBy: token.count)
        let candidate = String(source[..<endIndex])
        guard candidate.compare(token, options: [.caseInsensitive]) == .orderedSame else { continue }
        if endIndex < source.endIndex, !source[endIndex].isWhitespace {
            continue
        }
        return (String(source[endIndex...]).trimmingCharacters(in: .whitespacesAndNewlines), true)
    }

    return (source, false)
}

@MainActor
private func parseDateFromTaskInput(_ text: String, translations: Translations) -> (text: String, date: String?) {
    let source = text.trimmingCharacters(in: .whitespacesAndNewlines)
    if source.isEmpty {
        return (source, nil)
    }

    let normalized = normalizeTaskDateDigits(source)
    if let resolved = resolveTaskDate(from: normalized, patterns: numericTaskDatePatterns) {
        let stripped = (source as NSString).substring(from: resolved.matchedLength).trimmingCharacters(in: .whitespacesAndNewlines)
        return (stripped, formatTaskInputDate(resolved.date))
    }

    var relativePatternSets = [translations.getRelativePatterns()]
    if translations.language != "en" {
        relativePatternSets.append(Translations.getRelativePatterns(for: "en"))
    }

    for patterns in relativePatternSets {
        if let resolved = resolveTaskDate(from: normalized, patterns: patterns) {
            let stripped = (source as NSString).substring(from: resolved.matchedLength).trimmingCharacters(in: .whitespacesAndNewlines)
            return (stripped, formatTaskInputDate(resolved.date))
        }
    }

    return (source, nil)
}

@MainActor
private func resolveTaskSheetInput(
    _ text: String,
    date: String,
    pinned: Bool,
    translations: Translations,
    currentTask: TaskSummary? = nil
) -> (text: String, date: String, pinned: Bool) {
    let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
    if let currentTask, trimmed == currentTask.text.trimmingCharacters(in: .whitespacesAndNewlines) {
        return (currentTask.text, date, pinned)
    }
    let parsed = resolveTaskInput(trimmed, translations: translations, currentTask: currentTask)
    return (parsed.text, parsed.dateFromInput ?? date, pinned || parsed.pinnedFromInput)
}

private func resolveTaskInput(_ text: String, translations: Translations, currentTask: TaskSummary? = nil) -> ParsedTaskInput {
    var remaining = text.trimmingCharacters(in: .whitespacesAndNewlines)
    var parsedDate: String?
    var pinnedFromInput = false
    var parsedPin = false
    var parsedDateValue = false

    for _ in 0..<2 {
        if !parsedPin {
            let pinParsed = parsePinPrefix(remaining, translations: translations)
            if pinParsed.pinnedFromInput {
                remaining = pinParsed.text
                pinnedFromInput = true
                parsedPin = true
                continue
            }
        }
        if !parsedDateValue {
            let dateParsed = parseDateFromTaskInput(remaining, translations: translations)
            if dateParsed.date != nil {
                remaining = dateParsed.text
                parsedDate = dateParsed.date
                parsedDateValue = true
                continue
            }
        }
        break
    }

    if let currentTask {
        let pinned = pinnedFromInput ? true : currentTask.pinned
        return ParsedTaskInput(
            text: remaining.isEmpty && (parsedDate != nil || pinnedFromInput) ? currentTask.text : remaining,
            date: parsedDate ?? currentTask.date,
            dateFromInput: parsedDate,
            pinned: pinned,
            pinnedChanged: pinned != currentTask.pinned,
            pinnedFromInput: pinnedFromInput
        )
    }
    return ParsedTaskInput(
        text: remaining,
        date: parsedDate ?? "",
        dateFromInput: parsedDate,
        pinned: pinnedFromInput,
        pinnedChanged: pinnedFromInput,
        pinnedFromInput: pinnedFromInput
    )
}

private func isValidEmail(_ email: String) -> Bool {
    let pattern = #"^[^\s@]+@[^\s@]+\.[^\s@]+$"#
    return email.range(of: pattern, options: .regularExpression) != nil
}

@MainActor
private func emailValidationError(_ email: String, translations: Translations, rejectBlockedDomain: Bool = false) -> String? {
    if email.isEmpty { return translations.t("auth.validation.email.required") }
    if !isValidEmail(email) { return translations.t("auth.validation.email.invalid") }
    if rejectBlockedDomain && isBlockedEmailDomain(email) {
        return translations.t("auth.validation.email.domainNotAllowed")
    }
    return nil
}

private let blockedEmailDomains = [
    "example.com",
    "example.net",
    "example.org",
    "test",
    "invalid",
    "example",
    "localhost",
    "test.com",
    "10minutemail.com",
    "burnermail.io",
    "dispostable.com",
    "emailondeck.com",
    "fakeinbox.com",
    "getnada.com",
    "grr.la",
    "guerrillamail.biz",
    "guerrillamail.com",
    "guerrillamail.net",
    "guerrillamail.org",
    "mail.tm",
    "mailcatch.com",
    "maildrop.cc",
    "mailinator.com",
    "mohmal.com",
    "sharklasers.com",
    "spam4.me",
    "temp-mail.org",
    "tempmail.com",
    "tempmailo.com",
    "throwawaymail.com",
    "trashmail.com",
    "yopmail.com",
]

private func isBlockedEmailDomain(_ email: String) -> Bool {
    let normalized = email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    guard let domain = normalized.split(separator: "@").last.map(String.init) else {
        return false
    }
    return blockedEmailDomains.contains { domain == $0 || domain.hasSuffix(".\($0)") }
}

@MainActor
private func resolveAuthErrorMessage(translations: Translations, error: Error) -> String {
    let nsError = error as NSError
    guard nsError.domain == "FIRAuthErrorDomain" else {
        return translations.t("auth.error.general")
    }
    let authError = AuthErrorCode(rawValue: nsError.code)
    switch authError {
    case .wrongPassword, .invalidCredential, .userNotFound:
        return translations.t("auth.error.invalidCredential")
    case .emailAlreadyInUse:
        return translations.t("auth.error.emailAlreadyInUse")
    case .weakPassword:
        return translations.t("auth.error.weakPassword")
    case .invalidEmail:
        return translations.t("auth.error.invalidEmail")
    case .operationNotAllowed:
        return translations.t("auth.error.operationNotAllowed")
    case .tooManyRequests:
        return translations.t("auth.error.tooManyRequests")
    case .requiresRecentLogin:
        return translations.t("auth.error.requiresRecentLogin")
    default:
        return translations.t("auth.error.general")
    }
}

private func isMissingAccountAuthError(_ error: Error) -> Bool {
    let nsError = error as NSError
    guard nsError.domain == "FIRAuthErrorDomain" else {
        return false
    }
    return AuthErrorCode(rawValue: nsError.code) == .userNotFound
        || AuthErrorCode(rawValue: nsError.code) == .invalidCredential
}

@MainActor private final class NetworkStatus: ObservableObject {
    static let shared = NetworkStatus()

    @Published private(set) var isOnline = true
    private let monitor = NWPathMonitor()

    private init() {
        monitor.pathUpdateHandler = { [weak self] path in
            let isOnline = path.status == .satisfied
            Task { @MainActor in
                self?.isOnline = isOnline
            }
        }
        monitor.start(queue: DispatchQueue(label: "com.lightlist.network-status"))
    }
}

@MainActor private final class SyncFailureCenter: ObservableObject {
    static let shared = SyncFailureCenter()

    @Published private(set) var hasFailure = false
    @Published private(set) var failureRevision = 0

    func report() {
        hasFailure = true
        failureRevision += 1
    }

    func dismiss() {
        hasFailure = false
    }
}

private struct ConnectionRequiredNote: View {
    @EnvironmentObject private var translations: Translations

    var body: some View {
        Text(translations.t("common.requiresConnection"))
            .font(AppTypography.caption)
            .foregroundStyle(AppPalette.mutedText)
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}

private struct OfflineNotice: View {
    @ObservedObject private var networkStatus = NetworkStatus.shared
    @ObservedObject private var syncFailures = SyncFailureCenter.shared
    @EnvironmentObject private var translations: Translations
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        VStack(spacing: 8) {
            if syncFailures.hasFailure {
                HStack(spacing: 8) {
                    Text(translations.t("common.syncFailed"))
                        .frame(maxWidth: .infinity, alignment: .leading)
                    Button(translations.t("common.close")) {
                        syncFailures.dismiss()
                    }
                    .font(AppTypography.subheadlineSemibold)
                    .underline()
                    .frame(minWidth: 44, minHeight: 44)
                    .contentShape(Rectangle())
                }
                .font(AppTypography.subheadlineMedium)
                .foregroundStyle(AppPalette.onPrimary)
                .padding(.leading, 16)
                .padding(.trailing, 8)
                .background(AppPalette.primary, in: Capsule())
                .transition(.opacity)
            }
            if !networkStatus.isOnline {
                Text(translations.t("common.offline"))
                    .font(AppTypography.subheadlineMedium)
                    .foregroundStyle(AppPalette.onPrimary)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 16)
                    .padding(.vertical, 8)
                    .background(AppPalette.primary, in: Capsule())
                    .allowsHitTesting(false)
                    .transition(.opacity)
            }
        }
        .frame(maxWidth: 448)
        .padding(.horizontal, 16)
        .padding(.bottom, 16)
        .animation(reduceMotion ? nil : .easeOut(duration: 0.16), value: networkStatus.isOnline)
        .animation(reduceMotion ? nil : .easeOut(duration: 0.16), value: syncFailures.hasFailure)
        .onChange(of: networkStatus.isOnline) { _, isOnline in
            if !isOnline {
                AccessibilityNotification.Announcement(translations.t("common.offline")).post()
            }
        }
        .onChange(of: syncFailures.hasFailure) { _, hasFailure in
            if hasFailure {
                AccessibilityNotification.Announcement(translations.t("common.syncFailed")).post()
            }
        }
    }
}

private struct RootEnvironment: ViewModifier {
    let colorScheme: ColorScheme?
    let locale: Locale
    let calendar: Calendar
    let layoutDirection: LayoutDirection

    func body(content: Content) -> some View {
        content
            .overlay(alignment: .bottom) { OfflineNotice() }
            .font(AppTypography.body)
            .preferredColorScheme(colorScheme)
            .environment(\.locale, locale)
            .environment(\.calendar, calendar)
            .environment(\.layoutDirection, layoutDirection)
    }
}

struct RootView: View {
    private enum RegularPane {
        case taskList
        case settings
        case calendar
        case reminders
    }

    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    @State private var path = AppRoute.startupPath(
        startupView: UserDefaults.standard.string(forKey: cachedStartupViewKey)
    )
    @State private var theme: String = UserDefaults.standard.string(forKey: cachedThemeKey) ?? "system"
    @State private var isLoggedIn = Auth.auth().currentUser != nil
    @State private var currentUserId = Auth.auth().currentUser?.uid
    @StateObject private var settingsStore = SettingsViewModel()
    @State private var authHandle: AuthStateDidChangeListenerHandle?
    @State private var selectedTaskListId: String? = "__initial__"
    @State private var selectedRegularPane: RegularPane =
        normalizedStartupView(UserDefaults.standard.string(forKey: cachedStartupViewKey)) == "calendar"
        ? .calendar
        : .taskList
    @State private var splitViewVisibility: NavigationSplitViewVisibility = .all
    @State private var pendingSharePreviewCode: String?
    @State private var hasAppliedRemoteStartupView = false
    @StateObject private var translations = Translations()
    @Binding private var pendingDeepLink: PendingDeepLink?

    init(pendingDeepLink: Binding<PendingDeepLink?> = .constant(nil)) {
        _pendingDeepLink = pendingDeepLink
    }

    private var notificationsEnabled: Bool {
        guard !settingsStore.isLoading, let settings = settingsStore.settings else { return false }
        return settings.notifySharedListUpdates || settings.notifyReminders
    }

    private var colorScheme: ColorScheme? {
        switch theme {
        case "light": return .light
        case "dark": return .dark
        default: return nil
        }
    }

    private var locale: Locale {
        Locale(identifier: localeIdentifier(for: translations.language))
    }

    private var calendar: Calendar {
        currentGregorianCalendar(locale: locale)
    }

    private var layoutDirection: LayoutDirection {
        translations.language == "ar" ? .rightToLeft : .leftToRight
    }

    // fullScreenCover は親の environment を引き継がないため、ルートと同じ設定を付け直す
    private var rootEnvironment: RootEnvironment {
        RootEnvironment(colorScheme: colorScheme, locale: locale, calendar: calendar, layoutDirection: layoutDirection)
    }

    private var presentedScreen: RootPresentation? {
        if let pendingSharePreviewCode {
            return .sharePreview(pendingSharePreviewCode)
        }
        return isLoggedIn ? nil : .auth
    }

    private var presentedScreenBinding: Binding<RootPresentation?> {
        Binding(
            get: { presentedScreen },
            set: { presented in
                guard presented == nil else { return }
                pendingSharePreviewCode = nil
            }
        )
    }

    public var body: some View {
        GeometryReader { proxy in
            let isRegularLayout =
                horizontalSizeClass == .regular && proxy.size.width >= AppMetrics.regularLayoutMinWidth
            Group {
                if isRegularLayout {
                    regularRoot
                } else {
                    compactRoot
                }
            }
            .onChange(of: isRegularLayout) { _, isRegular in
                syncNavigation(isRegularLayout: isRegular)
            }
        }
        .modifier(rootEnvironment)
        .onAppear {
            startListening()
            let pending = SharedNotificationNavigation.pending
            SharedNotificationNavigation.pending = nil
            switch pending {
            case .taskList(let taskListId): openTaskListFromExternalFlow(taskListId)
            case .reminders: openRemindersFromExternalFlow()
            case nil: break
            }
        }
        .onDisappear { stopListening() }
        .task(id: "\(currentUserId ?? ""):\(notificationsEnabled):\(settingsStore.registeredNotificationToken ?? "")") {
            guard let uid = currentUserId, notificationsEnabled else { return }
            await SharedNotificationRegistration.refresh(uid: uid, registeredToken: settingsStore.registeredNotificationToken)
        }
        .onChange(of: settingsStore.settings) { _, settings in
            applySettings(settings)
        }
        .task(id: currentUserId ?? "") {
            try? await SharedNotificationRegistration.releaseStaleToken()
        }
        .onReceive(NotificationCenter.default.publisher(for: .lightlistOpenTaskList)) { notification in
            guard let taskListId = notification.object as? String else { return }
            SharedNotificationNavigation.pending = nil
            openTaskListFromExternalFlow(taskListId)
        }
        .onReceive(NotificationCenter.default.publisher(for: .lightlistOpenReminders)) { _ in
            SharedNotificationNavigation.pending = nil
            openRemindersFromExternalFlow()
        }
        .onChange(of: pendingDeepLink, initial: true) { _, deepLink in
            handlePendingDeepLink(deepLink)
        }
        .fullScreenCover(item: presentedScreenBinding) { screen in
            Group {
                switch screen {
                case .auth:
                    NavigationStack {
                        AuthView(language: translations.language)
                    }
                case .sharePreview(let code):
                    NavigationStack {
                        SharedTaskListPreviewView(
                            shareCode: code,
                            currentUserId: currentUserId,
                            onDismiss: { self.pendingSharePreviewCode = nil },
                            onAdded: { taskListId in
                                self.pendingSharePreviewCode = nil
                                openTaskListFromExternalFlow(taskListId)
                            }
                        )
                    }
                }
            }
            .modifier(rootEnvironment)
        }
        .environmentObject(translations)
        .environmentObject(settingsStore)
    }

    private func applySettings(_ settings: SettingsViewModel.Settings?) {
        isHapticsEnabled = settings?.hapticsEnabled ?? false
        guard currentUserId != nil else { return }
        if let settings {
            theme = settings.theme
            translations.load(language: settings.language)
            applyRemoteStartupView(settings.startupView)
        } else if settingsStore.hasError {
            theme = "system"
            translations.load(language: "ja")
        }
    }

    private func applyRemoteStartupView(_ startupView: String) {
        guard !hasAppliedRemoteStartupView else { return }
        hasAppliedRemoteStartupView = true
        let isAtDefault =
            selectedRegularPane == .taskList
            && selectedTaskListId == "__initial__"
            && (path.isEmpty || path == AppRoute.initialPath)
        guard isAtDefault else { return }
        var transaction = Transaction()
        transaction.disablesAnimations = true
        withTransaction(transaction) {
            switch normalizedStartupView(startupView) {
            case "calendar":
                path = [.calendar]
                selectedRegularPane = .calendar
            case "taskLists":
                path = []
                selectedRegularPane = .taskList
            default:
                break
            }
        }
    }

    private func syncNavigation(isRegularLayout: Bool) {
        if isRegularLayout {
            switch path.last {
            case .settings:
                selectedRegularPane = .settings
            case .calendar:
                selectedRegularPane = .calendar
            case .reminders:
                selectedRegularPane = .reminders
            case .taskList(let taskListId):
                if taskListId != "__initial__" {
                    selectedTaskListId = taskListId
                }
                selectedRegularPane = .taskList
            case nil:
                break
            }
            return
        }

        switch selectedRegularPane {
        case .settings:
            path = [.settings]
        case .calendar:
            path = [.calendar]
        case .reminders:
            path = [.reminders]
        case .taskList:
            if let selectedTaskListId, selectedTaskListId != "__initial__" {
                if path.last == .taskList(taskListId: selectedTaskListId) {
                    return
                }
                if path.last == .calendar {
                    path.append(.taskList(taskListId: selectedTaskListId))
                } else {
                    path = [.taskList(taskListId: selectedTaskListId)]
                }
            } else {
                path = AppRoute.initialPath
            }
        }
    }

    private func openRemindersFromExternalFlow() {
        selectedRegularPane = .reminders
        path = [.reminders]
    }

    private func openTaskListFromExternalFlow(_ taskListId: String) {
        guard isSafeId(taskListId) else { return }
        selectedTaskListId = taskListId
        selectedRegularPane = .taskList
        path = [.taskList(taskListId: taskListId)]
    }

    private var compactRoot: some View {
        NavigationStack(path: $path) {
            TaskListsView(
                path: $path,
                currentUserId: currentUserId
            )
            .id(currentUserId)
            .navigationDestination(for: AppRoute.self) { route in
                switch route {
                case .taskList(let taskListId):
                    TaskListDetailPagerView(initialTaskListId: taskListId, currentUserId: currentUserId)
                case .settings:
                    SettingsView(currentUserId: currentUserId)
                case .calendar:
                    CalendarScreenView(
                        currentUserId: currentUserId,
                        onOpenTaskList: { taskListId in
                            path.append(AppRoute.taskList(taskListId: taskListId))
                        }
                    )
                case .reminders:
                    RemindersView(currentUserId: currentUserId)
                }
            }
        }
    }

    private var regularRoot: some View {
        NavigationSplitView(columnVisibility: $splitViewVisibility) {
            TaskListsView(
                path: $path,
                currentUserId: currentUserId,
                selectedTaskListId: selectedRegularPane == .taskList ? selectedTaskListId : nil,
                isCalendarActive: selectedRegularPane == .calendar,
                isRemindersActive: selectedRegularPane == .reminders,
                isSettingsActive: selectedRegularPane == .settings,
                onSelectTaskList: { taskListId in
                    selectedTaskListId = taskListId
                    selectedRegularPane = .taskList
                },
                onOpenSettings: {
                    selectedRegularPane = .settings
                },
                onOpenCalendar: {
                    selectedRegularPane = .calendar
                },
                onOpenReminders: {
                    selectedRegularPane = .reminders
                }
            )
            .id(currentUserId)
            .navigationSplitViewColumnWidth(360)
        } detail: {
            ZStack {
                AppPalette.pageBackground
                    .ignoresSafeArea()
                if selectedRegularPane == .settings {
                    NavigationStack {
                        SettingsView(currentUserId: currentUserId, showsBackButton: false)
                    }
                } else if selectedRegularPane == .reminders {
                    NavigationStack {
                        RemindersView(currentUserId: currentUserId, showsBackButton: false)
                    }
                } else if selectedRegularPane == .calendar {
                    CalendarScreenView(
                        currentUserId: currentUserId,
                        showsBackButton: false,
                        defaultTaskListId: selectedTaskListId,
                        onOpenTaskList: { taskListId in
                            selectedTaskListId = taskListId
                            selectedRegularPane = .taskList
                        }
                    )
                } else {
                    RegularTaskListDetailPagerView(
                        selectedTaskListId: $selectedTaskListId,
                        currentUserId: currentUserId
                    )
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .toolbar(.hidden, for: .navigationBar)
        }
        .navigationSplitViewStyle(.balanced)
    }

    private func startListening() {
        guard authHandle == nil else { return }
        settingsStore.bind(uid: currentUserId, initialLanguage: translations.language)
        TaskListsSource.shared.bind(uid: currentUserId)
        authHandle = Auth.auth().addStateDidChangeListener { _, user in
            Task { @MainActor in
                let previousUserId = currentUserId
                let uidChanged = user?.uid != previousUserId
                isLoggedIn = user != nil
                currentUserId = user?.uid
                settingsStore.bind(uid: user?.uid, initialLanguage: translations.language)
                TaskListsSource.shared.bind(uid: user?.uid)
                if uidChanged {
                    if previousUserId != nil {
                        path = AppRoute.initialPath
                        selectedTaskListId = "__initial__"
                        selectedRegularPane = .taskList
                    }
                    pendingSharePreviewCode = nil
                    hasAppliedRemoteStartupView = false
                }
                if user == nil {
                    AutoSortOverrideStore.shared.clearAll()
                    theme = "system"
                    StartupSettingsCache.clear()
                    translations.load(language: resolveDeviceLanguage())
                }
            }
        }
    }

    private func stopListening() {
        settingsStore.reset()
        TaskListsSource.shared.bind(uid: nil)
        if let handle = authHandle {
            Auth.auth().removeStateDidChangeListener(handle)
            authHandle = nil
        }
    }

    private func handlePendingDeepLink(_ deepLink: PendingDeepLink?) {
        guard let deepLink else {
            return
        }

        switch deepLink {
        case .shareCode(let shareCode):
            pendingSharePreviewCode = shareCode
        case .taskList(let taskListId):
            openTaskListFromExternalFlow(taskListId)
        }

        pendingDeepLink = nil
    }
}

private enum TaskListTopChromeMetrics {
    static let indicatorRowHeight: CGFloat = 32
    static let indicatorHitHeight: CGFloat = 44
    static let indicatorPitch: CGFloat = 26
    static let indicatorDotSize: CGFloat = 8
    static let compactBottomSpacing: CGFloat = 8
    static let regularTopSpacing: CGFloat = 40
}

private extension VerticalAlignment {
    private enum TaskRowContentCenter: AlignmentID {
        static func defaultValue(in dimensions: ViewDimensions) -> CGFloat {
            dimensions[VerticalAlignment.center]
        }
    }

    static let taskRowContentCenter = VerticalAlignment(TaskRowContentCenter.self)
}

private enum AppIconMetrics {
    static let standardActionIconSize: CGFloat = 22
    static let compactActionIconSize: CGFloat = 20
    static let inlineActionIconSize: CGFloat = 18
    static let dragHandleDotSize: CGFloat = 4
    static let dragHandleDotSpacing: CGFloat = 3
}

private enum TaskListDetailMetrics {
    static let headerIconButtonSize: CGFloat = 48
    static let headerIconSize: CGFloat = AppIconMetrics.standardActionIconSize
    static let headerMinHeight: CGFloat = 48
    static let sectionSpacing: CGFloat = 16
    static let edgeActionOverhang: CGFloat = 12
    static let inputCornerRadius: CGFloat = 14
    static let inputHorizontalPadding: CGFloat = 14
    static let inputVerticalPadding: CGFloat = 10
    static let inputBorderWidth: CGFloat = 1
    static let inputBackgroundOpacity: CGFloat = 0.92
    static let addActionIconSize: CGFloat = AppIconMetrics.compactActionIconSize
    static let toolbarIconSlot: CGFloat = 24
    static let toolbarIconSize: CGFloat = 18
    static let toolbarTopOverlap: CGFloat = -4
    static let toolbarBottomOverlap: CGFloat = -8
    static let taskRowSpacing: CGFloat = 0
    static let taskRowGap: CGFloat = 0
    static let taskRowVerticalPadding: CGFloat = 2
    nonisolated static let taskContentHeight: CGFloat = 48
    static let taskDateBottomSpacing: CGFloat = -2
    static let dragTouchHeight: CGFloat = 48
    static let dragTouchWidth: CGFloat = 24
    static let completionTouchHeight: CGFloat = 48
    static let completionTouchWidth: CGFloat = 32
    static let completionDotSize: CGFloat = 20
    // 当たり判定は handle・checkbox それぞれの中心から 48 の列を取り、重なる範囲を両者の中心の中点で分ける
    // （見た目の幅は変えない。checkbox は本文の開始側 8 に重ねる）
    static let dragHitLeadingOutset: CGFloat = 12
    static let dragHitTrailingOutset: CGFloat = 2
    static let completionHitLeadingOutset: CGFloat = -2
    static let completionHitTrailingOutset: CGFloat = 8
    static let trailingDateButtonWidth: CGFloat = 48
    static let trailingDateButtonHeight: CGFloat = 48
    static let trailingDateIconSize: CGFloat = AppIconMetrics.compactActionIconSize
    static let contentHorizontalPadding: CGFloat = 16
    static let contentBottomPadding: CGFloat = 40
}

nonisolated private struct TaskRowHitShape: Shape {
    let leading: CGFloat
    let trailing: CGFloat

    var layoutDirectionBehavior: LayoutDirectionBehavior { .mirrors }

    func path(in rect: CGRect) -> Path {
        Path(CGRect(x: rect.minX - leading, y: rect.minY, width: rect.width + leading + trailing, height: rect.height))
    }
}

private struct ScreenScaffold<Content: View>: View {
    @EnvironmentObject var translations: Translations
    let title: String
    @ViewBuilder let content: () -> Content

    var body: some View {
        ZStack {
            AppPalette.pageBackground
                .ignoresSafeArea()

            GeometryReader { proxy in
                ScrollView {
                    VStack(spacing: 24) {
                        VStack(spacing: 24) {
                            Text(title)
                                .font(AppTypography.pageTitle)
                                .multilineTextAlignment(.center)
                                .accessibilityAddTraits(.isHeader)

                            content()
                        }
                        .padding(24)
                        .frame(maxWidth: AppMetrics.authCardMaxWidth)
                        .background(AppPalette.cardSurface, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: 24, style: .continuous)
                                .strokeBorder(AppPalette.border, lineWidth: 1)
                        )

                        Text(translations.t("copyright"))
                            .font(AppTypography.caption)
                            .foregroundStyle(AppPalette.mutedText)
                            .multilineTextAlignment(.center)
                    }
                    .frame(maxWidth: .infinity)
                    .frame(minHeight: max(0, proxy.size.height - 80))
                    .padding(.horizontal, 16)
                    .padding(.vertical, 40)
                }
                .scrollDismissesKeyboard(.interactively)
            }
        }
        .toolbar(.hidden, for: .navigationBar)
    }
}

private struct AuthTextField: View {
    let label: String
    let placeholder: String
    @Binding var text: String
    var error: String? = nil
    var isSecure = false
    var contentType: UITextContentType? = nil
    var disabled = false

    var body: some View {
        AppFormField(label: label, error: error) {
            Group {
                if isSecure {
                    SecureField("", text: $text, prompt: Text(placeholder).foregroundStyle(AppPalette.placeholder))
                } else {
                    TextField("", text: $text, prompt: Text(placeholder).foregroundStyle(AppPalette.placeholder))
                        .keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never)
                        .disableAutocorrection(true)
                }
            }
            .textContentType(contentType)
            .disabled(disabled)
            .appField()
            .accessibilityLabel(label)
        }
    }
}

private let authButtonCornerRadius: CGFloat = 8

@MainActor
@Observable
private final class TaskListPagerProgress {
    var value: Double = 0
    @ObservationIgnored var containerFrame: CGRect = .zero
    @ObservationIgnored var pageFrames: [String: CGRect] = [:]

    func update(taskListIds: [String], selectedId: String, isRightToLeft: Bool) {
        guard let index = taskListIds.firstIndex(of: selectedId) else { return }
        var progress = Double(index)
        if containerFrame.width > 0, let frame = pageFrames[selectedId] {
            let offset = Double((frame.minX - containerFrame.minX) / containerFrame.width)
            progress += isRightToLeft ? offset : -offset
        }
        let clamped = min(max(progress, 0), Double(max(0, taskListIds.count - 1)))
        if abs(clamped - value) > 0.001 {
            value = clamped
        }
    }
}

private struct TaskListPageFrameKey: PreferenceKey {
    static let defaultValue: [String: CGRect] = [:]
    static func reduce(value: inout [String: CGRect], nextValue: () -> [String: CGRect]) {
        value.merge(nextValue()) { $1 }
    }
}

private struct TaskListIndicatorRow: View {
    @EnvironmentObject var translations: Translations
    let taskLists: [TaskListDetail]
    let selectedIndex: Int
    let progress: TaskListPagerProgress
    let onSelect: (String) -> Void

    private var inactiveDotColor: Color {
        taskLists.indices.contains(selectedIndex) && taskLists[selectedIndex].background != nil
            ? AppPalette.subtleIconOnColor : AppPalette.subtleIcon
    }

    var body: some View {
        HStack(spacing: 0) {
            ForEach(Array(taskLists.enumerated()), id: \.element.id) { index, taskList in
                Button {
                    onSelect(taskList.id)
                } label: {
                    Circle()
                        .fill(inactiveDotColor)
                        .frame(width: TaskListTopChromeMetrics.indicatorDotSize, height: TaskListTopChromeMetrics.indicatorDotSize)
                        .frame(width: TaskListTopChromeMetrics.indicatorPitch, height: TaskListTopChromeMetrics.indicatorHitHeight)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(
                    "\(taskList.name), \(translations.t("a11y.listPosition", ["index": "\(index + 1)", "total": "\(taskLists.count)"]))"
                )
                .accessibilityAddTraits(index == selectedIndex ? [.isSelected] : [])
            }
        }
        .overlay(alignment: .leading) {
            activeIndicator
        }
    }

    private var activeIndicator: some View {
        let base = progress.value.rounded(.down)
        let fraction = progress.value - base
        let start = base + max(0, fraction * 2 - 1)
        let end = base + min(1, fraction * 2)
        let pitch = TaskListTopChromeMetrics.indicatorPitch
        let dotSize = TaskListTopChromeMetrics.indicatorDotSize
        return Capsule()
            .fill(AppPalette.primary)
            .frame(width: dotSize + CGFloat(end - start) * pitch, height: dotSize)
            .padding(.leading, (pitch - dotSize) / 2 + CGFloat(start) * pitch)
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }
}

// ページの背景はインジケータ行の下へ届かないため、スワイプ量に合わせて移動元・移動先の 2 色に分けて描く
private struct TaskListTopChromeBackground: View {
    let taskLists: [TaskListDetail]
    let progress: TaskListPagerProgress

    var body: some View {
        GeometryReader { proxy in
            let base = Int(progress.value.rounded(.down))
            let fraction = progress.value - Double(base)
            HStack(spacing: 0) {
                resolveTaskListBackgroundColor(background(at: base))
                    .frame(width: proxy.size.width * CGFloat(1 - fraction))
                resolveTaskListBackgroundColor(background(at: base + 1))
            }
        }
        .accessibilityHidden(true)
    }

    private func background(at index: Int) -> String? {
        taskLists.indices.contains(index) ? taskLists[index].background : nil
    }
}

private struct TaskListTopChrome: View {
    let showsIndicator: Bool
    let taskLists: [TaskListDetail]
    let selectedIndex: Int
    let currentBackground: String?
    let progress: TaskListPagerProgress
    let onSelect: (String) -> Void

    var body: some View {
        VStack(spacing: 0) {
            if showsIndicator {
                TaskListIndicatorRow(
                    taskLists: taskLists,
                    selectedIndex: selectedIndex,
                    progress: progress,
                    onSelect: onSelect
                )
                .frame(height: TaskListTopChromeMetrics.indicatorRowHeight)
                .opacity(taskLists.count > 1 ? 1 : 0)
                .accessibilityHidden(taskLists.count <= 1)

                Spacer()
                    .frame(height: TaskListTopChromeMetrics.compactBottomSpacing)
            } else {
                Spacer()
                    .frame(height: TaskListTopChromeMetrics.regularTopSpacing)
            }
        }
        .frame(maxWidth: .infinity)
        .taskListColorScheme(currentBackground)
        .background(TaskListTopChromeBackground(taskLists: taskLists, progress: progress))
    }
}

private struct AuthView: View {
    let language: String
    @EnvironmentObject var translations: Translations
    @State private var selectedScreen: AuthScreen = .signIn
    @State private var selectedLanguage = "ja"
    @State private var email = ""

    var body: some View {
        ScreenScaffold(title: translations.t("title")) {
            VStack(spacing: 24) {
                HStack {
                    Spacer()
                    Menu {
                        Picker(
                            translations.t("settings.language.title"),
                            selection: Binding(
                                get: { selectedLanguage },
                                set: { code in
                                    let normalized = normalizeLanguageCode(code)
                                    selectedLanguage = normalized
                                    logAppEvent("settings_language_change", ["language": normalized])
                                    translations.load(language: normalized)
                                }
                            )
                        ) {
                            ForEach(supportedLanguages.indices, id: \.self) { index in
                                Text(supportedLanguages[index].name).tag(supportedLanguages[index].code)
                            }
                        }
                    } label: {
                        HStack(spacing: 8) {
                            Text(supportedLanguages.first(where: { $0.code == selectedLanguage })?.name ?? selectedLanguage)
                            Image(systemName: "chevron.down")
                                .accessibilityHidden(true)
                                .font(.system(size: 12, weight: .semibold))
                                .foregroundStyle(AppPalette.subtleIcon)
                        }
                        .font(AppTypography.subheadline)
                        .foregroundStyle(.primary)
                        .padding(.horizontal, 12)
                        .frame(minHeight: 36)
                        .background(AppPalette.cardSurface, in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: 6, style: .continuous)
                                .strokeBorder(AppPalette.border, lineWidth: 1)
                        )
                        .frame(minHeight: 44)
                        .contentShape(Rectangle())
                    }
                    .accessibilityLabel(translations.t("settings.language.title"))
                }

                if selectedScreen != .reset {
                    HStack(spacing: 8) {
                        authTab(.signIn, label: translations.t("auth.tabs.signin"))
                        authTab(.signUp, label: translations.t("auth.tabs.signup"))
                    }
                    .padding(4)
                    .background(AppPalette.pageBackground, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                }

                switch selectedScreen {
                case .signIn:
                    SignInView(email: $email) {
                        selectedScreen = .reset
                    }
                case .signUp:
                    SignUpView(language: selectedLanguage, email: $email)
                case .reset:
                    PasswordResetRequestView(language: selectedLanguage, email: $email) {
                        selectedScreen = .signIn
                    }
                }
            }
            .frame(maxWidth: .infinity)
        }
        .onAppear {
            selectedLanguage = normalizeLanguageCode(language)
        }
        .onChange(of: language) { _, newLanguage in
            selectedLanguage = normalizeLanguageCode(newLanguage)
        }
    }

    private func authTab(_ screen: AuthScreen, label: String) -> some View {
        let isActive = selectedScreen == screen
        return Button {
            selectedScreen = screen
        } label: {
            Text(label)
                .font(AppTypography.subheadlineSemibold)
                .foregroundStyle(isActive ? Color.primary : AppPalette.mutedText)
                .frame(maxWidth: .infinity, minHeight: 40)
                .background(
                    isActive ? AppPalette.cardSurface : Color.clear,
                    in: RoundedRectangle(cornerRadius: 8, style: .continuous)
                )
                .shadow(color: .black.opacity(isActive ? 0.05 : 0), radius: 1, y: 1)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isActive ? [.isSelected] : [])
    }
}

private struct SignInView: View {
    @Binding var email: String
    let onShowReset: () -> Void
    @EnvironmentObject var translations: Translations
    @State private var password = ""
    @State private var emailError: String?
    @State private var passwordError: String?
    @State private var errorMessage: String?
    @State private var isLoading = false
    @State private var signInTimeoutTask: Task<Void, Never>? = nil
    @ObservedObject private var networkStatus = NetworkStatus.shared

    var body: some View {
        VStack(spacing: 16) {
            AuthTextField(
                label: translations.t("auth.form.email"),
                placeholder: translations.t("auth.placeholder.email"),
                text: $email,
                error: emailError,
                contentType: .emailAddress,
                disabled: isLoading
            )

            AuthTextField(
                label: translations.t("auth.form.password"),
                placeholder: translations.t("auth.placeholder.password"),
                text: $password,
                error: passwordError,
                isSecure: true,
                contentType: .password,
                disabled: isLoading
            )

            if let errorMessage {
                AppAlert(message: errorMessage)
            }

            if !networkStatus.isOnline {
                ConnectionRequiredNote()
            }

            Button(isLoading ? translations.t("auth.button.signingIn") : translations.t("auth.button.signin")) {
                signIn()
            }
            .buttonStyle(AppButtonStyle(variant: .primary, fullWidth: true, cornerRadius: authButtonCornerRadius))
            .disabled(isLoading || !networkStatus.isOnline)
            .onDisappear {
                signInTimeoutTask?.cancel()
                signInTimeoutTask = nil
            }

            Button(translations.t("auth.button.forgotPassword")) {
                signInTimeoutTask?.cancel()
                signInTimeoutTask = nil
                onShowReset()
            }
            .buttonStyle(AppButtonStyle(variant: .secondary, fullWidth: true, cornerRadius: authButtonCornerRadius))
        }
    }

    private func signIn() {
        guard networkStatus.isOnline else { return }
        let trimmedEmail = email.trimmingCharacters(in: .whitespacesAndNewlines)
        emailError = emailValidationError(trimmedEmail, translations: translations)
        passwordError = password.isEmpty ? translations.t("auth.validation.password.required") : nil
        guard emailError == nil, passwordError == nil else {
            return
        }

        isLoading = true
        errorMessage = nil
        var didComplete = false

        signInTimeoutTask?.cancel()
        let timeoutTask = Task { @MainActor in
            try? await Task.sleep(nanoseconds: UInt64(authSignInTimeoutSeconds * 1_000_000_000))
            guard !Task.isCancelled, !didComplete else { return }
            didComplete = true
            isLoading = false
            logException(operation: "auth_sign_in", errorCategory: "timeout")
            errorMessage = translations.t("auth.error.general")
        }
        signInTimeoutTask = timeoutTask

        Auth.auth().signIn(withEmail: trimmedEmail, password: password) { result, error in
            Task { @MainActor in
                guard !didComplete else { return }
                didComplete = true
                timeoutTask.cancel()
                if signInTimeoutTask == timeoutTask {
                    signInTimeoutTask = nil
                }
                isLoading = false
                if let error {
                    errorMessage = resolveAuthErrorMessage(translations: translations, error: error)
                } else if result == nil {
                    errorMessage = translations.t("auth.error.general")
                } else {
                    log(AnalyticsEventLogin, [AnalyticsParameterMethod: "email"])
                }
            }
        }
    }
}

private struct SignUpView: View {
    let language: String
    @Binding var email: String
    @EnvironmentObject var translations: Translations
    @State private var password = ""
    @State private var confirmPassword = ""
    @State private var emailError: String?
    @State private var passwordError: String?
    @State private var confirmPasswordError: String?
    @State private var errorMessage: String?
    @State private var isLoading = false
    @ObservedObject private var networkStatus = NetworkStatus.shared

    var body: some View {
        VStack(spacing: 16) {
            AuthTextField(
                label: translations.t("auth.form.email"),
                placeholder: translations.t("auth.placeholder.email"),
                text: $email,
                error: emailError,
                contentType: .emailAddress,
                disabled: isLoading
            )

            AuthTextField(
                label: translations.t("auth.form.password"),
                placeholder: translations.t("auth.placeholder.password"),
                text: $password,
                error: passwordError,
                isSecure: true,
                contentType: .newPassword,
                disabled: isLoading
            )

            AuthTextField(
                label: translations.t("auth.form.confirmPassword"),
                placeholder: translations.t("auth.placeholder.password"),
                text: $confirmPassword,
                error: confirmPasswordError,
                isSecure: true,
                contentType: .newPassword,
                disabled: isLoading
            )

            if let errorMessage {
                AppAlert(message: errorMessage)
            }

            if !networkStatus.isOnline {
                ConnectionRequiredNote()
            }

            Button(isLoading ? translations.t("auth.button.signingUp") : translations.t("auth.button.signup")) {
                signUp()
            }
            .buttonStyle(AppButtonStyle(variant: .primary, fullWidth: true, cornerRadius: authButtonCornerRadius))
            .disabled(isLoading || !networkStatus.isOnline)
        }
    }

    private func signUp() {
        guard networkStatus.isOnline else { return }
        let trimmedEmail = email.trimmingCharacters(in: .whitespacesAndNewlines)
        emailError = emailValidationError(trimmedEmail, translations: translations, rejectBlockedDomain: true)
        passwordError =
            password.isEmpty
            ? translations.t("auth.validation.password.required")
            : (password.count < 8 ? translations.t("auth.validation.password.tooShort") : nil)
        confirmPasswordError =
            confirmPassword.isEmpty
            ? translations.t("auth.validation.confirmPassword.required")
            : (password != confirmPassword ? translations.t("auth.validation.confirmPassword.notMatch") : nil)
        guard emailError == nil, passwordError == nil, confirmPasswordError == nil else {
            return
        }

        isLoading = true
        errorMessage = nil
        let normalizedLanguage = normalizeLanguageCode(language)

        Auth.auth().createUser(withEmail: trimmedEmail, password: password) { result, error in
            Task { @MainActor in
                if let error {
                    isLoading = false
                    errorMessage = resolveAuthErrorMessage(translations: translations, error: error)
                    return
                }

                guard let uid = result?.user.uid else {
                    isLoading = false
                    errorMessage = translations.t("auth.error.general")
                    return
                }

                await ensureInitialUserData(uid: uid, language: normalizedLanguage)
                isLoading = false
                log(AnalyticsEventSignUp, [AnalyticsParameterMethod: "email"])
            }
        }
    }
}

private struct PasswordResetRequestView: View {
    let language: String
    @Binding var email: String
    let onBackToSignIn: () -> Void
    @EnvironmentObject var translations: Translations
    @State private var emailError: String?
    @State private var errorMessage: String?
    @State private var successMessage: String?
    @State private var isLoading = false
    @ObservedObject private var networkStatus = NetworkStatus.shared

    var body: some View {
        VStack(spacing: 16) {
            if let successMessage {
                AppAlert(message: successMessage, variant: .success)
            } else {
                Text(translations.t("auth.passwordReset.instruction"))
                    .font(AppTypography.subheadline)
                    .foregroundStyle(AppPalette.mutedText)
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity, alignment: .leading)

                AuthTextField(
                    label: translations.t("auth.form.email"),
                    placeholder: translations.t("auth.placeholder.email"),
                    text: $email,
                    error: emailError,
                    contentType: .emailAddress,
                    disabled: isLoading
                )

                if let errorMessage {
                    AppAlert(message: errorMessage)
                }

                if !networkStatus.isOnline {
                    ConnectionRequiredNote()
                }

                Button(isLoading ? translations.t("auth.button.sending") : translations.t("auth.button.sendResetEmail")) {
                    sendResetEmail()
                }
                .buttonStyle(AppButtonStyle(variant: .primary, fullWidth: true, cornerRadius: authButtonCornerRadius))
                .disabled(isLoading || !networkStatus.isOnline)
            }

            Button(translations.t("auth.button.backToSignIn")) {
                onBackToSignIn()
            }
            .buttonStyle(AppButtonStyle(variant: .secondary, fullWidth: true, cornerRadius: authButtonCornerRadius))
        }
    }

    private func sendResetEmail() {
        guard networkStatus.isOnline else { return }
        let trimmedEmail = email.trimmingCharacters(in: .whitespacesAndNewlines)
        emailError = emailValidationError(trimmedEmail, translations: translations)
        guard emailError == nil else {
            return
        }

        isLoading = true
        errorMessage = nil
        successMessage = nil
        let auth = Auth.auth()
        let previousLanguageCode = auth.languageCode
        auth.languageCode = normalizeLanguageCode(language)
        auth.sendPasswordReset(withEmail: trimmedEmail) { error in
            Task { @MainActor in
                auth.languageCode = previousLanguageCode
                isLoading = false
                if let error, !isMissingAccountAuthError(error) {
                    errorMessage = resolveAuthErrorMessage(translations: translations, error: error)
                } else {
                    logAppEvent("password_reset_email_sent")
                    successMessage = translations.t("auth.passwordReset.success")
                }
            }
        }
    }
}

private struct DragHandleIcon: View {
    var body: some View {
        VStack(spacing: AppIconMetrics.dragHandleDotSpacing) {
            ForEach(0..<3, id: \.self) { _ in
                HStack(spacing: AppIconMetrics.dragHandleDotSpacing) {
                    ForEach(0..<2, id: \.self) { _ in
                        Circle().frame(width: AppIconMetrics.dragHandleDotSize, height: AppIconMetrics.dragHandleDotSize)
                    }
                }
            }
        }
    }
}

@MainActor
private final class DragAutoScroller {
    static let edgeZone: CGFloat = 80
    static let maxSpeed: CGFloat = 8
    private static let frameInterval = 1.0 / 60.0

    private var timer: Timer?
    private var speed: CGFloat = 0

    func update(
        fingerY: CGFloat,
        scrollView: UIScrollView?,
        isActive: @escaping @MainActor @Sendable () -> Bool,
        onScroll: @escaping @MainActor @Sendable (CGFloat) -> Void
    ) {
        guard let scrollView else { return }
        let viewportHeight = scrollView.bounds.height

        if fingerY < Self.edgeZone {
            speed = -Self.maxSpeed * (1.0 - max(0, fingerY) / Self.edgeZone)
        } else if fingerY > viewportHeight - Self.edgeZone {
            speed = Self.maxSpeed * (1.0 - max(0, viewportHeight - fingerY) / Self.edgeZone)
        } else {
            speed = 0
        }

        if speed != 0 && timer == nil {
            let nextTimer = Timer(timeInterval: Self.frameInterval, repeats: true) { [weak self, weak scrollView] _ in
                MainActor.assumeIsolated {
                    guard let self, let scrollView, isActive() else {
                        self?.stop()
                        return
                    }
                    let oldOffset = scrollView.contentOffset.y
                    let maxOffset = max(0, scrollView.contentSize.height - scrollView.bounds.height)
                    let newOffset = min(max(0, oldOffset + self.speed), maxOffset)
                    scrollView.setContentOffset(CGPoint(x: 0, y: newOffset), animated: false)
                    let scrolledBy = scrollView.contentOffset.y - oldOffset
                    if scrolledBy != 0 {
                        onScroll(scrolledBy)
                    }
                }
            }
            RunLoop.main.add(nextTimer, forMode: .common)
            timer = nextTimer
        } else if speed == 0 {
            stop()
        }
    }

    func stop() {
        timer?.invalidate()
        timer = nil
        speed = 0
    }
}

private struct TaskListColorPicker: View {
    @EnvironmentObject var translations: Translations
    let selected: String?
    let onSelect: (String?) -> Void

    var body: some View {
        HStack(spacing: 4) {
            ForEach(taskListColorOptions.indices, id: \.self) { index in
                let color = taskListColorOptions[index]
                let isSelected = selected == color
                Button {
                    onSelect(color)
                } label: {
                    Circle()
                        .fill(color.flatMap { Color(hex: $0) } ?? AppPalette.pageBackground)
                        .overlay(
                            Circle().strokeBorder(
                                color == nil ? AppPalette.todayRing : Color.black.opacity(0.08),
                                lineWidth: 1
                            )
                        )
                        .frame(width: 32, height: 32)
                        .padding(4)
                        .overlay(
                            Circle()
                                .strokeBorder(AppPalette.primary, lineWidth: 2)
                                .opacity(isSelected ? 1 : 0)
                        )
                        .frame(width: 44, height: 44)
                        .contentShape(Circle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(colorLabel(color, translations: translations))
                .accessibilityAddTraits(isSelected ? [.isSelected] : [])
            }
        }
    }
}

private struct TaskListsView: View {
    @Binding var path: [AppRoute]
    let currentUserId: String?
    let selectedTaskListId: String?
    let isCalendarActive: Bool
    let isRemindersActive: Bool
    let isSettingsActive: Bool
    let onSelectTaskList: ((String) -> Void)?
    let onOpenSettings: (() -> Void)?
    let onOpenCalendar: (() -> Void)?
    let onOpenReminders: (() -> Void)?
    @EnvironmentObject var translations: Translations
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @StateObject private var viewModel = OrderedTaskListViewModel<TaskListSummary>(mapper: mapTaskListSummary)
    @State private var pendingTaskListOrder: [String]? = nil
    @State private var taskListOrderMutationRevision = 0
    @State private var showCreateSheet = false
    @State private var awaitingTaskList: (id: String, failureRevision: Int)?
    @ObservedObject private var networkStatus = NetworkStatus.shared
    @ObservedObject private var syncFailures = SyncFailureCenter.shared
    @State private var createName = ""
    @State private var createBackground: String? = nil
    @State private var showJoinSheet = false
    @State private var joinListInput = ""
    @State private var joiningList = false
    @State private var joinListError: String? = nil

    init(
        path: Binding<[AppRoute]>,
        currentUserId: String?,
        selectedTaskListId: String? = nil,
        isCalendarActive: Bool = false,
        isRemindersActive: Bool = false,
        isSettingsActive: Bool = false,
        onSelectTaskList: ((String) -> Void)? = nil,
        onOpenSettings: (() -> Void)? = nil,
        onOpenCalendar: (() -> Void)? = nil,
        onOpenReminders: (() -> Void)? = nil
    ) {
        _path = path
        self.currentUserId = currentUserId
        self.selectedTaskListId = selectedTaskListId
        self.isCalendarActive = isCalendarActive
        self.isRemindersActive = isRemindersActive
        self.isSettingsActive = isSettingsActive
        self.onSelectTaskList = onSelectTaskList
        self.onOpenSettings = onOpenSettings
        self.onOpenCalendar = onOpenCalendar
        self.onOpenReminders = onOpenReminders
    }

    private var displayTaskLists: [TaskListSummary] {
        guard let ids = pendingTaskListOrder else { return viewModel.taskLists }
        let taskListsById = Dictionary(uniqueKeysWithValues: viewModel.taskLists.map { ($0.id, $0) })
        let ordered = ids.compactMap { taskListsById[$0] }
        let orderedIds = Set(ordered.map(\.id))
        return ordered + viewModel.taskLists.filter { !orderedIds.contains($0.id) }
    }

    // regular 幅は親が選択状態を切り替え、compact は path へ積む
    private func navigate(to route: AppRoute, using handler: (() -> Void)?) {
        if let handler {
            handler()
        } else {
            path.append(route)
        }
    }

    private func openTaskList(_ taskListId: String) {
        navigate(to: .taskList(taskListId: taskListId), using: onSelectTaskList.map { select in { select(taskListId) } })
    }

    private func openSettings() {
        navigate(to: .settings, using: onOpenSettings)
    }

    var body: some View {
        List {
            HStack(spacing: 8) {
                HStack(spacing: 10) {
                    BrandLogo(size: 24)
                    Text(translations.t("title"))
                        .font(AppTypography.brand)
                        .foregroundStyle(.primary)
                        .lineLimit(1)
                }
                .padding(.leading, 12)
                .accessibilityElement(children: .combine)
                .accessibilityAddTraits(.isHeader)

                Spacer(minLength: 0)

                Button(action: openSettings) {
                    Image(systemName: "gearshape")
                        .font(.system(size: AppIconMetrics.standardActionIconSize, weight: .medium))
                        .foregroundStyle(isSettingsActive ? Color.primary : AppPalette.mutedText)
                }
                .buttonStyle(AppIconButtonStyle(size: 48))
                .background(
                    isSettingsActive ? AppPalette.rowActive : Color.clear,
                    in: RoundedRectangle(cornerRadius: AppMetrics.controlCornerRadius, style: .continuous)
                )
                .accessibilityLabel(translations.t("settings.title"))
                .accessibilityAddTraits(isSettingsActive ? [.isSelected] : [])
            }
            .frame(minHeight: 48)
            .plainListRow(top: 16, bottom: 12)

            sidebarNavRow(
                icon: "calendar", title: translations.t("app.calendar"), isActive: isCalendarActive,
                action: { navigate(to: .calendar, using: onOpenCalendar) }
            ) {
                TodayDateText()
            }
            .plainListRow(bottom: 2)

            sidebarNavRow(
                icon: "bell", title: translations.t("reminders.title"), isActive: isRemindersActive,
                action: { navigate(to: .reminders, using: onOpenReminders) }
            ) {
                EmptyView()
            }
            .plainListRow()

            Text(translations.t("app.drawerTitle"))
                .font(AppTypography.captionSemibold)
                .foregroundStyle(AppPalette.subtleText)
                .padding(.horizontal, 12)
                .padding(.top, 16)
                .padding(.bottom, 4)
                .accessibilityAddTraits(.isHeader)
                .plainListRow()

            if viewModel.status == .loading {
                TaskLoadingPlaceholder()
                    .plainListRow()
            } else if viewModel.status == .error {
                AppAlert(message: translations.t("app.loadError"))
                    .plainListRow()
            } else if viewModel.taskLists.isEmpty {
                TaskStateNotice(icon: "list.bullet", titleKey: "app.emptyState", hintKey: "app.emptyStateHint")
                    .plainListRow()
            } else {
                ForEach(displayTaskLists) { taskList in
                    taskListRow(taskList)
                        .plainListRow()
                }
                .onMove(perform: moveTaskLists)
            }

            HStack(spacing: 8) {
                Button {
                    createName = ""
                    createBackground = nil
                    showCreateSheet = true
                } label: {
                    HStack(spacing: 8) {
                        Image(systemName: "plus")
                            .accessibilityHidden(true)
                            .font(.system(size: 15, weight: .semibold))
                        Text(translations.t("app.createNew"))
                    }
                }
                .buttonStyle(AppButtonStyle(variant: .tonal, fullWidth: true))

                Button {
                    joinListInput = ""
                    joinListError = nil
                    showJoinSheet = true
                } label: {
                    HStack(spacing: 8) {
                        Image(systemName: "link")
                            .accessibilityHidden(true)
                            .font(.system(size: 15, weight: .semibold))
                        Text(translations.t("app.joinList"))
                    }
                }
                .buttonStyle(AppButtonStyle(variant: .tonal, fullWidth: true))
            }
            .plainListRow(top: 12, bottom: 16)
        }
        .listStyle(.plain)
        .scrollContentBackground(.hidden)
        .environment(\.defaultMinListRowHeight, 0)
        .environment(\.editMode, .constant(.active))
        .scrollBounceBehavior(.basedOnSize)
        .background(AppPalette.cardSurface.ignoresSafeArea())
        .navigationTitle(translations.t("title"))
        .toolbar(.hidden, for: .navigationBar)
        .onAppear {
            viewModel.bind(uid: currentUserId)
        }
        .onChange(of: currentUserId) { _, nextUid in
            viewModel.bind(uid: nextUid)
        }
        .onChange(of: viewModel.taskLists) { _, taskLists in
            guard let onSelectTaskList else {
                return
            }

            guard !taskLists.isEmpty else {
                return
            }

            if let selectedTaskListId, taskLists.contains(where: { $0.id == selectedTaskListId }) {
                return
            }

            if isCalendarActive || isRemindersActive || isSettingsActive {
                return
            }

            onSelectTaskList(taskLists[0].id)
        }
        .sheet(isPresented: $showCreateSheet) {
            AppDialog(
                title: translations.t("app.createTaskList"),
                cancel: AppDialogAction(title: translations.t("app.cancel")) { showCreateSheet = false },
                confirm: AppDialogAction(
                    title: translations.t("app.create"),
                    disabled: createName.trimmingCharacters(in: .whitespaces).isEmpty
                ) { submitCreateTaskList() }
            ) {
                VStack(alignment: .leading, spacing: 20) {
                    AppFormField(label: translations.t("app.taskListName")) {
                        TextField(
                            "",
                            text: $createName,
                            prompt: Text(translations.t("app.taskListNamePlaceholder")).foregroundStyle(AppPalette.placeholder)
                        )
                        .accessibilityLabel(translations.t("app.taskListName"))
                        .submitLabel(.done)
                        .onSubmit(submitCreateTaskList)
                        .appField()
                    }
                    AppFormField(label: translations.t("taskList.selectColor")) {
                        TaskListColorPicker(selected: createBackground) { createBackground = $0 }
                    }
                }
            }
        }
        .onChange(of: viewModel.taskLists) { _, _ in openAwaitingTaskList() }
        .onChange(of: syncFailures.failureRevision) { _, _ in openAwaitingTaskList() }
        .sheet(isPresented: $showJoinSheet) {
            AppDialog(
                title: translations.t("app.joinListTitle"),
                description: translations.t("app.joinListDescription"),
                cancel: AppDialogAction(title: translations.t("app.cancel"), disabled: joiningList) { showJoinSheet = false },
                confirm: AppDialogAction(
                    title: joiningList ? translations.t("app.joining") : translations.t("app.join"),
                    disabled: joinListInput.trimmingCharacters(in: .whitespaces).isEmpty || joiningList || !networkStatus.isOnline
                ) { submitJoinList() }
            ) {
                VStack(alignment: .leading, spacing: 20) {
                    if let error = joinListError {
                        AppAlert(message: error)
                    }
                    AppFormField(label: translations.t("taskList.shareCode")) {
                        TextField(
                            "",
                            text: $joinListInput,
                            prompt: Text(translations.t("app.shareCodePlaceholder")).foregroundStyle(AppPalette.placeholder)
                        )
                        .accessibilityLabel(translations.t("taskList.shareCode"))
                        .textInputAutocapitalization(.characters)
                        .disableAutocorrection(true)
                        .submitLabel(.join)
                        .onSubmit(submitJoinList)
                        .appField()
                    }
                    if !networkStatus.isOnline {
                        ConnectionRequiredNote()
                    }
                }
            }
        }
    }

    private func sidebarNavRow<Trailing: View>(
        icon: String,
        title: String,
        isActive: Bool,
        action: @escaping () -> Void,
        @ViewBuilder trailing: () -> Trailing
    ) -> some View {
        Button(action: action) {
            HStack(spacing: 12) {
                Image(systemName: icon)
                    .accessibilityHidden(true)
                    .font(.system(size: 17, weight: .medium))
                    .frame(width: 20)
                Text(title)
                    .font(isActive ? AppTypography.subheadlineSemibold : AppTypography.subheadlineMedium)
                    .lineLimit(1)
                Spacer(minLength: 8)
                trailing()
            }
            .foregroundStyle(isActive ? Color.primary : AppPalette.fieldLabel)
            .padding(.horizontal, 12)
            .frame(maxWidth: .infinity, minHeight: AppMetrics.controlHeight, alignment: .leading)
            .background(
                isActive ? AppPalette.rowActive : Color.clear,
                in: RoundedRectangle(cornerRadius: 10, style: .continuous)
            )
            .contentShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isActive ? [.isSelected] : [])
    }

    private func remainingCountLabel(_ count: Int) -> String {
        let isOne = count == 1 || (count == 0 && ["fr", "pt-BR"].contains(translations.language))
        let pluralKey = isOne ? "taskList.remainingCount_one" : "taskList.remainingCount_other"
        let vars = ["count": "\(count)"]
        let plural = translations.t(pluralKey, vars)
        return plural != pluralKey ? plural : translations.t("taskList.remainingCount", vars)
    }

    private func taskListRow(_ taskList: TaskListSummary) -> some View {
        let isSelected = selectedTaskListId == taskList.id
        let countLabel = remainingCountLabel(taskList.remainingTaskCount)
        return Button {
            openTaskList(taskList.id)
        } label: {
            HStack(spacing: 12) {
                ListColorDot(background: taskList.background)
                    .frame(width: 20)
                VStack(alignment: .leading, spacing: 1) {
                    Text(taskList.name)
                        .font(isSelected ? AppTypography.subheadlineSemibold : AppTypography.subheadlineMedium)
                        .foregroundStyle(.primary)
                        .lineLimit(1)
                    Text(countLabel)
                        .font(AppTypography.caption)
                        .foregroundStyle(AppPalette.subtleText)
                        .lineLimit(1)
                        .contentTransition(reduceMotion ? .identity : .numericText(value: Double(taskList.remainingTaskCount)))
                        .animation(reduceMotion ? nil : .snappy(duration: 0.32), value: taskList.remainingTaskCount)
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 6)
            .frame(maxWidth: .infinity, minHeight: 52, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .background(
            isSelected ? AppPalette.rowActive : Color.clear,
            in: RoundedRectangle(cornerRadius: 10, style: .continuous)
        )
        .accessibilityLabel("\(taskList.name), \(countLabel)")
        .accessibilityAddTraits(isSelected ? [.isSelected] : [])
        .accessibilityActions {
            if displayTaskLists.first?.id != taskList.id {
                Button(translations.t("a11y.moveUp")) { moveTaskList(taskList, by: -1) }
            }
            if displayTaskLists.last?.id != taskList.id {
                Button(translations.t("a11y.moveDown")) { moveTaskList(taskList, by: 1) }
            }
        }
        .onKeyPress(keys: [.upArrow, .downArrow]) { press in
            guard press.modifiers.contains(.option) else { return .ignored }
            moveTaskList(taskList, by: press.key == .upArrow ? -1 : 1)
            return .handled
        }
    }

    private func submitCreateTaskList() {
        let trimmed = createName.trimmingCharacters(in: .whitespaces)
        if !trimmed.isEmpty {
            createTaskList(name: trimmed, background: createBackground)
        }
    }

    private func submitJoinList() {
        guard !joiningList, networkStatus.isOnline, !joinListInput.trimmingCharacters(in: .whitespaces).isEmpty else { return }
        Task {
            guard let code = normalizedShareCodeInput(joinListInput) else {
                joinListError = translations.t("pages.sharecode.notFound")
                return
            }
            joiningList = true
            joinListError = nil
            do {
                guard let taskListId = try await fetchTaskListIdByShareCode(code) else {
                    joinListError = translations.t("pages.sharecode.notFound")
                    joiningList = false
                    return
                }
                if viewModel.taskLists.contains(where: { $0.id == taskListId }) {
                    showJoinSheet = false
                    openTaskList(taskListId)
                    joiningList = false
                    return
                }
                try await addSharedTaskListToOrder(taskListId: taskListId, joinCode: code)
                logAppEvent("share_code_join")
                showJoinSheet = false
                openTaskList(taskListId)
            } catch {
                joinListError = translations.t("pages.sharecode.addToOrderError")
            }
            joiningList = false
        }
    }

    private func moveTaskList(_ taskList: TaskListSummary, by delta: Int) {
        var ordered = displayTaskLists
        guard let index = ordered.firstIndex(where: { $0.id == taskList.id }) else { return }
        let target = index + delta
        guard target >= 0 && target < ordered.count else { return }
        ordered.swapAt(index, target)
        triggerSelectionFeedback()
        pendingTaskListOrder = ordered.map(\.id)
        persistTaskListOrder(ordered.map(\.id))
    }

    private func moveTaskLists(from source: IndexSet, to destination: Int) {
        var ordered = displayTaskLists
        ordered.move(fromOffsets: source, toOffset: destination)
        guard ordered.map(\.id) != displayTaskLists.map(\.id) else { return }
        triggerSelectionFeedback()
        pendingTaskListOrder = ordered.map(\.id)
        persistTaskListOrder(ordered.map(\.id))
    }

    private func persistTaskListOrder(_ ids: [String]) {
        logAppEvent("task_list_reorder")
        guard let uid = Auth.auth().currentUser?.uid else { return }
        taskListOrderMutationRevision += 1
        let mutationRevision = taskListOrderMutationRevision
        var updateFields: [String: Any] = ["updatedAt": nowMillis()]
        for (i, id) in ids.enumerated() {
            updateFields["\(id).order"] = Double(i + 1)
        }
        let updates = updateFields
        pendingTaskListOrder = ids
        TaskListMutationQueues.queue(for: "taskListOrder:\(uid)").enqueue(
            { completion in
                Firestore.firestore().collection("taskListOrder").document(uid).updateData(updates, completion: completion)
            },
            onError: {
                if taskListOrderMutationRevision == mutationRevision {
                    pendingTaskListOrder = nil
                }
            },
            onIdle: {
                if taskListOrderMutationRevision == mutationRevision {
                    pendingTaskListOrder = nil
                }
            })
    }

    private func createTaskList(name: String, background: String?) {
        guard let uid = Auth.auth().currentUser?.uid else { return }
        let db = Firestore.firestore()
        let taskListId = db.collection("taskLists").document().documentID
        let taskListOrderRef = db.collection("taskListOrder").document(uid)
        showCreateSheet = false
        Task {
            let orderSnapshot = try? await cacheFirstDocument(taskListOrderRef)
            let now = nowMillis()
            let batch = db.batch()
            setNewTaskList(
                batch: batch, db: db, uid: uid, taskListId: taskListId, name: name, background: background, now: now)
            appendToTaskListOrder(
                batch: batch, ref: taskListOrderRef, orderData: orderSnapshot?.exists == true ? orderSnapshot?.data() : nil,
                taskListId: taskListId, now: now)
            commitReportingFailure(batch)
            logAppEvent("task_list_create")
            awaitingTaskList = (taskListId, syncFailures.failureRevision)
            openAwaitingTaskList()
        }
    }

    private func openAwaitingTaskList() {
        guard let awaitingTaskList else { return }
        if viewModel.taskLists.contains(where: { $0.id == awaitingTaskList.id }) {
            self.awaitingTaskList = nil
            openTaskList(awaitingTaskList.id)
        } else if syncFailures.failureRevision != awaitingTaskList.failureRevision {
            self.awaitingTaskList = nil
        }
    }
}

private final class PagerBackSwipeGestureRecognizer: UIPanGestureRecognizer, UIGestureRecognizerDelegate {
    weak var navigationController: UINavigationController?

    override init(target: Any?, action: Selector?) {
        super.init(target: target, action: action)
        addTarget(self, action: #selector(handlePan))
        delegate = self
    }

    @objc private func handlePan() {
        guard state == .began else { return }
        navigationController?.popViewController(animated: true)
    }

    func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool {
        guard let scrollView = view as? UIScrollView,
            (navigationController?.viewControllers.count ?? 0) > 1,
            scrollView.effectiveUserInterfaceLayoutDirection == .leftToRight,
            scrollView.contentOffset.x <= 0.5,
            !scrollView.isDecelerating
        else { return false }
        let velocity = velocity(in: scrollView)
        return velocity.x > 0 && velocity.x > abs(velocity.y)
    }
}

private struct PagerBackSwipeEnabler: UIViewRepresentable {
    func makeUIView(context: Context) -> UIView {
        let view = UIView()
        view.isUserInteractionEnabled = false
        return view
    }

    func updateUIView(_ uiView: UIView, context: Context) {
        DispatchQueue.main.async {
            var responder: UIResponder? = uiView
            var navigationController: UINavigationController?
            while let current = responder, navigationController == nil {
                navigationController = (current as? UIViewController)?.navigationController
                responder = current.next
            }
            guard let navigationController, let popGesture = navigationController.interactivePopGestureRecognizer else { return }
            var ancestor = uiView.superview
            while let view = ancestor {
                if let scrollView = view as? UIScrollView, scrollView.isPagingEnabled {
                    let recognizers = scrollView.gestureRecognizers ?? []
                    guard !recognizers.contains(where: { $0 is PagerBackSwipeGestureRecognizer }) else { return }
                    let backSwipe = PagerBackSwipeGestureRecognizer(target: nil, action: nil)
                    backSwipe.navigationController = navigationController
                    scrollView.addGestureRecognizer(backSwipe)
                    for recognizer in recognizers where recognizer is UIPanGestureRecognizer || recognizer is UISwipeGestureRecognizer {
                        recognizer.require(toFail: popGesture)
                        recognizer.require(toFail: backSwipe)
                    }
                    return
                }
                ancestor = view.superview
            }
        }
    }
}

private struct DetailPagerContent: View {
    @Binding var selectedTaskListId: String
    @FocusState private var focusedNewTaskListId: String?
    @Environment(\.layoutDirection) private var layoutDirection
    @State private var pagerProgress = TaskListPagerProgress()
    let taskLists: [TaskListDetail]
    let taskInsertPosition: String
    let autoSort: Bool
    let showsIndicator: Bool
    let ignoresSafeAreaBackground: Bool
    let onSubmitReminder: (ReminderValues) -> Void

    var body: some View {
        let reminderTaskLists = taskLists.map(\.summary)
        VStack(spacing: 0) {
            TabView(selection: $selectedTaskListId) {
                ForEach(taskLists) { taskList in
                    TaskListDetailPage(
                        taskList: taskList,
                        taskInsertPosition: taskInsertPosition,
                        autoSort: autoSort,
                        focusedNewTaskListId: $focusedNewTaskListId,
                        reminderTaskLists: reminderTaskLists,
                        onSubmitReminder: onSubmitReminder
                    )
                    .mask {
                        if showsIndicator {
                            Rectangle().ignoresSafeArea(edges: .bottom)
                        } else {
                            Rectangle().ignoresSafeArea()
                        }
                    }
                    .background(PagerBackSwipeEnabler())
                    .background(resolveTaskListBackgroundColor(taskList.background))
                    .background(
                        GeometryReader { proxy in
                            Color.clear.preference(
                                key: TaskListPageFrameKey.self,
                                value: [taskList.id: proxy.frame(in: .global)]
                            )
                        }
                    )
                    .tag(taskList.id)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            .background(
                GeometryReader { proxy in
                    Color.clear
                        .onAppear {
                            pagerProgress.containerFrame = proxy.frame(in: .global)
                            updatePagerProgress()
                        }
                        .onChange(of: proxy.frame(in: .global)) { _, frame in
                            pagerProgress.containerFrame = frame
                            updatePagerProgress()
                        }
                }
            )
            .onPreferenceChange(TaskListPageFrameKey.self) { frames in
                pagerProgress.pageFrames = frames
                updatePagerProgress()
            }
            .onChange(of: selectedTaskListId) { previousTaskListId, nextTaskListId in
                if focusedNewTaskListId == previousTaskListId {
                    focusedNewTaskListId = nextTaskListId
                } else {
                    UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
                }
                updatePagerProgress()
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .safeAreaInset(edge: .top, spacing: 0) {
            TaskListTopChrome(
                showsIndicator: showsIndicator,
                taskLists: taskLists,
                selectedIndex: selectedTaskListIndex,
                currentBackground: currentTaskList?.background,
                progress: pagerProgress,
                onSelect: { selectedTaskListId = $0 }
            )
        }
        .background(backgroundView)
    }

    private func updatePagerProgress() {
        pagerProgress.update(
            taskListIds: taskLists.map(\.id),
            selectedId: selectedTaskListId,
            isRightToLeft: layoutDirection == .rightToLeft
        )
    }

    @ViewBuilder
    private var backgroundView: some View {
        let background = resolveTaskListBackgroundColor(currentTaskList?.background)
        if ignoresSafeAreaBackground {
            background.ignoresSafeArea()
        } else {
            background.ignoresSafeArea(edges: .vertical)
        }
    }

    private var currentTaskList: TaskListDetail? {
        taskLists.first(where: { $0.id == selectedTaskListId }) ?? taskLists.first
    }

    private var selectedTaskListIndex: Int {
        max(0, taskLists.firstIndex(where: { $0.id == selectedTaskListId }) ?? 0)
    }
}

private struct TaskListDetailPagerBody: View {
    @EnvironmentObject var translations: Translations
    @ObservedObject var viewModel: OrderedTaskListViewModel<TaskListDetail>
    @EnvironmentObject private var settingsViewModel: SettingsViewModel
    @ObservedObject private var autoSortOverrides = AutoSortOverrideStore.shared
    let currentUserId: String?
    @Binding var selectedTaskListId: String
    let showsIndicator: Bool
    let ignoresSafeAreaBackground: Bool
    @State private var reminderNotificationError: String? = nil

    var body: some View {
        Group {
            if viewModel.status == .loading {
                TaskLoadingPlaceholder(detail: true)
            } else if viewModel.status == .error {
                VStack {
                    Spacer()
                    AppAlert(message: translations.t("app.loadError"))
                        .padding(.horizontal, 16)
                    Spacer()
                }
            } else if viewModel.taskLists.isEmpty {
                TaskStateNotice(icon: "list.bullet", titleKey: "app.emptyState", hintKey: "app.emptyStateHint")
                    .frame(maxHeight: .infinity)
            } else {
                DetailPagerContent(
                    selectedTaskListId: $selectedTaskListId,
                    taskLists: viewModel.taskLists,
                    taskInsertPosition: settingsViewModel.taskInsertPosition,
                    autoSort: autoSortOverrides.value(
                        for: currentUserId,
                        fallback: settingsViewModel.settings?.autoSort ?? true
                    ),
                    showsIndicator: showsIndicator,
                    ignoresSafeAreaBackground: ignoresSafeAreaBackground,
                    onSubmitReminder: submitReminder
                )
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .reminderNotificationAlert($reminderNotificationError)
        .onAppear {
            viewModel.bind(uid: currentUserId)
        }
        .onChange(of: currentUserId) { _, nextUid in
            viewModel.bind(uid: nextUid)
        }
    }

    private func submitReminder(_ values: ReminderValues) {
        guard let uid = currentUserId else { return }
        saveReminder(uid: uid, reminder: nil, values: values)
        guard settingsViewModel.settings.map({ !$0.notifyReminders }) ?? false else { return }
        Task { @MainActor in
            if let messageKey = await enableNotificationPreference(uid: uid, preference: "notifyReminders") {
                reminderNotificationError = translations.t(messageKey)
            }
        }
    }
}

private struct TaskListDetailPagerView: View {
    let initialTaskListId: String
    let currentUserId: String?
    @Environment(\.dismiss) private var dismiss
    @State private var selectedTaskListId: String
    @StateObject private var viewModel = OrderedTaskListViewModel<TaskListDetail>(mapper: mapTaskListDetail)

    private var navigationBarBackground: String? {
        viewModel.status == .loading || viewModel.status == .error
            ? nil
            : (viewModel.taskLists.first(where: { $0.id == selectedTaskListId }) ?? viewModel.taskLists.first)?.background
    }

    init(initialTaskListId: String, currentUserId: String?) {
        self.initialTaskListId = initialTaskListId
        self.currentUserId = currentUserId
        _selectedTaskListId = State(initialValue: initialTaskListId)
    }

    var body: some View {
        TaskListDetailPagerBody(
            viewModel: viewModel,
            currentUserId: currentUserId,
            selectedTaskListId: $selectedTaskListId,
            showsIndicator: true,
            ignoresSafeAreaBackground: true
        )
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { TodayDateToolbarItem(isOnColoredBackground: hasTaskListBackgroundColor(navigationBarBackground)) }
        .taskListNavigationBar(
            navigationBarBackground,
            plainVisibility: .hidden
        )
        .onChange(of: viewModel.taskLists) { _, taskLists in
            guard !taskLists.isEmpty else {
                if viewModel.status == .ready { dismiss() }
                return
            }

            if taskLists.contains(where: { $0.id == selectedTaskListId }) {
                return
            }

            selectedTaskListId = taskLists.first(where: { $0.id == initialTaskListId })?.id ?? taskLists[0].id
        }
        .onChange(of: viewModel.status) { _, status in
            if status == .ready && viewModel.taskLists.isEmpty { dismiss() }
        }
    }
}

private struct RegularTaskListDetailPagerView: View {
    @Binding var selectedTaskListId: String?
    let currentUserId: String?
    @StateObject private var viewModel = OrderedTaskListViewModel<TaskListDetail>(mapper: mapTaskListDetail)

    var body: some View {
        TaskListDetailPagerBody(
            viewModel: viewModel,
            currentUserId: currentUserId,
            selectedTaskListId: Binding(
                get: { resolvedTaskListId },
                set: { selectedTaskListId = $0 }
            ),
            showsIndicator: false,
            ignoresSafeAreaBackground: false
        )
        .onChange(of: viewModel.taskLists) { _, taskLists in
            guard !taskLists.isEmpty else {
                selectedTaskListId = nil
                return
            }

            if let selectedTaskListId, taskLists.contains(where: { $0.id == selectedTaskListId }) {
                return
            }

            selectedTaskListId = taskLists[0].id
        }
    }

    private var resolvedTaskListId: String {
        if let selectedTaskListId, viewModel.taskLists.contains(where: { $0.id == selectedTaskListId }) {
            return selectedTaskListId
        }
        return viewModel.taskLists.first?.id ?? ""
    }
}

private struct ScrollViewAccessor: UIViewRepresentable {
    @Binding var scrollView: UIScrollView?

    func makeUIView(context: Context) -> UIView {
        let view = UIView()
        view.isUserInteractionEnabled = false
        view.frame = .zero
        return view
    }

    func updateUIView(_ uiView: UIView, context: Context) {
        DispatchQueue.main.async {
            if self.scrollView == nil {
                var current = uiView.superview
                while let view = current {
                    if let sv = view as? UIScrollView {
                        self.scrollView = sv
                        return
                    }
                    current = view.superview
                }
            }
        }
    }
}

@available(iOS 18.0, *)
private struct TaskLongPressDragGesture: UIGestureRecognizerRepresentable {
    let action: (UIGestureRecognizer.State, CGFloat) -> Void

    func makeUIGestureRecognizer(context: Context) -> UILongPressGestureRecognizer {
        let recognizer = UILongPressGestureRecognizer()
        recognizer.minimumPressDuration = 0.4
        recognizer.allowedTouchTypes = [NSNumber(value: UITouch.TouchType.direct.rawValue)]
        return recognizer
    }

    func handleUIGestureRecognizerAction(_ recognizer: UILongPressGestureRecognizer, context: Context) {
        action(recognizer.state, context.converter.location(in: .named("taskList")).y)
    }
}

private struct RowFrameKey: PreferenceKey {
    static let defaultValue: [String: CGFloat] = [:]
    static func reduce(value: inout [String: CGFloat], nextValue: () -> [String: CGFloat]) {
        value.merge(nextValue()) { $1 }
    }
}

@MainActor
private final class TaskItemHeightStore {
    var heights: [String: CGFloat] = [:]
}

private final class KnownTaskIdStore {
    var ids: Set<String>? = nil
}

private struct TaskRowEnterModifier: ViewModifier {
    let reduceMotion: Bool
    @State private var entered: Bool

    init(animate: Bool, reduceMotion: Bool) {
        self.reduceMotion = reduceMotion
        _entered = State(initialValue: !animate || reduceMotion)
    }

    func body(content: Content) -> some View {
        content
            .opacity(entered ? 1 : 0)
            .offset(y: entered ? 0 : -8)
            .onAppear {
                guard !entered else { return }
                if reduceMotion {
                    entered = true
                    return
                }
                DispatchQueue.main.async {
                    withAnimation(AppMotion.taskEnter) {
                        entered = true
                    }
                }
            }
            .onDisappear {
                if !entered {
                    entered = true
                }
            }
    }
}

private struct TaskListDetailPage: View {
    @EnvironmentObject var translations: Translations
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.colorScheme) private var colorScheme
    @Environment(\.layoutDirection) private var layoutDirection
    let taskList: TaskListDetail
    let taskInsertPosition: String
    let autoSort: Bool
    let allowsTaskEditing: Bool
    let allowsTaskListDeletion: Bool
    let allowsShareCodeManagement: Bool
    let reminderTaskLists: [TaskListSummary]
    let onSubmitReminder: ((ReminderValues) -> Void)?
    @FocusState.Binding var focusedNewTaskListId: String?
    @State private var newTaskText = ""
    @State private var editingTaskId: String? = nil
    @State private var editingText: String = ""
    @State private var actionSheetState: ActionSheetState? = nil
    @State private var reminderDraft: ReminderDraft? = nil
    @State private var showDeleteCompletedAlert = false
    @State private var draggingTaskId: String? = nil
    @State private var taskDragOffset: CGFloat = 0
    @State private var taskDragStartLocationY: CGFloat? = nil
    @State private var dragOrderedTasks: [TaskSummary]? = nil
    @State private var dragStartTaskIds: [String] = []
    @State private var pendingDisplayTasks: [TaskSummary]? = nil
    @State private var pendingHistory: [String]? = nil
    @State private var taskMutationRevision = 0
    @State private var exitingTaskIds: Set<String> = []
    @State private var heldTaskIndexes: [String: Int] = [:]
    @State private var heldTaskRevision = 0
    @State private var taskItemHeightStore = TaskItemHeightStore()
    @State private var knownTaskIdStore = KnownTaskIdStore()
    @State private var taskAutoScroller = DragAutoScroller()
    @State private var taskScrollViewRef: UIScrollView? = nil
    @GestureState private var isHandleDragging = false
    private var mutationQueue: TaskListMutationQueue {
        TaskListMutationQueues.queue(for: taskList.id)
    }
    @FocusState private var isTextFieldFocused: Bool
    private let db = Firestore.firestore()

    init(
        taskList: TaskListDetail,
        taskInsertPosition: String,
        autoSort: Bool,
        focusedNewTaskListId: FocusState<String?>.Binding,
        allowsTaskEditing: Bool = true,
        allowsTaskListDeletion: Bool = true,
        allowsShareCodeManagement: Bool = true,
        reminderTaskLists: [TaskListSummary] = [],
        onSubmitReminder: ((ReminderValues) -> Void)? = nil
    ) {
        self.reminderTaskLists = reminderTaskLists
        self.onSubmitReminder = onSubmitReminder
        self.taskList = taskList
        self.taskInsertPosition = taskInsertPosition
        self.autoSort = autoSort
        self.allowsTaskEditing = allowsTaskEditing
        self.allowsTaskListDeletion = allowsTaskListDeletion
        self.allowsShareCodeManagement = allowsShareCodeManagement
        self._focusedNewTaskListId = focusedNewTaskListId
    }

    private var mutedTextColor: Color {
        taskList.background == nil ? AppPalette.subtleText : AppPalette.subtleTextOnColor
    }

    private var mutedIconColor: Color {
        taskList.background == nil ? AppPalette.subtleIcon : AppPalette.subtleIconOnColor
    }

    private var isNewTaskFocused: Bool {
        focusedNewTaskListId == taskList.id
    }

    private func dismissNewTaskInputFocus() {
        if isNewTaskFocused {
            focusedNewTaskListId = nil
        }
        if isTextFieldFocused {
            isTextFieldFocused = false
        }
    }

    private var displayTasks: [TaskSummary] {
        if let dragOrderedTasks { return dragOrderedTasks }
        if let pendingDisplayTasks { return pendingDisplayTasks }
        return autoSort ? getDisplayOrderedTasks(taskList.tasks) : getOrderOrderedTasks(taskList.tasks)
    }

    private var visibleTasks: [TaskSummary] {
        holdTaskPositions(displayTasks, heldIndexes: heldTaskIndexes)
    }

    private var displayHistory: [String] {
        pendingHistory ?? taskList.history
    }

    private func holdTaskPosition(_ taskId: String) {
        if heldTaskIndexes[taskId] == nil, let index = visibleTasks.firstIndex(where: { $0.id == taskId }) {
            heldTaskIndexes[taskId] = index
        }
        heldTaskRevision += 1
        let revision = heldTaskRevision
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: completionSettleNanoseconds)
            guard heldTaskRevision == revision, !heldTaskIndexes.isEmpty else { return }
            withAnimation(reduceMotion ? .none : .spring(response: 0.22, dampingFraction: 0.86)) {
                heldTaskIndexes = [:]
            }
        }
    }

    private func checkTaskSwap() -> CGFloat {
        guard var ordered = dragOrderedTasks,
            let draggingId = draggingTaskId,
            let currentIdx = ordered.firstIndex(where: { $0.id == draggingId }),
            let currentHeight = taskItemHeightStore.heights[draggingId]
        else { return 0 }

        let spacing = TaskListDetailMetrics.taskRowGap

        if currentIdx + 1 < ordered.count {
            let nextId = ordered[currentIdx + 1].id
            let nextHeight = taskItemHeightStore.heights[nextId] ?? currentHeight
            let threshold = currentHeight / 2 + spacing + nextHeight / 2
            if canReorderTasks(ordered[currentIdx], ordered[currentIdx + 1], autoSort: autoSort),
                taskDragOffset > threshold
            {
                ordered.swapAt(currentIdx, currentIdx + 1)
                dragOrderedTasks = ordered
                let correction = -(nextHeight + spacing)
                taskDragOffset += correction
                return correction
            }
        }

        if currentIdx > 0 {
            let prevId = ordered[currentIdx - 1].id
            let prevHeight = taskItemHeightStore.heights[prevId] ?? currentHeight
            let threshold = prevHeight / 2 + spacing + currentHeight / 2
            if canReorderTasks(ordered[currentIdx], ordered[currentIdx - 1], autoSort: autoSort),
                taskDragOffset < -threshold
            {
                ordered.swapAt(currentIdx - 1, currentIdx)
                dragOrderedTasks = ordered
                let correction = prevHeight + spacing
                taskDragOffset += correction
                return correction
            }
        }

        return 0
    }

    private func updateTaskAutoScroll(fingerY: CGFloat) {
        taskAutoScroller.update(
            fingerY: fingerY,
            scrollView: taskScrollViewRef,
            isActive: { self.draggingTaskId != nil },
            onScroll: { scrolledBy in
                self.taskDragOffset += scrolledBy
                self.taskDragStartLocationY = (self.taskDragStartLocationY ?? 0) - scrolledBy
                let correction = self.checkTaskSwap()
                if correction != 0 {
                    triggerReorderFeedback()
                    self.taskDragStartLocationY = (self.taskDragStartLocationY ?? 0) - correction
                }
            }
        )
    }

    private func handleTaskDragChanged(task: TaskSummary, displayTasks: [TaskSummary], fingerY: CGFloat) {
        guard allowsTaskEditing else { return }
        if draggingTaskId == nil {
            triggerMediumImpact()
            heldTaskRevision += 1
            heldTaskIndexes = [:]
            draggingTaskId = task.id
            dragOrderedTasks = displayTasks
            dragStartTaskIds = displayTasks.map(\.id)
            taskDragStartLocationY = fingerY
        }
        guard let startY = taskDragStartLocationY else { return }
        taskDragOffset = fingerY - startY
        let correction = checkTaskSwap()
        if correction != 0 {
            triggerReorderFeedback()
            taskDragStartLocationY = startY - correction
        }
        updateTaskAutoScroll(fingerY: fingerY)
    }

    private func handleTaskDragEnded() {
        stopTaskAutoScroll()
        if let ordered = dragOrderedTasks,
            ordered.map(\.id) != dragStartTaskIds
        {
            persistTaskOrder(ordered.map(\.id))
        }
        dragOrderedTasks = nil
        dragStartTaskIds = []
        withAnimation(reduceMotion ? .none : .easeInOut(duration: 0.15)) {
            taskDragOffset = 0
        }
        taskDragStartLocationY = nil
        draggingTaskId = nil
    }

    private func stopTaskAutoScroll() {
        taskAutoScroller.stop()
    }

    private func taskText(_ task: TaskSummary) -> some View {
        StrikethroughText(
            text: task.text,
            font: task.pinned && !task.completed ? AppTypography.bodyBold : AppTypography.bodyMedium,
            foreground: task.completed ? mutedTextColor : Color.primary,
            strikeColor: mutedTextColor,
            isStruck: task.completed
        )
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func formatDateDisplay(_ dateStr: String) -> String {
        guard let date = parseTaskInputDate(dateStr) else { return dateStr }
        return calendarTaskDateLabel(date, language: translations.language)
    }

    private func taskAccessibilityText(_ task: TaskSummary) -> String {
        if !task.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            return task.text
        }
        return task.date.isEmpty
            ? translations.t("pages.tasklist.noDate") : formatDateDisplay(task.date)
    }

    @ViewBuilder
    private func completionButton(_ task: TaskSummary) -> some View {
        let strokeWidth = task.completed ? 0.0 : 1.5
        let fillColor = task.completed ? mutedIconColor : Color.clear
        let accessibilityValue = translations.t(task.completed ? "pages.tasklist.markIncomplete" : "pages.tasklist.markComplete")

        Button {
            if !task.completed && displayTasks.allSatisfy({ $0.id == task.id || $0.completed }) {
                triggerSuccessFeedback()
            } else {
                triggerLightImpact()
            }
            toggleCompletion(task)
        } label: {
            ZStack {
                CompletionRipple(completed: task.completed, reduceMotion: reduceMotion)
                    .frame(width: TaskListDetailMetrics.completionDotSize, height: TaskListDetailMetrics.completionDotSize)
                Circle()
                    .strokeBorder(mutedIconColor, lineWidth: strokeWidth)
                    .background(
                        Circle()
                            .fill(fillColor)
                            .scaleEffect(task.completed ? 1.0 : 0.4)
                    )
                    .frame(width: TaskListDetailMetrics.completionDotSize, height: TaskListDetailMetrics.completionDotSize)
            }
            .frame(width: TaskListDetailMetrics.completionTouchWidth, height: TaskListDetailMetrics.completionTouchHeight)
            .contentShape(
                TaskRowHitShape(
                    leading: TaskListDetailMetrics.completionHitLeadingOutset,
                    trailing: TaskListDetailMetrics.completionHitTrailingOutset
                )
            )
            .animation(reduceMotion ? nil : .spring(response: 0.3, dampingFraction: 0.65), value: task.completed)
        }
        .buttonStyle(CompletionPressStyle())
        .zIndex(1)
        .disabled(!allowsTaskEditing)
        .alignmentGuide(.taskRowContentCenter) { dimensions in
            dimensions[VerticalAlignment.center]
        }
        .accessibilityLabel(taskAccessibilityText(task))
        .accessibilityValue(accessibilityValue)
    }

    private func setPendingTasks(_ tasks: [TaskSummary]) {
        withAnimation(reduceMotion ? .none : .spring(response: 0.24, dampingFraction: 0.86)) {
            pendingDisplayTasks = tasks
        }
    }

    private func updateTaskList(_ updates: [String: Any], onSuccess: @escaping () -> Void = {}) {
        taskMutationRevision += 1
        let mutationRevision = taskMutationRevision
        if let history = updates["history"] as? [String] {
            pendingHistory = history
        }
        mutationQueue.enqueue(
            { completion in
                db.collection("taskLists").document(taskList.id).updateData(updates, completion: completion)
            },
            onIdle: {
                if taskMutationRevision == mutationRevision {
                    pendingDisplayTasks = nil
                    pendingHistory = nil
                }
            })
        onSuccess()
    }

    private func performTaskMutation(
        buildNextTasks: ([TaskSummary]) -> [TaskSummary],
        additionalUpdates: [String: Any] = [:],
        onSuccess: @escaping @MainActor @Sendable () -> Void = {}
    ) {
        let previousTasks = displayTasks
        let nextTasks = normalizeTasks(buildNextTasks(previousTasks), autoSort: autoSort)
        setPendingTasks(nextTasks)
        var updates = buildTaskUpdateData(previousTasks: previousTasks, tasks: nextTasks)
        for (key, value) in additionalUpdates { updates[key] = value }
        updateTaskList(updates, onSuccess: onSuccess)
    }

    private func deleteTaskList() {
        guard !removingList, let user = Auth.auth().currentUser else { return }
        removingList = true
        removeListError = nil
        let uid = user.uid
        Task {
            do {
                let taskListOrderRef = self.db.collection("taskListOrder").document(uid)
                let taskListRef = self.db.collection("taskLists").document(taskList.id)
                let orderSnapshot = try await cacheFirstDocument(taskListOrderRef)
                let taskListSnapshot: DocumentSnapshot?
                do {
                    taskListSnapshot = try await cacheFirstDocument(taskListRef)
                } catch  where isPermissionDenied(error) {
                    taskListSnapshot = nil
                }
                guard orderSnapshot.exists,
                    let orderData = orderSnapshot.data(),
                    orderData[taskList.id] != nil
                else {
                    await MainActor.run {
                        removingList = false
                        removeListError = translations.t("common.error")
                    }
                    return
                }

                let batch: WriteBatch
                if let taskListSnapshot, taskListSnapshot.exists,
                    stringArray(taskListSnapshot.data()?["memberKeys"])?.contains(memberKey(uid: uid)) == true
                {
                    batch = try makeTaskListMembershipRemovalBatch(
                        db: db,
                        taskListOrderRef: taskListOrderRef,
                        taskListId: taskList.id,
                        taskListSnapshot: taskListSnapshot
                    )
                } else {
                    batch = db.batch()
                    batch.updateData([taskList.id: FieldValue.delete(), "updatedAt": nowMillis()], forDocument: taskListOrderRef)
                    if taskListSnapshot?.exists == false {
                        batch.deleteDocument(taskListRef.collection("members").document(uid))
                    }
                }
                commitReportingFailure(batch)

                await MainActor.run {
                    TaskListMutationQueues.remove(for: taskList.id)
                    logAppEvent("task_list_delete")
                    showDeleteListAlert = false
                    showEditSheet = false
                    removingList = false
                }
            } catch {
                await MainActor.run {
                    removeListError = translations.t("common.error")
                    removingList = false
                }
            }
        }
    }

    @State private var showEditSheet = false
    @State private var editName = ""
    @State private var editBackground: String? = nil
    @State private var showShareSheet = false
    @ObservedObject private var networkStatus = NetworkStatus.shared
    @State private var currentShareCode: String? = nil
    @State private var generatingShareCode = false
    @State private var removingShareCode = false
    @State private var removingList = false
    @State private var removeListError: String? = nil
    @State private var showDeleteListAlert = false
    @State private var shareCopyRevision = 0
    @State private var shareError: String? = nil
    @State private var isHistoryPopoverPresented = false

    private var historyOptions: [String] {
        let input = newTaskText.trimmingCharacters(in: .whitespacesAndNewlines)
        if input.count < 2 { return [] }
        let inputLower = input.lowercased()
        var seen = Set<String>()
        var options: [String] = []
        for candidate in displayHistory {
            let option = candidate.trimmingCharacters(in: .whitespacesAndNewlines)
            if option.isEmpty { continue }
            let optionLower = option.lowercased()
            if optionLower == inputLower || !optionLower.contains(inputLower) || seen.contains(optionLower) {
                continue
            }
            seen.insert(optionLower)
            options.append(option)
            if options.count >= 20 { break }
        }
        return options
    }

    private func syncHistoryPopover() {
        isHistoryPopoverPresented = isNewTaskFocused && !historyOptions.isEmpty
    }

    @ViewBuilder
    private func taskRowsSection(displayTasks: [TaskSummary], displayTaskIds: [String]) -> some View {
        if displayTasks.isEmpty {
            TaskStateNotice(
                icon: "plus",
                titleKey: "pages.tasklist.noTasks",
                hintKey: allowsTaskEditing ? "pages.tasklist.noTasksHint" : nil,
                color: mutedTextColor
            )
        } else {
            let visibleTasks = holdTaskPositions(displayTasks, heldIndexes: heldTaskIndexes)
            let visibleTaskIds = visibleTasks.map(\.id)
            let knownIds = knownTaskIdStore.ids
            let displayTaskIndexes = Dictionary(
                uniqueKeysWithValues: displayTasks.enumerated().map { ($0.element.id, $0.offset) })
            LazyVStack(spacing: TaskListDetailMetrics.taskRowGap) {
                ForEach(visibleTasks) { task in
                    taskRow(
                        task,
                        displayTasks: displayTasks,
                        displayTaskIds: displayTaskIds,
                        displayTaskIndexes: displayTaskIndexes,
                        animateEnter: knownIds.map { !$0.contains(task.id) } ?? false
                    )
                }
            }
            .animation(
                draggingTaskId == nil && !reduceMotion ? .spring(response: 0.24, dampingFraction: 0.86) : nil,
                value: visibleTaskIds
            )
            if displayTasks.allSatisfy(\.completed) {
                AllTasksCompletedNotice(color: mutedTextColor)
                    .transition(reduceMotion ? .identity : .opacity.combined(with: .scale(scale: 0.98)))
            }
        }
    }

    private func taskRow(
        _ task: TaskSummary,
        displayTasks: [TaskSummary],
        displayTaskIds: [String],
        displayTaskIndexes: [String: Int],
        animateEnter: Bool
    ) -> some View {
        HStack(alignment: .taskRowContentCenter, spacing: TaskListDetailMetrics.taskRowSpacing) {
            if allowsTaskEditing {
                DragHandleIcon()
                    .foregroundStyle(mutedIconColor)
                    .frame(width: TaskListDetailMetrics.dragTouchWidth, height: TaskListDetailMetrics.dragTouchHeight)
                    .alignmentGuide(.taskRowContentCenter) { dimensions in
                        dimensions[VerticalAlignment.center]
                    }
                    .contentShape(
                        TaskRowHitShape(
                            leading: TaskListDetailMetrics.dragHitLeadingOutset,
                            trailing: TaskListDetailMetrics.dragHitTrailingOutset
                        )
                    )
                    .accessibilityLabel(translations.t("app.dragHint"))
                    .accessibilityActions {
                        if let index = displayTaskIndexes[task.id],
                            index > 0,
                            canReorderTasks(task, displayTasks[index - 1], autoSort: autoSort)
                        {
                            Button(translations.t("a11y.moveUp")) { moveTask(task, by: -1) }
                        }
                        if let index = displayTaskIndexes[task.id],
                            index + 1 < displayTasks.count,
                            canReorderTasks(task, displayTasks[index + 1], autoSort: autoSort)
                        {
                            Button(translations.t("a11y.moveDown")) { moveTask(task, by: 1) }
                        }
                    }
                    .focusable()
                    .onKeyPress(keys: [.upArrow, .downArrow]) { press in
                        guard press.modifiers.contains(.option) else { return .ignored }
                        moveTask(task, by: press.key == .upArrow ? -1 : 1)
                        return .handled
                    }
                    .gesture(
                        DragGesture(minimumDistance: 2, coordinateSpace: .named("taskList"))
                            .updating($isHandleDragging) { _, state, _ in
                                state = true
                            }
                            .onChanged { value in
                                handleTaskDragChanged(task: task, displayTasks: displayTasks, fingerY: value.location.y)
                            }
                            .onEnded { _ in
                                handleTaskDragEnded()
                            }
                    )
                    .onChange(of: isHandleDragging) { _, active in
                        if !active, draggingTaskId == task.id {
                            handleTaskDragEnded()
                        }
                    }
            }

            completionButton(task)

            VStack(alignment: .leading, spacing: 0) {
                if !task.date.isEmpty {
                    Text(formatDateDisplay(task.date))
                        .font(AppTypography.caption)
                        .foregroundStyle(mutedTextColor)
                        .padding(.bottom, TaskListDetailMetrics.taskDateBottomSpacing)
                }

                Group {
                    if editingTaskId == task.id {
                        TextField("", text: $editingText, axis: .vertical)
                            .focused($isTextFieldFocused)
                            .accessibilityLabel(translations.t("a11y.editTask"))
                            .submitLabel(.done)
                            .onChange(of: editingText) { _, text in
                                guard text.contains("\n") else { return }
                                editingText = text.replacingOccurrences(of: "\n", with: "")
                                commitEdit(task)
                            }
                            .onKeyPress(.escape) {
                                editingTaskId = nil
                                isTextFieldFocused = false
                                return .handled
                            }
                            .font(task.pinned && !task.completed ? AppTypography.bodyBold : AppTypography.bodyMedium)
                    } else if #available(iOS 18.0, *), allowsTaskEditing {
                        taskText(task)
                            .frame(minHeight: TaskListDetailMetrics.taskContentHeight)
                            .contentShape(Rectangle())
                            .onTapGesture { startEdit(task) }
                            .gesture(
                                TaskLongPressDragGesture { state, fingerY in
                                    switch state {
                                    case .began, .changed:
                                        handleTaskDragChanged(task: task, displayTasks: displayTasks, fingerY: fingerY)
                                    case .ended, .cancelled, .failed:
                                        handleTaskDragEnded()
                                    default:
                                        break
                                    }
                                }
                            )
                            .accessibilityAddTraits(.isButton)
                            .accessibilityLabel("\(translations.t("a11y.editTask")), \(taskAccessibilityText(task))")
                    } else {
                        Button {
                            startEdit(task)
                        } label: {
                            taskText(task)
                        }
                        .buttonStyle(.plain)
                        .disabled(!allowsTaskEditing)
                        .accessibilityLabel("\(translations.t("a11y.editTask")), \(taskAccessibilityText(task))")
                    }
                }
                .frame(maxWidth: .infinity, minHeight: TaskListDetailMetrics.taskContentHeight, alignment: .leading)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .alignmentGuide(.taskRowContentCenter) { dimensions in
                dimensions[.bottom] - (TaskListDetailMetrics.taskContentHeight / 2)
            }

            Button {
                openTaskActionSheet(task)
            } label: {
                Image(systemName: task.pinned ? "pin.fill" : "calendar")
                    .font(.system(size: TaskListDetailMetrics.trailingDateIconSize, weight: .medium))
                    .foregroundStyle(task.pinned ? Color.primary : mutedIconColor)
                    .contentTransition(reduceMotion ? .identity : .symbolEffect(.replace))
                    .animation(reduceMotion ? nil : .easeInOut(duration: 0.2), value: task.pinned)
                    .frame(width: TaskListDetailMetrics.trailingDateButtonWidth, height: TaskListDetailMetrics.trailingDateButtonHeight)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .disabled(!allowsTaskEditing)
            .padding(.trailing, -TaskListDetailMetrics.edgeActionOverhang)
            .alignmentGuide(.taskRowContentCenter) { dimensions in
                dimensions[VerticalAlignment.center]
            }
            .accessibilityLabel(task.pinned ? translations.t("pages.tasklist.unpinTask") : translations.t("pages.tasklist.setDate"))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.vertical, TaskListDetailMetrics.taskRowVerticalPadding)
        .offset(y: draggingTaskId == task.id ? taskDragOffset : 0)
        .zIndex(draggingTaskId == task.id ? 1 : 0)
        .opacity(
            (draggingTaskId == task.id ? 0.8 : 1.0)
                * (exitingTaskIds.contains(task.id) ? 0 : 1)
        )
        .scaleEffect(draggingTaskId == task.id && !reduceMotion ? 1.03 : 1.0)
        .animation(
            draggingTaskId == task.id || reduceMotion ? nil : .spring(response: 0.22, dampingFraction: 0.86),
            value: displayTaskIds
        )
        .animation(reduceMotion ? nil : .easeInOut(duration: 0.18), value: task.completed)
        .animation(reduceMotion ? nil : .easeOut(duration: 0.12), value: exitingTaskIds.contains(task.id))
        .background(
            GeometryReader { geo in
                Color.clear.preference(
                    key: RowFrameKey.self,
                    value: [task.id: geo.size.height]
                )
            }
        )
        .simultaneousGesture(
            TapGesture().onEnded {
                dismissNewTaskInputFocus()
            }
        )
        .modifier(TaskRowEnterModifier(animate: animateEnter, reduceMotion: reduceMotion))
        .transition(
            reduceMotion
                ? .identity
                : .asymmetric(
                    insertion: .identity,
                    removal: .opacity.animation(.easeOut(duration: 0.12))
                )
        )
    }

    var body: some View {
        let displayTasks = self.displayTasks
        let displayTaskIds = displayTasks.map(\.id)
        return ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                ScrollViewAccessor(scrollView: $taskScrollViewRef)
                    .frame(width: 0, height: 0)

                VStack(alignment: .leading, spacing: TaskListDetailMetrics.sectionSpacing) {
                    HStack(spacing: 12) {
                        Text(taskList.name)
                            .font(AppTypography.sectionTitle)
                            .fixedSize(horizontal: false, vertical: true)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .accessibilityAddTraits(.isHeader)
                        HStack(spacing: 0) {
                            if allowsTaskEditing {
                                headerIconButton("pencil", label: translations.t("taskList.editDetails")) {
                                    editName = taskList.name
                                    editBackground = taskList.background
                                    removeListError = nil
                                    showEditSheet = true
                                }
                            }
                            if allowsShareCodeManagement {
                                headerIconButton("square.and.arrow.up", label: translations.t("taskList.share")) {
                                    currentShareCode = taskList.shareCode.flatMap(normalizedShareCode)
                                    shareCopyRevision = 0
                                    shareError = nil
                                    showShareSheet = true
                                }
                            }
                        }
                        .padding(.trailing, -TaskListDetailMetrics.edgeActionOverhang)
                    }
                    .frame(minHeight: TaskListDetailMetrics.headerMinHeight)
                    .simultaneousGesture(
                        TapGesture().onEnded {
                            dismissNewTaskInputFocus()
                        }
                    )

                    if allowsTaskEditing {
                        newTaskInput

                        if !displayTasks.isEmpty {
                            taskToolbar(displayTasks: displayTasks)
                                .padding(.top, TaskListDetailMetrics.toolbarTopOverlap)
                                .padding(.bottom, TaskListDetailMetrics.toolbarBottomOverlap)
                                .simultaneousGesture(
                                    TapGesture().onEnded {
                                        dismissNewTaskInputFocus()
                                    }
                                )
                        }
                    }
                }
                .padding(.bottom, TaskListDetailMetrics.sectionSpacing)

                taskRowsSection(displayTasks: displayTasks, displayTaskIds: displayTaskIds)
            }
            .frame(maxWidth: AppMetrics.taskColumnMaxWidth, alignment: .leading)
            .frame(maxWidth: .infinity, alignment: .top)
            .padding(.horizontal, TaskListDetailMetrics.contentHorizontalPadding)
            .padding(.bottom, TaskListDetailMetrics.contentBottomPadding)
        }
        .coordinateSpace(name: "taskList")
        .background(
            Color.clear
                .contentShape(Rectangle())
                .onTapGesture {
                    dismissNewTaskInputFocus()
                }
        )
        .onPreferenceChange(RowFrameKey.self) { heights in
            taskItemHeightStore.heights = heights
        }
        .onDisappear {
            taskAutoScroller.stop()
            if draggingTaskId != nil {
                handleTaskDragEnded()
            }
        }
        .onChange(of: isTextFieldFocused) { _, focused in
            guard !focused,
                let taskId = editingTaskId,
                let task = displayTasks.first(where: { $0.id == taskId })
            else { return }
            commitEdit(task)
        }
        .onChange(of: displayTaskIds, initial: true) { _, ids in
            knownTaskIdStore.ids = Set(ids)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .taskListColorScheme(taskList.background)
        .alert(translations.t("pages.tasklist.deleteCompletedConfirmTitle"), isPresented: $showDeleteCompletedAlert) {
            Button(translations.t("auth.button.delete"), role: .destructive) { confirmDeleteCompleted() }
            Button(translations.t("common.cancel"), role: .cancel) {}
        } message: {
            Text(
                translations.t(
                    "pages.tasklist.deleteCompletedConfirm",
                    ["count": "\(displayTasks.filter { $0.completed }.count)"]
                )
            )
        }
        .sheet(isPresented: $showEditSheet) {
            editSheet
        }
        .sheet(
            item: $actionSheetState,
            onDismiss: {
                reminderDraft = nil
            }
        ) { actionState in
            taskActionSheet(actionState)
        }
        .sheet(isPresented: $showShareSheet) {
            shareSheet
        }
    }

    private func headerIconButton(_ systemName: String, label: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: systemName)
                .font(.system(size: TaskListDetailMetrics.headerIconSize, weight: .medium))
                .foregroundStyle(.primary)
        }
        .buttonStyle(AppIconButtonStyle(size: TaskListDetailMetrics.headerIconButtonSize))
        .accessibilityLabel(label)
    }

    private var trimmedNewTaskText: String {
        newTaskText.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private var newTaskInput: some View {
        TextField(
            "",
            text: $newTaskText,
            prompt: Text(translations.t("pages.tasklist.addTaskPlaceholder")).foregroundStyle(AppPalette.placeholder),
            axis: .vertical
        )
        .lineLimit(1)
        .accessibilityLabel(translations.t("pages.tasklist.addTaskPlaceholder"))
        .focused($focusedNewTaskListId, equals: taskList.id)
        .onSubmit {
            addTask()
            DispatchQueue.main.async { focusedNewTaskListId = taskList.id }
        }
        .onChange(of: focusedNewTaskListId) { _, _ in
            syncHistoryPopover()
        }
        .onChange(of: newTaskText) { _, text in
            guard text.contains("\n") else {
                syncHistoryPopover()
                return
            }
            newTaskText = text.replacingOccurrences(of: "\n", with: "")
            addTask()
        }
        .font(AppTypography.body)
        .padding(.leading, TaskListDetailMetrics.inputHorizontalPadding)
        .padding(.trailing, AppMetrics.controlHeight + 4)
        .padding(.vertical, TaskListDetailMetrics.inputVerticalPadding)
        .frame(minHeight: AppMetrics.controlHeight)
        .background(
            AppPalette.cardSurface.opacity(TaskListDetailMetrics.inputBackgroundOpacity),
            in: RoundedRectangle(cornerRadius: TaskListDetailMetrics.inputCornerRadius, style: .continuous)
        )
        .overlay(
            RoundedRectangle(cornerRadius: TaskListDetailMetrics.inputCornerRadius, style: .continuous)
                .strokeBorder(
                    taskList.background != nil ? AppPalette.inputBorderOnColor : AppPalette.inputBorder,
                    lineWidth: TaskListDetailMetrics.inputBorderWidth
                )
        )
        .overlay(alignment: .trailing) {
            Button {
                addTask()
            } label: {
                Image(systemName: "paperplane.fill")
                    .font(.system(size: TaskListDetailMetrics.addActionIconSize - 2, weight: .medium))
                    .rotationEffect(.degrees(45))
                    .flipsForRightToLeftLayoutDirection(true)
                    .foregroundStyle(.primary)
            }
            .buttonStyle(AppIconButtonStyle())
            .padding(.trailing, 2)
            .opacity(trimmedNewTaskText.isEmpty ? 0 : 1)
            .scaleEffect(trimmedNewTaskText.isEmpty && !reduceMotion ? 0.6 : 1)
            .rotationEffect(.degrees(trimmedNewTaskText.isEmpty && !reduceMotion ? (layoutDirection == .rightToLeft ? 30 : -30) : 0))
            .disabled(trimmedNewTaskText.isEmpty)
            .animation(reduceMotion ? nil : AppMotion.release, value: trimmedNewTaskText.isEmpty)
            .accessibilityLabel(translations.t("common.add"))
            .accessibilityHidden(trimmedNewTaskText.isEmpty)
        }
        .popover(isPresented: $isHistoryPopoverPresented) {
            ScrollView {
                VStack(spacing: 0) {
                    ForEach(historyOptions, id: \.self) { option in
                        Button {
                            newTaskText = option
                            isHistoryPopoverPresented = false
                            addTask()
                        } label: {
                            Text(option)
                                .font(AppTypography.subheadline)
                                .foregroundStyle(.primary)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .padding(.horizontal, 12)
                                .padding(.vertical, 10)
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(4)
            }
            .frame(minWidth: 280, maxWidth: 420, maxHeight: 220, alignment: .topLeading)
            .presentationCompactAdaptation(.popover)
            .environment(\.colorScheme, colorScheme)
        }
    }

    private func taskToolbar(displayTasks: [TaskSummary]) -> some View {
        let hasColoredBackground = taskList.background != nil
        return HStack(spacing: 8) {
            Button {
                handleSortTasks()
            } label: {
                HStack(spacing: 6) {
                    Image(systemName: "line.3.horizontal.decrease")
                        .accessibilityHidden(true)
                        .font(.system(size: TaskListDetailMetrics.toolbarIconSize, weight: .medium))
                        .frame(width: TaskListDetailMetrics.toolbarIconSlot, height: TaskListDetailMetrics.toolbarIconSlot)
                    Text(translations.t("pages.tasklist.sort"))
                }
            }
            .buttonStyle(TaskToolbarButtonStyle(hasColoredBackground: hasColoredBackground))
            .disabled(autoSort || displayTasks.count < 2)

            Spacer(minLength: 8)

            Button {
                showDeleteCompletedAlert = true
            } label: {
                HStack(spacing: 6) {
                    Text(translations.t("pages.tasklist.deleteCompleted"))
                    Image(systemName: "trash")
                        .accessibilityHidden(true)
                        .font(.system(size: TaskListDetailMetrics.toolbarIconSize, weight: .medium))
                        .frame(width: TaskListDetailMetrics.toolbarIconSlot, height: TaskListDetailMetrics.toolbarIconSlot)
                }
            }
            .buttonStyle(TaskToolbarButtonStyle(hasColoredBackground: hasColoredBackground))
            .disabled(displayTasks.allSatisfy { !$0.completed })
        }
    }

    private func saveTaskListDetails() {
        let trimmed = editName.trimmingCharacters(in: .whitespaces)
        guard !trimmed.isEmpty else { return }
        var updates: [String: Any] = ["updatedAt": nowMillis()]
        if trimmed != taskList.name {
            updates["name"] = trimmed
        }
        if editBackground != taskList.background {
            updates["background"] = editBackground ?? NSNull()
        }
        guard updates.count > 1 else {
            showEditSheet = false
            return
        }
        removeListError = nil
        mutationQueue.enqueue(
            { completion in
                db.collection("taskLists").document(taskList.id).updateData(updates, completion: completion)
            },
            onError: {
                logException(operation: "task_list_update", errorCategory: "write_failed")
            })
        showEditSheet = false
    }

    private var editSheet: some View {
        AppDialog(
            title: translations.t("taskList.editTitle"),
            cancel: AppDialogAction(title: translations.t("common.cancel")) { showEditSheet = false },
            confirm: AppDialogAction(
                title: translations.t("taskList.save"),
                disabled: editName.trimmingCharacters(in: .whitespaces).isEmpty || removingList
            ) { saveTaskListDetails() }
        ) {
            VStack(alignment: .leading, spacing: 20) {
                if let removeListError {
                    AppAlert(message: removeListError)
                }
                AppFormField(label: translations.t("app.taskListName")) {
                    TextField(
                        "",
                        text: $editName,
                        prompt: Text(translations.t("app.taskListNamePlaceholder")).foregroundStyle(AppPalette.placeholder)
                    )
                    .accessibilityLabel(translations.t("app.taskListName"))
                    .submitLabel(.done)
                    .onSubmit(saveTaskListDetails)
                    .appField()
                }
                AppFormField(label: translations.t("taskList.selectColor")) {
                    TaskListColorPicker(selected: editBackground) { editBackground = $0 }
                }
                if allowsTaskListDeletion {
                    Button(removingList ? translations.t("common.deleting") : translations.t("taskList.deleteList")) {
                        showDeleteListAlert = true
                    }
                    .buttonStyle(AppButtonStyle(variant: .danger))
                    .disabled(removingList)
                    .padding(.leading, -12)
                }
            }
        }
        .alert(translations.t("taskList.deleteListConfirm.title"), isPresented: $showDeleteListAlert) {
            Button(removingList ? translations.t("common.deleting") : translations.t("auth.button.delete"), role: .destructive) {
                deleteTaskList()
            }
            .disabled(removingList)
            Button(translations.t("common.cancel"), role: .cancel) {}
        } message: {
            Text(translations.t("taskList.deleteListConfirm.message"))
        }
    }

    @ViewBuilder
    private func taskActionSheet(_ actionState: ActionSheetState) -> some View {
        if let task = displayTasks.first(where: { $0.id == actionState.taskId }) {
            let trimmedText = task.text.trimmingCharacters(in: .whitespacesAndNewlines)
            VStack(alignment: .leading, spacing: 12) {
                AppActionSheetHeader(title: trimmedText.isEmpty ? translations.t("pages.tasklist.setDate") : trimmedText) {
                    actionSheetState = nil
                }
                HStack(spacing: 8) {
                    Button(translations.t("pages.tasklist.clearDate")) {
                        commitDate(task, dateStr: "") { actionSheetState = nil }
                    }
                    .buttonStyle(AppButtonStyle(variant: .ghost))
                    .disabled(task.date.isEmpty)
                    .padding(.leading, -12)

                    Spacer(minLength: 8)

                    PinToggleButton(pinned: task.pinned) {
                        togglePinned(task) { actionSheetState = nil }
                    }
                }
                SheetCalendar(selectedDate: parseTaskInputDate(task.date)) { date in
                    commitDate(task, dateStr: date.map { formatTaskInputDate($0) } ?? "") { actionSheetState = nil }
                }
                if onSubmitReminder != nil {
                    AddReminderButton {
                        reminderDraft = ReminderDraft(text: trimmedText, date: task.date)
                    }
                }
            }
            .padding(.horizontal, 16)
            .padding(.top, 12)
            .padding(.bottom, 24)
            .modifier(FittedSheetModifier())
            .sheet(item: $reminderDraft) { draft in
                ReminderEditorSheet(
                    reminder: nil,
                    draft: draft,
                    taskLists: reminderTaskLists,
                    onSubmit: { values in
                        onSubmitReminder?(values)
                        actionSheetState = nil
                    },
                    onDelete: {},
                    onCancel: { reminderDraft = nil }
                )
                .environmentObject(translations)
            }
            .accessibilityElement(children: .contain)
            .accessibilityLabel(translations.t("pages.tasklist.setDate"))
        }
    }

    private var shareSheet: some View {
        AppDialog(
            title: translations.t("taskList.shareTitle"),
            description: translations.t("taskList.shareDescription"),
            cancel: AppDialogAction(title: translations.t("common.close"), disabled: generatingShareCode || removingShareCode) {
                showShareSheet = false
            },
            confirm: currentShareCode == nil
                ? AppDialogAction(
                    title: generatingShareCode ? translations.t("common.loading") : translations.t("taskList.generateShare"),
                    disabled: generatingShareCode || !networkStatus.isOnline
                ) {
                    Task {
                        generatingShareCode = true
                        shareError = nil
                        do {
                            let code = try await generateShareCode(taskListId: taskList.id)
                            logAppEvent("share_code_generate")
                            currentShareCode = code
                        } catch {
                            shareError = translations.t("common.error")
                        }
                        generatingShareCode = false
                    }
                } : nil
        ) {
            VStack(alignment: .leading, spacing: 16) {
                if let shareError {
                    AppAlert(message: shareError)
                }
                if !networkStatus.isOnline {
                    ConnectionRequiredNote()
                }
                if let code = currentShareCode {
                    if let qrCode = shareQRCodeImage(code) {
                        VStack(spacing: 8) {
                            Text(translations.t("taskList.shareQrCode"))
                                .font(AppTypography.subheadlineMedium)
                                .foregroundStyle(AppPalette.mutedText)
                            Image(uiImage: qrCode)
                                .interpolation(.none)
                                .resizable()
                                .scaledToFit()
                                .frame(width: 192, height: 192)
                                .padding(12)
                                .background(Color.white)
                                .clipShape(RoundedRectangle(cornerRadius: 12))
                                .accessibilityLabel(translations.t("taskList.shareQrCode"))
                        }
                        .frame(maxWidth: .infinity)
                    }
                    AppFormField(label: translations.t("taskList.shareCode")) {
                        HStack(spacing: 8) {
                            Text(code)
                                .textSelection(.enabled)
                                .appField(monospaced: true)
                            Button(shareCopyRevision > 0 ? translations.t("common.copied") : translations.t("common.copy")) {
                                UIPasteboard.general.string = shareCodeURLString(code)
                                shareCopyRevision += 1
                            }
                            .buttonStyle(AppButtonStyle(variant: .secondary))
                        }
                    }
                    Button(removingShareCode ? translations.t("common.deleting") : translations.t("taskList.removeShare")) {
                        Task {
                            removingShareCode = true
                            shareError = nil
                            do {
                                try await removeShareCode(taskListId: taskList.id)
                                logAppEvent("share_code_remove")
                                currentShareCode = nil
                            } catch {
                                shareError = translations.t("common.error")
                            }
                            removingShareCode = false
                        }
                    }
                    .buttonStyle(AppButtonStyle(variant: .danger))
                    .disabled(removingShareCode || !networkStatus.isOnline)
                    .padding(.leading, -12)
                }
            }
        }
        .task(id: shareCopyRevision) {
            guard shareCopyRevision > 0 else { return }
            do {
                try await Task.sleep(for: .seconds(2))
            } catch {
                return
            }
            shareCopyRevision = 0
        }
        .onChange(of: currentShareCode) { _, _ in shareCopyRevision = 0 }
        .onDisappear { shareCopyRevision = 0 }
    }

    private func toggleCompletion(_ task: TaskSummary) {
        logAppEvent("task_update", ["fields": "completed"])
        if autoSort {
            holdTaskPosition(task.id)
        }
        performTaskMutation(
            buildNextTasks: { currentTasks in
                currentTasks.map { current in
                    current.id == task.id ? current.updating(completed: !current.completed) : current
                }
            }
        )
    }

    private func startEdit(_ task: TaskSummary) {
        guard allowsTaskEditing else { return }
        if let currentId = editingTaskId, currentId != task.id,
            let currentTask = displayTasks.first(where: { $0.id == currentId })
        {
            commitEdit(currentTask)
        }
        editingTaskId = task.id
        editingText = task.text
        isTextFieldFocused = true
    }

    private func commitEdit(_ task: TaskSummary) {
        guard editingTaskId == task.id else { return }
        if editingText.trimmingCharacters(in: .whitespacesAndNewlines) == task.text {
            editingTaskId = nil
            return
        }
        let resolved = resolveTaskInput(editingText, translations: translations, currentTask: task)
        let textChanged = resolved.text != task.text
        let dateChanged = resolved.date != task.date
        let pinnedChanged = resolved.pinnedChanged
        editingTaskId = nil
        guard textChanged || dateChanged || pinnedChanged else { return }
        let changedFields = [textChanged ? "text" : nil, dateChanged ? "date" : nil, pinnedChanged ? "pinned" : nil]
            .compactMap { $0 }
            .joined(separator: ",")
        logAppEvent("task_update", ["fields": changedFields])
        performTaskMutation(
            buildNextTasks: { currentTasks in
                currentTasks.map { current in
                    current.id == task.id
                        ? current.updating(
                            text: resolved.text,
                            date: resolved.date,
                            pinned: pinnedChanged ? true : nil
                        )
                        : current
                }
            },
            additionalUpdates: textChanged
                ? [
                    "history": buildHistory(
                        newText: resolved.text,
                        history: displayHistory,
                        oldText: task.text
                    )
                ]
                : [:]
        )
    }

    private func openTaskActionSheet(_ task: TaskSummary) {
        actionSheetState = ActionSheetState(
            taskId: task.id
        )
    }

    private func commitDate(_ task: TaskSummary, dateStr: String, onSuccess: @escaping @MainActor @Sendable () -> Void = {}) {
        logAppEvent("task_update", ["fields": "date"])
        performTaskMutation(
            buildNextTasks: { currentTasks in
                currentTasks.map { current in
                    current.id == task.id ? current.updating(date: dateStr) : current
                }
            },
            onSuccess: onSuccess
        )
    }

    private func togglePinned(_ task: TaskSummary, onSuccess: @escaping @MainActor @Sendable () -> Void = {}) {
        logAppEvent("task_update", ["fields": "pinned"])
        let currentPinned = displayTasks.first(where: { $0.id == task.id })?.pinned ?? task.pinned
        let nextPinned = !currentPinned
        performTaskMutation(
            buildNextTasks: { currentTasks in
                currentTasks.map { current in
                    current.id == task.id ? current.updating(pinned: nextPinned) : current
                }
            },
            onSuccess: onSuccess
        )
    }

    private func addTask() {
        let trimmed = newTaskText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        let parsed = resolveTaskInput(trimmed, translations: translations)
        guard hasTaskContent(text: parsed.text, date: parsed.date ?? "", pinned: parsed.pinned) else { return }
        logAppEvent("task_add", ["has_date": !(parsed.date ?? "").isEmpty])
        triggerLightImpact()
        newTaskText = ""
        focusedNewTaskListId = taskList.id
        let insertedTask = TaskSummary(
            id: UUID().uuidString,
            text: parsed.text,
            completed: false,
            date: parsed.date ?? "",
            order: 0,
            pinned: parsed.pinned
        )
        performTaskMutation(
            buildNextTasks: { currentTasks in
                insertTask(insertedTask, into: currentTasks, position: taskInsertPosition)
            },
            additionalUpdates: parsed.text.isEmpty
                ? [:]
                : [
                    "history": buildHistory(
                        newText: parsed.text,
                        history: displayHistory
                    )
                ]
        )
    }

    private func handleSortTasks() {
        logAppEvent("task_sort")
        let previousTasks = displayTasks
        let sorted = getAutoSortedTasks(previousTasks)
        setPendingTasks(sorted)
        updateTaskList(buildTaskUpdateData(previousTasks: previousTasks, tasks: sorted))
    }

    private func confirmDeleteCompleted() {
        guard exitingTaskIds.isEmpty else { return }
        let completed = displayTasks.filter { $0.completed }
        guard !completed.isEmpty else { return }
        logAppEvent("task_delete_completed", ["count": completed.count])
        triggerWarningFeedback()
        let completedIds = Set(completed.map(\.id))
        if reduceMotion {
            commitDeleteCompleted(completedIds)
            return
        }
        withAnimation(.easeOut(duration: 0.12)) {
            exitingTaskIds = completedIds
        }
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 120_000_000)
            guard exitingTaskIds == completedIds else { return }
            commitDeleteCompleted(completedIds)
        }
    }

    private func commitDeleteCompleted(_ completedIds: Set<String>) {
        let previousTasks = displayTasks
        let deletableIds = Set(
            previousTasks.filter { $0.completed && completedIds.contains($0.id) }.map(\.id))
        guard !deletableIds.isEmpty else {
            exitingTaskIds = []
            return
        }
        let remaining = previousTasks.filter { !deletableIds.contains($0.id) }
        let normalized = normalizeTasks(remaining, autoSort: autoSort)
        setPendingTasks(normalized)
        exitingTaskIds = []
        updateTaskList(
            buildTaskUpdateData(previousTasks: previousTasks, tasks: normalized))
    }

    private func moveTask(_ task: TaskSummary, by delta: Int) {
        guard allowsTaskEditing else { return }
        var ordered = displayTasks
        guard let index = ordered.firstIndex(where: { $0.id == task.id }) else { return }
        let target = index + delta
        guard target >= 0,
            target < ordered.count,
            canReorderTasks(task, ordered[target], autoSort: autoSort)
        else { return }
        ordered.swapAt(index, target)
        triggerReorderFeedback()
        persistTaskOrder(ordered.map(\.id))
    }

    private func persistTaskOrder(_ ids: [String]) {
        guard allowsTaskEditing else { return }
        let currentTasks = displayTasks
        guard ids.count == currentTasks.count,
            Set(ids).count == currentTasks.count
        else { return }
        let currentTasksById = Dictionary(uniqueKeysWithValues: currentTasks.map { ($0.id, $0) })
        let orderedTasks = ids.compactMap { currentTasksById[$0] }
        guard orderedTasks.count == currentTasks.count else { return }
        logAppEvent("task_reorder")
        let normalizedTasks = renumberTasks(orderedTasks)
        setPendingTasks(normalizedTasks)
        updateTaskList(buildTaskUpdateData(previousTasks: currentTasks, tasks: normalizedTasks))
    }

    private func generateShareCode(taskListId: String) async throws -> String {
        for _ in 0..<10 {
            let code = try generateRandomShareCode()
            let shareCodeRef = db.collection("shareCodes").document(code)
            let shareCodeExists: Bool
            do {
                shareCodeExists = try await shareCodeRef.getDocument(source: .server).exists
            } catch  where isPermissionDenied(error) {
                shareCodeExists = true
            }
            if shareCodeExists { continue }

            let taskListRef = db.collection("taskLists").document(taskListId)
            let taskListSnap = try await taskListRef.getDocument(source: .server)
            guard taskListSnap.exists else {
                throw appError("Task list not found")
            }

            let batch = db.batch()
            deleteShareCodeDocument(batch: batch, db: db, shareCode: taskListSnap.data()?["shareCode"])
            batch.setData(["taskListId": taskListId, "createdAt": nowMillis()], forDocument: shareCodeRef)
            batch.updateData(["shareCode": code, "updatedAt": nowMillis()], forDocument: taskListRef)
            try await batch.commit()
            return code
        }
        throw appError("共有コードの生成に失敗しました")
    }

    private func removeShareCode(taskListId: String) async throws {
        let taskListRef = db.collection("taskLists").document(taskListId)
        let snap = try await taskListRef.getDocument(source: .server)
        guard snap.exists else {
            throw appError("Task list not found")
        }
        guard let currentCode = snap.data()?["shareCode"] as? String, !currentCode.isEmpty else { return }
        let batch = db.batch()
        deleteShareCodeDocument(batch: batch, db: db, shareCode: currentCode)
        batch.updateData(["shareCode": NSNull(), "updatedAt": nowMillis()], forDocument: taskListRef)
        try await batch.commit()
    }
}

private func deleteShareCodeDocument(batch: WriteBatch, db: Firestore, shareCode: Any?) {
    guard let code = (shareCode as? String).flatMap(normalizedShareCode) else { return }
    batch.deleteDocument(db.collection("shareCodes").document(code))
}

private func isPermissionDenied(_ error: Error) -> Bool {
    let nsError = error as NSError
    return nsError.domain == FirestoreErrorDomain && nsError.code == FirestoreErrorCode.permissionDenied.rawValue
}

private func fetchTaskListIdByShareCode(_ shareCode: String) async throws -> String? {
    guard let normalized = normalizedShareCode(shareCode) else { return nil }
    do {
        let snap = try await Firestore.firestore().collection("shareCodes").document(normalized).getDocument(source: .server)
        guard let taskListId = snap.data()?["taskListId"] as? String, isSafeId(taskListId) else {
            return nil
        }
        return taskListId
    } catch  where isPermissionDenied(error) {
        return nil
    }
}

private func addSharedTaskListToOrder(taskListId: String, joinCode: String) async throws {
    guard isSafeId(taskListId) else {
        throw appError()
    }
    guard let uid = Auth.auth().currentUser?.uid else { return }
    let db = Firestore.firestore()
    let batch = db.batch()
    let taskListOrderRef = db.collection("taskListOrder").document(uid)
    let taskListRef = db.collection("taskLists").document(taskListId)
    let membershipRef = taskListRef.collection("members").document(uid)
    let orderSnap = try await taskListOrderRef.getDocument(source: .server)
    let membershipSnap = try await membershipRef.getDocument(source: .server)
    if orderSnap.data()?[taskListId] != nil, membershipSnap.exists {
        return
    }
    let now = nowMillis()
    appendToTaskListOrder(
        batch: batch, ref: taskListOrderRef, orderData: orderSnap.exists ? orderSnap.data() : nil, taskListId: taskListId,
        now: now)
    if !membershipSnap.exists {
        batch.setData(
            [
                "joinedAt": now,
                "joinCode": joinCode,
            ], forDocument: membershipRef)
        batch.updateData(
            [
                "memberCount": FieldValue.increment(Int64(1)),
                "memberKeys": FieldValue.arrayUnion([memberKey(uid: uid)]),
                "updatedAt": nowMillis(),
            ],
            forDocument: taskListRef)
    }
    try await batch.commit()
}

@MainActor
private final class SharedTaskListPreviewViewModel: ObservableObject {
    @Published private(set) var taskList: TaskListDetail?
    @Published private(set) var isLoading = false
    @Published private(set) var isJoining = false
    @Published private(set) var isAdded = false
    @Published private(set) var errorKey: String?

    private let db = Firestore.firestore()
    private var dataListener: ListenerRegistration?
    private var membershipListener: ListenerRegistration?
    private let dataRetry = ListenerRetryScheduler()
    private let membershipRetry = ListenerRetryScheduler()
    private var currentTaskListId: String?
    private var currentShareCode: String?
    private var currentUid: String?
    private var bindTask: Task<Void, Never>?

    func bind(shareCode: String, uid: String?) {
        reset()
        guard let normalizedCode = normalizedShareCode(shareCode) else {
            errorKey = "pages.sharecode.notFound"
            return
        }
        currentShareCode = normalizedCode
        currentUid = uid
        isLoading = true
        bindTask = Task { @MainActor [weak self] in
            do {
                let taskListId = try await fetchTaskListIdByShareCode(normalizedCode)
                guard let self, !Task.isCancelled else { return }
                guard let taskListId else {
                    self.fail("pages.sharecode.notFound")
                    return
                }
                self.currentTaskListId = taskListId
                self.installDataListener()
                self.installMembershipListener()
                log(AnalyticsEventShare, [AnalyticsParameterMethod: "share_code", AnalyticsParameterContentType: "task_list"])
            } catch {
                guard let self, !Task.isCancelled else { return }
                self.fail("pages.sharecode.error")
            }
        }
    }

    func reset() {
        bindTask?.cancel()
        bindTask = nil
        dataRetry.cancel()
        membershipRetry.cancel()
        dataListener?.remove()
        dataListener = nil
        membershipListener?.remove()
        membershipListener = nil
        currentTaskListId = nil
        currentShareCode = nil
        currentUid = nil
        taskList = nil
        isLoading = false
        isJoining = false
        isAdded = false
        errorKey = nil
    }

    func joinCurrentTaskList() async throws -> String {
        guard let taskListId = currentTaskListId, let currentShareCode else {
            throw appError()
        }
        isJoining = true
        errorKey = nil
        defer { isJoining = false }
        try await addSharedTaskListToOrder(taskListId: taskListId, joinCode: currentShareCode)
        isAdded = true
        logAppEvent("share_code_join")
        return taskListId
    }

    private func fail(_ key: String) {
        taskList = nil
        errorKey = key
        isLoading = false
    }

    private func installDataListener() {
        dataListener?.remove()
        dataListener = nil
        guard let taskListId = currentTaskListId, let shareCode = currentShareCode else { return }
        let isAdded = isAdded
        let reference =
            isAdded
            ? db.collection("taskLists").document(taskListId)
            : db.collection("shareCodes").document(shareCode)
        dataListener = reference.addSnapshotListener(includeMetadataChanges: true) { [weak self] snapshot, error in
            guard let self, self.currentTaskListId == taskListId, self.isAdded == isAdded else { return }
            if let error {
                self.dataListener?.remove()
                self.dataListener = nil
                if isPermissionDenied(error) {
                    self.fail("pages.sharecode.notFound")
                    return
                }
                self.fail("pages.sharecode.error")
                self.dataRetry.fail(source: "share_preview", error: error) { [weak self] in
                    self?.installDataListener()
                }
                return
            }
            guard let snapshot, snapshot.exists, let data = snapshot.data() else {
                self.fail("pages.sharecode.notFound")
                return
            }
            let recordData = isAdded ? data : data["preview"] as? [String: Any]
            guard let recordData else {
                self.taskList = nil
                self.isLoading = true
                return
            }
            guard isValidTaskListRecordData(recordData) else {
                self.fail("pages.sharecode.error")
                return
            }
            self.taskList = mapTaskListDetail(id: taskListId, data: FirestoreTaskListRecord(data: recordData))
            self.errorKey = nil
            self.isLoading = false
            if snapshot.metadata.isServerConfirmed {
                self.dataRetry.markHealthy()
            }
        }
    }

    private func installMembershipListener() {
        membershipListener?.remove()
        membershipListener = nil
        guard let uid = currentUid, let taskListId = currentTaskListId else { return }
        membershipListener = db.collection("taskLists").document(taskListId).collection("members").document(uid)
            .addSnapshotListener(includeMetadataChanges: true) { [weak self] snapshot, error in
                guard let self, self.currentTaskListId == taskListId else { return }
                if let error {
                    self.membershipListener?.remove()
                    self.membershipListener = nil
                    self.membershipRetry.fail(source: "membership", error: error) { [weak self] in
                        self?.installMembershipListener()
                    }
                    return
                }
                let isAdded = snapshot?.exists == true
                if snapshot?.metadata.isServerConfirmed == true {
                    self.membershipRetry.markHealthy()
                }
                guard isAdded != self.isAdded else { return }
                self.isAdded = isAdded
                self.installDataListener()
            }
    }
}

private struct SharedTaskListPreviewView: View {
    @EnvironmentObject var translations: Translations
    let shareCode: String
    let currentUserId: String?
    let onDismiss: () -> Void
    let onAdded: (String) -> Void

    @StateObject private var viewModel = SharedTaskListPreviewViewModel()
    @EnvironmentObject private var settingsViewModel: SettingsViewModel
    @ObservedObject private var autoSortOverrides = AutoSortOverrideStore.shared
    @State private var addToOrderError: String?
    @ObservedObject private var networkStatus = NetworkStatus.shared
    @FocusState private var focusedNewTaskListId: String?

    var body: some View {
        VStack(spacing: 0) {
            if viewModel.isLoading {
                TaskLoadingPlaceholder(detail: true)
            } else if let taskList = viewModel.taskList {
                TaskListDetailPage(
                    taskList: taskList,
                    taskInsertPosition: settingsViewModel.taskInsertPosition,
                    autoSort: autoSortOverrides.value(
                        for: currentUserId,
                        fallback: settingsViewModel.settings?.autoSort ?? true
                    ),
                    focusedNewTaskListId: $focusedNewTaskListId,
                    allowsTaskEditing: viewModel.isAdded,
                    allowsTaskListDeletion: viewModel.isAdded,
                    allowsShareCodeManagement: viewModel.isAdded
                )
            } else {
                VStack {
                    Spacer()
                    AppAlert(
                        message: networkStatus.isOnline
                            ? translations.t(viewModel.errorKey ?? "pages.sharecode.error")
                            : translations.t("common.requiresConnection")
                    )
                    .padding(.horizontal, 16)
                    Spacer()
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(resolveTaskListBackgroundColor(viewModel.taskList?.background).ignoresSafeArea())
        .navigationBarTitleDisplayMode(.inline)
        .taskListNavigationBar(viewModel.isLoading ? nil : viewModel.taskList?.background, plainVisibility: .automatic)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) {
                Button(translations.t("common.close"), action: onDismiss)
            }
            if currentUserId != nil, !viewModel.isAdded, viewModel.taskList != nil {
                ToolbarItem(placement: .confirmationAction) {
                    Button(viewModel.isJoining ? translations.t("common.loading") : translations.t("pages.sharecode.addToOrder")) {
                        Task {
                            do {
                                addToOrderError = nil
                                let taskListId = try await viewModel.joinCurrentTaskList()
                                onAdded(taskListId)
                            } catch {
                                addToOrderError = translations.t("pages.sharecode.addToOrderError")
                            }
                        }
                    }
                    .disabled(viewModel.isJoining || !networkStatus.isOnline)
                }
            }
        }
        .safeAreaInset(edge: .top, spacing: 0) {
            VStack(spacing: 0) {
                if let addToOrderError {
                    AppAlert(message: addToOrderError)
                        .padding(.horizontal, 16)
                        .padding(.top, 16)
                }
                if currentUserId != nil, !viewModel.isAdded, viewModel.taskList != nil, !networkStatus.isOnline {
                    ConnectionRequiredNote()
                        .padding(.horizontal, 16)
                        .padding(.top, 12)
                }
            }
        }
        .onAppear {
            viewModel.bind(shareCode: shareCode, uid: currentUserId)
        }
        .onChange(of: currentUserId) { _, nextUid in
            viewModel.bind(shareCode: shareCode, uid: nextUid)
        }
        .onDisappear {
            viewModel.reset()
        }
    }
}

private enum StartupSettingsCache {
    private static let uidKey = "lightlist.settingsUid"
    private static let taskInsertPositionKey = "lightlist.taskInsertPosition"
    private static let autoSortKey = "lightlist.autoSort"
    private static let notifySharedListUpdatesKey = "lightlist.notifySharedListUpdates"
    private static let notifyRemindersKey = "lightlist.notifyReminders"
    private static let hapticsEnabledKey = "lightlist.hapticsEnabled"

    static func read(uid: String) -> SettingsViewModel.Settings? {
        let defaults = UserDefaults.standard
        guard defaults.string(forKey: uidKey) == uid,
            let theme = defaults.string(forKey: cachedThemeKey),
            let language = defaults.string(forKey: cachedLanguageKey),
            let taskInsertPosition = defaults.string(forKey: taskInsertPositionKey),
            defaults.object(forKey: autoSortKey) != nil
        else {
            return nil
        }
        return SettingsViewModel.Settings.validated(
            theme: theme,
            language: language,
            taskInsertPosition: taskInsertPosition,
            autoSort: defaults.bool(forKey: autoSortKey),
            notifySharedListUpdates: defaults.bool(forKey: notifySharedListUpdatesKey),
            notifyReminders: defaults.bool(forKey: notifyRemindersKey),
            hapticsEnabled: defaults.bool(forKey: hapticsEnabledKey),
            startupView: defaults.string(forKey: cachedStartupViewKey)
        )
    }

    static func write(uid: String, settings: SettingsViewModel.Settings) {
        guard read(uid: uid) != settings else { return }
        let defaults = UserDefaults.standard
        defaults.set(uid, forKey: uidKey)
        defaults.set(settings.theme, forKey: cachedThemeKey)
        defaults.set(settings.language, forKey: cachedLanguageKey)
        defaults.set(settings.taskInsertPosition, forKey: taskInsertPositionKey)
        defaults.set(settings.autoSort, forKey: autoSortKey)
        defaults.set(settings.notifySharedListUpdates, forKey: notifySharedListUpdatesKey)
        defaults.set(settings.notifyReminders, forKey: notifyRemindersKey)
        defaults.set(settings.hapticsEnabled, forKey: hapticsEnabledKey)
        defaults.set(settings.startupView, forKey: cachedStartupViewKey)
    }

    static func clear() {
        for key in [
            uidKey, cachedThemeKey, cachedLanguageKey, taskInsertPositionKey, autoSortKey,
            notifySharedListUpdatesKey, notifyRemindersKey, hapticsEnabledKey, cachedStartupViewKey,
        ] {
            UserDefaults.standard.removeObject(forKey: key)
        }
    }
}

@MainActor
private final class SettingsViewModel: ObservableObject {
    struct Settings: Equatable {
        var theme: String = "system"
        var language: String = "ja"
        var taskInsertPosition: String = "top"
        var autoSort: Bool = true
        var notifySharedListUpdates: Bool = false
        var notifyReminders: Bool = false
        var hapticsEnabled: Bool = false
        var startupView: String = "taskList"

        static let themes: Set<String> = ["system", "light", "dark"]
        static let taskInsertPositions: Set<String> = ["top", "bottom"]

        // 保存値や Firestore の値に不正なものがあれば nil を返す
        static func validated(
            theme: String,
            language: String,
            taskInsertPosition: String,
            autoSort: Bool,
            notifySharedListUpdates: Bool,
            notifyReminders: Bool,
            hapticsEnabled: Bool,
            startupView: String?
        ) -> Settings? {
            guard themes.contains(theme), isSupportedLanguage(language), taskInsertPositions.contains(taskInsertPosition)
            else { return nil }
            return Settings(
                theme: theme,
                language: language,
                taskInsertPosition: taskInsertPosition,
                autoSort: autoSort,
                notifySharedListUpdates: notifySharedListUpdates,
                notifyReminders: notifyReminders,
                hapticsEnabled: hapticsEnabled,
                startupView: normalizedStartupView(startupView)
            )
        }
    }

    @Published private(set) var settings: Settings? = nil
    @Published private(set) var registeredNotificationToken: String?
    @Published var userEmail: String = ""

    var taskInsertPosition: String { settings?.taskInsertPosition ?? "top" }
    @Published private(set) var isLoading = true
    @Published private(set) var hasError = false

    private let db = Firestore.firestore()
    private var settingsListener: ListenerRegistration?
    private var currentUid: String?
    private var settingsExisted = false
    private var initialLanguage = "ja"
    private let retry = ListenerRetryScheduler()
    private let autoSortOverrides = AutoSortOverrideStore.shared
    private var pendingSettings: Settings?
    private var settingsMutationRevision = 0

    private func resolveSettings(_ record: FirestoreSettingsRecord) -> Settings? {
        Settings.validated(
            theme: record.theme ?? "system",
            language: record.language ?? "ja",
            taskInsertPosition: record.taskInsertPosition ?? "top",
            autoSort: record.autoSort ?? true,
            notifySharedListUpdates: record.notifySharedListUpdates ?? false,
            notifyReminders: record.notifyReminders ?? false,
            hapticsEnabled: record.hapticsEnabled ?? false,
            startupView: record.startupView
        )
    }

    func bind(uid: String?, initialLanguage: String) {
        self.initialLanguage = initialLanguage
        guard currentUid != uid else { return }
        reset()
        currentUid = uid
        guard let uid else {
            isLoading = false
            return
        }
        userEmail = Auth.auth().currentUser?.email ?? ""
        isLoading = true
        hasError = false
        settings = StartupSettingsCache.read(uid: uid)
        installSettingsListener(uid: uid)
    }

    func refreshUserEmail() {
        guard currentUid != nil else { return }
        Task { @MainActor in
            try? await Auth.auth().currentUser?.reload()
            let email = Auth.auth().currentUser?.email ?? ""
            if email != userEmail {
                userEmail = email
            }
        }
    }

    func reset() {
        retry.cancel()
        settingsListener?.remove()
        settingsListener = nil
        currentUid = nil
        settingsExisted = false
        settings = nil
        registeredNotificationToken = nil
        pendingSettings = nil
        settingsMutationRevision = 0
        isLoading = false
        hasError = false
    }

    private func installSettingsListener(uid: String) {
        settingsListener?.remove()
        settingsListener = db.collection("settings").document(uid)
            .addSnapshotListener(includeMetadataChanges: true) { [weak self] snapshot, error in
                guard let self, self.currentUid == uid else { return }
                if let error {
                    self.settingsListener?.remove()
                    self.settingsListener = nil
                    self.setLoadState(isLoading: false, hasError: true)
                    self.retry.fail(source: "settings", error: error) { [weak self] in
                        guard let self, self.currentUid == uid else { return }
                        self.installSettingsListener(uid: uid)
                    }
                    return
                }
                if snapshot?.exists == true {
                    self.settingsExisted = true
                } else if self.settingsExisted {
                    return
                }
                let registeredNotificationToken = SharedNotificationRegistration.registeredToken(in: snapshot)
                if self.registeredNotificationToken != registeredNotificationToken {
                    self.registeredNotificationToken = registeredNotificationToken
                }
                if snapshot?.metadata.isServerConfirmed == true {
                    self.retry.markHealthy()
                    if snapshot?.exists == false, Auth.auth().currentUser?.uid == uid {
                        let language = self.initialLanguage
                        Task { @MainActor in
                            await ensureInitialUserData(uid: uid, language: language)
                        }
                    }
                }
                guard let data = decodeSettingsRecord(from: snapshot),
                    let settings = self.resolveSettings(data)
                else {
                    if self.settings != nil {
                        self.settings = nil
                    }
                    self.setLoadState(isLoading: false, hasError: true)
                    return
                }
                if self.autoSortOverrides.value(for: uid, fallback: settings.autoSort) == settings.autoSort {
                    self.autoSortOverrides.clear(for: uid)
                }
                let nextSettings = self.pendingSettings ?? settings
                if self.settings != nextSettings {
                    self.settings = nextSettings
                }
                self.setLoadState(isLoading: false, hasError: false)
                if snapshot?.exists == true {
                    StartupSettingsCache.write(uid: uid, settings: settings)
                }
            }
    }

    private func setLoadState(isLoading: Bool, hasError: Bool) {
        if self.isLoading != isLoading {
            self.isLoading = isLoading
        }
        if self.hasError != hasError {
            self.hasError = hasError
        }
    }

    func updateSettings(
        _ partial: [String: Any],
        onSuccess: (@MainActor @Sendable () -> Void)? = nil,
        onFailure: (@MainActor @Sendable () -> Void)? = nil
    ) {
        guard let uid = currentUid, let previousSettings = settings else { return }
        var optimisticSettings = previousSettings
        if let theme = partial["theme"] as? String, Settings.themes.contains(theme) {
            optimisticSettings.theme = theme
        }
        if let language = partial["language"] as? String, isSupportedLanguage(language) {
            optimisticSettings.language = language
        }
        if let position = partial["taskInsertPosition"] as? String, Settings.taskInsertPositions.contains(position) {
            optimisticSettings.taskInsertPosition = position
        }
        if let autoSort = partial["autoSort"] as? Bool {
            optimisticSettings.autoSort = autoSort
        }
        if let notifySharedListUpdates = partial["notifySharedListUpdates"] as? Bool {
            optimisticSettings.notifySharedListUpdates = notifySharedListUpdates
        }
        if let notifyReminders = partial["notifyReminders"] as? Bool {
            optimisticSettings.notifyReminders = notifyReminders
        }
        if let hapticsEnabled = partial["hapticsEnabled"] as? Bool {
            optimisticSettings.hapticsEnabled = hapticsEnabled
        }
        if let startupView = partial["startupView"] as? String {
            optimisticSettings.startupView = normalizedStartupView(startupView)
        }
        settingsMutationRevision += 1
        let mutationRevision = settingsMutationRevision
        pendingSettings = optimisticSettings
        settings = optimisticSettings
        var data = partial
        data["updatedAt"] = nowMillis()
        db.collection("settings").document(uid).setData(data, merge: true) { [weak self] error in
            Task { @MainActor in
                guard let self, self.currentUid == uid else { return }
                if error != nil {
                    if self.settingsMutationRevision == mutationRevision {
                        self.pendingSettings = nil
                        self.settings = previousSettings
                    }
                    SyncFailureCenter.shared.report()
                    onFailure?()
                } else {
                    if self.settingsMutationRevision == mutationRevision {
                        self.pendingSettings = nil
                    }
                    onSuccess?()
                }
            }
        }
    }

    func signOut() throws {
        try Auth.auth().signOut()
    }

    func deleteAccount(password: String, onSuccess: @escaping () -> Void, onError: @escaping (Error) -> Void) {
        guard let user = Auth.auth().currentUser else { return }
        let uid = user.uid
        Task { @MainActor [db] in
            do {
                guard let email = user.email, !password.isEmpty else {
                    throw appError()
                }
                try await user.reauthenticate(with: EmailAuthProvider.credential(withEmail: email, password: password))
                let taskListOrderRef = db.collection("taskListOrder").document(uid)
                let orderSnapshot = try await taskListOrderRef.getDocument(source: .server)
                let taskListIds = orderedTaskListIds(from: orderSnapshot.data())
                let ownMemberKey = memberKey(uid: uid)
                for taskListId in taskListIds {
                    guard isSafeId(taskListId) else { continue }
                    let taskListRef = db.collection("taskLists").document(taskListId)
                    let taskListSnapshot: DocumentSnapshot
                    do {
                        taskListSnapshot = try await taskListRef.getDocument(source: .server)
                    } catch  where isPermissionDenied(error) {
                        continue
                    }
                    guard taskListSnapshot.exists else { continue }
                    guard stringArray(taskListSnapshot.data()?["memberKeys"])?.contains(ownMemberKey) == true else { continue }
                    try await makeTaskListMembershipRemovalBatch(
                        db: db,
                        taskListOrderRef: taskListOrderRef,
                        taskListId: taskListId,
                        taskListSnapshot: taskListSnapshot
                    ).commit()
                }
                let batch = db.batch()
                batch.deleteDocument(db.collection("settings").document(uid))
                batch.deleteDocument(db.collection("taskListOrder").document(uid))
                try await batch.commit()
                try await user.delete()
                onSuccess()
            } catch {
                onError(error)
            }
        }
    }

    func sendEmailChangeVerification(newEmail: String, completion: @escaping @MainActor (Error?) -> Void) {
        let auth = Auth.auth()
        guard let user = auth.currentUser else {
            completion(appError())
            return
        }
        let previousLanguageCode = auth.languageCode
        auth.languageCode = normalizeLanguageCode(settings?.language ?? "ja")
        user.sendEmailVerification(beforeUpdatingEmail: newEmail) { error in
            Task { @MainActor in
                auth.languageCode = previousLanguageCode
                completion(error)
            }
        }
    }
}

private let supportedLanguages: [(code: String, name: String)] = [
    ("ja", "日本語"), ("en", "English"), ("es", "Español"),
    ("de", "Deutsch"), ("fr", "Français"), ("ko", "한국어"),
    ("zh-CN", "简体中文"), ("hi", "हिन्दी"), ("ar", "العربية"),
    ("pt-BR", "Português (Brasil)"), ("id", "Bahasa Indonesia"),
]

private struct SettingsSection<Content: View>: View {
    let title: String
    @ViewBuilder let content: () -> Content

    var body: some View {
        Section {
            content()
        } header: {
            Text(title)
                .font(AppTypography.footnoteSemibold)
                .foregroundStyle(AppPalette.mutedText)
                .textCase(nil)
        }
        .listRowBackground(AppPalette.cardSurface)
        .listRowSeparatorTint(AppPalette.border)
    }
}

private struct SettingsPage<Content: View>: View {
    let title: String
    let showsBackButton: Bool
    @ViewBuilder let content: () -> Content

    var body: some View {
        Form {
            if !showsBackButton {
                AppPageTitle(title: title)
                    .settingsPlainRow()
            }
            content()
        }
        .scrollContentBackground(.hidden)
        .frame(maxWidth: AppMetrics.settingsMaxWidth)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .background(AppPalette.pageBackground.ignoresSafeArea())
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(showsBackButton ? .visible : .hidden, for: .navigationBar)
    }
}

private extension View {
    func settingsPlainRow() -> some View {
        listRowInsets(EdgeInsets())
            .listRowBackground(Color.clear)
    }
}

private struct SettingsView: View {
    @EnvironmentObject var translations: Translations
    let currentUserId: String?
    var showsBackButton = true
    @EnvironmentObject private var viewModel: SettingsViewModel
    @ObservedObject private var autoSortOverrides = AutoSortOverrideStore.shared
    @State private var showSignOutAlert = false
    @State private var showDeleteAlert = false
    @State private var deletePassword = ""
    @State private var showEmailChangeForm = false
    @State private var showLicenses = false
    @State private var showApiTokens = false
    @State private var newEmail = ""
    @State private var emailChangeError: String? = nil
    @State private var emailChangeSuccess = false
    @State private var isChangingEmail = false
    @State private var errorMessage: String? = nil
    @State private var isDeletingAccount = false
    @State private var isSigningOut = false
    @State private var updatingNotificationKey: String? = nil
    @State private var isCheckingPendingWrites = false
    @State private var hasUnsyncedChanges = false
    @ObservedObject private var networkStatus = NetworkStatus.shared
    @Environment(\.scenePhase) private var scenePhase

    private var actionsDisabled: Bool {
        isSigningOut || isDeletingAccount || isCheckingPendingWrites
    }

    private func notificationToggle(
        settings: SettingsViewModel.Settings,
        key: String,
        titleKey: String,
        descriptionKey: String,
        log: @escaping (Bool) -> Void
    ) -> some View {
        let isOn = key == "notifyReminders" ? settings.notifyReminders : settings.notifySharedListUpdates
        return Toggle(
            isOn: Binding(
                get: { isOn || updatingNotificationKey == key },
                set: { enabled in
                    guard let uid = currentUserId, updatingNotificationKey == nil else { return }
                    errorMessage = nil
                    if enabled {
                        updatingNotificationKey = key
                        Task { @MainActor in
                            defer { updatingNotificationKey = nil }
                            if let messageKey = await enableNotificationPreference(uid: uid, preference: key) {
                                errorMessage = translations.t(messageKey)
                            } else {
                                log(true)
                            }
                        }
                    } else {
                        viewModel.updateSettings(
                            disabledNotificationFields(key: key, settings: settings),
                            onFailure: { errorMessage = translations.t("auth.error.general") }
                        )
                        log(false)
                    }
                }
            )
        ) {
            toggleLabel(titleKey: titleKey, descriptionKey: descriptionKey)
        }
        .tint(AppPalette.toggleTint)
        .disabled(actionsDisabled || updatingNotificationKey != nil || !networkStatus.isOnline)
    }

    private func toggleLabel(titleKey: String, descriptionKey: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(translations.t(titleKey))
            Text(translations.t(descriptionKey))
                .font(AppTypography.caption)
                .foregroundStyle(AppPalette.mutedText)
        }
    }

    var body: some View {
        SettingsPage(title: translations.t("settings.title"), showsBackButton: showsBackButton) {
            if let errorMessage {
                AppAlert(message: errorMessage)
                    .settingsPlainRow()
            }
            if viewModel.isLoading && viewModel.settings == nil {
                ProgressView()
                    .frame(maxWidth: .infinity, minHeight: 120)
                    .settingsPlainRow()
            } else if let settings = viewModel.settings {
                if viewModel.hasError {
                    AppAlert(message: translations.t("app.loadError"))
                        .settingsPlainRow()
                }
                SettingsSection(title: translations.t("settings.userInfo.title")) {
                    Text(viewModel.userEmail)
                        .textSelection(.enabled)
                    if showEmailChangeForm {
                        emailChangeForm
                    } else {
                        navigationRow(
                            label: translations.t("settings.emailChange.title"),
                            disabled: actionsDisabled || !networkStatus.isOnline
                        ) {
                            showEmailChangeForm = true
                        }
                        if !networkStatus.isOnline {
                            ConnectionRequiredNote()
                        }
                    }
                    navigationRow(label: translations.t("settings.apiTokens.title"), disabled: actionsDisabled) {
                        showApiTokens = true
                    }
                }
                SettingsSection(title: translations.t("settings.preferences.title")) {
                    selectRow(
                        label: translations.t("settings.language.title"),
                        value: settings.language,
                        options: supportedLanguages.map { ($0.code, $0.name) }
                    ) { language in
                        logAppEvent("settings_language_change", ["language": language])
                        viewModel.updateSettings(["language": language])
                    }
                    selectRow(
                        label: translations.t("settings.theme.title"),
                        value: settings.theme,
                        options: [
                            ("system", translations.t("settings.theme.system")),
                            ("light", translations.t("settings.theme.light")),
                            ("dark", translations.t("settings.theme.dark")),
                        ]
                    ) { theme in
                        logAppEvent("settings_theme_change", ["theme": theme])
                        viewModel.updateSettings(["theme": theme])
                    }
                    selectRow(
                        label: translations.t("settings.startupView.title"),
                        value: normalizedStartupView(settings.startupView),
                        options: [
                            ("taskList", translations.t("settings.startupView.taskList")),
                            ("calendar", translations.t("settings.startupView.calendar")),
                            ("taskLists", translations.t("settings.startupView.taskLists")),
                        ]
                    ) { startupView in
                        logAppEvent("settings_startup_view_change", ["view": startupView])
                        viewModel.updateSettings(["startupView": startupView])
                    }
                    selectRow(
                        label: translations.t("settings.taskInsertPosition.title"),
                        value: settings.taskInsertPosition == "bottom" ? "bottom" : "top",
                        options: [
                            ("top", translations.t("settings.taskInsertPosition.top")),
                            ("bottom", translations.t("settings.taskInsertPosition.bottom")),
                        ]
                    ) { position in
                        logAppEvent("settings_task_insert_position_change", ["position": position])
                        viewModel.updateSettings(["taskInsertPosition": position])
                    }
                    Toggle(
                        isOn: Binding(
                            get: { autoSortOverrides.value(for: currentUserId, fallback: settings.autoSort) },
                            set: { enabled in
                                guard let uid = currentUserId else { return }
                                autoSortOverrides.set(enabled, for: uid)
                                logAppEvent("settings_auto_sort_change", ["enabled": enabled])
                                viewModel.updateSettings(
                                    ["autoSort": enabled],
                                    onFailure: {
                                        autoSortOverrides.clear(for: uid)
                                    }
                                )
                            }
                        )
                    ) {
                        toggleLabel(titleKey: "settings.autoSort.title", descriptionKey: "settings.autoSort.enable")
                    }
                    .tint(AppPalette.toggleTint)
                    Toggle(
                        isOn: Binding(
                            get: { settings.hapticsEnabled },
                            set: { enabled in
                                logAppEvent("settings_haptics_change", ["enabled": enabled])
                                viewModel.updateSettings(
                                    ["hapticsEnabled": enabled],
                                    onFailure: { errorMessage = translations.t("auth.error.general") }
                                )
                            }
                        )
                    ) {
                        toggleLabel(titleKey: "settings.haptics.title", descriptionKey: "settings.haptics.enable")
                    }
                    .tint(AppPalette.toggleTint)
                    notificationToggle(
                        settings: settings,
                        key: "notifySharedListUpdates",
                        titleKey: "settings.notifications.title",
                        descriptionKey: "settings.notifications.enable",
                        log: { logAppEvent("settings_shared_notifications_change", ["enabled": $0]) }
                    )
                    notificationToggle(
                        settings: settings,
                        key: "notifyReminders",
                        titleKey: "settings.reminderNotifications.title",
                        descriptionKey: "settings.reminderNotifications.enable",
                        log: { logAppEvent("settings_reminder_notifications_change", ["enabled": $0]) }
                    )
                    if !networkStatus.isOnline {
                        ConnectionRequiredNote()
                    }
                }
                SettingsSection(title: translations.t("settings.legal.title")) {
                    navigationRow(label: translations.t("settings.licenses.openSource")) {
                        showLicenses = true
                    }
                    navigationRow(label: translations.t("settings.licenses.bundledAssets")) {
                        showLicenses = true
                    }
                }
                SettingsSection(title: translations.t("settings.actions.title")) {
                    actionRow(
                        label: isSigningOut ? translations.t("settings.signingOut") : translations.t("settings.danger.signOut"),
                        disabled: actionsDisabled
                    ) {
                        requestSignOut()
                    }
                    actionRow(
                        label: isDeletingAccount
                            ? translations.t("settings.deletingAccount") : translations.t("settings.danger.deleteAccount"),
                        color: AppPalette.danger,
                        disabled: actionsDisabled || !networkStatus.isOnline
                    ) {
                        showDeleteAlert = true
                    }
                    if !networkStatus.isOnline {
                        ConnectionRequiredNote()
                    }
                }
            } else {
                AppAlert(message: translations.t("app.loadError"))
                    .settingsPlainRow()
            }
        }
        .navigationDestination(isPresented: $showLicenses) {
            LicensesView(showsBackButton: true)
        }
        .navigationDestination(isPresented: $showApiTokens) {
            ApiTokensView(currentUserId: currentUserId)
        }
        .onChange(of: currentUserId) { _, _ in
            isSigningOut = false
        }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active {
                viewModel.refreshUserEmail()
            }
        }
        .alert(translations.t("auth.signOutConfirm.title"), isPresented: $showSignOutAlert) {
            Button(translations.t("common.cancel"), role: .cancel) {}
            Button(translations.t("auth.button.signOut"), role: .destructive) {
                isSigningOut = true
                errorMessage = nil
                let uid = currentUserId
                let isOnline = networkStatus.isOnline
                Task { @MainActor in
                    if let uid {
                        await SharedNotificationRegistration.removeCurrentDevice(uid: uid, isOnline: isOnline)
                    }
                    do {
                        try viewModel.signOut()
                        logAppEvent("sign_out")
                    } catch {
                        isSigningOut = false
                        errorMessage = resolveAuthErrorMessage(translations: translations, error: error)
                    }
                }
            }
        } message: {
            Text(
                translations.t(hasUnsyncedChanges ? "auth.signOutConfirm.unsyncedMessage" : "auth.signOutConfirm.message")
            )
        }
        .alert(translations.t("auth.deleteAccountConfirm.title"), isPresented: $showDeleteAlert) {
            SecureField(translations.t("auth.form.password"), text: $deletePassword)
                .textContentType(.password)
            Button(translations.t("common.cancel"), role: .cancel) { deletePassword = "" }
            Button(translations.t("auth.button.delete"), role: .destructive) {
                isDeletingAccount = true
                errorMessage = nil
                let password = deletePassword
                deletePassword = ""
                viewModel.deleteAccount(
                    password: password,
                    onSuccess: {
                        logAppEvent("delete_account")
                        isDeletingAccount = false
                    },
                    onError: { err in
                        isDeletingAccount = false
                        errorMessage = resolveAuthErrorMessage(translations: translations, error: err)
                    }
                )
            }
            .disabled(deletePassword.isEmpty || isDeletingAccount || !networkStatus.isOnline)
        } message: {
            Text(translations.t("auth.deleteAccountConfirm.message"))
        }
    }

    private var emailChangeForm: some View {
        VStack(alignment: .leading, spacing: 12) {
            if emailChangeSuccess {
                AppAlert(message: translations.t("settings.emailChange.successMessage"), variant: .success)
                Button(translations.t("common.close")) { closeEmailChangeForm() }
                    .buttonStyle(AppButtonStyle(variant: .ghost))
                    .frame(maxWidth: .infinity)
            } else {
                if let emailChangeError {
                    AppAlert(message: emailChangeError)
                }
                AppFormField(label: translations.t("settings.emailChange.newEmailLabel")) {
                    TextField(
                        "",
                        text: $newEmail,
                        prompt: Text(translations.t("settings.emailChange.newEmailPlaceholder")).foregroundStyle(AppPalette.placeholder)
                    )
                    .accessibilityLabel(translations.t("settings.emailChange.newEmailLabel"))
                    .textContentType(.emailAddress)
                    .keyboardType(.emailAddress)
                    .textInputAutocapitalization(.never)
                    .disableAutocorrection(true)
                    .disabled(isChangingEmail)
                    .appField()
                }
                HStack(spacing: 8) {
                    Spacer(minLength: 0)
                    Button(translations.t("common.cancel")) { closeEmailChangeForm() }
                        .buttonStyle(AppButtonStyle(variant: .secondary))
                        .disabled(isChangingEmail)
                    Button(
                        isChangingEmail
                            ? translations.t("settings.emailChange.submitting") : translations.t("settings.emailChange.submitButton")
                    ) {
                        submitEmailChange()
                    }
                    .buttonStyle(AppButtonStyle(variant: .primary))
                    .disabled(
                        isChangingEmail || newEmail.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
                            || !networkStatus.isOnline
                    )
                }
            }
        }
        .padding(.vertical, 4)
    }

    private func requestSignOut() {
        guard !isCheckingPendingWrites else { return }
        isCheckingPendingWrites = true
        Task { @MainActor in
            hasUnsyncedChanges = await hasPendingWrites()
            isCheckingPendingWrites = false
            showSignOutAlert = true
        }
    }

    private func closeEmailChangeForm() {
        showEmailChangeForm = false
        newEmail = ""
        emailChangeError = nil
        emailChangeSuccess = false
    }

    private func submitEmailChange() {
        isChangingEmail = true
        emailChangeError = nil
        let trimmedEmail = newEmail.trimmingCharacters(in: .whitespacesAndNewlines)
        if let error = emailValidationError(trimmedEmail, translations: translations, rejectBlockedDomain: true) {
            isChangingEmail = false
            emailChangeError = error
            return
        }
        newEmail = trimmedEmail
        viewModel.sendEmailChangeVerification(newEmail: trimmedEmail) { error in
            isChangingEmail = false
            if let error {
                emailChangeError = resolveAuthErrorMessage(translations: translations, error: error)
            } else {
                logAppEvent("email_change_requested")
                emailChangeSuccess = true
            }
        }
    }

    private func selectRow(
        label: String,
        value: String,
        options: [(String, String)],
        onChange: @escaping (String) -> Void
    ) -> some View {
        Picker(
            label,
            selection: Binding(
                get: { value },
                set: { next in
                    if next != value { onChange(next) }
                }
            )
        ) {
            ForEach(options, id: \.0) { option in
                Text(option.1).tag(option.0)
            }
        }
    }

    private func navigationRow(
        label: String,
        disabled: Bool = false,
        action: @escaping () -> Void
    ) -> some View {
        Button(action: action) {
            HStack(spacing: 16) {
                Text(label)
                    .foregroundStyle(Color.primary)
                    .frame(maxWidth: .infinity, alignment: .leading)
                Image(systemName: "chevron.right")
                    .accessibilityHidden(true)
                    .font(.system(size: 14, weight: .semibold))
                    .flipsForRightToLeftLayoutDirection(true)
                    .foregroundStyle(AppPalette.subtleIcon)
            }
        }
        .disabled(disabled)
    }

    private func actionRow(
        label: String,
        color: Color = .primary,
        disabled: Bool = false,
        action: @escaping () -> Void
    ) -> some View {
        Button(action: action) {
            Text(label)
                .foregroundStyle(color)
        }
        .disabled(disabled)
    }
}

private struct ApiTokenRecord: Identifiable, Equatable {
    let id: String
    let name: String
    let createdAt: Int64
}

private let apiTokenNameMaxLength = 50

#if DEBUG
    private let mcpEndpointURL = "http://127.0.0.1:5001/lightlist-dev/asia-northeast1/mcp"
#else
    private let mcpEndpointURL = "https://lightlist.app/mcp"
#endif

private struct McpClientExample: Identifiable {
    let id: String
    let name: String
    let location: String?
    let snippet: String
}

private func mcpClientExamples(endpoint: String, token: String) -> [McpClientExample] {
    let header = "Authorization: Bearer \(token)"
    func jsonConfig(root: String, typeLine: String) -> String {
        [
            "{",
            "  \"\(root)\": {",
            "    \"lightlist\": {",
            typeLine,
            "      \"url\": \"\(endpoint)\",",
            "      \"headers\": {",
            "        \"Authorization\": \"Bearer \(token)\"",
            "      }",
            "    }",
            "  }",
            "}",
        ]
        .filter { !$0.isEmpty }
        .joined(separator: "\n")
    }
    return [
        McpClientExample(
            id: "claude-code",
            name: "Claude Code",
            location: nil,
            snippet: "claude mcp add --transport http lightlist \(endpoint) --header \"\(header)\""
        ),
        McpClientExample(
            id: "codex",
            name: "Codex",
            location: "~/.codex/config.toml",
            snippet: "[mcp_servers.lightlist]\nurl = \"\(endpoint)\"\nhttp_headers = { \"Authorization\" = \"Bearer \(token)\" }"
        ),
        McpClientExample(
            id: "cursor",
            name: "Cursor",
            location: "~/.cursor/mcp.json",
            snippet: jsonConfig(root: "mcpServers", typeLine: "")
        ),
        McpClientExample(
            id: "vscode",
            name: "VS Code",
            location: "MCP: Open User Configuration",
            snippet: jsonConfig(root: "servers", typeLine: "      \"type\": \"http\",")
        ),
        McpClientExample(
            id: "gemini-cli",
            name: "Gemini CLI",
            location: nil,
            snippet: "gemini mcp add --scope user --transport http --header \"\(header)\" lightlist \(endpoint)"
        ),
    ]
}

private func makeApiToken() -> String? {
    var bytes = [UInt8](repeating: 0, count: 32)
    guard SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) == errSecSuccess else { return nil }
    let encoded = Data(bytes).base64EncodedString()
        .replacingOccurrences(of: "+", with: "-")
        .replacingOccurrences(of: "/", with: "_")
        .replacingOccurrences(of: "=", with: "")
    return "ll_\(encoded)"
}

nonisolated private func sha256Hex(_ value: String) -> String {
    SHA256.hash(data: Data(value.utf8)).map { String(format: "%02x", $0) }.joined()
}

private func truncatedApiTokenName(_ name: String) -> String {
    apiTokenNamePrefix(name.trimmingCharacters(in: .whitespacesAndNewlines))
}

private func apiTokenNamePrefix(_ name: String) -> String {
    var result = ""
    for character in name {
        if result.utf16.count + String(character).utf16.count > apiTokenNameMaxLength { break }
        result.append(character)
    }
    return result
}

private func fetchApiTokens(uid: String) async throws -> [ApiTokenRecord] {
    let snapshot = try await Firestore.firestore().collection("apiTokens").whereField("uid", isEqualTo: uid).getDocuments()
    return snapshot.documents.compactMap { document -> ApiTokenRecord? in
        let data = document.data()
        guard document.documentID.range(of: "^[0-9a-f]{64}$", options: .regularExpression) != nil,
            let name = data["name"] as? String,
            let createdAt = numberValue(data["createdAt"]).map({ Int64($0) })
        else { return nil }
        return ApiTokenRecord(id: document.documentID, name: name, createdAt: createdAt)
    }
    .sorted { $0.createdAt > $1.createdAt }
}

private struct ApiTokensView: View {
    @EnvironmentObject var translations: Translations
    @Environment(\.locale) private var locale
    let currentUserId: String?
    @ObservedObject private var networkStatus = NetworkStatus.shared
    @State private var apiTokens: [ApiTokenRecord]? = nil
    @State private var name = ""
    @State private var createdToken: String? = nil
    @State private var copiedValue: String? = nil
    @State private var copiedRevision = 0
    @State private var isCreating = false
    @State private var isDeleting = false
    @State private var deleteTarget: ApiTokenRecord? = nil
    @State private var showDeleteAlert = false
    @State private var errorMessage: String? = nil

    var body: some View {
        SettingsPage(title: translations.t("settings.apiTokens.title"), showsBackButton: true) {
            Text(translations.t("settings.apiTokens.description"))
                .font(AppTypography.subheadline)
                .foregroundStyle(AppPalette.mutedText)
                .fixedSize(horizontal: false, vertical: true)
                .settingsPlainRow()
            if let errorMessage {
                AppAlert(message: errorMessage)
                    .settingsPlainRow()
            }
            if let createdToken {
                SettingsSection(title: translations.t("settings.apiTokens.tokenLabel")) {
                    Text(translations.t("settings.apiTokens.createdNotice"))
                        .font(AppTypography.caption)
                        .foregroundStyle(AppPalette.mutedText)
                        .fixedSize(horizontal: false, vertical: true)
                    copyField(value: createdToken)
                }
                SettingsSection(title: translations.t("settings.apiTokens.setupLabel")) {
                    ForEach(mcpClientExamples(endpoint: mcpEndpointURL, token: createdToken)) { example in
                        DisclosureGroup {
                            copyField(value: example.snippet, multiline: true)
                        } label: {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(example.name)
                                    .foregroundStyle(Color.primary)
                                if let location = example.location {
                                    Text(location)
                                        .font(AppTypography.caption.monospaced())
                                        .foregroundStyle(AppPalette.mutedText)
                                }
                            }
                        }
                    }
                }
            }
            SettingsSection(title: translations.t("settings.apiTokens.create")) {
                AppFormField(label: translations.t("settings.apiTokens.endpointLabel")) {
                    Text(mcpEndpointURL)
                        .lineLimit(1)
                        .truncationMode(.middle)
                        .textSelection(.enabled)
                        .appField(monospaced: true)
                }
                AppFormField(label: translations.t("settings.apiTokens.nameLabel")) {
                    TextField(
                        "",
                        text: $name,
                        prompt: Text(translations.t("settings.apiTokens.namePlaceholder")).foregroundStyle(AppPalette.placeholder)
                    )
                    .accessibilityLabel(translations.t("settings.apiTokens.nameLabel"))
                    .textInputAutocapitalization(.never)
                    .disableAutocorrection(true)
                    .disabled(isCreating || isDeleting)
                    .appField()
                    .onChange(of: name) { _, next in
                        let limited = apiTokenNamePrefix(next)
                        if limited != next { name = limited }
                    }
                }
                Button(isCreating ? translations.t("settings.apiTokens.creating") : translations.t("settings.apiTokens.create")) {
                    createToken()
                }
                .buttonStyle(AppButtonStyle(variant: .primary, fullWidth: true))
                .disabled(isCreating || isDeleting || currentUserId == nil || !networkStatus.isOnline)
                if !networkStatus.isOnline {
                    ConnectionRequiredNote()
                }
            }
            SettingsSection(title: translations.t("settings.apiTokens.listTitle")) {
                if let apiTokens {
                    if apiTokens.isEmpty {
                        Text(translations.t("settings.apiTokens.empty"))
                            .foregroundStyle(AppPalette.mutedText)
                    } else {
                        ForEach(apiTokens) { apiToken in
                            apiTokenRow(apiToken)
                        }
                    }
                } else {
                    Text(translations.t("common.loading"))
                        .foregroundStyle(AppPalette.mutedText)
                }
            }
        }
        .task(id: currentUserId) {
            await loadTokens()
        }
        .task(id: copiedRevision) {
            guard copiedValue != nil else { return }
            let targetRevision = copiedRevision
            do {
                try await Task.sleep(for: .seconds(2))
            } catch {
                return
            }
            if copiedRevision == targetRevision {
                copiedValue = nil
            }
        }
        .alert(
            translations.t("settings.apiTokens.deleteTitle"),
            isPresented: $showDeleteAlert,
            presenting: deleteTarget
        ) { apiToken in
            Button(translations.t("common.cancel"), role: .cancel) {}
            Button(translations.t("settings.apiTokens.delete"), role: .destructive) {
                deleteToken(apiToken)
            }
            .disabled(isDeleting || !networkStatus.isOnline)
        } message: { apiToken in
            Text(translations.t("settings.apiTokens.deleteMessage", ["name": displayName(apiToken)]))
        }
    }

    private func copyField(value: String, multiline: Bool = false) -> some View {
        HStack(alignment: multiline ? .top : .center, spacing: 8) {
            Text(value)
                .lineLimit(multiline ? nil : 1)
                .truncationMode(.middle)
                .fixedSize(horizontal: false, vertical: multiline)
                .textSelection(.enabled)
                .appField(monospaced: true)
            Button(copiedValue == value ? translations.t("common.copied") : translations.t("common.copy")) {
                UIPasteboard.general.string = value
                copiedValue = value
                copiedRevision += 1
            }
            .buttonStyle(AppButtonStyle(variant: .secondary))
        }
    }

    private func apiTokenRow(_ apiToken: ApiTokenRecord) -> some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(displayName(apiToken))
                    .foregroundStyle(Color.primary)
                Text(translations.t("settings.apiTokens.createdAt", ["date": formattedDate(apiToken.createdAt)]))
                    .font(AppTypography.caption)
                    .foregroundStyle(AppPalette.mutedText)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            Button(translations.t("settings.apiTokens.delete")) {
                deleteTarget = apiToken
                showDeleteAlert = true
            }
            .buttonStyle(AppButtonStyle(variant: .danger))
            .disabled(isCreating || isDeleting || !networkStatus.isOnline)
        }
    }

    private func formattedDate(_ millis: Int64) -> String {
        Date(timeIntervalSince1970: Double(millis) / 1000)
            .formatted(
                Date.FormatStyle(
                    date: .abbreviated,
                    time: .shortened,
                    locale: locale,
                    calendar: currentGregorianCalendar(locale: locale)
                )
            )
    }

    private func displayName(_ apiToken: ApiTokenRecord) -> String {
        apiToken.name.isEmpty ? formattedDate(apiToken.createdAt) : apiToken.name
    }

    private func loadTokens() async {
        guard let currentUserId else { return }
        do {
            apiTokens = try await fetchApiTokens(uid: currentUserId)
        } catch {
            apiTokens = []
            errorMessage = translations.t("auth.error.general")
        }
    }

    private func createToken() {
        guard let uid = currentUserId, !isCreating, let token = makeApiToken() else { return }
        let record = ApiTokenRecord(id: sha256Hex(token), name: truncatedApiTokenName(name), createdAt: nowMillis())
        isCreating = true
        errorMessage = nil
        Task { @MainActor in
            defer { isCreating = false }
            do {
                try await Firestore.firestore().collection("apiTokens").document(record.id).setData([
                    "uid": uid,
                    "name": record.name,
                    "createdAt": record.createdAt,
                ])
                createdToken = token
                copiedValue = nil
                name = ""
                apiTokens = [record] + (apiTokens ?? [])
            } catch {
                errorMessage = translations.t("auth.error.general")
            }
        }
    }

    private func deleteToken(_ apiToken: ApiTokenRecord) {
        guard !isDeleting else { return }
        isDeleting = true
        errorMessage = nil
        Task { @MainActor in
            defer { isDeleting = false }
            do {
                try await Firestore.firestore().collection("apiTokens").document(apiToken.id).delete()
                apiTokens = apiTokens?.filter { $0.id != apiToken.id }
            } catch {
                errorMessage = translations.t("auth.error.general")
            }
        }
    }
}

private struct LicenseRow: View {
    let title: String
    let subtitle: String?
    let source: String?
    let text: String

    var body: some View {
        DisclosureGroup {
            if let source, let url = URL(string: source) {
                Link(source, destination: url)
                    .font(AppTypography.caption)
                    .foregroundStyle(AppPalette.mutedText)
                    .underline()
            }
            Text(text)
                .font(.system(.caption, design: .monospaced))
                .textSelection(.enabled)
                .frame(maxWidth: .infinity, alignment: .leading)
        } label: {
            VStack(alignment: .leading, spacing: 4) {
                Text(title)
                    .font(AppTypography.subheadlineSemibold)
                    .multilineTextAlignment(.leading)
                if let subtitle, !subtitle.isEmpty {
                    Text(subtitle)
                        .font(AppTypography.caption)
                        .foregroundStyle(AppPalette.mutedText)
                }
            }
        }
    }
}

private struct LicensesView: View {
    @EnvironmentObject var translations: Translations
    var showsBackButton = true
    private static let cachedGeneratedLicenses = loadGeneratedLicenses()
    private static let cachedManualLicenses = loadManualLicenses()

    var body: some View {
        SettingsPage(title: translations.t("settings.licenses.title"), showsBackButton: showsBackButton) {
            if Self.cachedGeneratedLicenses.isEmpty {
                AppAlert(message: translations.t("settings.licenses.loadError"))
                    .settingsPlainRow()
            } else {
                SettingsSection(title: translations.t("settings.licenses.openSource")) {
                    ForEach(Self.cachedGeneratedLicenses) { license in
                        LicenseRow(title: license.title, subtitle: nil, source: nil, text: license.text)
                    }
                }
            }
            SettingsSection(title: translations.t("settings.licenses.bundledAssets")) {
                ForEach(Self.cachedManualLicenses) { license in
                    LicenseRow(title: license.name, subtitle: license.license, source: license.source, text: license.text)
                }
            }
        }
    }
}

private extension Color {
    init?(hex: String) {
        let hex = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        var int: UInt64 = 0
        guard Scanner(string: hex).scanHexInt64(&int), hex.count == 6 else { return nil }
        self.init(
            red: Double((int >> 16) & 0xFF) / 255,
            green: Double((int >> 8) & 0xFF) / 255,
            blue: Double(int & 0xFF) / 255
        )
    }
}

private func hasTaskListBackgroundColor(_ background: String?) -> Bool {
    background.flatMap { Color(hex: $0) } != nil
}

private func resolveTaskListBackgroundColor(_ background: String?) -> Color {
    background.flatMap { Color(hex: $0) } ?? AppPalette.pageBackground
}

private struct TaskListColorSchemeModifier: ViewModifier {
    @Environment(\.colorScheme) private var colorScheme
    let background: String?

    func body(content: Content) -> some View {
        content.environment(\.colorScheme, hasTaskListBackgroundColor(background) ? .light : colorScheme)
    }
}

private extension View {
    func taskListColorScheme(_ background: String?) -> some View {
        modifier(TaskListColorSchemeModifier(background: background))
    }

    func taskListNavigationBar(_ background: String?, plainVisibility: Visibility) -> some View {
        let isColored = hasTaskListBackgroundColor(background)
        return toolbarBackground(
            isColored ? AnyShapeStyle(resolveTaskListBackgroundColor(background)) : AnyShapeStyle(.bar),
            for: .navigationBar
        )
        .toolbarBackground(isColored ? .visible : plainVisibility, for: .navigationBar)
        .toolbarColorScheme(isColored ? .light : nil, for: .navigationBar)
    }
}

private struct CalendarDayCell: View {
    @EnvironmentObject var translations: Translations
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let calendar: Calendar
    let day: Date
    let isToday: Bool
    let isSelected: Bool
    let isOutside: Bool
    let dots: [String?]
    var dotAccessibilityLabel: String? = nil
    let onTap: () -> Void

    var body: some View {
        Button {
            triggerSelectionFeedback()
            onTap()
        } label: {
            ZStack {
                Circle()
                    .fill(AppPalette.primary)
                    .scaleEffect(isSelected ? 1 : 0.82)
                    .opacity(isSelected ? 1 : 0)
                Circle()
                    .strokeBorder(AppPalette.todayRing, lineWidth: 1)
                    .opacity(isToday && !isSelected ? 1 : 0)
                Text("\(calendar.component(.day, from: day))")
                    .font(AppTypography.subheadlineMedium)
                    .foregroundStyle(dayForeground)
                    .padding(.bottom, dots.isEmpty ? 0 : 8)
                if !dots.isEmpty {
                    HStack(spacing: 2) {
                        ForEach(Array(dots.prefix(3).enumerated()), id: \.offset) { _, hexColor in
                            if let hexColor, let color = Color(hex: hexColor) {
                                Circle().fill(color).frame(width: 6, height: 6)
                            } else {
                                Circle()
                                    .strokeBorder(AppPalette.todayRing, lineWidth: 1)
                                    .frame(width: 6, height: 6)
                            }
                        }
                    }
                    .frame(maxHeight: .infinity, alignment: .bottom)
                    .padding(.bottom, 4)
                }
            }
            .frame(width: MonthCalendarMetrics.dayCircleSize, height: MonthCalendarMetrics.dayCircleSize)
            .animation(
                reduceMotion ? nil : .spring(response: 0.24, dampingFraction: 0.72),
                value: isSelected
            )
            .frame(maxWidth: .infinity, minHeight: MonthCalendarMetrics.dayCellHeight)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(dayAccessibilityLabel)
        .accessibilityAddTraits(isSelected ? [.isSelected] : [])
    }

    private var dayForeground: Color {
        if isSelected { return AppPalette.onPrimary }
        return isOutside ? AppPalette.outsideDay : .primary
    }

    private var dayAccessibilityLabel: String {
        var parts = [calendarDayAccessibilityLabel(day, language: translations.language)]
        if isToday { parts.append(translations.t("a11y.today")) }
        if !dots.isEmpty { parts.append(dotAccessibilityLabel ?? translations.t("a11y.hasTasks")) }
        return parts.joined(separator: ", ")
    }
}

private enum MonthCalendarMetrics {
    static let dayCircleSize: CGFloat = 40
    static let dayCellHeight: CGFloat = 48
    static let weekSpacing: CGFloat = 4
    static let navButtonSize: CGFloat = 44
}

private struct MonthCalendarView: View {
    @EnvironmentObject var translations: Translations
    @Binding var displayedMonth: Date
    let selectedDate: Date?
    var dotsByDateKey: [String: [String?]] = [:]
    var dotAccessibilityLabel: String? = nil
    let onSelect: (Date?) -> Void
    var onMonthChange: ((Date) -> Void)? = nil

    private var locale: Locale {
        Locale(identifier: localeIdentifier(for: translations.language))
    }

    private var calendar: Calendar {
        var calendar = currentGregorianCalendar(locale: locale)
        calendar.firstWeekday = firstWeekday(for: translations.language)
        return calendar
    }

    private var monthTitle: String {
        localizedDateLabel(displayedMonth, language: translations.language, template: "yMMMM")
    }

    private var weekdaySymbols: [String] {
        let symbols = calendar.shortStandaloneWeekdaySymbols
        guard !symbols.isEmpty else { return [] }
        let firstIndex = (calendar.firstWeekday - 1) % symbols.count
        return Array(symbols[firstIndex...]) + Array(symbols[..<firstIndex])
    }

    private var weeks: [[Date]] {
        let cal = calendar
        guard let firstDay = cal.date(from: cal.dateComponents([.year, .month], from: displayedMonth)),
            let range = cal.range(of: .day, in: .month, for: firstDay)
        else { return [] }
        let leading = (cal.component(.weekday, from: firstDay) - cal.firstWeekday + 7) % 7
        let total = Int((Double(leading + range.count) / 7).rounded(.up)) * 7
        guard let start = cal.date(byAdding: .day, value: -leading, to: firstDay) else { return [] }
        let days = (0..<total).compactMap { cal.date(byAdding: .day, value: $0, to: start) }
        return stride(from: 0, to: days.count, by: 7).map { Array(days[$0..<min($0 + 7, days.count)]) }
    }

    private func shiftMonth(by offset: Int) {
        guard let next = calendar.date(byAdding: .month, value: offset, to: displayedMonth) else { return }
        displayedMonth = next
        onMonthChange?(next)
    }

    var body: some View {
        let cal = calendar
        VStack(spacing: MonthCalendarMetrics.weekSpacing) {
            HStack(spacing: 0) {
                monthNavButton(systemName: "chevron.left", label: translations.t("app.calendarPreviousMonth")) {
                    shiftMonth(by: -1)
                }
                Text(monthTitle)
                    .font(AppTypography.bodySemibold)
                    .frame(maxWidth: .infinity)
                    .accessibilityAddTraits(.isHeader)
                monthNavButton(systemName: "chevron.right", label: translations.t("app.calendarNextMonth")) {
                    shiftMonth(by: 1)
                }
            }
            .frame(height: MonthCalendarMetrics.navButtonSize)

            HStack(spacing: 0) {
                ForEach(Array(weekdaySymbols.enumerated()), id: \.offset) { _, symbol in
                    Text(symbol)
                        .font(AppTypography.captionMedium)
                        .foregroundStyle(AppPalette.mutedText)
                        .frame(maxWidth: .infinity)
                }
            }
            .accessibilityHidden(true)

            ForEach(Array(weeks.enumerated()), id: \.offset) { _, week in
                HStack(spacing: 0) {
                    ForEach(week, id: \.self) { day in
                        let isOutside = !cal.isDate(day, equalTo: displayedMonth, toGranularity: .month)
                        let isSelected = selectedDate.map { cal.isDate($0, inSameDayAs: day) } ?? false
                        CalendarDayCell(
                            calendar: cal,
                            day: day,
                            isToday: cal.isDateInToday(day),
                            isSelected: isSelected,
                            isOutside: isOutside,
                            dots: isOutside ? [] : (dotsByDateKey[formatTaskInputDate(day)] ?? []),
                            dotAccessibilityLabel: dotAccessibilityLabel,
                            onTap: { onSelect(isSelected ? nil : day) }
                        )
                    }
                }
            }
        }
    }

    private func monthNavButton(systemName: String, label: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: systemName)
                .font(.system(size: 17, weight: .semibold))
                .flipsForRightToLeftLayoutDirection(true)
                .foregroundStyle(AppPalette.mutedText)
        }
        .buttonStyle(AppIconButtonStyle(size: MonthCalendarMetrics.navButtonSize))
        .accessibilityLabel(label)
    }
}

private struct SheetCalendar: View {
    let selectedDate: Date?
    let onSelect: (Date?) -> Void
    @State private var displayedMonth: Date

    init(selectedDate: Date?, onSelect: @escaping (Date?) -> Void) {
        self.selectedDate = selectedDate
        self.onSelect = onSelect
        let cal = currentGregorianCalendar()
        let base = selectedDate ?? Date()
        _displayedMonth = State(initialValue: cal.date(from: cal.dateComponents([.year, .month], from: base)) ?? base)
    }

    var body: some View {
        MonthCalendarView(
            displayedMonth: $displayedMonth,
            selectedDate: selectedDate,
            onSelect: onSelect
        )
        .padding(.horizontal, 8)
        .padding(.top, 8)
        .padding(.bottom, 12)
        .background(AppPalette.pageBackground, in: RoundedRectangle(cornerRadius: AppMetrics.sheetCalendarCornerRadius, style: .continuous))
    }
}

// 選択中のリストの色と名前を表示し、メニューからリストを選ぶ。allowsNone なら先頭に「なし」（空 ID）を置く
private struct TaskListMenu: View {
    let taskLists: [TaskListSummary]
    @Binding var selectedId: String
    let placeholder: String
    var allowsNone = false

    var body: some View {
        let selected = taskLists.first { $0.id == selectedId }
        Menu {
            if allowsNone {
                option(placeholder, id: "")
            }
            ForEach(taskLists) { taskList in
                option(taskList.name, id: taskList.id)
            }
        } label: {
            HStack(spacing: 8) {
                if let selected {
                    ListColorDot(background: selected.background)
                }
                Text(selected?.name ?? placeholder)
                    .foregroundStyle(Color.primary)
                    .lineLimit(1)
                Spacer(minLength: 0)
                Image(systemName: "chevron.down")
                    .accessibilityHidden(true)
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundStyle(AppPalette.mutedText)
            }
            .appField()
        }
    }

    private func option(_ title: String, id: String) -> some View {
        Button {
            selectedId = id
        } label: {
            if id == selectedId {
                Label(title, systemImage: "checkmark")
            } else {
                Text(title)
            }
        }
    }
}

private struct AddReminderButton: View {
    @EnvironmentObject var translations: Translations
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 8) {
                Image(systemName: "bell")
                    .accessibilityHidden(true)
                Text(translations.t("reminders.add"))
            }
        }
        .buttonStyle(AppButtonStyle(variant: .ghost))
        .padding(.leading, -12)
    }
}

private struct PinToggleButton: View {
    @EnvironmentObject var translations: Translations
    let pinned: Bool
    var disabled = false
    let onToggle: () -> Void

    var body: some View {
        Button {
            triggerLightImpact()
            onToggle()
        } label: {
            HStack(spacing: 8) {
                Image(systemName: pinned ? "pin.fill" : "pin")
                    .accessibilityHidden(true)
                    .font(.system(size: AppIconMetrics.inlineActionIconSize, weight: .medium))
                Text(translations.t(pinned ? "pages.tasklist.unpinTask" : "pages.tasklist.pinTask"))
            }
            .font(AppTypography.subheadlineSemibold)
            .padding(.horizontal, 16)
            .frame(minHeight: AppMetrics.controlHeight)
            .foregroundStyle(pinned ? AppPalette.onPrimary : Color.primary)
            .background(
                pinned ? AppPalette.primary : AppPalette.rowActive,
                in: RoundedRectangle(cornerRadius: AppMetrics.controlCornerRadius, style: .continuous)
            )
            .contentShape(RoundedRectangle(cornerRadius: AppMetrics.controlCornerRadius, style: .continuous))
        }
        .buttonStyle(.plain)
        .disabled(disabled)
        .opacity(disabled ? 0.45 : 1)
        .accessibilityAddTraits(pinned ? [.isSelected] : [])
    }
}

private enum CalendarTaskRowMetrics {
    static let sideColumnWidth: CGFloat = 48
    static let metaHeight: CGFloat = 24
    static let contentMinHeight: CGFloat = 48
}

@MainActor private var localizedDateFormatters: [String: DateFormatter] = [:]

// DateFormatter の生成は重いため、言語と template ごとに使い回す
@MainActor private func localizedDateLabel(_ date: Date, language: String, template: String) -> String {
    let identifier = localeIdentifier(for: language)
    let cacheKey = "\(identifier):\(template)"
    if let cached = localizedDateFormatters[cacheKey] {
        return cached.string(from: date)
    }
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: identifier)
    formatter.calendar = currentGregorianCalendar(locale: formatter.locale)
    formatter.timeZone = .autoupdatingCurrent
    formatter.setLocalizedDateFormatFromTemplate(template)
    localizedDateFormatters[cacheKey] = formatter
    return formatter.string(from: date)
}

@MainActor private func calendarDayAccessibilityLabel(_ date: Date, language: String) -> String {
    localizedDateLabel(date, language: language, template: "yMMMMEEEEd")
}

@MainActor private func calendarTaskDateLabel(_ date: Date, language: String) -> String {
    localizedDateLabel(date, language: language, template: "MMMEd")
}

private struct TodayDateText: View {
    @EnvironmentObject var translations: Translations
    @Environment(\.scenePhase) private var scenePhase
    @State private var today = Date()
    var isOnColoredBackground = false

    var body: some View {
        Text(calendarTaskDateLabel(today, language: translations.language))
            .font(AppTypography.footnoteMedium)
            .monospacedDigit()
            .foregroundStyle(isOnColoredBackground ? AppPalette.subtleTextOnColor : AppPalette.subtleText)
            .lineLimit(1)
            .onReceive(NotificationCenter.default.publisher(for: .NSCalendarDayChanged).receive(on: RunLoop.main)) { _ in
                today = Date()
            }
            .onChange(of: scenePhase) { _, phase in
                if phase == .active { today = Date() }
            }
    }
}

private struct TodayDateToolbarItem: ToolbarContent {
    let isOnColoredBackground: Bool

    var body: some ToolbarContent {
        if #available(iOS 26.0, *) {
            ToolbarItem(placement: .principal) {
                todayDate
            }
            .sharedBackgroundVisibility(.hidden)
        } else {
            ToolbarItem(placement: .principal) {
                todayDate
            }
        }
    }

    private var todayDate: some View {
        TodayDateText(isOnColoredBackground: isOnColoredBackground)
            .allowsHitTesting(false)
    }
}

private struct CalendarTaskRow: View {
    @EnvironmentObject var translations: Translations
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let task: CalendarTask
    let showDate: Bool
    let isHighlighted: Bool
    let onSelectDate: () -> Void
    let onOpenTaskList: () -> Void
    let onToggleComplete: () -> Void
    let onOpenActions: () -> Void

    private var taskAccessibilityText: String {
        if !task.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            return task.text
        }
        if let dateValue = task.dateValue {
            return calendarTaskDateLabel(dateValue, language: translations.language)
        }
        return translations.t("pages.tasklist.noDate")
    }

    var body: some View {
        HStack(alignment: .top, spacing: 0) {
            Button {
                triggerLightImpact()
                onToggleComplete()
            } label: {
                ZStack {
                    CompletionRipple(completed: task.completed, reduceMotion: reduceMotion)
                        .frame(width: TaskListDetailMetrics.completionDotSize, height: TaskListDetailMetrics.completionDotSize)
                    Circle()
                        .strokeBorder(AppPalette.subtleIcon, lineWidth: task.completed ? 0 : 1.5)
                        .background(
                            Circle()
                                .fill(task.completed ? AppPalette.subtleIcon : Color.clear)
                                .scaleEffect(task.completed ? 1.0 : 0.4)
                        )
                        .frame(width: TaskListDetailMetrics.completionDotSize, height: TaskListDetailMetrics.completionDotSize)
                }
                .animation(reduceMotion ? nil : .spring(response: 0.3, dampingFraction: 0.65), value: task.completed)
                .frame(
                    width: CalendarTaskRowMetrics.sideColumnWidth,
                    height: CalendarTaskRowMetrics.contentMinHeight
                )
                .contentShape(Rectangle())
            }
            .buttonStyle(CompletionPressStyle())
            .accessibilityLabel(taskAccessibilityText)
            .accessibilityValue(translations.t(task.completed ? "pages.tasklist.markIncomplete" : "pages.tasklist.markComplete"))

            VStack(alignment: .leading, spacing: 4) {
                if task.dateValue != nil {
                    Button {
                        if !isHighlighted {
                            triggerSelectionFeedback()
                        }
                        onSelectDate()
                    } label: {
                        taskText
                    }
                    .buttonStyle(.plain)
                } else {
                    taskText
                }

                HStack(spacing: 8) {
                    if showDate, let dateValue = task.dateValue {
                        Button {
                            if !isHighlighted {
                                triggerSelectionFeedback()
                            }
                            onSelectDate()
                        } label: {
                            Text(calendarTaskDateLabel(dateValue, language: translations.language))
                                .font(AppTypography.caption)
                                .foregroundStyle(AppPalette.subtleText)
                        }
                        .buttonStyle(.plain)
                    }
                    Button(action: onOpenTaskList) {
                        HStack(spacing: 6) {
                            ListColorDot(background: task.taskListBackground)
                            Text(task.taskListName)
                                .font(AppTypography.captionMedium)
                                .foregroundStyle(AppPalette.subtleText)
                                .lineLimit(1)
                        }
                        .frame(minHeight: CalendarTaskRowMetrics.metaHeight)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(task.taskListName)
                }
            }
            .padding(.bottom, 8)
            .frame(maxWidth: .infinity, minHeight: CalendarTaskRowMetrics.contentMinHeight, alignment: .topLeading)

            Button(action: onOpenActions) {
                Image(systemName: "pencil")
                    .font(.system(size: TaskListDetailMetrics.trailingDateIconSize, weight: .medium))
                    .foregroundStyle(AppPalette.subtleIcon)
                    .frame(
                        width: CalendarTaskRowMetrics.sideColumnWidth,
                        height: CalendarTaskRowMetrics.contentMinHeight
                    )
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("\(translations.t("a11y.editTask")), \(taskAccessibilityText)")
        }
        .padding(.vertical, 2)
        .background(
            isHighlighted ? AppPalette.cardSurface : Color.clear,
            in: RoundedRectangle(cornerRadius: AppMetrics.controlCornerRadius, style: .continuous)
        )
        .animation(reduceMotion ? nil : .easeOut(duration: 0.18), value: isHighlighted)
    }

    private var taskText: some View {
        StrikethroughText(
            text: task.text,
            font: AppTypography.bodyMedium,
            foreground: task.completed ? AppPalette.subtleText : Color.primary,
            strikeColor: AppPalette.subtleText,
            isStruck: task.completed
        )
        .animation(reduceMotion ? nil : .easeInOut(duration: 0.18), value: task.completed)
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
        .padding(.top, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

private struct CalendarDateGroup: Identifiable {
    let id: String
    let label: String
    let tasks: [CalendarTask]
}

private struct CalendarTaskSheet: View {
    enum Mode {
        case add
        case edit
    }

    @EnvironmentObject var translations: Translations
    @Environment(\.dismiss) private var dismiss
    let mode: Mode
    let taskLists: [TaskListDetail]
    let onSubmit:
        (
            _ taskListId: String, _ text: String, _ pinned: Bool, _ dateStr: String, _ onSuccess: @escaping @MainActor @Sendable () -> Void,
            _ onFailure: @escaping @MainActor @Sendable () -> Void
        ) -> Void
    var onSubmitReminder: ((ReminderValues) -> Void)? = nil
    @Binding var errorMessage: String?
    @State private var taskListId: String
    @State private var text: String
    @State private var pinned: Bool
    @State private var selectedDate: Date?
    @State private var isSubmitting = false
    @State private var reminderDraft: ReminderDraft? = nil
    @FocusState private var isTextFieldFocused: Bool

    init(
        mode: Mode,
        taskLists: [TaskListDetail],
        initialTaskListId: String?,
        initialText: String,
        initialPinned: Bool,
        initialDate: Date?,
        errorMessage: Binding<String?>,
        onSubmit:
            @escaping (
                _ taskListId: String, _ text: String, _ pinned: Bool, _ dateStr: String,
                _ onSuccess: @escaping @MainActor @Sendable () -> Void, _ onFailure: @escaping @MainActor @Sendable () -> Void
            ) -> Void,
        onSubmitReminder: ((ReminderValues) -> Void)? = nil
    ) {
        self.mode = mode
        self.taskLists = taskLists
        self._errorMessage = errorMessage
        self.onSubmit = onSubmit
        self.onSubmitReminder = onSubmitReminder
        _taskListId = State(
            initialValue: initialTaskListId.flatMap { id in
                taskLists.contains(where: { $0.id == id }) ? id : nil
            } ?? taskLists.first?.id ?? "")
        _text = State(initialValue: initialText)
        _pinned = State(initialValue: initialPinned)
        _selectedDate = State(initialValue: initialDate)
    }

    private var title: String {
        translations.t(mode == .add ? "a11y.addTask" : "a11y.editTask")
    }

    private var isSubmitDisabled: Bool {
        isSubmitting
            || (mode == .add && text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && !pinned && selectedDate == nil)
            || taskListId.isEmpty
    }

    var body: some View {
        VStack(spacing: 12) {
            AppActionSheetHeader(title: title, closeDisabled: isSubmitting) { dismiss() }
                .padding(.horizontal, 16)

            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    if let errorMessage {
                        AppAlert(message: errorMessage)
                    }

                    TaskListMenu(
                        taskLists: taskLists.map(\.summary),
                        selectedId: $taskListId,
                        placeholder: translations.t("app.drawerTitle")
                    )
                    .accessibilityLabel(translations.t("app.drawerTitle"))

                    TextField(
                        "",
                        text: $text,
                        prompt: Text(translations.t("pages.tasklist.addTaskPlaceholder")).foregroundStyle(AppPalette.placeholder)
                    )
                    .accessibilityLabel(translations.t("pages.tasklist.addTaskPlaceholder"))
                    .focused($isTextFieldFocused)
                    .submitLabel(.done)
                    .onSubmit(submit)
                    .appField()

                    HStack(spacing: 8) {
                        Button(translations.t("pages.tasklist.clearDate")) {
                            selectedDate = nil
                        }
                        .buttonStyle(AppButtonStyle(variant: .ghost))
                        .disabled(selectedDate == nil || isSubmitting)
                        .padding(.leading, -12)

                        Spacer(minLength: 8)

                        PinToggleButton(pinned: pinned, disabled: isSubmitting) {
                            pinned.toggle()
                        }
                    }

                    SheetCalendar(selectedDate: selectedDate) { date in
                        selectedDate = date
                    }

                    if mode == .edit, onSubmitReminder != nil {
                        AddReminderButton {
                            reminderDraft = ReminderDraft(
                                text: text.trimmingCharacters(in: .whitespacesAndNewlines),
                                date: selectedDate.map { formatTaskInputDate($0) } ?? ""
                            )
                        }
                        .disabled(isSubmitting)
                    }
                }
                .padding(.horizontal, 16)
            }
            .scrollBounceBehavior(.basedOnSize)

            Button(action: submit) {
                Group {
                    if isSubmitting {
                        ProgressView()
                            .tint(AppPalette.onPrimary)
                    } else {
                        Text(translations.t(mode == .add ? "a11y.addTask" : "taskList.save"))
                    }
                }
            }
            .buttonStyle(AppButtonStyle(variant: .primary, fullWidth: true))
            .disabled(isSubmitDisabled)
            .padding(.horizontal, 16)
        }
        .padding(.top, 16)
        .padding(.bottom, 16)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .background(AppPalette.cardSurface.ignoresSafeArea())
        .onAppear {
            if mode == .add {
                isTextFieldFocused = true
            }
        }
        .presentationDetents([.large])
        .presentationBackground(AppPalette.cardSurface)
        .presentationCornerRadius(28)
        .sheet(item: $reminderDraft) { draft in
            ReminderEditorSheet(
                reminder: nil,
                draft: draft,
                taskLists: taskLists.map(\.summary),
                onSubmit: { values in onSubmitReminder?(values) },
                onDelete: {},
                onCancel: { reminderDraft = nil }
            )
            .environmentObject(translations)
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(title)
    }

    private func submit() {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard mode == .edit || !trimmed.isEmpty || pinned || selectedDate != nil, !taskListId.isEmpty else { return }
        if mode == .add {
            let parsed = resolveTaskInput(trimmed, translations: translations)
            let parsedDate = parsed.date ?? ""
            guard
                hasTaskContent(
                    text: parsed.text,
                    date: parsedDate.isEmpty ? (selectedDate.map { formatTaskInputDate($0) } ?? "") : parsedDate,
                    pinned: pinned || parsed.pinned
                )
            else { return }
        }
        isSubmitting = true
        errorMessage = nil
        onSubmit(
            taskListId,
            trimmed,
            pinned,
            selectedDate.map { formatTaskInputDate($0) } ?? "",
            {
                isSubmitting = false
                dismiss()
            },
            {
                isSubmitting = false
            }
        )
    }
}

private struct CalendarAddSheetRequest: Identifiable {
    let id = UUID()
    let date: Date
}

private func firstWeekday(for language: String) -> Int {
    switch language {
    case "es", "de", "fr", "zh-CN", "id":
        return 2
    case "ar":
        return 7
    default:
        return 1
    }
}

private struct ReminderRecurrence: Equatable {
    var freq: String
    var interval: Int
    var weekdays: [Int]
    var monthlyBy: String

    static let none = ReminderRecurrence(freq: "none", interval: 1, weekdays: [], monthlyBy: "day")

    var firestoreValue: [String: Any] {
        ["freq": freq, "interval": interval, "weekdays": weekdays, "monthlyBy": monthlyBy]
    }
}

private struct ReminderItem: Identifiable, Equatable {
    let id: String
    let text: String
    let date: String
    let time: String
    let recurrence: ReminderRecurrence
    let taskListId: String?
    let enabled: Bool
    let createdAt: Double

    var isPast: Bool { isPastReminder(date: date, time: time, recurrence: recurrence) }
}

private struct ReminderValues {
    let text: String
    let date: String
    let time: String
    let recurrence: ReminderRecurrence
    let taskListId: String?
}

private enum RepeatPreset: String, CaseIterable, Identifiable {
    case none, daily, weekdays, weekly, monthly, monthlyWeekday, yearly, custom

    var id: String { rawValue }
}

private let reminderTextMaxLength = 200

private func truncateReminderText(_ value: String) -> String {
    var result = ""
    var scalarCount = 0
    for character in value {
        let count = character.unicodeScalars.count
        if scalarCount + count > reminderTextMaxLength { break }
        result.append(character)
        scalarCount += count
    }
    return result
}
private let reminderIntervals = Array(1...99)
private let customRepeatFreqs = ["daily", "weekly", "monthly", "yearly"]
private let repeatUnitKeys = [
    "daily": "reminders.repeat.unitDay", "weekly": "reminders.repeat.unitWeek",
    "monthly": "reminders.repeat.unitMonth", "yearly": "reminders.repeat.unitYear",
]
private let repeatSummaryKeys = [
    "daily": ("reminders.repeat.daily", "reminders.repeat.everyNDays"),
    "weekly": ("reminders.repeat.weekly", "reminders.repeat.everyNWeeks"),
    "monthly": ("reminders.repeat.monthly", "reminders.repeat.everyNMonths"),
    "yearly": ("reminders.repeat.yearly", "reminders.repeat.everyNYears"),
]
private let nthWeekdayKeys = [
    "reminders.repeat.nth1", "reminders.repeat.nth2", "reminders.repeat.nth3", "reminders.repeat.nth4",
    "reminders.repeat.last",
]

private func isPastReminder(date: String, time: String, recurrence: ReminderRecurrence) -> Bool {
    guard recurrence.freq == "none" else { return false }
    let parts = time.split(separator: ":").compactMap { Int($0) }
    guard let day = parseTaskInputDate(date), parts.count == 2,
        let dateTime = currentGregorianCalendar().date(bySettingHour: parts[0], minute: parts[1], second: 0, of: day)
    else { return true }
    return dateTime <= Date()
}

private func isoWeekday(of date: Date) -> Int {
    (currentGregorianCalendar().component(.weekday, from: date) + 5) % 7 + 1
}

private func dayOfMonth(_ date: Date) -> Int {
    currentGregorianCalendar().component(.day, from: date)
}

private func reminderWeekdayOrder(language: String) -> [Int] {
    let isoStart = [1: 7, 2: 1, 7: 6][firstWeekday(for: language)] ?? 1
    return (0..<7).map { ((isoStart - 1 + $0) % 7) + 1 }
}

private func reminderWeekdaySymbol(_ weekday: Int, language: String, short: Bool) -> String {
    let calendar = currentGregorianCalendar(locale: Locale(identifier: localeIdentifier(for: language)))
    let symbols = short ? calendar.shortStandaloneWeekdaySymbols : calendar.standaloneWeekdaySymbols
    return symbols[weekday % 7]
}

private func presetRecurrence(_ preset: RepeatPreset, date: Date) -> ReminderRecurrence {
    var recurrence = ReminderRecurrence.none
    switch preset {
    case .none, .custom:
        break
    case .daily:
        recurrence.freq = "daily"
    case .weekdays:
        recurrence.freq = "weekly"
        recurrence.weekdays = [1, 2, 3, 4, 5]
    case .weekly:
        recurrence.freq = "weekly"
        recurrence.weekdays = [isoWeekday(of: date)]
    case .monthly:
        recurrence.freq = "monthly"
    case .monthlyWeekday:
        recurrence.freq = "monthly"
        recurrence.monthlyBy = "weekday"
    case .yearly:
        recurrence.freq = "yearly"
    }
    return recurrence
}

private func detectRepeatPreset(_ recurrence: ReminderRecurrence, date: Date) -> RepeatPreset {
    RepeatPreset.allCases.first { $0 != .custom && presetRecurrence($0, date: date) == recurrence } ?? .custom
}

@MainActor private func nthWeekdayLabel(date: Date, translations: Translations) -> String {
    let nth = min((dayOfMonth(date) + 6) / 7, 5)
    let weekday = reminderWeekdaySymbol(isoWeekday(of: date), language: translations.language, short: false)
    return translations.t(nthWeekdayKeys[nth - 1], ["weekday": weekday])
}

@MainActor private func describeRecurrence(_ recurrence: ReminderRecurrence, date: Date, translations: Translations) -> String {
    let language = translations.language
    guard recurrence.freq != "none", let keys = repeatSummaryKeys[recurrence.freq] else {
        return translations.t("reminders.repeat.none")
    }
    if recurrence == presetRecurrence(.weekdays, date: date) {
        return translations.t("reminders.repeat.weekdays")
    }
    let days =
        recurrence.weekdays.count == 1 && recurrence.interval == 1
        ? reminderWeekdaySymbol(recurrence.weekdays[0], language: language, short: false)
        : reminderWeekdayOrder(language: language)
            .filter { recurrence.weekdays.contains($0) }
            .map { reminderWeekdaySymbol($0, language: language, short: true) }
            .joined(separator: ", ")
    let day =
        recurrence.monthlyBy == "day"
        ? translations.t("reminders.repeat.dayOfMonth", ["day": String(dayOfMonth(date))])
        : nthWeekdayLabel(date: date, translations: translations)
    return translations.t(
        recurrence.interval == 1 ? keys.0 : keys.1,
        [
            "n": String(recurrence.interval), "days": days, "day": day,
            "date": localizedDateLabel(date, language: language, template: "MMMMd"),
        ]
    )
}

private func decodeRecurrence(_ value: Any?) -> ReminderRecurrence? {
    guard let map = value as? [String: Any],
        let freq = map["freq"] as? String,
        ["none", "daily", "weekly", "monthly", "yearly"].contains(freq),
        let intervalDouble = numberValue(map["interval"]),
        let interval = Int(exactly: intervalDouble),
        (1...99).contains(interval),
        let monthlyBy = map["monthlyBy"] as? String,
        monthlyBy == "day" || monthlyBy == "weekday",
        let rawWeekdays = map["weekdays"] as? [Any]
    else { return nil }
    let weekdays = rawWeekdays.compactMap { numberValue($0).flatMap { Int(exactly: $0) } }.filter { (1...7).contains($0) }
    guard (freq == "weekly") == !weekdays.isEmpty else { return nil }
    return ReminderRecurrence(freq: freq, interval: interval, weekdays: weekdays, monthlyBy: monthlyBy)
}

private func decodeReminder(id: String, data: [String: Any]) -> ReminderItem? {
    guard isSafeId(id),
        let text = data["text"] as? String,
        let date = data["date"] as? String,
        parseTaskInputDate(date) != nil,
        let time = data["time"] as? String,
        time.range(of: "^([01][0-9]|2[0-3]):[0-5][0-9]$", options: .regularExpression) != nil,
        let recurrence = decodeRecurrence(data["repeat"]),
        let enabled = data["enabled"] as? Bool,
        let createdAt = numberValue(data["createdAt"])
    else { return nil }
    return ReminderItem(
        id: id, text: text, date: date, time: time, recurrence: recurrence,
        taskListId: (data["taskListId"] as? String).flatMap { isSafeId($0) ? $0 : nil }, enabled: enabled,
        createdAt: createdAt)
}

private func isReminderOccurrence(
    anchor: Date,
    recurrence: ReminderRecurrence,
    day: Date,
    calendar: Calendar = currentGregorianCalendar()
) -> Bool {
    let anchorStart = calendar.startOfDay(for: anchor)
    let dayStart = calendar.startOfDay(for: day)
    guard let dayDiff = calendar.dateComponents([.day], from: anchorStart, to: dayStart).day, dayDiff >= 0 else {
        return false
    }
    let interval = recurrence.interval
    let anchorParts = calendar.dateComponents([.year, .month, .day], from: anchorStart)
    let dayParts = calendar.dateComponents([.year, .month, .day], from: dayStart)
    guard let anchorYear = anchorParts.year, let anchorMonth = anchorParts.month, let anchorDay = anchorParts.day,
        let year = dayParts.year, let month = dayParts.month, let dayOfMonth = dayParts.day
    else { return false }
    switch recurrence.freq {
    case "none":
        return dayDiff == 0
    case "daily":
        return dayDiff % interval == 0
    case "weekly":
        let weekIndex = (dayDiff + isoWeekday(of: anchor) - 1) / 7
        return recurrence.weekdays.contains(isoWeekday(of: day)) && weekIndex % interval == 0
    case "yearly":
        return (year - anchorYear) % interval == 0 && month == anchorMonth && dayOfMonth == anchorDay
    default:
        guard ((year - anchorYear) * 12 + month - anchorMonth) % interval == 0 else { return false }
        if recurrence.monthlyBy == "day" {
            return dayOfMonth == anchorDay
        }
        guard isoWeekday(of: day) == isoWeekday(of: anchor) else { return false }
        let nth = (anchorDay + 6) / 7
        let daysInMonth = calendar.range(of: .day, in: .month, for: dayStart)?.count ?? 31
        return nth >= 5 ? dayOfMonth + 7 > daysInMonth : (dayOfMonth + 6) / 7 == nth
    }
}

private func reminderOccurrenceDots(anchor: Date, recurrence: ReminderRecurrence, month: Date) -> [String: [String?]] {
    guard recurrence.freq != "none" else { return [:] }
    let calendar = currentGregorianCalendar()
    guard let firstDay = calendar.date(from: calendar.dateComponents([.year, .month], from: month)) else { return [:] }
    var dots: [String: [String?]] = [:]
    for offset in -7..<42 {
        guard let day = calendar.date(byAdding: .day, value: offset, to: firstDay),
            isReminderOccurrence(anchor: anchor, recurrence: recurrence, day: day, calendar: calendar)
        else { continue }
        dots[formatTaskInputDate(day)] = [nil]
    }
    return dots
}

nonisolated private func reportWriteFailure(_ error: Error?) {
    guard error != nil else { return }
    Task { @MainActor in SyncFailureCenter.shared.report() }
}

private func saveReminder(uid: String, reminder: ReminderItem?, values: ReminderValues) {
    logAppEvent(reminder == nil ? "reminder_create" : "reminder_update", ["repeat": values.recurrence.freq])
    let collection = Firestore.firestore().collection("reminders")
    let now = nowMillis()
    var fields: [String: Any] = [
        "text": values.text,
        "date": values.date,
        "time": values.time,
        "repeat": values.recurrence.firestoreValue,
        "timeZone": TimeZone.current.identifier,
        "taskListId": values.taskListId ?? NSNull(),
        "updatedAt": now,
    ]
    if let reminder {
        if reminder.isPast {
            fields["enabled"] = true
        }
        collection.document(reminder.id).updateData(fields, completion: reportWriteFailure)
        return
    }
    fields["ownerUid"] = uid
    fields["enabled"] = true
    fields["nextFireAt"] = NSNull()
    fields["createdAt"] = now
    collection.document().setData(fields, completion: reportWriteFailure)
}

private struct ReminderNotificationAlert: ViewModifier {
    @EnvironmentObject var translations: Translations
    @Binding var message: String?

    func body(content: Content) -> some View {
        content.alert(
            translations.t("settings.reminderNotifications.title"),
            isPresented: Binding(get: { message != nil }, set: { if !$0 { message = nil } })
        ) {
            Button(translations.t("common.close"), role: .cancel) {}
        } message: {
            Text(message ?? "")
        }
    }
}

private extension View {
    func reminderNotificationAlert(_ message: Binding<String?>) -> some View {
        modifier(ReminderNotificationAlert(message: message))
    }
}

@MainActor
private final class RemindersViewModel: ObservableObject {
    @Published private(set) var reminders: [ReminderItem] = []
    @Published private(set) var status: LoadStatus = .idle
    private var listener: ListenerRegistration?
    private var currentUid: String?
    private let retry = ListenerRetryScheduler()

    deinit {
        listener?.remove()
    }

    func bind(uid: String?) {
        guard currentUid != uid else { return }
        retry.cancel()
        listener?.remove()
        listener = nil
        currentUid = uid
        reminders = []
        status = .idle
        guard let uid else { return }
        status = .loading
        installListener(uid: uid)
    }

    private func installListener(uid: String) {
        listener?.remove()
        listener = Firestore.firestore().collection("reminders").whereField("ownerUid", isEqualTo: uid)
            .addSnapshotListener(includeMetadataChanges: true) { [weak self] snapshot, error in
                guard let self, self.currentUid == uid else { return }
                if let error {
                    self.listener?.remove()
                    self.listener = nil
                    self.status = .error
                    self.retry.fail(source: "reminders", error: error) { [weak self] in
                        self?.installListener(uid: uid)
                    }
                    return
                }
                let nextReminders = (snapshot?.documents ?? [])
                    .compactMap { decodeReminder(id: $0.documentID, data: $0.data()) }
                    .sorted { ($0.time, $0.createdAt) < ($1.time, $1.createdAt) }
                if nextReminders != self.reminders {
                    self.reminders = nextReminders
                }
                if self.status != .ready {
                    self.status = .ready
                }
                if snapshot?.metadata.isServerConfirmed == true {
                    self.retry.markHealthy()
                }
            }
    }
}

private struct ReminderDraft: Hashable, Identifiable {
    let id = UUID()
    let text: String
    let date: String
}

private enum ReminderEditTarget: Identifiable {
    case new
    case existing(ReminderItem)

    var id: String {
        switch self {
        case .new: return "new"
        case .existing(let reminder): return reminder.id
        }
    }

    var reminder: ReminderItem? {
        if case .existing(let reminder) = self { return reminder }
        return nil
    }
}

private struct RemindersView: View {
    @EnvironmentObject var translations: Translations
    @EnvironmentObject private var settingsViewModel: SettingsViewModel
    let currentUserId: String?
    var showsBackButton = true
    @StateObject private var viewModel = RemindersViewModel()
    @StateObject private var taskListsViewModel = OrderedTaskListViewModel<TaskListSummary>(mapper: mapTaskListSummary)
    @State private var editTarget: ReminderEditTarget? = nil
    @State private var errorMessage: String? = nil
    @State private var isEnablingNotifications = false
    @ObservedObject private var networkStatus = NetworkStatus.shared

    private var notificationsOff: Bool {
        settingsViewModel.settings.map { !$0.notifyReminders } ?? false
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if !showsBackButton {
                    AppPageTitle(title: translations.t("reminders.title"))
                }
                if let errorMessage {
                    AppAlert(message: errorMessage)
                }
                if notificationsOff && !viewModel.reminders.isEmpty {
                    notificationsOffNotice
                }
                Button {
                    editTarget = .new
                } label: {
                    HStack(spacing: 8) {
                        Image(systemName: "plus")
                            .accessibilityHidden(true)
                            .font(.system(size: 15, weight: .semibold))
                        Text(translations.t("reminders.add"))
                    }
                }
                .buttonStyle(AppButtonStyle(variant: .tonal, fullWidth: true))
                reminderContent
            }
            .padding(.horizontal, showsBackButton ? AppMetrics.pageHorizontalPadding : AppMetrics.regularPageHorizontalPadding)
            .padding(.top, showsBackButton ? 8 : AppMetrics.regularPageTopPadding)
            .padding(.bottom, 40)
            .frame(maxWidth: AppMetrics.settingsMaxWidth, alignment: .leading)
            .frame(maxWidth: .infinity)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .background(AppPalette.pageBackground.ignoresSafeArea())
        .navigationTitle(translations.t("reminders.title"))
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(showsBackButton ? .visible : .hidden, for: .navigationBar)
        .onAppear {
            viewModel.bind(uid: currentUserId)
            taskListsViewModel.bind(uid: currentUserId)
        }
        .onChange(of: currentUserId) { _, nextUid in
            viewModel.bind(uid: nextUid)
            taskListsViewModel.bind(uid: nextUid)
        }
        .sheet(item: $editTarget) { target in
            ReminderEditorSheet(
                reminder: target.reminder,
                taskLists: taskListsViewModel.taskLists,
                onSubmit: { values in submit(target: target, values: values) },
                onDelete: {
                    if let reminder = target.reminder {
                        Firestore.firestore().collection("reminders").document(reminder.id)
                            .delete(completion: reportWriteFailure)
                        logAppEvent("reminder_delete")
                    }
                    editTarget = nil
                },
                onCancel: { editTarget = nil }
            )
            .environmentObject(translations)
        }
    }

    @ViewBuilder
    private var reminderContent: some View {
        switch viewModel.status {
        case .error:
            AppAlert(message: translations.t("auth.error.general"))
        case .ready where viewModel.reminders.isEmpty:
            TaskStateNotice(icon: "bell", titleKey: "reminders.empty", hintKey: "reminders.emptyHint")
        case .ready:
            let activeReminders = viewModel.reminders.filter { !$0.isPast }
            let endedReminders = viewModel.reminders.filter { $0.isPast }
            VStack(alignment: .leading, spacing: 16) {
                if !activeReminders.isEmpty {
                    reminderCard(activeReminders)
                }
                if !endedReminders.isEmpty {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(translations.t("reminders.ended"))
                            .font(AppTypography.captionSemibold)
                            .foregroundStyle(AppPalette.mutedText)
                            .padding(.horizontal, 4)
                            .accessibilityAddTraits(.isHeader)
                        reminderCard(endedReminders)
                    }
                }
            }
        default:
            ProgressView()
                .frame(maxWidth: .infinity)
        }
    }

    private func reminderCard(_ items: [ReminderItem]) -> some View {
        VStack(spacing: 0) {
            ForEach(Array(items.enumerated()), id: \.element.id) { index, reminder in
                if index > 0 {
                    Divider()
                        .overlay(AppPalette.border)
                        .padding(.leading, 16)
                }
                reminderRow(reminder)
            }
        }
        .background(AppPalette.cardSurface, in: RoundedRectangle(cornerRadius: AppMetrics.controlCornerRadius, style: .continuous))
    }

    private var notificationsOffNotice: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 12) {
                Text(translations.t("reminders.notificationsOff"))
                    .font(AppTypography.subheadline)
                    .frame(maxWidth: .infinity, alignment: .leading)
                Button(translations.t("reminders.enableNotifications")) {
                    enableNotifications()
                }
                .buttonStyle(AppButtonStyle(variant: .tonal))
                .disabled(isEnablingNotifications || !networkStatus.isOnline)
            }
            if !networkStatus.isOnline {
                ConnectionRequiredNote()
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .background(AppPalette.cardSurface, in: RoundedRectangle(cornerRadius: AppMetrics.controlCornerRadius, style: .continuous))
    }

    private func reminderRow(_ reminder: ReminderItem) -> some View {
        let isPast = reminder.isPast
        let date = parseTaskInputDate(reminder.date) ?? Date()
        let schedule =
            reminder.recurrence.freq == "none"
            ? calendarTaskDateLabel(date, language: translations.language)
            : describeRecurrence(reminder.recurrence, date: date, translations: translations)
        let taskList = taskListsViewModel.taskLists.first { $0.id == reminder.taskListId }
        let stateLabel: String? = isPast ? translations.t("reminders.ended") : (reminder.enabled ? nil : translations.t("reminders.paused"))
        let accessibleLabel = ([reminder.time, reminder.text, schedule] + [taskList?.name, stateLabel].compactMap { $0 }).joined(
            separator: ", ")
        return HStack(spacing: 12) {
            Button {
                editTarget = .existing(reminder)
            } label: {
                HStack(alignment: .top, spacing: 12) {
                    Text(reminder.time)
                        .font(AppTypography.bodySemibold)
                        .monospacedDigit()
                        .foregroundStyle(Color.primary)
                        .fixedSize(horizontal: true, vertical: false)
                        .frame(minWidth: 54, alignment: .leading)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(reminder.text)
                            .font(AppTypography.subheadlineMedium)
                            .foregroundStyle(Color.primary)
                            .fixedSize(horizontal: false, vertical: true)
                        HStack(spacing: 8) {
                            Text(schedule)
                                .font(AppTypography.caption)
                                .foregroundStyle(AppPalette.mutedText)
                                .lineLimit(1)
                                .truncationMode(.tail)
                            if let taskList {
                                HStack(spacing: 6) {
                                    ListColorDot(background: taskList.background)
                                    Text(taskList.name)
                                        .font(AppTypography.caption)
                                        .foregroundStyle(AppPalette.mutedText)
                                        .lineLimit(1)
                                        .truncationMode(.tail)
                                }
                            }
                            if !reminder.enabled && !isPast {
                                Text(translations.t("reminders.paused"))
                                    .font(AppTypography.caption)
                                    .foregroundStyle(AppPalette.mutedText)
                            }
                        }
                    }
                }
                .frame(maxWidth: .infinity, minHeight: 56, alignment: .topLeading)
                .padding(.vertical, 12)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(accessibleLabel)
            Toggle(
                "\(reminder.text), \(translations.t("reminders.enabled"))",
                isOn: Binding(
                    get: { reminder.enabled && !isPast },
                    set: { enabled in
                        Firestore.firestore().collection("reminders").document(reminder.id)
                            .updateData(["enabled": enabled, "updatedAt": nowMillis()], completion: reportWriteFailure)
                        logAppEvent("reminder_toggle", ["enabled": enabled])
                    }
                )
            )
            .labelsHidden()
            .tint(AppPalette.toggleTint)
            .disabled(isPast)
            .opacity(isPast ? 0.5 : 1)
        }
        .padding(.horizontal, 16)
    }

    private func submit(target: ReminderEditTarget, values: ReminderValues) {
        guard let uid = currentUserId else { return }
        saveReminder(uid: uid, reminder: target.reminder, values: values)
        editTarget = nil
        if notificationsOff {
            enableNotifications()
        }
    }

    private func enableNotifications() {
        guard let uid = currentUserId, !isEnablingNotifications else { return }
        isEnablingNotifications = true
        errorMessage = nil
        Task { @MainActor in
            defer { isEnablingNotifications = false }
            if let messageKey = await enableNotificationPreference(uid: uid, preference: "notifyReminders") {
                errorMessage = translations.t(messageKey)
            }
        }
    }
}

private struct ReminderEditorSheet: View {
    @EnvironmentObject var translations: Translations
    let reminder: ReminderItem?
    let taskLists: [TaskListSummary]
    let onSubmit: (ReminderValues) -> Void
    let onDelete: () -> Void
    let onCancel: () -> Void
    @State private var text: String
    @State private var time: Date
    @State private var date: Date
    @State private var showsCalendar = false
    @State private var displayedMonth: Date
    @State private var preset: RepeatPreset
    @State private var customFreq: String
    @State private var interval: Int
    @State private var weekdays: Set<Int>
    @State private var monthlyBy: String
    @State private var taskListId: String
    @State private var showDeleteAlert = false

    init(
        reminder: ReminderItem?,
        draft: ReminderDraft? = nil,
        taskLists: [TaskListSummary],
        onSubmit: @escaping (ReminderValues) -> Void,
        onDelete: @escaping () -> Void,
        onCancel: @escaping () -> Void
    ) {
        self.reminder = reminder
        self.taskLists = taskLists
        self.onSubmit = onSubmit
        self.onDelete = onDelete
        self.onCancel = onCancel
        let initialDate = parseTaskInputDate(reminder?.date ?? draft?.date ?? "") ?? Date()
        let initialPreset = reminder.map { detectRepeatPreset($0.recurrence, date: initialDate) } ?? .none
        let custom =
            initialPreset == .custom
            ? reminder?.recurrence ?? .none
            : ReminderRecurrence(freq: "weekly", interval: 1, weekdays: [isoWeekday(of: initialDate)], monthlyBy: "day")
        _text = State(initialValue: reminder?.text ?? draft.map { truncateReminderText($0.text) } ?? "")
        let timeParts = (reminder?.time ?? "09:00").split(separator: ":").compactMap { Int($0) }
        _time = State(
            initialValue: currentGregorianCalendar().date(
                bySettingHour: timeParts.first ?? 9, minute: timeParts.last ?? 0, second: 0, of: Date()) ?? Date()
        )
        _date = State(initialValue: initialDate)
        _displayedMonth = State(initialValue: initialDate)
        _preset = State(initialValue: initialPreset)
        _customFreq = State(initialValue: custom.freq == "none" ? "weekly" : custom.freq)
        _interval = State(initialValue: custom.interval)
        _weekdays = State(initialValue: Set(custom.weekdays))
        _monthlyBy = State(initialValue: custom.monthlyBy)
        _taskListId = State(initialValue: taskLists.first { $0.id == reminder?.taskListId }?.id ?? "")
    }

    private var recurrence: ReminderRecurrence {
        guard preset == .custom else { return presetRecurrence(preset, date: date) }
        return ReminderRecurrence(
            freq: customFreq,
            interval: interval,
            weekdays: customFreq == "weekly" ? weekdays.sorted() : [],
            monthlyBy: customFreq == "monthly" ? monthlyBy : "day"
        )
    }

    private var values: ReminderValues {
        ReminderValues(
            text: text.trimmingCharacters(in: .whitespacesAndNewlines),
            date: formatTaskInputDate(date),
            time: String(
                format: "%02d:%02d", currentGregorianCalendar().component(.hour, from: time),
                currentGregorianCalendar().component(.minute, from: time)),
            recurrence: recurrence,
            taskListId: taskListId.isEmpty ? nil : taskListId
        )
    }

    private var isPast: Bool {
        isPastReminder(date: values.date, time: values.time, recurrence: values.recurrence)
    }

    private var dateLabel: String {
        translations.t(recurrence.freq == "none" ? "reminders.date" : "reminders.startDate")
    }

    private var canSubmit: Bool {
        !values.text.isEmpty && !isPast && (recurrence.freq != "weekly" || !recurrence.weekdays.isEmpty)
    }

    var body: some View {
        AppDialog(
            title: translations.t(reminder == nil ? "reminders.add" : "reminders.edit"),
            cancel: AppDialogAction(title: translations.t("common.cancel"), action: onCancel),
            confirm: AppDialogAction(
                title: translations.t(reminder == nil ? "common.add" : "taskList.save"),
                disabled: !canSubmit
            ) { onSubmit(values) }
        ) {
            VStack(alignment: .leading, spacing: 20) {
                TextField(
                    "",
                    text: $text,
                    prompt: Text(translations.t("reminders.textPlaceholder")).foregroundStyle(AppPalette.placeholder)
                )
                .accessibilityLabel(translations.t("reminders.textPlaceholder"))
                .onChange(of: text) { _, nextText in
                    if nextText.unicodeScalars.count > reminderTextMaxLength {
                        text = truncateReminderText(nextText)
                    }
                }
                .appField()

                VStack(alignment: .leading, spacing: 12) {
                    HStack(spacing: 8) {
                        DatePicker(translations.t("reminders.time"), selection: $time, displayedComponents: .hourAndMinute)
                            .labelsHidden()
                        menuPicker(label: translations.t("reminders.repeat.title"), selection: $preset, values: RepeatPreset.allCases) {
                            preset in
                            preset == .custom
                                ? translations.t("reminders.repeat.custom")
                                : describeRecurrence(presetRecurrence(preset, date: date), date: date, translations: translations)
                        }
                    }
                    if preset == .custom {
                        customFields
                    }
                    Button {
                        displayedMonth = date
                        showsCalendar.toggle()
                    } label: {
                        HStack(spacing: 8) {
                            Image(systemName: "calendar")
                                .accessibilityHidden(true)
                            Text(
                                recurrence.freq == "none"
                                    ? calendarTaskDateLabel(date, language: translations.language)
                                    : "\(dateLabel) \(calendarTaskDateLabel(date, language: translations.language))"
                            )
                            .foregroundStyle(Color.primary)
                        }
                        .appField()
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("\(dateLabel), \(calendarTaskDateLabel(date, language: translations.language))")
                    if showsCalendar {
                        MonthCalendarView(
                            displayedMonth: $displayedMonth,
                            selectedDate: date,
                            dotsByDateKey: reminderOccurrenceDots(anchor: date, recurrence: recurrence, month: displayedMonth),
                            dotAccessibilityLabel: translations.t("reminders.title"),
                            onSelect: { next in
                                guard let next else { return }
                                date = next
                                showsCalendar = false
                            }
                        )
                        .padding(.horizontal, 8)
                        .padding(.top, 8)
                        .padding(.bottom, 12)
                        .background(
                            AppPalette.pageBackground,
                            in: RoundedRectangle(cornerRadius: AppMetrics.sheetCalendarCornerRadius, style: .continuous)
                        )
                    }
                }

                VStack(alignment: .leading, spacing: 12) {
                    AppFormField(label: translations.t("reminders.addToTaskList")) {
                        TaskListMenu(
                            taskLists: taskLists,
                            selectedId: $taskListId,
                            placeholder: translations.t("reminders.addToTaskListNone"),
                            allowsNone: true
                        )
                        .accessibilityLabel(translations.t("reminders.addToTaskList"))
                    }
                    if isPast {
                        Text(translations.t("reminders.pastDateTime"))
                            .font(AppTypography.subheadline)
                            .foregroundStyle(AppPalette.mutedText)
                    }
                    if reminder != nil {
                        Button {
                            showDeleteAlert = true
                        } label: {
                            HStack(spacing: 8) {
                                Image(systemName: "trash")
                                    .accessibilityHidden(true)
                                Text(translations.t("reminders.delete"))
                            }
                        }
                        .buttonStyle(AppButtonStyle(variant: .ghost))
                        .padding(.leading, -12)
                    }
                }
            }
        }
        .alert(translations.t("reminders.deleteConfirm.title"), isPresented: $showDeleteAlert) {
            Button(translations.t("reminders.delete"), role: .destructive, action: onDelete)
            Button(translations.t("common.cancel"), role: .cancel) {}
        } message: {
            Text(translations.t("reminders.deleteConfirm.message"))
        }
    }

    private var customFields: some View {
        VStack(alignment: .leading, spacing: 12) {
            AppFormField(label: translations.t("reminders.repeat.interval")) {
                HStack(spacing: 8) {
                    menuPicker(label: translations.t("reminders.repeat.interval"), selection: $interval, values: reminderIntervals) {
                        String($0)
                    }
                    menuPicker(label: translations.t("reminders.repeat.title"), selection: $customFreq, values: customRepeatFreqs) {
                        translations.t(repeatUnitKeys[$0] ?? "")
                    }
                }
            }
            if customFreq == "weekly" {
                weekdayButtons
            }
            if customFreq == "monthly" {
                menuPicker(label: translations.t("reminders.repeat.title"), selection: $monthlyBy, values: ["day", "weekday"]) {
                    $0 == "day"
                        ? translations.t("reminders.repeat.dayOfMonth", ["day": String(dayOfMonth(date))])
                        : nthWeekdayLabel(date: date, translations: translations)
                }
            }
        }
    }

    private func menuPicker<Value: Hashable>(
        label: String,
        selection: Binding<Value>,
        values: [Value],
        title: @escaping (Value) -> String
    ) -> some View {
        Picker(label, selection: selection) {
            ForEach(values, id: \.self) { value in
                Text(title(value)).tag(value)
            }
        }
        .pickerStyle(.menu)
        .frame(maxWidth: .infinity, alignment: .leading)
        .appField()
        .accessibilityLabel(label)
    }

    private var weekdayButtons: some View {
        let language = translations.language
        return LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 7), spacing: 8) {
            ForEach(reminderWeekdayOrder(language: language), id: \.self) { weekday in
                let isSelected = weekdays.contains(weekday)
                Button {
                    if isSelected {
                        weekdays.remove(weekday)
                    } else {
                        weekdays.insert(weekday)
                    }
                } label: {
                    Text(reminderWeekdaySymbol(weekday, language: language, short: true))
                }
                .buttonStyle(
                    AppButtonStyle(variant: isSelected ? .primary : .tonal, fullWidth: true, horizontalPadding: 0)
                )
                .accessibilityLabel(reminderWeekdaySymbol(weekday, language: language, short: false))
                .accessibilityAddTraits(isSelected ? [.isSelected] : [])
            }
        }
    }
}

private struct CalendarScreenView: View {
    @EnvironmentObject var translations: Translations
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let currentUserId: String?
    var showsBackButton = true
    var defaultTaskListId: String? = nil
    var onOpenTaskList: ((String) -> Void)? = nil
    @StateObject private var viewModel = CalendarViewModel()
    @EnvironmentObject private var settingsViewModel: SettingsViewModel
    @ObservedObject private var autoSortOverrides = AutoSortOverrideStore.shared

    private var calendarTasks: [CalendarTask] { viewModel.calendarTasks }

    private var autoSort: Bool {
        autoSortOverrides.value(for: currentUserId, fallback: settingsViewModel.settings?.autoSort ?? true)
    }

    private var calendarErrorBinding: Binding<String?> {
        Binding(
            get: { viewModel.calendarError },
            set: { if $0 == nil { viewModel.clearError() } }
        )
    }

    @State private var displayedMonth: Date = {
        let cal = currentGregorianCalendar()
        return cal.date(from: cal.dateComponents([.year, .month], from: Date())) ?? Date()
    }()
    @State private var selectedDate: Date?
    @State private var addSheetRequest: CalendarAddSheetRequest?
    @State private var editingTask: CalendarTask?
    @State private var reminderNotificationError: String?
    @State private var contentWidth: CGFloat = 0

    private var calendar: Calendar {
        currentGregorianCalendar(locale: Locale(identifier: localeIdentifier(for: translations.language)))
    }

    private var currentMonthKey: String {
        let components = calendar.dateComponents([.year, .month], from: displayedMonth)
        guard let year = components.year, let month = components.month else { return "" }
        return String(format: "%04d-%02d", year, month)
    }

    private var tasksInMonth: [CalendarTask] {
        calendarTasks.filter { $0.date.isEmpty || $0.date.hasPrefix(currentMonthKey) }
    }

    private var usesSplitLayout: Bool {
        !showsBackButton && contentWidth >= 640
    }

    private func dotColorsByDate(for tasks: [CalendarTask]) -> [String: [String?]] {
        var result: [String: [String?]] = [:]
        for task in tasks where !task.date.isEmpty {
            var colors = result[task.date] ?? []
            let color = task.taskListBackground
            if !colors.contains(color) && colors.count < 3 {
                colors.append(color)
            }
            result[task.date] = colors
        }
        return result
    }

    var body: some View {
        calendarContent
            .onAppear {
                viewModel.bind(uid: currentUserId)
            }
            .onChange(of: currentUserId) { _, nextUid in
                viewModel.bind(uid: nextUid)
            }
            .sheet(item: $addSheetRequest) { request in
                CalendarTaskSheet(
                    mode: .add,
                    taskLists: viewModel.taskLists,
                    initialTaskListId: defaultTaskListId ?? viewModel.taskLists.first?.id,
                    initialText: "",
                    initialPinned: false,
                    initialDate: request.date,
                    errorMessage: calendarErrorBinding,
                    onSubmit: { taskListId, text, pinned, dateStr, onSuccess, onFailure in
                        triggerLightImpact()
                        viewModel.addTask(
                            taskListId: taskListId,
                            rawText: text,
                            dateStr: dateStr,
                            pinned: pinned,
                            taskInsertPosition: settingsViewModel.taskInsertPosition,
                            autoSort: autoSort,
                            translations: translations,
                            onSuccess: onSuccess,
                            onFailure: onFailure
                        )
                    }
                )
            }
            .sheet(item: $editingTask) { task in
                CalendarTaskSheet(
                    mode: .edit,
                    taskLists: viewModel.taskLists,
                    initialTaskListId: task.taskListId,
                    initialText: task.text,
                    initialPinned: task.pinned,
                    initialDate: parseTaskInputDate(task.date),
                    errorMessage: calendarErrorBinding,
                    onSubmit: { taskListId, text, pinned, dateStr, onSuccess, onFailure in
                        triggerLightImpact()
                        viewModel.saveTask(
                            task,
                            taskListId: taskListId,
                            rawText: text,
                            pinned: pinned,
                            dateStr: dateStr,
                            taskInsertPosition: settingsViewModel.taskInsertPosition,
                            autoSort: autoSort,
                            translations: translations,
                            onSuccess: onSuccess,
                            onFailure: onFailure
                        )
                    },
                    onSubmitReminder: currentUserId == nil ? nil : { submitReminder($0) }
                )
            }
            .reminderNotificationAlert($reminderNotificationError)
    }

    private func submitReminder(_ values: ReminderValues) {
        guard let uid = currentUserId else { return }
        saveReminder(uid: uid, reminder: nil, values: values)
        editingTask = nil
        guard settingsViewModel.settings.map({ !$0.notifyReminders }) ?? false else { return }
        Task { @MainActor in
            if let messageKey = await enableNotificationPreference(uid: uid, preference: "notifyReminders") {
                reminderNotificationError = translations.t(messageKey)
            }
        }
    }

    private func groupCalendarTasks(_ monthlyTasks: [CalendarTask]) -> (
        pinned: [CalendarTask],
        dateGroups: [CalendarDateGroup],
        undated: [CalendarTask]
    ) {
        var pinned: [CalendarTask] = []
        var dateOrder: [String] = []
        var groupedByDate: [String: (label: String, tasks: [CalendarTask])] = [:]
        var undated: [CalendarTask] = []
        for task in monthlyTasks {
            if task.pinned {
                pinned.append(task)
            } else if let dateValue = task.dateValue {
                if groupedByDate[task.date] == nil {
                    dateOrder.append(task.date)
                    groupedByDate[task.date] = (
                        label: calendarTaskDateLabel(dateValue, language: translations.language),
                        tasks: [task]
                    )
                } else {
                    groupedByDate[task.date]?.tasks.append(task)
                }
            } else {
                undated.append(task)
            }
        }
        let dateGroups = dateOrder.compactMap { key in
            groupedByDate[key].map { CalendarDateGroup(id: key, label: $0.label, tasks: $0.tasks) }
        }
        return (pinned, dateGroups, undated)
    }

    private var calendarContent: some View {
        let monthlyTasks = tasksInMonth
        let grouped = groupCalendarTasks(monthlyTasks)
        let colorsByDate = dotColorsByDate(for: monthlyTasks)

        return VStack(spacing: 0) {
            ScrollViewReader { proxy in
                Group {
                    if usesSplitLayout {
                        VStack(alignment: .leading, spacing: 16) {
                            AppPageTitle(title: translations.t("app.calendar"))
                            HStack(alignment: .top, spacing: 48) {
                                calendarAside(colorsByDate: colorsByDate)
                                    .frame(minWidth: 288, maxWidth: 416)
                                ScrollView {
                                    taskList(
                                        isEmpty: monthlyTasks.isEmpty,
                                        pinnedTasks: grouped.pinned,
                                        dateGroups: grouped.dateGroups,
                                        undatedTasks: grouped.undated
                                    )
                                    .padding(.bottom, 48)
                                }
                                .scrollIndicators(.hidden)
                            }
                        }
                        .padding(.top, AppMetrics.regularPageTopPadding)
                        .padding(.horizontal, AppMetrics.regularPageHorizontalPadding)
                        .frame(maxWidth: 1152)
                        .frame(maxWidth: .infinity)
                    } else {
                        let horizontalPadding = showsBackButton ? AppMetrics.pageHorizontalPadding : AppMetrics.regularPageHorizontalPadding
                        let contentMaxWidth = showsBackButton ? .infinity : AppMetrics.settingsMaxWidth
                        VStack(spacing: 0) {
                            VStack(alignment: .leading, spacing: 12) {
                                if !showsBackButton {
                                    AppPageTitle(title: translations.t("app.calendar"))
                                        .padding(.bottom, -4)
                                }
                                calendarAside(colorsByDate: colorsByDate)
                            }
                            .padding(.top, showsBackButton ? 0 : AppMetrics.regularPageTopPadding)
                            .padding(.horizontal, horizontalPadding)
                            .padding(.bottom, 8)
                            .frame(maxWidth: contentMaxWidth)
                            .frame(maxWidth: .infinity)
                            ScrollView {
                                taskList(
                                    isEmpty: monthlyTasks.isEmpty,
                                    pinnedTasks: grouped.pinned,
                                    dateGroups: grouped.dateGroups,
                                    undatedTasks: grouped.undated
                                )
                                .padding(.top, 4)
                                .padding(.horizontal, horizontalPadding)
                                .padding(.bottom, 24)
                                .frame(maxWidth: contentMaxWidth)
                                .frame(maxWidth: .infinity)
                            }
                        }
                    }
                }
                .onChange(of: selectedDate) { _, date in
                    guard let date else { return }
                    let key = formatTaskInputDate(date)
                    let target =
                        monthlyTasks.first(where: { !$0.pinned && $0.date == key })
                        ?? monthlyTasks.first(where: { $0.date == key })
                    if let target {
                        withAnimation(reduceMotion ? .none : .default) {
                            proxy.scrollTo(target.id, anchor: .center)
                        }
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .onGeometryChange(for: CGFloat.self) { proxy in
            proxy.size.width
        } action: { width in
            contentWidth = width
        }
        .background(AppPalette.pageBackground.ignoresSafeArea())
        .navigationTitle(translations.t("app.calendar"))
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(showsBackButton ? .visible : .hidden, for: .navigationBar)
    }

    private func calendarAside(colorsByDate: [String: [String?]]) -> some View {
        VStack(spacing: 8) {
            MonthCalendarView(
                displayedMonth: $displayedMonth,
                selectedDate: selectedDate,
                dotsByDateKey: colorsByDate,
                onSelect: { date in selectedDate = date },
                onMonthChange: { _ in selectedDate = nil }
            )

            Button {
                viewModel.clearError()
                addSheetRequest = CalendarAddSheetRequest(date: selectedDate ?? Date())
            } label: {
                HStack(spacing: 8) {
                    Image(systemName: "plus")
                        .accessibilityHidden(true)
                        .font(.system(size: 17, weight: .semibold))
                    if let selectedDate {
                        Text("\(calendarTaskDateLabel(selectedDate, language: translations.language)) · \(translations.t("a11y.addTask"))")
                    } else {
                        Text(translations.t("a11y.addTask"))
                    }
                }
            }
            .buttonStyle(AppButtonStyle(variant: .tonal, fullWidth: true))
            .accessibilityLabel(translations.t("a11y.addTask"))
            .accessibilityValue(selectedDate.map { calendarTaskDateLabel($0, language: translations.language) } ?? "")
        }
    }

    private func calendarGroupHeader(_ title: String, isFirst: Bool) -> some View {
        Text(title)
            .font(AppTypography.captionSemibold)
            .foregroundStyle(AppPalette.subtleText)
            .padding(.leading, CalendarTaskRowMetrics.sideColumnWidth)
            .padding(.top, isFirst ? 4 : 16)
            .padding(.bottom, 4)
            .accessibilityAddTraits(.isHeader)
    }

    private func calendarRow(_ task: CalendarTask, showDate: Bool) -> some View {
        CalendarTaskRow(
            task: task,
            showDate: showDate,
            isHighlighted: selectedDate.map { formatTaskInputDate($0) == task.date && !task.date.isEmpty } ?? false,
            onSelectDate: {
                if let dateValue = task.dateValue {
                    selectedDate = dateValue
                }
            },
            onOpenTaskList: { onOpenTaskList?(task.taskListId) },
            onToggleComplete: {
                viewModel.completeTask(
                    task,
                    autoSort: autoSort,
                    translations: translations,
                    animated: !reduceMotion
                )
            },
            onOpenActions: {
                viewModel.clearError()
                editingTask = task
            }
        )
        .id(task.id)
        .transition(reduceMotion ? .identity : .opacity)
    }

    @ViewBuilder
    private func taskList(
        isEmpty: Bool,
        pinnedTasks: [CalendarTask],
        dateGroups: [CalendarDateGroup],
        undatedTasks: [CalendarTask]
    ) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            if let calendarError = viewModel.calendarError, addSheetRequest == nil, editingTask == nil {
                AppAlert(message: calendarError)
                    .padding(.bottom, 8)
            }
            if viewModel.status == .loading && viewModel.taskLists.isEmpty {
                TaskLoadingPlaceholder()
            } else if viewModel.status == .error && viewModel.taskLists.isEmpty {
                AppAlert(message: translations.t("app.loadError"))
            } else if isEmpty {
                TaskStateNotice(
                    icon: "calendar",
                    titleKey: viewModel.taskLists.isEmpty ? "app.emptyState" : "app.calendarNoDatedTasks",
                    hintKey: viewModel.taskLists.isEmpty ? "app.emptyStateHint" : "app.calendarEmptyHint"
                )
            } else {
                if !pinnedTasks.isEmpty {
                    calendarGroupHeader(translations.t("pages.tasklist.pinned"), isFirst: true)
                    ForEach(pinnedTasks) { task in
                        calendarRow(task, showDate: true)
                    }
                }
                ForEach(Array(dateGroups.enumerated()), id: \.element.id) { index, group in
                    calendarGroupHeader(group.label, isFirst: pinnedTasks.isEmpty && index == 0)
                    ForEach(group.tasks) { task in
                        calendarRow(task, showDate: false)
                    }
                }
                if !undatedTasks.isEmpty {
                    calendarGroupHeader(translations.t("pages.tasklist.noDate"), isFirst: pinnedTasks.isEmpty && dateGroups.isEmpty)
                    ForEach(undatedTasks) { task in
                        calendarRow(task, showDate: false)
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

@MainActor private func colorLabel(_ hex: String?, translations: Translations) -> String {
    switch hex {
    case nil: return translations.t("taskList.backgroundNoneShort")
    case "#F87171": return translations.t("taskList.colorRed")
    case "#FBBF24": return translations.t("taskList.colorYellow")
    case "#34D399": return translations.t("taskList.colorGreen")
    case "#38BDF8": return translations.t("taskList.colorBlue")
    case "#818CF8": return translations.t("taskList.colorIndigo")
    case "#A78BFA": return translations.t("taskList.colorPurple")
    default: return translations.t("taskList.colorCustom")
    }
}

private func warmUpStartupData(db: Firestore) {
    guard let uid = Auth.auth().currentUser?.uid else {
        return
    }
    Task(priority: .userInitiated) {
        _ = try? await db.collection("settings").document(uid).getDocument(source: .cache)
    }
}

@MainActor
private enum SharedNotificationRegistration {
    private static let deviceIdKey = "lightlist.notificationDeviceId"
    private static var apnsWaiters: [UUID: CheckedContinuation<Void, Error>] = [:]
    private static var apnsTimeoutTask: Task<Void, Never>?
    private static let tokenOwnerKey = "lightlist.notificationTokenOwnerUid"
    private static var staleTokenReleaseTask: Task<Void, Error>?

    static func releaseStaleToken() async throws {
        if let staleTokenReleaseTask {
            try await staleTokenReleaseTask.value
            return
        }
        guard let ownerUid = UserDefaults.standard.string(forKey: tokenOwnerKey),
            ownerUid != Auth.auth().currentUser?.uid
        else { return }
        let task = Task { @MainActor in
            defer { staleTokenReleaseTask = nil }
            try await Messaging.messaging().deleteToken()
            UserDefaults.standard.removeObject(forKey: tokenOwnerKey)
        }
        staleTokenReleaseTask = task
        try await task.value
    }

    private static func waitForAPNsRegistration() async throws {
        if Messaging.messaging().apnsToken != nil { return }
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
            apnsWaiters[UUID()] = continuation
            guard apnsWaiters.count == 1 else { return }
            apnsTimeoutTask = Task {
                do {
                    try await Task.sleep(nanoseconds: 15_000_000_000)
                } catch {
                    return
                }
                completeAPNsRegistration(error: NSError(domain: "LightlistNotifications", code: 2))
            }
            UIApplication.shared.registerForRemoteNotifications()
        }
    }

    static func completeAPNsRegistration(error: Error? = nil) {
        apnsTimeoutTask?.cancel()
        apnsTimeoutTask = nil
        let waiters = apnsWaiters.values
        apnsWaiters = [:]
        for waiter in waiters {
            if let error {
                waiter.resume(throwing: error)
            } else {
                waiter.resume()
            }
        }
    }

    private static func registrationToken(uid: String) async throws -> String {
        try await releaseStaleToken()
        try await waitForAPNsRegistration()
        let token = try await fetchRegistrationToken()
        guard Auth.auth().currentUser?.uid == uid else { throw CancellationError() }
        UserDefaults.standard.set(uid, forKey: tokenOwnerKey)
        return token
    }

    private static func fetchRegistrationToken() async throws -> String {
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<String, Error>) in
            Messaging.messaging().token { token, error in
                if let error {
                    continuation.resume(throwing: error)
                } else if let token {
                    continuation.resume(returning: token)
                } else {
                    continuation.resume(throwing: NSError(domain: "LightlistNotifications", code: 1))
                }
            }
        }
    }

    private static var deviceId: String {
        if let value = UserDefaults.standard.string(forKey: deviceIdKey) {
            return value
        }
        let value = UUID().uuidString.lowercased()
        UserDefaults.standard.set(value, forKey: deviceIdKey)
        return value
    }

    static func registeredToken(in snapshot: DocumentSnapshot?) -> String? {
        guard let deviceId = UserDefaults.standard.string(forKey: deviceIdKey),
            let devices = snapshot?.data()?["notificationDevices"] as? [String: Any],
            let device = devices[deviceId] as? [String: Any]
        else { return nil }
        return device["token"] as? String
    }

    private static func isAuthorized() async -> Bool {
        switch await UNUserNotificationCenter.current().notificationSettings().authorizationStatus {
        case .authorized, .provisional, .ephemeral:
            return true
        default:
            return false
        }
    }

    enum EnableResult {
        case enabled
        case permissionDenied
        case unavailable
    }

    static func requestPermissionAndEnable(uid: String, preference: String) async throws -> EnableResult {
        let center = UNUserNotificationCenter.current()
        let token: String
        do {
            let authorized: Bool
            if await center.notificationSettings().authorizationStatus == .notDetermined {
                authorized = try await center.requestAuthorization(options: [.alert, .sound, .badge])
            } else {
                authorized = await isAuthorized()
            }
            guard authorized else { return .permissionDenied }
            token = try await registrationToken(uid: uid)
        } catch {
            return .unavailable
        }
        try await saveDevice(uid: uid, token: token, enablePreference: preference)
        return .enabled
    }

    static func refresh(uid: String, registeredToken: String?) async {
        do {
            guard await isAuthorized() else { return }
            let token = try await registrationToken(uid: uid)
            guard token != registeredToken else { return }
            try await saveDevice(uid: uid, token: token, enablePreference: nil)
        } catch {
            return
        }
    }

    static func refreshFromCache(uid: String) async {
        guard
            let settings = try? await Firestore.firestore().collection("settings").document(uid)
                .getDocument(source: .cache),
            settings.data()?["notifySharedListUpdates"] as? Bool == true
                || settings.data()?["notifyReminders"] as? Bool == true
        else { return }
        await refresh(uid: uid, registeredToken: registeredToken(in: settings))
    }

    private static func saveDevice(uid: String, token: String, enablePreference: String?) async throws {
        guard Auth.auth().currentUser?.uid == uid else { throw CancellationError() }
        try Task.checkCancellation()
        var fields: [String: Any] = [
            "notificationDevices.\(deviceId)": [
                "token": token,
                "platform": "ios",
                "updatedAt": nowMillis(),
            ]
        ]
        if let enablePreference {
            fields[enablePreference] = true
            fields["updatedAt"] = nowMillis()
        }
        try await Firestore.firestore().collection("settings").document(uid).updateData(fields)
    }

    @MainActor
    private static func removeDeviceRecord(uid: String, deviceId: String, registered: Bool) async {
        guard registered else { return }
        let removal: [String: Any] = ["notificationDevices.\(deviceId)": FieldValue.delete()]
        try? await Firestore.firestore().collection("settings").document(uid).updateData(removal)
    }

    @MainActor
    private static func deleteRegistrationToken() async {
        if (try? await Messaging.messaging().deleteToken()) != nil {
            UserDefaults.standard.removeObject(forKey: tokenOwnerKey)
        }
    }

    static func removeCurrentDevice(uid: String, isOnline: Bool) async {
        guard let deviceId = UserDefaults.standard.string(forKey: deviceIdKey) else { return }
        let reference = Firestore.firestore().collection("settings").document(uid)
        let registered = registeredToken(in: try? await reference.getDocument(source: .cache)) != nil
        let removal: [String: Any] = ["notificationDevices.\(deviceId)": FieldValue.delete()]
        guard isOnline else {
            if registered {
                reference.updateData(removal) { _ in }
            }
            return
        }
        let needsTokenDeletion = registered || UserDefaults.standard.string(forKey: tokenOwnerKey) != nil
        _ = await withCheckedContinuation { (continuation: CheckedContinuation<Bool, Never>) in
            let check = PendingWritesCheck(continuation)
            Task { @MainActor in
                async let record: Void = removeDeviceRecord(uid: uid, deviceId: deviceId, registered: registered)
                if needsTokenDeletion {
                    await deleteRegistrationToken()
                }
                await record
                check.finish(false)
            }
            Task { @MainActor in
                try? await Task.sleep(nanoseconds: 3_000_000_000)
                check.finish(true)
            }
        }
    }
}

@MainActor
private func enableNotificationPreference(uid: String, preference: String) async -> String? {
    do {
        switch try await SharedNotificationRegistration.requestPermissionAndEnable(uid: uid, preference: preference) {
        case .enabled:
            return nil
        case .permissionDenied:
            return "settings.notifications.permissionDenied"
        case .unavailable:
            return "settings.notifications.unavailable"
        }
    } catch {
        return "auth.error.general"
    }
}

private func disabledNotificationFields(key: String, settings: SettingsViewModel.Settings) -> [String: Any] {
    let otherEnabled = key == "notifyReminders" ? settings.notifySharedListUpdates : settings.notifyReminders
    var fields: [String: Any] = [key: false]
    if !otherEnabled {
        // setData(merge:) は空の map で既存の端末を消さないため、field ごと削除する
        fields["notificationDevices"] = FieldValue.delete()
    }
    return fields
}

@MainActor
private final class LightlistAppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate, MessagingDelegate {
    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
    ) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        Messaging.messaging().delegate = self
        return true
    }

    func application(
        _ application: UIApplication,
        didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data
    ) {
        Messaging.messaging().apnsToken = deviceToken
        SharedNotificationRegistration.completeAPNsRegistration()
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        SharedNotificationRegistration.completeAPNsRegistration(error: error)
    }

    func messaging(_ messaging: Messaging, didReceiveRegistrationToken fcmToken: String?) {
        guard fcmToken != nil, let uid = Auth.auth().currentUser?.uid else { return }
        Task { await SharedNotificationRegistration.refreshFromCache(uid: uid) }
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        completionHandler([.banner, .list, .sound, .badge])
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        let userInfo = response.notification.request.content.userInfo
        if let taskListId = userInfo["taskListId"] as? String, isSafeId(taskListId) {
            SharedNotificationNavigation.pending = .taskList(taskListId)
            NotificationCenter.default.post(name: .lightlistOpenTaskList, object: taskListId)
        } else if userInfo["reminderId"] is String {
            SharedNotificationNavigation.pending = .reminders
            NotificationCenter.default.post(name: .lightlistOpenReminders, object: nil)
        }
        completionHandler()
    }
}

private extension Notification.Name {
    static let lightlistOpenTaskList = Notification.Name("lightlist.openTaskList")
    static let lightlistOpenReminders = Notification.Name("lightlist.openReminders")
}

@MainActor
private enum SharedNotificationNavigation {
    enum Target {
        case taskList(String)
        case reminders
    }

    // RootView の表示前に通知がタップされた場合の遷移先
    static var pending: Target?
}

@main
struct LightlistApp: App {
    @UIApplicationDelegateAdaptor(LightlistAppDelegate.self) private var appDelegate
    @State private var pendingDeepLink: PendingDeepLink?

    init() {
        FirebaseApp.configure()
        let firestore = Firestore.firestore()
        let firestoreSettings = firestore.settings
        firestoreSettings.cacheSettings = PersistentCacheSettings(sizeBytes: NSNumber(value: FirestoreCacheSizeUnlimited))
        firestore.settings = firestoreSettings
        // 永続化済みの currentUser で、認証の確定と初回描画を待たずに一覧の購読を始める
        TaskListsSource.shared.bind(uid: Auth.auth().currentUser?.uid)
        warmUpStartupData(db: firestore)
        if let titleFont = UIFont(name: "GenInterfaceJP-SemiBold", size: 17) {
            UINavigationBar.appearance().titleTextAttributes = [
                .font: UIFontMetrics(forTextStyle: .headline).scaledFont(for: titleFont)
            ]
        }
        _ = Auth.auth().addStateDidChangeListener { _, user in
            Crashlytics.crashlytics().setUserID(user?.uid ?? "")
        }
    }

    var body: some Scene {
        WindowGroup {
            RootView(pendingDeepLink: $pendingDeepLink)
                .onOpenURL { url in
                    pendingDeepLink = parseDeepLink(url)
                }
        }
    }
}
