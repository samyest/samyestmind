import UIKit
import WebKit

/// O site numa janela própria, com a ponte para o app Saúde (RFC 0012, SEC-097).
final class TelaPrincipal: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private let ponte = Ponte()
    private lazy var site = criarSite()
    private let semRede = UIStackView()
    private let aviso = UILabel()
    private var escuro = false

    override var preferredStatusBarStyle: UIStatusBarStyle { escuro ? .lightContent : .darkContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(named: "Fundo")
        // O site já desconta o recorte da tela e a barra de baixo (viewport-fit=cover).
        site.frame = view.bounds
        site.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(site)
        montarSemRede()
        ponte.pintar = { [weak self] cor, escuro in
            self?.view.backgroundColor = cor
            self?.site.underPageBackgroundColor = cor
            self?.aviso.textColor = escuro ? .white : .black
            self?.escuro = escuro
            self?.setNeedsStatusBarAppearanceUpdate()
        }
        abrirSite()
    }

    private func criarSite() -> WKWebView {
        let ajuste = WKWebViewConfiguration()
        ajuste.userContentController.add(ponte, name: Ponte.nome)
        ajuste.userContentController.addUserScript(Ponte.roteiro)
        ajuste.allowsInlineMediaPlayback = true
        let w = WKWebView(frame: .zero, configuration: ajuste)
        w.navigationDelegate = self
        w.uiDelegate = self
        w.allowsBackForwardNavigationGestures = true
        w.scrollView.contentInsetAdjustmentBehavior = .never
        w.isOpaque = false
        w.backgroundColor = .clear
        #if DEBUG
        w.isInspectable = true
        #endif
        return w
    }

    private func abrirSite() { site.load(URLRequest(url: Site.url)) }

    // MARK: Endereços

    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = a.request.url else { return .cancel }
        // Quadro de dentro da página: a ponte não atende nenhum deles.
        if let quadro = a.targetFrame, !quadro.isMainFrame { return .allow }
        if Site.e(url) { return .allow }
        abrirFora(url)
        return .cancel
    }

    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = a.request.url { if Site.e(url) { w.load(a.request) } else { abrirFora(url) } }
        return nil
    }

    private func abrirFora(_ url: URL) {
        guard ["https", "mailto", "tel"].contains(url.scheme?.lowercased()) else { return }
        UIApplication.shared.open(url)
    }

    /// Chamadas de projeto ficam no navegador, como no Android.
    func webView(_ w: WKWebView, decideMediaCapturePermissionsFor o: WKSecurityOrigin, initiatedBy f: WKFrameInfo, type: WKMediaCaptureType) async -> WKPermissionDecision { .deny }

    // MARK: Sem internet

    func webView(_ w: WKWebView, didFinish n: WKNavigation!) { semRede.isHidden = true; site.isHidden = false }

    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError erro: Error) {
        // Parar uma página para abrir fora ou trocar por outra (102 e cancelado) não é falha.
        let e = erro as NSError
        guard e.code != NSURLErrorCancelled, !(e.domain == "WebKitErrorDomain" && e.code == 102) else { return }
        semRede.isHidden = false
        site.isHidden = true
    }

    /// O iPhone pode encerrar a página para poupar memória: sem isto a tela fica branca.
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w.reload() }

    private func montarSemRede() {
        aviso.text = "Não deu para abrir o samyest.mind. Confira a internet."
        aviso.font = .preferredFont(forTextStyle: .body)
        aviso.adjustsFontForContentSizeCategory = true
        aviso.numberOfLines = 0
        aviso.textAlignment = .center
        aviso.textColor = .black
        var estilo = UIButton.Configuration.filled()
        estilo.title = "Tentar de novo"
        estilo.cornerStyle = .capsule
        estilo.buttonSize = .large
        semRede.addArrangedSubview(aviso)
        semRede.addArrangedSubview(UIButton(configuration: estilo, primaryAction: UIAction { [weak self] _ in self?.abrirSite() }))
        semRede.axis = .vertical
        semRede.alignment = .center
        semRede.spacing = 24
        semRede.isHidden = true
        semRede.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(semRede)
        NSLayoutConstraint.activate([
            semRede.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            semRede.leadingAnchor.constraint(equalTo: view.layoutMarginsGuide.leadingAnchor, constant: 8),
            semRede.trailingAnchor.constraint(equalTo: view.layoutMarginsGuide.trailingAnchor, constant: -8)
        ])
    }
}
