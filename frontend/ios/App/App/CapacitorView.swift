import SwiftUI
import AudioToolbox
import Capacitor

import DeclaredAgeRange
import AuthenticationServices
import Security

struct CapacitorView: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> JournalTabs { JournalTabs() }
    func updateUIViewController(_ vc: JournalTabs, context: Context) {}
}

// Keep one bridge, login session and React tree alive across system tab changes.
final class JournalTabs: UITabBarController, UITabBarControllerDelegate {
    let journal = JournalController()
    private let settings = UIButton(type: .system)

    override func viewDidLoad() {
        super.viewDidLoad()
        journal.controls.tabs = self
        delegate = self
        let tabs = [("Journey", "location.north.circle"), ("Activity", "waveform.path.ecg"),
                    ("Statistics", "chart.bar"), ("Collection", "square.stack.3d.up")]
        viewControllers = tabs.enumerated().map { index, item in
            let page = JournalPage()
            page.tabBarItem = UITabBarItem(title: item.0, image: UIImage(systemName: item.1), tag: index)
            return page
        }
        tabBar.tintColor = .label
        // Draw a small circular glyph in UIKit’s normal badge position.
        let appearance = tabBar.standardAppearance.copy()
        for layout in [appearance.stackedLayoutAppearance, appearance.inlineLayoutAppearance, appearance.compactInlineLayoutAppearance] {
            for state in [layout.normal, layout.selected] {
                state.badgeBackgroundColor = .clear
                state.badgeTextAttributes = [.font: UIFont.systemFont(ofSize: 8), .foregroundColor: UIColor.systemRed]
            }
        }
        tabBar.standardAppearance = appearance
        tabBar.scrollEdgeAppearance = appearance
        if #available(iOS 26, *) {
            settings.configuration = .glass()
        } else {
            settings.configuration = .gray()
        }
        settings.configuration?.cornerStyle = .capsule
        settings.configuration?.image = UIImage(systemName: "gearshape")
        settings.configuration?.baseForegroundColor = .label
        settings.accessibilityLabel = "Settings"
        settings.addAction(UIAction { [weak self] _ in self?.journal.controls.choose(4) }, for: .touchUpInside)
        settings.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(settings)
        NSLayoutConstraint.activate([
            settings.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 12),
            settings.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor, constant: -20),
            settings.widthAnchor.constraint(equalToConstant: 44),
            settings.heightAnchor.constraint(equalToConstant: 44)
        ])
        display(nil)
    }

    func setRewardVisible(_ visible: Bool) {
        tabBar.isUserInteractionEnabled = !visible
        tabBar.accessibilityElementsHidden = visible
        settings.isUserInteractionEnabled = !visible
        settings.accessibilityElementsHidden = visible
    }

    func display(_ index: Int?, showSettings: Bool = true) {
        if let index, selectedIndex != index { selectedIndex = index }
        if #available(iOS 18, *) {
            setTabBarHidden(index == nil, animated: false)
        } else {
            tabBar.isHidden = index == nil
        }
        settings.isHidden = index != 0 || !showSettings
        if index == 0 { view.bringSubviewToFront(settings) }
    }

    func tabBarController(_ tabBarController: UITabBarController, didSelect viewController: UIViewController) {
        journal.controls.choose(selectedIndex)
    }
}

final class JournalPage: UIViewController {
    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        guard let journal = (tabBarController as? JournalTabs)?.journal, journal.parent !== self else { return }
        if journal.parent != nil {
            journal.willMove(toParent: nil)
            journal.view.removeFromSuperview()
            journal.removeFromParent()
        }
        addChild(journal)
        journal.view.frame = view.bounds
        journal.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(journal.view)
        journal.didMove(toParent: self)
    }
}

final class JournalController: CAPBridgeViewController {
    let controls = JournalControls()

