#!/bin/bash
# Gera o app assinado com a chave definitiva, pronto para a Release do GitHub.
# A chave fica fora do repositório e a senha no Keychain: nenhuma das duas aparece aqui.
set -euo pipefail
cd "$(dirname "$0")"

export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home}"
export ANDROID_HOME="${ANDROID_HOME:-/opt/homebrew/share/android-commandlinetools}"
export SAMYEST_CHAVE="${SAMYEST_CHAVE:-$HOME/Documents/Samir/Assinatura do samyest.mind/samyestmind-assinatura.p12}"
[ -f "$SAMYEST_CHAVE" ] || { echo "Não achei a chave em: $SAMYEST_CHAVE" >&2; exit 1; }
SAMYEST_SENHA="$(security find-generic-password -s 'samyest.mind assinatura Android' -w)"
export SAMYEST_SENHA

# Sem daemon, para a senha não ficar num processo aberto depois daqui.
gradle --no-daemon -q assembleRelease

mkdir -p app/build/entrega
cp app/build/outputs/apk/release/app-release.apk app/build/entrega/samyestmind.apk
"$ANDROID_HOME/build-tools/36.0.0/apksigner" verify --print-certs app/build/entrega/samyestmind.apk | grep 'SHA-256'
shasum -a 256 app/build/entrega/samyestmind.apk
