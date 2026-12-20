import UIKit
import Capacitor

class AppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // An interrupted share sheet may leave a file in the app sandbox.
        let files = FileManager.default
        let temp = files.temporaryDirectory
        if let urls = try? files.contentsOfDirectory(at: temp, includingPropertiesForKeys: nil) {
            for url in urls where url.pathExtension == "json" &&
                url.lastPathComponent.hasPrefix("journal-") &&
                UUID(uuidString: String(url.deletingPathExtension().lastPathComponent.dropFirst(8))) != nil {
                try? files.removeItem(at: url)
            }
        }
        return true
    }

    func application(
        _ application: UIApplication,
        configurationForConnecting connectingSceneSession: UISceneSession,
        options: UIScene.ConnectionOptions
    ) -> UISceneConfiguration {
        let configuration = UISceneConfiguration(name: nil, sessionRole: connectingSceneSession.role)
        configuration.delegateClass = SceneDelegate.self
        return configuration
    }

    func application(
        _ application: UIApplication,
        supportedInterfaceOrientationsFor window: UIWindow?
    ) -> UIInterfaceOrientationMask {
        .portrait
    }
}
