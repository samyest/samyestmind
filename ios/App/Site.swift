import Foundation

/// O único endereço que o app mostra e para onde manda dados (RFC 0012, SEC-097).
enum Site {
    static let url: URL = {
        guard let texto = Bundle.main.object(forInfoDictionaryKey: "Site") as? String, let url = URL(string: texto) else {
            fatalError("Falta o Site no Info.plist")
        }
        return url
    }()
    static let origem = origem(de: url) ?? ""

    static func origem(de url: URL) -> String? {
        guard let esquema = url.scheme?.lowercased(), let maquina = url.host?.lowercased() else { return nil }
        let padrao = esquema == "https" ? 443 : 80
        let porta = url.port.flatMap { $0 == padrao ? nil : ":\($0)" } ?? ""
        return "\(esquema)://\(maquina)\(porta)"
    }

    static func e(_ url: URL) -> Bool { origem(de: url) == origem }
}