    override func capacitorDidLoad() {
        webView?.scrollView.alwaysBounceVertical = false
        webView?.scrollView.showsVerticalScrollIndicator = false
        webView?.scrollView.showsHorizontalScrollIndicator = false
        bridge?.registerPluginInstance(controls)
        bridge?.registerPluginInstance(JournalSession())
        bridge?.registerPluginInstance(GroupInvitation())
    }
}

@objc(JournalSession)
final class JournalSession: CAPPlugin, CAPBridgedPlugin, ASAuthorizationControllerDelegate,
                            ASAuthorizationControllerPresentationContextProviding {
    let identifier = "JournalSession"
    let jsName = "JournalSession"
    let pluginMethods = ["checkAge", "authorize", "read", "write", "clear", "shareExport"].compactMap {
        CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise)
    }
    private var pending: CAPPluginCall?
    private var controller: ASAuthorizationController?
    private var anchor: UIWindow?

    @objc func checkAge(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard #available(iOS 26.0, *) else {
                call.resolve(["status": "unsupported"])
                return
            }
            guard let presenter = self.bridge?.viewController, presenter.view.window != nil else {
                call.reject("Age check unavailable")
                return
            }
            do {
                let response = try await AgeRangeService.shared.requestAgeRange(ageGates: 13, in: presenter)
                switch response {
                case .sharing(let range):
                    if let lower = range.lowerBound, lower >= 13 {
                        call.resolve(["status": "eligible"])
                    } else if let upper = range.upperBound, upper <= 13 {
                        call.resolve(["status": "underage"])
                    } else {
                        call.reject("Age range inconclusive")
                    }
                case .declinedSharing:
                    call.resolve(["status": "declined"])
                @unknown default:
                    call.reject("Age check unavailable")
                }
            } catch {
                call.reject("Age check unavailable")
            }
        }
    }

    private struct SavedSession: Codable {
        let token: String
        let user: String
    }

    override func load() {
        super.load()
        NotificationCenter.default.addObserver(self, selector: #selector(revoked),
            name: ASAuthorizationAppleIDProvider.credentialRevokedNotification, object: nil)
    }

    @objc private func revoked() {
        notifyListeners("appleRevoked", data: [:], retainUntilConsumed: true)
    }

    #if DEBUG
    // The local device build supplies an ephemeral CA for one HTTPS host only.
    override func handleWKWebViewURLAuthenticationChallenge(
        _ challenge: URLAuthenticationChallenge,
        completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void
    ) -> Bool {
        let space = challenge.protectionSpace
        let info = Bundle.main.infoDictionary
        guard space.authenticationMethod == NSURLAuthenticationMethodServerTrust,
              space.host == info?["JournalDevelopmentHost"] as? String,
              space.port == 18773, let trust = space.serverTrust,
              let encoded = info?["JournalDevelopmentCA"] as? String,
              let bytes = Data(base64Encoded: encoded),
              let root = SecCertificateCreateWithData(nil, bytes as CFData) else { return false }
        guard SecTrustSetAnchorCertificates(trust, [root] as CFArray) == errSecSuccess,
              SecTrustSetAnchorCertificatesOnly(trust, true) == errSecSuccess,
              SecTrustEvaluateWithError(trust, nil) else {
            completionHandler(.cancelAuthenticationChallenge, nil)
            return true
        }
        completionHandler(.useCredential, URLCredential(trust: trust))
        return true
    }
    #endif

    @objc func authorize(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.pending == nil, let nonce = call.getString("nonce"),
                  let window = self.bridge?.viewController?.view.window else {
                call.reject("Sign-in unavailable")
                return
            }
            self.pending = call
            self.anchor = window
            let request = ASAuthorizationAppleIDProvider().createRequest()
            request.nonce = nonce
            let controller = ASAuthorizationController(authorizationRequests: [request])
            self.controller = controller
            controller.delegate = self
            controller.presentationContextProvider = self
            controller.performRequests()
        }
    }

    func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        anchor ?? UIWindow()
    }

    private func finish() {
        pending = nil
        controller = nil
        anchor = nil
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization result: ASAuthorization) {
        defer { finish() }
        guard let credential = result.credential as? ASAuthorizationAppleIDCredential,
              let token = credential.identityToken, let code = credential.authorizationCode else {
            pending?.reject("Missing credentials")
            return
        }
        pending?.resolve([
            "user": credential.user,
            "identity_token": String(decoding: token, as: UTF8.self),
            "authorization_code": String(decoding: code, as: UTF8.self)
        ])
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        pending?.reject("Apple sign-in did not finish")
        finish()
    }

    private func sessionItem(_ call: CAPPluginCall) -> [String: Any]? {
        guard let origin = call.getString("origin"), origin.hasPrefix("https://") else {
            call.reject("Missing session origin")
            return nil
        }
        // Keep the existing local session only for the configured development server.
        var account = "session:" + origin
        #if DEBUG
        if let host = Bundle.main.infoDictionary?["JournalDevelopmentHost"] as? String,
           origin == "https://\(host):18773" {
            account = "session"
        }
        #endif
        return [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: Bundle.main.bundleIdentifier!,
         kSecAttrAccount as String: account]
    }

    @objc func read(_ call: CAPPluginCall) {
        guard var query = sessionItem(call) else { return }
        query[kSecReturnData as String] = true
        var result: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        if status == errSecItemNotFound { call.resolve(); return }
        guard status == errSecSuccess, let bytes = result as? Data else {
            call.reject("Keychain unavailable")
            return
        }
        guard let saved = try? JSONDecoder().decode(SavedSession.self, from: bytes) else {
            // Legacy sessions contain only the bearer and need one fresh Apple login.
            call.resolve(["token": String(decoding: bytes, as: UTF8.self), "state": "legacy"])
            return
        }
        ASAuthorizationAppleIDProvider().getCredentialState(forUserID: saved.user) { state, error in
            guard error == nil else { call.reject("Apple credential check unavailable"); return }
            switch state {
            case .authorized: call.resolve(["token": saved.token, "state": "authorized"])
            case .revoked: call.resolve(["token": saved.token, "state": "revoked"])
            case .notFound, .transferred: call.resolve(["token": saved.token, "state": "unavailable"])
            @unknown default: call.reject("Unknown Apple credential state")
            }
        }
    }

    @objc func write(_ call: CAPPluginCall) {
        guard let token = call.getString("token"), let user = call.getString("user"), !user.isEmpty,
              let bytes = try? JSONEncoder().encode(SavedSession(token: token, user: user))
        else { call.reject("Missing session"); return }
        guard let item = sessionItem(call) else { return }
        let fields: [String: Any] = [kSecValueData as String: bytes,
            kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly]
        var status = SecItemUpdate(item as CFDictionary, fields as CFDictionary)
        if status == errSecItemNotFound {
            status = SecItemAdd(item.merging(fields) { _, value in value } as CFDictionary, nil)
        }
        guard status == errSecSuccess else { call.reject("Keychain unavailable"); return }
        call.resolve()
    }

    @objc func shareExport(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let json = call.getString("json"), let presenter = self.bridge?.viewController,
                  presenter.presentedViewController == nil else {
                call.reject("Export unavailable")
                return
            }
            let url = FileManager.default.temporaryDirectory
                .appendingPathComponent("journal-\(UUID().uuidString).json")
            do {
                try Data(json.utf8).write(to: url, options: [.atomic, .completeFileProtection])
            } catch {
                call.reject("Export unavailable")
                return
            }
            let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
            sheet.popoverPresentationController?.sourceView = presenter.view
            sheet.completionWithItemsHandler = { _, _, _, error in
                try? FileManager.default.removeItem(at: url)
                if error == nil { call.resolve() } else { call.reject("Export failed") }
            }
            presenter.present(sheet, animated: true)
        }
    }

    @objc func clear(_ call: CAPPluginCall) {
        guard let item = sessionItem(call) else { return }
        let status = SecItemDelete(item as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else {
            call.reject("Keychain unavailable")
            return
        }
        call.resolve()
    }
}


