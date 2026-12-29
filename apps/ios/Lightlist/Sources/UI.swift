import CoreImage.CIFilterBuiltins
import Foundation
import SwiftUI
import UIKit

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

enum AppPalette {
    static let brandGradient = LinearGradient(
        stops: [
            .init(color: dynamicColor(0xE5E7EB, 0xE5E7EB), location: 0),
            .init(color: dynamicColor(0x9CA3AF, 0x9CA3AF), location: 0.45),
            .init(color: dynamicColor(0x374151, 0x374151), location: 1),
        ],
        startPoint: UnitPoint(x: 28.0 / 640, y: -12.0 / 640),
        endPoint: UnitPoint(x: 598.0 / 640, y: 658.0 / 640)
    )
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
    static let destructive = dynamicColor(0xDC2626, 0xDC2626)
}

enum AppMetrics {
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

enum AppTypography {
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

enum AppButtonVariant {
    case primary
    case secondary
    case tonal
    case ghost
    case danger
    case destructive
}

enum AppMotion {
    static let pressIn = Animation.easeOut(duration: 0.08)
    static let release = Animation.spring(response: 0.32, dampingFraction: 0.55)
    static let taskEnter = Animation.timingCurve(0.22, 1, 0.36, 1, duration: 0.24)

    static func press(_ isPressed: Bool, reduceMotion: Bool) -> Animation? {
        reduceMotion ? nil : (isPressed ? pressIn : release)
    }
}

struct CompletionPressStyle: ButtonStyle {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed && !reduceMotion ? 0.78 : 1)
            .animation(AppMotion.press(configuration.isPressed, reduceMotion: reduceMotion), value: configuration.isPressed)
    }
}

struct CompletionRipple: View {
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

private nonisolated struct CompletionCheckShape: Shape {
    var layoutDirectionBehavior: LayoutDirectionBehavior { .fixed }

    func path(in rect: CGRect) -> Path {
        let scale = rect.width / 20
        var path = Path()
        path.move(to: CGPoint(x: 5.75 * scale, y: 10.4 * scale))
        path.addLine(to: CGPoint(x: 8.7 * scale, y: 13.3 * scale))
        path.addLine(to: CGPoint(x: 14.25 * scale, y: 7.1 * scale))
        return path
    }
}

struct CompletionCircle: View {
    let completed: Bool
    let color: Color
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ZStack {
            CompletionRipple(completed: completed, reduceMotion: reduceMotion)
            Circle()
                .strokeBorder(color, lineWidth: completed ? 0 : 1.5)
                .background(
                    Circle()
                        .fill(completed ? color : Color.clear)
                        .scaleEffect(completed ? 1.0 : 0.4)
                )
                .animation(reduceMotion ? nil : .spring(response: 0.3, dampingFraction: 0.65), value: completed)
            CompletionCheckShape()
                .trim(from: 0, to: completed ? 1 : 0)
                .stroke(AppPalette.onPrimary, style: StrokeStyle(lineWidth: 2, lineCap: .round, lineJoin: .round))
                .opacity(completed ? 1 : 0)
                .animation(reduceMotion ? nil : .easeOut(duration: completed ? 0.22 : 0.12), value: completed)
        }
        .frame(width: TaskListDetailMetrics.completionDotSize, height: TaskListDetailMetrics.completionDotSize)
    }
}

struct RemainingCountText: View {
    let count: Int
    @EnvironmentObject private var translations: Translations
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        Text(remainingCountLabel(count, translations: translations))
            .lineLimit(1)
            .contentTransition(reduceMotion ? .identity : .numericText(value: Double(count)))
            .animation(reduceMotion ? nil : .snappy(duration: 0.32), value: count)
    }
}

@MainActor func remainingCountLabel(_ count: Int, translations: Translations) -> String {
    let isOne = count == 1 || (count == 0 && ["fr", "pt-BR"].contains(translations.language))
    let pluralKey = isOne ? "taskList.remainingCount_one" : "taskList.remainingCount_other"
    let vars = ["count": "\(count)"]
    let plural = translations.t(pluralKey, vars)
    return plural != pluralKey ? plural : translations.t("taskList.remainingCount", vars)
}

