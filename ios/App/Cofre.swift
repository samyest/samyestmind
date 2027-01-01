import Foundation
import Security

protocol GuardaChave {
    func ler() -> String?
    func gravar(_ chave: String) -> Bool
    func apagar()
}

/// No Chaveiro do iPhone, só neste aparelho: não vai para o backup nem para o iCloud.
struct Chaveiro: GuardaChave {
    private let item: [String: Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: "envio da saude",
        kSecAttrAccount as String: "chave"
    ]

    func ler() -> String? {
        var achado: CFTypeRef?
        let pedido = item.merging([kSecReturnData as String: true]) { $1 }
        guard SecItemCopyMatching(pedido as CFDictionary, &achado) == errSecSuccess, let dados = achado as? Data else { return nil }
        return String(data: dados, encoding: .utf8)
    }

    func gravar(_ chave: String) -> Bool {
        apagar()
        let novo = item.merging([
            kSecValueData as String: Data(chave.utf8),
            // Depois do primeiro desbloqueio: o envio também acontece com a tela apagada.
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        ]) { $1 }
        return SecItemAdd(novo as CFDictionary, nil) == errSecSuccess
    }

    func apagar() { SecItemDelete(item as CFDictionary) }
}

/// O que o app guarda: a chave de envio, de quem ela é, quando foi o último envio e até onde
/// já leu cada tipo. Nenhum dado de saúde fica aqui (SEC-097).
final class Cofre {
    private let guarda: GuardaChave
    private let notas: UserDefaults
    private static let marcas = "marca."

    init(guarda: GuardaChave = Chaveiro(), notas: UserDefaults = .standard) {
        self.guarda = guarda
        self.notas = notas
        // O Chaveiro sobrevive a apagar o app; as anotações, não. Instalou de novo: começa do zero.
        if notas.string(forKey: "conta") == nil { guarda.apagar() }
    }

    var chave: String? { guarda.ler() }
    var conta: String { notas.string(forKey: "conta") ?? "" }
    var ligado: Bool { chave != nil }

    /// Data fixa: as marcas só valem para a mesma busca.
    var desde: Date { notas.object(forKey: "desde") as? Date ?? Date() }

    var ultimoEnvio: Date? {
        get { notas.object(forKey: "ultimo") as? Date }
        set { notas.set(newValue, forKey: "ultimo") }
    }
    /// Vazio quando está tudo certo; senão, um código curto que o site traduz.
    var erro: String {
        get { notas.string(forKey: "erro") ?? "" }
        set { notas.set(newValue, forKey: "erro") }
    }
    /// O iPhone não conta se a pessoa recusou a leitura. Nunca ter visto nada é a única pista.
    var achou: Bool {
        get { notas.bool(forKey: "achou") }
        set { notas.set(newValue, forKey: "achou") }
    }

    func marca(_ tipo: String) -> Data? { notas.data(forKey: Self.marcas + tipo) }
    func marcar(_ tipo: String, _ dados: Data) { notas.set(dados, forKey: Self.marcas + tipo) }

    func recomecar(agora: Date = Date()) {
        for nome in notas.dictionaryRepresentation().keys where nome.hasPrefix(Self.marcas) { notas.removeObject(forKey: nome) }
        notas.set(agora.addingTimeInterval(-30 * 86400), forKey: "desde")
    }

    func guardar(_ chave: String, conta: String) -> Bool {
        esquecer()
        guard guarda.gravar(chave) else { return false }
        notas.set(conta, forKey: "conta")
        recomecar()
        return true
    }

    func esquecer() {
        guarda.apagar()
        recomecar()
        for nome in ["conta", "ultimo", "erro", "achou", "desde"] { notas.removeObject(forKey: nome) }
    }
}
