package com.samyest.mind

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Bundle

/** Aberta pelo Android quando a pessoa pergunta por que o app quer os dados de saúde. */
class TelaPrivacidade : Activity() {
    override fun onCreate(salvo: Bundle?) {
        super.onCreate(salvo)
        try {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://samyestmind.vercel.app/privacidade.html")))
        } catch (e: ActivityNotFoundException) {
            // Sem navegador não há o que mostrar.
        }
        finish()
    }
}
