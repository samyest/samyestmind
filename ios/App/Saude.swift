import HealthKit
import UIKit

/// Liga a leitura, o cofre e o envio, também com o app fechado.
@MainActor
final class Saude {
    static let comum = Saude()

    let cofre = Cofre()
    let leitura = Leitura()
    private let envio: Envio
    private var vigias: [HKObserverQuery] = []
    private var ultimoAviso = Date.distantPast

    private init() { envio = Envio(cofre: cofre, fonte: leitura, origem: Site.origem) }

    /// Precisa rodar a cada abertura: é por aqui que o iPhone acorda o app fechado.
    func vigiar() {
        guard leitura.disponivel, cofre.ligado, vigias.isEmpty else { return }
        for tipo in leitura.tipos {
            let vigia = HKObserverQuery(sampleType: tipo, predicate: nil) { _, pronto, falha in
                Task { @MainActor in
                    if falha == nil { await Saude.comum.chegouNovidade() }
                    // Sem esta confirmação o iPhone para de avisar.
                    pronto()
                }
            }
            leitura.loja.execute(vigia)
            vigias.append(vigia)
            leitura.loja.enableBackgroundDelivery(for: tipo, frequency: .hourly) { _, _ in }
        }
    }

    private func chegouNovidade() async {
        // Os nove avisos chegam juntos, e com o relógio por perto vem um a cada poucos minutos.
        guard cofre.erro != "chave", Date().timeIntervalSince(ultimoAviso) > 300 else { return }
        ultimoAviso = Date()
        let resultado = await comFolego { await self.envio.enviar(juntar: true) }
        if !resultado.isEmpty { ultimoAviso = .distantPast }
    }

    /// Sair do app no meio congelaria o envio: pede ao iPhone um tempo para terminar.
    private func comFolego(_ envio: () async -> String) async -> String {
        let app = UIApplication.shared
        var folego = UIBackgroundTaskIdentifier.invalid
        func soltar() {
            guard folego != .invalid else { return }
            app.endBackgroundTask(folego)
            folego = .invalid
        }
        // Acabou o tempo: precisa soltar na hora, senão o iPhone encerra o app.
        folego = app.beginBackgroundTask { soltar() }
        defer { soltar() }
        return await envio()
    }

    func ligar(_ chave: String, conta: String) async {
        guard cofre.guardar(chave, conta: conta) else { return }
        _ = await comFolego { await self.envio.enviar() }
        vigiar()
    }

    func enviar(tudo: Bool) async { _ = await comFolego { await self.envio.enviar(tudo: tudo) } }

    func desligar() {
        cofre.esquecer()
        vigias.forEach { leitura.loja.stop($0) }
        vigias = []
        if leitura.disponivel { leitura.loja.disableAllBackgroundDelivery { _, _ in } }
    }

    /// Nunca leva a chave nem uma leitura: só a situação.
    func estado(_ acao: String) async -> [String: Any] {
        ["acao": acao, "sistema": "ios", "disponivel": leitura.disponivel ? "ok" : "sem", "permitido": await leitura.perguntou(),
         "ligado": cofre.ligado, "conta": cofre.conta, "erro": cofre.erro,
         "ultimo": cofre.ultimoEnvio.map(Conversao.instante) ?? ""]
    }
}
