import UIKit

@main
final class Entrada: UIResponder, UIApplicationDelegate {
    func application(_ app: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        Saude.comum.vigiar()
        return true
    }
}

final class Janela: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ cena: UIScene, willConnectTo s: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let cena = cena as? UIWindowScene else { return }
        window = UIWindow(windowScene: cena)
        window?.rootViewController = TelaPrincipal()
        window?.makeKeyAndVisible()
    }
}
