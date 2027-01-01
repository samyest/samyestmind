plugins {
    id("com.android.application")
}

// Endereço de teste na rede de casa: gradle assembleDebug -Psite=http://192.168.0.10:4180/?c=...
// A versão de publicação sempre abre o site de verdade.
val siteDeTeste = providers.gradleProperty("site").getOrElse("https://samyestmind.vercel.app/")

android {
    namespace = "com.samyest.mind"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.samyest.mind"
        minSdk = 28 // a Conexão Saúde começa no Android 9
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
    }
    // A chave definitiva fica fora do repositório e a senha, no Keychain. Quem chama é o
    // android/gerar.sh; sem as duas, a versão de publicação sai sem assinatura.
    val chave = providers.environmentVariable("SAMYEST_CHAVE").orNull
    val senha = providers.environmentVariable("SAMYEST_SENHA").orNull
    signingConfigs {
        if (chave != null && senha != null) create("definitiva") {
            storeFile = file(chave)
            storePassword = senha
            keyAlias = "samyestmind"
            keyPassword = senha
        }
    }
    buildFeatures { buildConfig = true }
    buildTypes {
        debug {
            applicationIdSuffix = ".teste"
            buildConfigField("String", "SITE", "\"$siteDeTeste\"")
        }
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.findByName("definitiva")
            buildConfigField("String", "SITE", "\"https://samyestmind.vercel.app/\"")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("androidx.activity:activity:1.12.4")
    implementation("androidx.webkit:webkit:1.17.1")
    implementation("androidx.work:work-runtime:2.11.2")
    implementation("androidx.health.connect:connect-client:1.1.0")
}
