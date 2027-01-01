package com.samyest.mind

import android.content.Context
import android.net.Uri
import androidx.health.connect.client.HealthConnectClient
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.TimeUnit

/** De hora em hora, com o app fechado. */
class Envio(contexto: Context, parametros: WorkerParameters) : CoroutineWorker(contexto, parametros) {
    override suspend fun doWork(): Result =
        if (enviar(applicationContext) == "rede") Result.retry() else Result.success()

    companion object {
        private const val NOME = "envio"
        private const val DIA = 24 * 60 * 60 * 1000L
        private val um = Mutex()

        val origem: String by lazy { Uri.parse(BuildConfig.SITE).run { "$scheme://$encodedAuthority" } }

        fun agendar(contexto: Context) {
            val rede = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
            WorkManager.getInstance(contexto).enqueueUniquePeriodicWork(
                NOME, ExistingPeriodicWorkPolicy.KEEP,
                PeriodicWorkRequestBuilder<Envio>(1, TimeUnit.HOURS).setInitialDelay(1, TimeUnit.HOURS).setConstraints(rede).build()
            )
        }

        fun desligar(contexto: Context) {
            WorkManager.getInstance(contexto).cancelUniqueWork(NOME)
            Cofre(contexto).esquecer()
        }

        /**
         * Devolve vazio se deu certo, ou o motivo: rede, chave, permissao, leitura ou desligado.
         * tudo: relê os 30 dias, para quem ligou o app do relógio depois de conectar.
         */
        suspend fun enviar(contexto: Context, tudo: Boolean = false): String = um.withLock {
            withContext(Dispatchers.IO) {
                val cofre = Cofre(contexto)
                val chave = cofre.chave() ?: return@withContext "desligado"
                val comeco = System.currentTimeMillis()
                val erro = try {
                    tentar(contexto, chave, if (tudo) 0 else cofre.ultimoEnvio)
                } catch (e: IOException) {
                    "rede"
                } catch (e: SecurityException) {
                    "permissao"
                } catch (e: IllegalStateException) {
                    "leitura" // limite de leituras da Conexão Saúde: o próximo envio resolve
                }
                // Desconectou ou trocou de conta no meio do envio: nada a anotar.
                if (cofre.chave() != chave) return@withContext "desligado"
                if (erro.isEmpty()) cofre.ultimoEnvio = comeco
                cofre.erro = erro
                // Chave trocada por outro celular: insistir só gastaria bateria.
                if (erro == "chave") WorkManager.getInstance(contexto).cancelUniqueWork(NOME)
                erro
            }
        }

        private suspend fun tentar(contexto: Context, chave: String, ultimo: Long): String {
            if (HealthConnectClient.getSdkStatus(contexto) != HealthConnectClient.SDK_AVAILABLE) return "leitura"
            val leitura = Leitura(contexto)
            if (leitura.permitidas().none { it in Leitura.TIPOS }) return "permissao"
            // O relógio pode entregar a noite com atraso: relê sempre dois dias a mais.
            val dias = if (ultimo == 0L) 30L else ((System.currentTimeMillis() - ultimo) / DIA + 3).coerceIn(3, 30)
            val corpo = leitura.pedido(dias).toString().toByteArray()
            val conexao = URL("$origem/api/saude/android").openConnection() as HttpURLConnection
            return try {
                conexao.requestMethod = "POST"
                conexao.connectTimeout = 20_000
                conexao.readTimeout = 60_000
                conexao.instanceFollowRedirects = false // a chave não vai para outro endereço
                conexao.doOutput = true
                conexao.setRequestProperty("Content-Type", "application/json")
                conexao.setRequestProperty("Authorization", "Bearer $chave")
                conexao.setFixedLengthStreamingMode(corpo.size)
                conexao.outputStream.use { it.write(corpo) }
                when (conexao.responseCode) {
                    200 -> ""
                    401 -> "chave"
                    else -> "rede"
                }
            } finally {
                conexao.disconnect()
            }
        }
    }
}
