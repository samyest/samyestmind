import Foundation
import HealthKit

/// Lê o que há de novo e manda para o site, um envio por vez.
actor Envio {
    enum Falha: String, Error { case rede, chave, desligado }

    private let cofre: Cofre
    private let fonte: Fonte
    private let destino: URL
    private let rede: URLSession
    private var andando: Task<String, Never>?

    /// O site aceita 5.000 leituras por pedido: uma página que passa da metade já sai.
    private let limite: Int
    private let pausa: Duration

    init(cofre: Cofre, fonte: Fonte, origem: String, limite: Int = 2500, pausa: Duration = .seconds(3)) {
        self.cofre = cofre
        self.fonte = fonte
        self.limite = limite
        self.pausa = pausa
        destino = URL(string: origem + "/api/saude/apple")!
        let ajuste = URLSessionConfiguration.ephemeral
        ajuste.timeoutIntervalForRequest = 60
        rede = URLSession(configuration: ajuste, delegate: SemDesvio(), delegateQueue: nil)
    }

    /// Devolve vazio se deu certo, ou o motivo: rede, chave, leitura, vazio, bloqueado ou desligado.
    /// tudo: relê os 30 dias. juntar: se já há um envio em curso, espera o dele em vez de fazer outro.
    func enviar(tudo: Bool = false, juntar: Bool = false) async -> String {
        while let outro = andando {
            let resultado = await outro.value
            if juntar { return resultado }
        }
        let tarefa = Task { () -> String in
            let resultado = await self.rodar(tudo)
            self.andando = nil
            return resultado
        }
        andando = tarefa
        return await tarefa.value
    }

    private func rodar(_ tudo: Bool) async -> String {
        guard let chave = cofre.chave else { return Falha.desligado.rawValue }
        let comeco = Date()
        var erro = ""
        do {
            try await mandarNovidades(chave)
            // O que foi apagado já saiu na passada acima; agora relê desde o começo.
            if tudo { cofre.recomecar(); try await mandarNovidades(chave) }
            if !cofre.achou { erro = "vazio" }
        } catch let f as Falha {
            erro = f.rawValue
        } catch is URLError {
            erro = Falha.rede.rawValue
        } catch let e as HKError where e.code == .errorDatabaseInaccessible {
            // Celular bloqueado: a Saúde fica cifrada. Não é falha, o próximo envio resolve.
            return "bloqueado"
        } catch {
            erro = "leitura"
        }
        // Desconectou ou trocou de conta no meio do envio: nada a anotar.
        guard cofre.chave == chave else { return Falha.desligado.rawValue }
        if erro.isEmpty { cofre.ultimoEnvio = comeco }
        cofre.erro = erro
        return erro
    }

    private func mandarNovidades(_ chave: String) async throws {
        var lote = Lote()
        var marcas: [String: Data] = [:]
        let desde = cofre.desde
        // A marca só anda depois que o site confirma: caiu a rede, a mesma página vai de novo.
        func despachar() async throws {
            if !lote.vazio { try await insistir(lote, chave) }
            guard cofre.chave == chave else { throw Falha.desligado }
            if lote.leituras > 0 { cofre.achou = true }
            marcas.forEach { cofre.marcar($0.key, $0.value) }
            lote = Lote()
            marcas = [:]
        }
        for tipo in fonte.tipos {
            var marca = cofre.marca(tipo.identifier)
            while true {
                let pagina = try await fonte.pagina(tipo, desde: desde, marca: marca, limite: limite)
                pagina.novas.forEach { lote.somar($0) }
                // Na primeira leitura não há o que apagar no site.
                if marca != nil { pagina.apagadas.forEach { lote.apagar($0, treino: tipo is HKWorkoutType) } }
                // Tipo que nunca trouxe nada pode estar recusado: sem marca, tudo chega se a pessoa liberar depois.
                if marca != nil || !pagina.novas.isEmpty {
                    marca = pagina.marca
                    marcas[tipo.identifier] = pagina.marca
                }
                if lote.leituras >= limite || lote.apagados.count >= limite { try await despachar() }
                if pagina.novas.count < limite { break }
            }
        }
        try await despachar()
    }

    /// A internet do celular oscila, e o primeiro envio leva quase um minuto: uma falha só não o encerra.
    private func insistir(_ lote: Lote, _ chave: String) async throws {
        for _ in 1...2 {
            do { return try await mandar(lote, chave) } catch where erroDeRede(error) { try await Task.sleep(for: pausa) }
        }
        try await mandar(lote, chave)
    }

    private func erroDeRede(_ erro: Error) -> Bool { erro is URLError || erro as? Falha == .rede }

    private func mandar(_ lote: Lote, _ chave: String) async throws {
        guard cofre.chave == chave else { throw Falha.desligado }
        var pedido = URLRequest(url: destino)
        pedido.httpMethod = "POST"
        pedido.setValue("application/json", forHTTPHeaderField: "Content-Type")
        pedido.setValue("Bearer \(chave)", forHTTPHeaderField: "Authorization")
        let (_, resposta) = try await rede.upload(for: pedido, from: try lote.corpo())
        switch (resposta as? HTTPURLResponse)?.statusCode {
        case 200: return
        case 401: throw Falha.chave
        default: throw Falha.rede
        }
    }
}

/// A chave não vai para outro endereço.
private final class SemDesvio: NSObject, URLSessionTaskDelegate {
    func urlSession(_ s: URLSession, task: URLSessionTask, willPerformHTTPRedirection r: HTTPURLResponse, newRequest: URLRequest) async -> URLRequest? { nil }
}