@objc(GroupInvitation)
final class GroupInvitation: CAPPlugin, CAPBridgedPlugin {
    let identifier = "GroupInvitation"
    let jsName = "GroupInvitation"
    let pluginMethods = [CAPPluginMethod(name: "send", returnType: CAPPluginReturnPromise)].compactMap { $0 }

    @objc func send(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let code = call.getString("code"),
                  code.range(of: "^[A-F0-9]{5}(-[A-F0-9]{5}){3}$", options: .regularExpression) != nil,
                  let presenter = self.bridge?.viewController,
                  presenter.presentedViewController == nil else {
                call.reject("Invitation unavailable")
                return
            }
            if call.getBool("copy") == true {
                UIPasteboard.general.setItems([["public.utf8-plain-text": code]],
                    options: [.expirationDate: Date().addingTimeInterval(600)])
                call.resolve()
                return
            }
            let sheet = UIActivityViewController(activityItems: [code], applicationActivities: nil)
            if let popover = sheet.popoverPresentationController {
                popover.sourceView = presenter.view
                popover.sourceRect = CGRect(x: presenter.view.bounds.midX, y: presenter.view.bounds.midY,
                                            width: 1, height: 1)
            }
            sheet.completionWithItemsHandler = { _, _, _, error in
                if error == nil { call.resolve() } else { call.reject("Sharing failed") }
            }
            presenter.present(sheet, animated: true)
        }
    }
}

