import UIKit
import WebKit

/// O site conversa com o app por window.samyestApp, igual ao do Android (SEC-097).
@MainActor
final class Ponte: NSObject, WKScriptMessageHandler {
    static let nome = "samyestApp"
    var pintar: (UIColor, Bool) -> Void = { _, _ in }

    static var roteiro: WKUserScript {
        WKUserScript(source: """
        if(location.origin === '\(Site.origem)'){
          const app = window.webkit.messageHandlers.\(nome);
          window.samyestApp = {sistema: 'ios', onmessage: null, postMessage: t=>app.postMessage(String(t))};
        }
        """, injectionTime: .atDocumentStart, forMainFrameOnly: true)
    }

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard m.frameInfo.isMainFrame, let pagina = m.webView, Self.doSite(m.frameInfo.securityOrigin),
              let texto = m.body as? String, let dados = texto.data(using: .utf8),
              let pedido = try? JSONSerialization.jsonObject(with: dados) as? [String: Any],
              let acao = pedido["acao"] as? String else { return }
        if acao == "cor" {
            if let cor = UIColor(hex: pedido["cor"] as? String) { pintar(cor, pedido["escuro"] as? Bool ?? false) }
            return
        }
        Task {
            guard await atender(acao, pedido) else { return }
            await responder(pagina, await Saude.comum.estado(acao))
        }
    }

    private func atender(_ acao: String, _ pedido: [String: Any]) async -> Bool {
        let saude = Saude.comum
        switch acao {
        case "estado": break
        case "permitir": if saude.leitura.disponivel { await saude.leitura.perguntar() }
        case "ligar":
            guard let chave = pedido["chave"] as? String, let conta = pedido["conta"] as? String, !conta.isEmpty,
                  chave.wholeMatch(of: /sm_[A-Za-z0-9_-]{16,128}/) != nil else { break }
            await saude.ligar(chave, conta: conta)
        case "enviar": await saude.enviar(tudo: pedido["tudo"] as? Bool ?? false)
        case "desligar": saude.desligar()
        case "ajustes": await UIApplication.shared.open(URL(string: "x-apple-health://")!)
        default: return false
        }
        return true
    }

    private func responder(_ pagina: WKWebView, _ estado: [String: Any]) async {
        // A página pode ter mudado enquanto o envio rodava.
        guard let url = pagina.url, Site.e(url), let dados = try? JSONSerialization.data(withJSONObject: estado) else { return }
        _ = try? await pagina.callAsyncJavaScript(
            "if(window.samyestApp && window.samyestApp.onmessage) window.samyestApp.onmessage({data});",
            arguments: ["data": String(decoding: dados, as: UTF8.self)], in: nil, contentWorld: .page
        )
    }

    private static func doSite(_ o: WKSecurityOrigin) -> Bool {
        var partes = URLComponents()
        partes.scheme = o.protocol
        partes.host = o.host
        if o.port != 0 { partes.port = o.port }
        return partes.url.map(Site.e) ?? false
    }
}

extension UIColor {
    convenience init?(hex: String?) {
        guard let hex, hex.wholeMatch(of: /#[0-9A-Fa-f]{6}/) != nil, let n = Int(hex.dropFirst(), radix: 16) else { return nil }
        self.init(red: CGFloat(n >> 16 & 255) / 255, green: CGFloat(n >> 8 & 255) / 255, blue: CGFloat(n & 255) / 255, alpha: 1)
    }
}
