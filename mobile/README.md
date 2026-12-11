# Feishin para Android (fork ronaldosegundojr)

Empacota o build web do Feishin (`pnpm build:web`) num app Android com o Capacitor.
So existe neste fork: nao vai para o projeto oficial.

O APK e gerado pelo workflow **Fork Release** (job `android`). O projeto Android
(`android/`) e criado na hora do build, por isso nao fica no repositorio.

## Build local (opcional)

```bash
pnpm build:web
cd mobile
rm -rf www && cp -r ../out/web www
sed 's/"\${[A-Z0-9_]*}"/""/g' ../settings.js.template > www/settings.js
npm install
npx cap add android
cd android && ./gradlew assembleDebug
```

## Limitacoes conhecidas

- Usa o player web (sem mpv). O visualizador depende de "Usar audio da web".
- O servidor precisa aceitar CORS (Navidrome e Jellyfin aceitam por padrao).
- Tocar com a tela apagada depende do Android; se parar, desative a otimizacao de bateria para o app.
