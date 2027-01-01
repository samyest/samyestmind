package com.samyest.mind

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.core.content.edit
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * O que o app guarda: a chave de envio, cifrada pelo Android Keystore, de quem ela é e
 * quando foi o último envio. Nenhum dado de saúde fica aqui (SEC-097).
 */
class Cofre(contexto: Context) {
    private val guardado = contexto.applicationContext.getSharedPreferences("conexao", Context.MODE_PRIVATE)

    val conta: String? get() = guardado.getString("conta", null)
    val ligado: Boolean get() = guardado.contains("chave")

    var ultimoEnvio: Long
        get() = guardado.getLong("ultimo", 0)
        set(v) = guardado.edit { putLong("ultimo", v) }

    /** Vazio quando está tudo certo; senão, um código curto que o site traduz. */
    var erro: String
        get() = guardado.getString("erro", "").orEmpty()
        set(v) = guardado.edit { putString("erro", v) }

    fun guardar(chave: String, conta: String) {
        val cifra = Cipher.getInstance(CIFRA).apply { init(Cipher.ENCRYPT_MODE, segredo()) }
        val texto = Base64.encodeToString(cifra.iv + cifra.doFinal(chave.toByteArray()), Base64.NO_WRAP)
        guardado.edit {
            clear()
            putString("chave", texto)
            putString("conta", conta)
        }
    }

    /** Nulo também quando o Keystore foi zerado: aí a pessoa conecta de novo. */
    fun chave(): String? = try {
        guardado.getString("chave", null)?.let {
            val bytes = Base64.decode(it, Base64.NO_WRAP)
            val cifra = Cipher.getInstance(CIFRA)
            cifra.init(Cipher.DECRYPT_MODE, segredo(), GCMParameterSpec(128, bytes, 0, IV))
            String(cifra.doFinal(bytes, IV, bytes.size - IV))
        }
    } catch (e: Exception) {
        null
    }

    /** Grava na hora: o app pode fechar logo depois de a pessoa sair da conta. */
    fun esquecer() = guardado.edit(commit = true) { clear() }

    private fun segredo(): SecretKey {
        val cofre = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (cofre.getKey(NOME, null) as? SecretKey)?.let { return it }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
            init(
                KeyGenParameterSpec.Builder(NOME, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256)
                    .build()
            )
            generateKey()
        }
    }

    private companion object {
        const val NOME = "envio"
        const val CIFRA = "AES/GCM/NoPadding"
        const val IV = 12
    }
}
