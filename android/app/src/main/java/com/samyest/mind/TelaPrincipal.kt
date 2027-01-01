package com.samyest.mind

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.lifecycleScope
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import kotlinx.coroutines.launch
import org.json.JSONException
import org.json.JSONObject
import java.time.Instant

/** O site numa janela própria, com a ponte para a Conexão Saúde (RFC 0011, SEC-097). */
class TelaPrincipal : ComponentActivity() {
    private lateinit var tudo: FrameLayout
    private lateinit var site: WebView
    private lateinit var semRede: View
    private lateinit var textoSemRede: TextView
    private lateinit var cofre: Cofre
    private var falhou = false
    private var escolhendo: ValueCallback<Array<Uri>>? = null
    private var quemPediu: JavaScriptReplyProxy? = null

    private val pedirPermissao = registerForActivityResult(
        PermissionController.createRequestPermissionResultContract()
    ) { quemPediu?.let { lifecycleScope.launch { responderEstado(it, "permitir") } } }

    private val escolherArquivo = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) {
        escolhendo?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(it.resultCode, it.data))
        escolhendo = null
    }

    override fun onCreate(salvo: Bundle?) {
        super.onCreate(salvo)
        cofre = Cofre(this)
        site = WebView(this)
        semRede = avisoSemRede()
        tudo = FrameLayout(this).apply {
            addView(site, MATCH_PARENT, MATCH_PARENT)
            addView(semRede, MATCH_PARENT, MATCH_PARENT)
        }
        // Do Android 15 em diante a janela vai até a borda: abre espaço para as barras e o teclado.
        ViewCompat.setOnApplyWindowInsetsListener(tudo) { v, i ->
            val b = i.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
            v.setPadding(b.left, b.top, b.right, b.bottom)
            WindowInsetsCompat.CONSUMED
        }
        // Até o Android 14 as barras têm cor própria; daí em diante já são transparentes.
        WindowCompat.setDecorFitsSystemWindows(window, false)
        @Suppress("DEPRECATION")
        window.statusBarColor = Color.TRANSPARENT
        @Suppress("DEPRECATION")
        window.navigationBarColor = Color.TRANSPARENT
        setContentView(tudo)
        prepararSite()
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (site.canGoBack()) site.goBack() else moveTaskToBack(true)
            }
        })
        if (salvo == null || site.restoreState(salvo) == null) site.loadUrl(BuildConfig.SITE)
    }

    override fun onSaveInstanceState(fora: Bundle) {
        super.onSaveInstanceState(fora)
        site.saveState(fora)
    }

    override fun onDestroy() {
        site.destroy()
        super.onDestroy()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun prepararSite() {
        site.setBackgroundColor(getColor(R.color.fundo))
        site.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        }
        site.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(v: WebView, pedido: WebResourceRequest): Boolean {
                if (doSite(pedido.url)) return false
                if (pedido.url.scheme in listOf("https", "mailto", "tel")) abrirFora(pedido.url)
                return true
            }

            override fun onPageStarted(v: WebView, url: String, icone: Bitmap?) { falhou = false }

            override fun onReceivedError(v: WebView, pedido: WebResourceRequest, erro: WebResourceError) {
                if (pedido.isForMainFrame) { falhou = true; semRede.visibility = View.VISIBLE }
            }

            override fun onPageFinished(v: WebView, url: String) {
                if (!falhou) semRede.visibility = View.GONE
            }
        }
        site.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(v: WebView, volta: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean {
                escolhendo?.onReceiveValue(null)
                escolhendo = volta
                return try {
                    escolherArquivo.launch(p.createIntent())
                    true
                } catch (e: ActivityNotFoundException) {
                    escolhendo = null
                    false
                }
            }
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(site, "samyestApp", setOf(Envio.origem)) { _, mensagem, _, principal, volta ->
                if (principal) mensagem.data?.let { receber(it, volta) }
            }
        }
    }

    private fun receber(texto: String, volta: JavaScriptReplyProxy) {
        val m = try { JSONObject(texto) } catch (e: JSONException) { return }
        val acao = m.optString("acao")
        if (acao == "cor") return pintarBarras(m.optString("cor"), m.optBoolean("escuro"))
        lifecycleScope.launch {
            when (acao) {
                "estado" -> Unit
                "permitir" -> if (disponivel() == "ok") {
                    quemPediu = volta
                    pedirPermissao.launch(Leitura(applicationContext).aPedir())
                    return@launch // quem responde é a volta da tela de permissão
                }
                "ligar" -> {
                    val chave = m.optString("chave")
                    val conta = m.optString("conta")
                    if (CHAVE.matches(chave) && conta.isNotEmpty()) {
                        cofre.guardar(chave, conta)
                        Envio.agendar(applicationContext)
                        Envio.enviar(applicationContext)
                    }
                }
                "enviar" -> Envio.enviar(applicationContext, m.optBoolean("tudo"))
                "desligar" -> Envio.desligar(applicationContext)
                // Depois de duas recusas o Android não mostra mais a tela de permissão.
                "ajustes" -> abrir(Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS))
                "instalar" -> abrirFora(Uri.parse("https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata"))
                else -> return@launch
            }
            responderEstado(volta, acao)
        }
    }

    // As barras do sistema acompanham o tema que a pessoa escolheu no site.
    private fun pintarBarras(cor: String, escuro: Boolean) {
        if (!COR.matches(cor)) return
        tudo.setBackgroundColor(Color.parseColor(cor))
        semRede.setBackgroundColor(Color.parseColor(cor))
        textoSemRede.setTextColor(if (escuro) Color.WHITE else getColor(R.color.texto))
        WindowCompat.getInsetsController(window, tudo).apply {
            isAppearanceLightStatusBars = !escuro
            isAppearanceLightNavigationBars = !escuro
        }
    }

    // Nunca leva a chave nem uma leitura: só a situação.
    private suspend fun responderEstado(volta: JavaScriptReplyProxy, acao: String) {
        val disponivel = disponivel()
        val tem = if (disponivel == "ok") Leitura(applicationContext).permitidas() else emptySet()
        volta.postMessage(
            JSONObject().put("acao", acao).put("disponivel", disponivel)
                .put("permitido", tem.any { it in Leitura.TIPOS })
                .put("ligado", cofre.ligado).put("conta", cofre.conta ?: "").put("erro", cofre.erro)
                .put("ultimo", if (cofre.ultimoEnvio > 0) Instant.ofEpochMilli(cofre.ultimoEnvio).toString() else "")
                .toString()
        )
    }

    private fun disponivel() = when (HealthConnectClient.getSdkStatus(this)) {
        HealthConnectClient.SDK_AVAILABLE -> "ok"
        HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "instalar"
        else -> "sem"
    }

    private fun doSite(u: Uri) = "${u.scheme}://${u.encodedAuthority}" == Envio.origem

    private fun abrirFora(u: Uri) = abrir(Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE))

    private fun abrir(tela: Intent) {
        try {
            startActivity(tela)
        } catch (e: ActivityNotFoundException) {
            // Sem app para abrir: fica onde está.
        }
    }

    private fun avisoSemRede() = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        gravity = Gravity.CENTER
        setBackgroundColor(getColor(R.color.fundo))
        visibility = View.GONE
        val margem = (24 * resources.displayMetrics.density).toInt()
        setPadding(margem, margem, margem, margem)
        textoSemRede = TextView(context).apply {
            setText(R.string.sem_rede)
            setTextColor(getColor(R.color.texto))
            textSize = 17f
            gravity = Gravity.CENTER
            setPadding(0, 0, 0, margem)
        }
        addView(textoSemRede, WRAP_CONTENT, WRAP_CONTENT)
        addView(Button(context).apply {
            setText(R.string.tentar)
            isAllCaps = false
            setOnClickListener { site.reload() }
        }, WRAP_CONTENT, WRAP_CONTENT)
    }

    private companion object {
        val COR = Regex("#[0-9A-Fa-f]{6}")
        val CHAVE = Regex("sm_[A-Za-z0-9_-]{16,128}")
    }
}