struct StrikethroughText: View {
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

struct TaskStateNotice: View {
    @EnvironmentObject var translations: Translations
    let icon: String
    let titleKey: String
    var hintKey: String? = nil
    var color: Color = AppPalette.mutedText

    var body: some View {
        VStack(spacing: 8) {
            Image(systemName: icon)
                .appIconFont(size: 24, weight: .regular)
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

struct AllTasksCompletedNotice: View {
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

struct TaskLoadingPlaceholder: View {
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

struct AppButtonStyle: ButtonStyle {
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
                    shape.strokeBorder(AppPalette.inputBorder, lineWidth: 1)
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
        case .destructive: return .white
        }
    }

    private func backgroundColor(isPressed: Bool) -> Color {
        switch variant {
        case .primary: return AppPalette.primary.opacity(isPressed ? 0.88 : 1)
        case .secondary: return isPressed ? AppPalette.pageBackground : AppPalette.cardSurface
        case .tonal: return isPressed ? AppPalette.rowActive.opacity(1.6) : AppPalette.rowActive
        case .ghost, .danger: return isPressed ? AppPalette.rowHover : .clear
        case .destructive: return AppPalette.destructive.opacity(isPressed ? 0.88 : 1)
        }
    }
}

// iPad のサイドバー開閉は標準の Control-Command-S でも操作できるようにする
struct SidebarToggleButton: View {
    let isSidebarVisible: Bool
    let action: () -> Void
    @EnvironmentObject private var translations: Translations

    var body: some View {
        Button(action: action) {
            Image(systemName: "sidebar.leading")
                .appIconFont(size: SidebarMetrics.iconSize, weight: .medium)
                .foregroundStyle(AppPalette.mutedText)
        }
        .buttonStyle(AppIconButtonStyle(size: SidebarMetrics.rowHeight))
        .accessibilityLabel(translations.t(isSidebarVisible ? "app.sidebarHide" : "app.sidebarShow"))
        .keyboardShortcut("s", modifiers: [.control, .command])
    }
}

struct SidebarShowButton: View {
    let action: () -> Void

    var body: some View {
        SidebarToggleButton(isSidebarVisible: false, action: action)
            .padding(.leading, SidebarMetrics.padding)
            .padding(.top, SidebarMetrics.padding)
    }
}

struct AppIconButtonStyle: ButtonStyle {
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

struct AppFieldModifier: ViewModifier {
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
                    .strokeBorder(AppPalette.inputBorder, lineWidth: 1)
            }
            .contentShape(Rectangle())
    }
}

extension View {
    func appField(monospaced: Bool = false) -> some View {
        modifier(AppFieldModifier(monospaced: monospaced))
    }
}

struct AppFormField<Content: View>: View {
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
                    .announcesMessage(error)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

extension View {
    func announcesMessage(_ message: String) -> some View {
        onAppear { announce(message) }
            .onChange(of: message) { _, message in
                announce(message)
            }
    }
}

// 操作の直後はフォーカス先の読み上げと重なるため、打ち消されない優先度で伝える
@MainActor func announce(_ message: String) {
    var announcement = AttributedString(message)
    announcement.accessibilitySpeechAnnouncementPriority = .high
    AccessibilityNotification.Announcement(announcement).post()
}

enum AppAlertVariant {
    case error
    case success
}

struct AppAlert: View {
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
            .announcesMessage(message)
    }

    private static let errorForeground = dynamicColor(0x7F1D1D, 0xFEE2E2)
    private static let successForeground = dynamicColor(0x064E3B, 0xD1FAE5)
    private static let errorBackground = dynamicColor(0xFEF2F2, 0x7F1D1D, darkOpacity: 0.2)
    private static let successBackground = dynamicColor(0xECFDF5, 0x064E3B, darkOpacity: 0.2)
    private static let errorBorder = dynamicColor(0xFECACA, 0x7F1D1D, darkOpacity: 0.4)
    private static let successBorder = dynamicColor(0xA7F3D0, 0x064E3B, darkOpacity: 0.4)

    private var foregroundColor: Color {
        variant == .error ? Self.errorForeground : Self.successForeground
    }

    private var backgroundColor: Color {
        variant == .error ? Self.errorBackground : Self.successBackground
    }

    private var borderColor: Color {
        variant == .error ? Self.errorBorder : Self.successBorder
    }
}

struct AppDialogAction {
    let title: String
    var disabled = false
    var variant = AppButtonVariant.primary
    let action: () -> Void
}

struct AppDialog<Content: View>: View {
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
                    .buttonStyle(AppButtonStyle(variant: confirm.variant, fullWidth: true))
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

struct FittedSheetModifier: ViewModifier {
    @State private var contentHeight: CGFloat = 320

    func body(content: Content) -> some View {
        ScrollView {
            content
                .fixedSize(horizontal: false, vertical: true)
                .onGeometryChange(for: CGFloat.self) { proxy in
                    proxy.size.height
                } action: { height in
                    contentHeight = height
                }
        }
        .scrollBounceBehavior(.basedOnSize)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .background(AppPalette.cardSurface.ignoresSafeArea())
        .presentationDetents([.height(contentHeight)])
        .presentationBackground(AppPalette.cardSurface)
        .presentationCornerRadius(28)
        .modifier(FittedPresentationSizing())
    }
}

struct TaskToolbarButtonStyle: ButtonStyle {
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

func shareCodeURLString(_ code: String) -> String {
    "https://lightlist.app/sharecodes/?code=\(code)"
}

@MainActor private let shareQRCodeCache = NSCache<NSString, UIImage>()

@MainActor private let shareQRCodeContext = CIContext()

@MainActor func shareQRCodeImage(_ code: String) -> UIImage? {
    if let cached = shareQRCodeCache.object(forKey: code as NSString) {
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
    shareQRCodeCache.setObject(image, forKey: code as NSString)
    return image
}

struct FittedPresentationSizing: ViewModifier {
    func body(content: Content) -> some View {
        if #available(iOS 18.0, *) {
            content.presentationSizing(.form.fitted(horizontal: false, vertical: true))
        } else {
            content
        }
    }
}

struct AppActionSheetHeader: View {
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
                .keyboardShortcut(.cancelAction)
                .buttonStyle(AppButtonStyle(variant: .ghost))
                .disabled(closeDisabled)
                .padding(.trailing, -12)
        }
        .frame(minHeight: AppMetrics.controlHeight)
    }
}

struct AppPageTitle: View {
    let title: String

    var body: some View {
        Text(title)
            .font(AppTypography.pageTitle)
            .foregroundStyle(.primary)
            .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
            .accessibilityAddTraits(.isHeader)
    }
}

extension View {
    func plainListRow(top: CGFloat = 0, bottom: CGFloat = 0, horizontal: CGFloat = 16) -> some View {
        listRowInsets(EdgeInsets(top: top, leading: horizontal, bottom: bottom, trailing: horizontal))
            .listRowSeparator(.hidden)
            .listRowBackground(Color.clear)
    }
}

struct BrandLogo: View {
    var size: CGFloat = 24

    var body: some View {
        Circle()
            .fill(AppPalette.brandGradient)
            .frame(width: size * 640 / 1024, height: size * 640 / 1024)
            .frame(width: size, height: size)
            .accessibilityHidden(true)
    }
}

struct ListColorDot: View {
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

private let taskListColorOptions: [String?] = [nil, "#F87171", "#FBBF24", "#34D399", "#38BDF8", "#818CF8", "#A78BFA"]

struct ConnectionRequiredNote: View {
    @EnvironmentObject private var translations: Translations

    var body: some View {
        Text(translations.t("common.requiresConnection"))
            .font(AppTypography.caption)
            .foregroundStyle(AppPalette.mutedText)
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct OfflineNotice: View {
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
                announce(translations.t("common.offline"))
            }
        }
        .onChange(of: syncFailures.hasFailure) { _, hasFailure in
            if hasFailure {
                announce(translations.t("common.syncFailed"))
            }
        }
    }
}

enum TaskListTopChromeMetrics {
    static let indicatorRowHeight: CGFloat = 32
    static let indicatorHitHeight: CGFloat = 44
    static let indicatorPitch: CGFloat = 26
    static let indicatorDotSize: CGFloat = 8
    static let compactBottomSpacing: CGFloat = 8
    static let regularTopSpacing: CGFloat = 40
}

extension VerticalAlignment {
    private enum TaskRowContentCenter: AlignmentID {
        static func defaultValue(in dimensions: ViewDimensions) -> CGFloat {
            dimensions[VerticalAlignment.center]
        }
    }

    static let taskRowContentCenter = VerticalAlignment(TaskRowContentCenter.self)
}

// SF Symbols を本文と一緒に Dynamic Type で拡大する（固定サイズの操作領域からはみ出さないよう xxxLarge で頭打ちにする）
struct AppIconFontModifier: ViewModifier {
    @ScaledMetric private var size: CGFloat
    let weight: Font.Weight

    init(size: CGFloat, weight: Font.Weight) {
        _size = ScaledMetric(wrappedValue: size, relativeTo: .body)
        self.weight = weight
    }

    func body(content: Content) -> some View {
        content.font(.system(size: size, weight: weight))
    }
}

extension View {
    func appIconFont(size: CGFloat, weight: Font.Weight) -> some View {
        modifier(AppIconFontModifier(size: size, weight: weight))
            .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
    }
}

enum AppIconMetrics {
    static let standardActionIconSize: CGFloat = 22
    static let compactActionIconSize: CGFloat = 20
    static let inlineActionIconSize: CGFloat = 18
    static let dragHandleDotSize: CGFloat = 4
    static let dragHandleDotSpacing: CGFloat = 3
}

// サイドバーの寸法は 5 つの基準値から導出する（Web `.ll-app-shell` の `--ll-sb-*` と揃える）
enum SidebarMetrics {
    static let padding: CGFloat = 8
    static let iconSize: CGFloat = 20
    static let gap: CGFloat = 12
    static let rowHeight: CGFloat = 44
    static let cornerRadius = AppMetrics.controlCornerRadius
    static let inset = (rowHeight - iconSize) / 2
    static let nudge = iconSize / 16
    static let section = rowHeight / 2
    static let labelHeight = rowHeight - padding
}

enum TaskListDetailMetrics {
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
    static let taskTextVerticalPadding: CGFloat = 10
    static let taskLineCenterOffset: CGFloat = {
        let font = UIFont(name: "GenInterfaceJP-Medium", size: 17) ?? .systemFont(ofSize: 17)
        return (font.ascender + font.descender) / 2
    }()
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

nonisolated struct TaskRowHitShape: Shape {
    let leading: CGFloat
    let trailing: CGFloat

    var layoutDirectionBehavior: LayoutDirectionBehavior { .mirrors }

    func path(in rect: CGRect) -> Path {
        Path(CGRect(x: rect.minX - leading, y: rect.minY, width: rect.width + leading + trailing, height: rect.height))
    }
}

struct ScreenScaffold<HeaderEnd: View, Content: View>: View {
    @EnvironmentObject var translations: Translations
    let title: String
    @ViewBuilder let headerEnd: () -> HeaderEnd
    @ViewBuilder let content: () -> Content

    var body: some View {
        ZStack {
            AppPalette.pageBackground
                .ignoresSafeArea()

            GeometryReader { proxy in
                ScrollView {
                    VStack(spacing: 24) {
                        VStack(spacing: 24) {
                            HStack(spacing: 12) {
                                HStack(spacing: 10) {
                                    BrandLogo()
                                    Text(title)
                                        .font(AppTypography.brand)
                                }
                                .accessibilityElement(children: .combine)
                                .accessibilityAddTraits(.isHeader)
                                Spacer(minLength: 0)
                                headerEnd()
                            }

                            content()
                        }
                        .padding([.horizontal, .bottom], 24)
                        .padding(.top, 16)
                        .frame(maxWidth: AppMetrics.authCardMaxWidth)
                        .background(AppPalette.cardSurface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))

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

struct DragHandleIcon: View {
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
final class DragAutoScroller {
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

struct TaskListColorPicker: View {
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
        .accessibilityElement(children: .contain)
        .accessibilityLabel(translations.t("taskList.selectColor"))
    }
}

private extension Color {
    init?(hex: String) {
        let trimmed = hex.hasPrefix("#") ? String(hex.dropFirst()) : hex
        guard trimmed.count == 6, let int = UInt64(trimmed, radix: 16) else { return nil }
        self.init(
            red: Double((int >> 16) & 0xFF) / 255,
            green: Double((int >> 8) & 0xFF) / 255,
            blue: Double(int & 0xFF) / 255
        )
    }
}

func hasTaskListBackgroundColor(_ background: String?) -> Bool {
    background.flatMap { Color(hex: $0) } != nil
}

func resolveTaskListBackgroundColor(_ background: String?) -> Color {
    background.flatMap { Color(hex: $0) } ?? AppPalette.pageBackground
}

struct TaskListColorSchemeModifier: ViewModifier {
    @Environment(\.colorScheme) private var colorScheme
    let background: String?

    func body(content: Content) -> some View {
        content.environment(\.colorScheme, hasTaskListBackgroundColor(background) ? .light : colorScheme)
    }
}

extension View {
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

struct CalendarDayCell: View {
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
                    .lineLimit(1)
                    .minimumScaleFactor(0.5)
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

enum MonthCalendarMetrics {
    static let dayCircleSize: CGFloat = 40
    static let dayCellHeight: CGFloat = 48
    static let weekSpacing: CGFloat = 4
    static let navButtonSize: CGFloat = 44
}

struct MonthCalendarView: View {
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
                    .lineLimit(1)
                    .minimumScaleFactor(0.5)
                    .frame(maxWidth: .infinity)
                    .accessibilityAddTraits(.isHeader)
                    .onChange(of: monthTitle) { _, title in announce(title) }
                monthNavButton(systemName: "chevron.right", label: translations.t("app.calendarNextMonth")) {
                    shiftMonth(by: 1)
                }
            }
            .frame(minHeight: MonthCalendarMetrics.navButtonSize)

            HStack(spacing: 0) {
                ForEach(Array(weekdaySymbols.enumerated()), id: \.offset) { _, symbol in
                    Text(symbol)
                        .font(AppTypography.captionMedium)
                        .foregroundStyle(AppPalette.mutedText)
                        .lineLimit(1)
                        .minimumScaleFactor(0.5)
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
                .appIconFont(size: 17, weight: .semibold)
                .flipsForRightToLeftLayoutDirection(true)
                .foregroundStyle(AppPalette.mutedText)
        }
        .buttonStyle(AppIconButtonStyle(size: MonthCalendarMetrics.navButtonSize))
        .accessibilityLabel(label)
    }
}

struct SheetCalendar: View {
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

@MainActor private var localizedDateFormatters: [String: DateFormatter] = [:]

// DateFormatter の生成は重いため、言語と template ごとに使い回す
@MainActor func localizedDateLabel(_ date: Date, language: String, template: String) -> String {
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

@MainActor func calendarTaskDateLabel(_ date: Date, language: String) -> String {
    localizedDateLabel(date, language: language, template: "MMMEd")
}

struct TodayDateText: View {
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

struct TodayDateToolbarItem: ToolbarContent {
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
