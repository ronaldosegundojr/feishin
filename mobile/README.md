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

## O que o app faz alem do Feishin web

- **Tela de celular:** o Feishin ja tem layout proprio para telas de ate 768px (player e menu moveis).
  O app respeita a barra de status e a de navegacao (`adjustMarginsForEdgeToEdge`) com barra de status escura.
- **Tocar com a tela apagada:** `src/media-session-bridge.js` repassa o `navigator.mediaSession` do Feishin
  (titulo, artista, capa, play/pause/proxima/anterior/seek) para o plugin `@capgo/capacitor-media-session`,
  que liga um servico em primeiro plano do Android enquanto toca. Aparece a notificacao com controles e na tela de bloqueio.
- **Audio:** usa o player web (o mpv nao existe no Android). "Usar audio da web" ja vem ligado por padrao,
  o que mantem equalizador, ReplayGain e Visualizacoes funcionando.

## Limitacoes conhecidas

- O servidor precisa aceitar CORS (Navidrome e Jellyfin aceitam por padrao).
- Alguns fabricantes (Xiaomi/POCO, Samsung) matam apps em segundo plano: se parar, marque o app como
  "Sem restricoes" em Bateria.