// Navigation stays in React. The bridge only presents controls for a signed-in journal.
@objc(JournalControls)
final class JournalControls: CAPPlugin, CAPBridgedPlugin {
    let identifier = "JournalControls"
    let jsName = "JournalControls"
    let pluginMethods = ["display", "feedback"].compactMap {
        CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise)
    }
    weak var tabs: JournalTabs?
    private var rewardSound: SystemSoundID = 0

    private func playReward() {
        if rewardSound == 0, let url = Bundle.main.url(forResource: "reward", withExtension: "wav", subdirectory: "public") {
            AudioServicesCreateSystemSoundID(url as CFURL, &rewardSound)
        }
        if rewardSound != 0 { AudioServicesPlaySystemSound(rewardSound) }
    }

    deinit {
        if rewardSound != 0 { AudioServicesDisposeSystemSoundID(rewardSound) }
    }

    @objc func display(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let tabs = self.tabs else {
                call.resolve(["visible": false])
                return
            }
            let index = call.getInt("index").flatMap { (0...3).contains($0) ? $0 : nil }
            tabs.display(index, showSettings: call.getBool("settings") ?? true)
            tabs.setRewardVisible(call.getBool("reward") == true)
            for (position, key) in [(0, "journey"), (3, "collection")] {
                let item = tabs.viewControllers?[position].tabBarItem
                let unread = call.getBool(key) == true
                item?.badgeValue = unread ? "●" : nil
                item?.accessibilityValue = unread ? "New updates" : nil
            }
            tabs.view.layoutIfNeeded()
            var overlap: CGFloat = 0
            if index != nil, let web = self.bridge?.webView {
                let frame = tabs.tabBar.convert(tabs.tabBar.bounds, to: web)
                overlap = web.bounds.intersection(frame).height
            }
            call.resolve(["visible": index != nil, "overlap": overlap])
        }
    }

    @objc func feedback(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if call.getBool("success") == true {
                if call.getBool("sound") == true { self.playReward() }
                UINotificationFeedbackGenerator().notificationOccurred(.success)
            } else {
                UISelectionFeedbackGenerator().selectionChanged()
            }
            call.resolve()
        }
    }

    func choose(_ index: Int) {
        notifyListeners("choose", data: ["index": index])
    }
}
