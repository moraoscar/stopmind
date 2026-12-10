# Changelog — STOPMind!

Todos los cambios relevantes del proyecto se documentan en este archivo siguiendo [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y [Versionado Semántico (SemVer)](https://semver.org/lang/es/).

> **Guía rápida al preparar una nueva versión para App Store / Google Play:**
> 1. Mueve los puntos de `[Unreleased]` a una nueva sección `[X.Y.Z] - AAAA-MM-DD`.
> 2. Actualiza `expo.version` en `apps/mobile/app.json` para que coincida con `X.Y.Z`.
> 3. Usa el resumen de la versión como base para el campo *"Novedades de esta versión"* en App Store Connect.

---

## [Unreleased]

---

## [1.3.0] - 2026-12-10

### Novedades para usuarios *(listo para App Store / Google Play)*
```text
¡STOPMind! da un gran salto en la versión 1.3.0!

• Ahora disponible en Español, Inglés y Portugués: elige tu idioma desde la pantalla de inicio (con categorías, alfabetos y revisión inteligente adaptados).
• Nuevo Modo Oscuro de alto contraste (Claro, Oscuro o Automático según tu dispositivo).
• Modo Solo vs. Bot: reta de 1 a 3 bots sin internet en dificultad Fácil, Medio o Difícil.
• Reconexión automática en salas Online: si cambias de app o pierdes señal un momento, recuperas tu lugar, tus respuestas y tu puntaje sin salir de la partida.
• Compartir Podio: genera y comparte una tarjeta visual del podio final directo en WhatsApp o redes.
• Nueva opción "Ruleta animada de letra" en configuración (desactivada por defecto) para añadir suspenso durante el 3…2…1… sin dar ventaja previa.
```

### Detalle técnico (Agregado)
- **Modo Oscuro (`ThemeContext.tsx`, `tokens.ts`, `playerStorage.ts`, `app.json`)**:
  - Nueva paleta oscura Midnight Navy + Slate con contraste WCAG AA+ y selector `Auto / Claro / Oscuro` en Inicio (`userInterfaceStyle: "automatic"`).
- **Multi-idioma ES / EN / PT (`translations.ts`, `I18nContext.tsx`, `wordBank.ts`, `packages/shared`, `apps/api`, `apps/realtime`)**:
  - Selector `ES / EN / PT` en Inicio, diccionarios offline de pistas/bot en los 3 idiomas, y soporte `lang: 'es' | 'en' | 'pt'` retrocompatible en `/v1/validate-round`, `/v1/hint` y `/v1/define-word` con claves de caché aisladas por idioma.
- **Reconexión automática Online (`roomEngine.ts`, `GameContext.tsx`, `play.tsx`, `results.tsx`)**:
  - Ventana de gracia de 60 s en Durable Objects con `reconnectToken`, rehidratación de ronda/respuestas/resultados/debate vía `rejoin_room`, backoff automático y reconexión inmediata al volver a primer plano (`AppState`).
- **Modo Solo vs. Bot (`soloBotEngine.ts`, `setup.tsx`, `play.tsx`, `GameContext.tsx`)**:
  - De 1 a 3 rivales offline (`Fácil` / `Medio` / `Difícil`) con progreso en vivo, tiempos realistas de STOP y respeto de la regla anti-repetición entre categorías.
- **Compartir Podio (`SharePodiumCard.tsx`, `results.tsx`)**:
  - Tarjeta visual 4:5 capturada en PNG (`react-native-view-shot` + `expo-sharing`) con respaldo automático a texto en web o entornos sin módulo nativo.
- **Ruleta animada de letra opcional (`countdown.tsx`, `setup.tsx`, `packages/shared`)**:
  - Interruptor `letterRoulette` (`false` por defecto): gira letras al azar durante el conteo `3…2…1…` y revela la letra real justo al arrancar la ronda.

---

## [1.2.3] - 2026-12-08

### Novedades para usuarios *(listo para App Store / Google Play)*
```text
¡Ahora tú y tus amigos también tienen la última palabra en STOPMind!

• Nuevo modo Debatir en resultados: pon a votación cualquier palabra dudosa de otro jugador (con conteo en vivo). Quien escribió la palabra no puede votar y, si la sala la rechaza, pasa a 0 puntos para todos los que la escribieron.
• Ayuda de definición en debates: cuando la revisión inteligente está activa, cualquier jugador puede consultar una definición breve visible para toda la sala antes de votar.
• Nuevo interruptor "Permitir debatir palabras" en la configuración previa a la partida (activo por defecto).
• Ortografía más estricta en español: se rechazan palabras mal escritas, manteniendo la tolerancia a tildes, mayúsculas y ñ/n.
```

### Detalle técnico (Agregado)
- **Panel CLI de KPIs (`npm run kpis`, `scripts/kpis.mjs`, `POST /v1/kpi-event`, `apps/api/src/services/kpi.ts`)**:
  - Contadores atómicos anónimos en DynamoDB (`KPI#TOTAL` y `KPI#DAY#YYYY-MM-DD`, cero PII, \$0/mes) para salas creadas (Online, Wi-Fi local y Solo), rondas validadas, palabras válidas vs. inválidas, hits de caché, pistas, definiciones IA y debates (iniciados, aprobados y rechazados).
  - Comando `npm run kpis` (con flags `--days=N`, `--no-logs` y `--json`) para consultar al instante totales, diccionario cacheado (`WORD_V2#`/`WORD#`/`DEF_V1#`) y actividad diaria en la terminal.
- **Debate / votación de palabras en resultados (`DebateModal.tsx`, `setup.tsx`, `results.tsx`, `GameContext.tsx`, `EmbeddedHostEngine.ts`, `roomEngine.ts`, `scoring.ts`, `POST /v1/define-word`)**:
  - Nueva opción en la configuración previa del juego (**Permitir debatir palabras**, activa por defecto) para habilitar o deshabilitar los debates en la sala.
  - En la pantalla de resultados multijugador (**Wi-Fi local** y **Modo Online**), cualquier jugador puede pulsar **Debatir** sobre una palabra válida escrita por otro jugador.
  - Se abre un modal con fondo desenfocado (`BlurView`) para toda la sala donde votan los demás jugadores (excluyendo al jugador debatido y a quienes escribieron esa misma palabra) con conteo en vivo y temporizador de 45 s (el empate mantiene la validez; mayoría de "No es válida" la anula).
  - Si la **Revisión IA** está activa, el modal muestra el botón **Ayuda: buscar definición (IA)** (`POST /v1/define-word` con caché en DynamoDB `DEF_V1#`), ejecutando una sola consulta compartida para toda la sala.
  - Cuando una palabra es rechazada, pasa automáticamente a **0 puntos** para el jugador debatido **y para cualquier otro jugador que haya escrito la misma palabra**, recalculando puntajes y posiciones en la tabla al instante.

### Detalle técnico (Mejorado)
- **Ortografía estricta en validación de palabras (`apps/api/src/services/gemini.ts`, `apps/api/src/services/cache.ts`, `packages/shared/src/scoring.ts`)**:
  - Se endureció la regla del juez de IA para exigir ortografía correcta en español y rechazar faltas ortográficas o errores tipográficos (p. ej. `"girafa"`, `"jirapa"`, `"mansana"`, `"baca"` en Animal, `"bayena"`), manteniendo la tolerancia a tildes/acentos, mayúsculas y `ñ`/`n` (p. ej. `"Maria"`/`"María"`, `"Peru"`/`"Perú"`, `"pina"`/`"piña"`).
  - Se versionó el prefijo de caché en DynamoDB (`WORD#` → `WORD_V2#`) para invalidar automáticamente veredictos antiguos guardados con la regla permisiva sin necesidad de borrar la tabla.
  - Se simplificó `areWordsSimilar` en `@stopmind/shared` para comparar únicamente ortografía normalizada exacta (sin agrupar equivalentes fonéticos ni transposiciones como `"Jirafa"`/`"Girafa"` o `"Manzana"`/`"Manazna"`).

---

## [1.2.2] - 2026-12-03

### Novedades para usuarios *(listo para App Store / Google Play)*
```text
¡Cada ronda de STOPMind! ahora es aún más emocionante!

• Cuenta regresiva 3… 2… 1… con vibración y sonidos al iniciar cada ronda, al presionar STOP y al celebrar el 1.er lugar (con controles de Sonido y Vibración en Inicio).
• Reacciones en vivo en la tabla de posiciones (😄 😢 🫣 ⏳ 🎉) visibles incluso si estás revisando el detalle de categorías.
• Nueva regla opcional: evita repetir la misma palabra en varias categorías.
• Mejor experiencia en iPhone Duo, enlaces de invitación Android y ajustes de permisos.
```

### Detalle técnico (Agregado)
- **Pantalla de cuenta regresiva `3… 2… 1…` + vibración y sonidos de partida (`countdown.tsx`, `expo-audio`, `gameFeedback.ts`, `playerStorage.ts`, `GameContext.tsx`, `index.tsx`, `results.tsx`)**:
  - Nueva pantalla previa al inicio de cada ronda con el fondo de palabras desenfocadas y números grandes centrados (`3 → 2 → 1`) que se encogen con cada pulso (`countdown-tick.wav` + háptico ligero) manteniendo el tiempo completo de juego sincronizado en **Solo**, **Wi-Fi local** y **Online**.
  - Al finalizar el conteo y arrancar la ronda, todos los teléfonos vibran con un patrón distintivo y reproducen el sonido de inicio (`round-start.wav`) para avisar al instante que el reloj comenzó a correr.
  - Sonidos y vibración diferenciados al presionar **STOP / tiempo agotado** y fanfarria breve al celebrar el **1.er lugar** con confeti (respetando el interruptor de silencio del dispositivo y sin pausar música de fondo).
  - Controles rápidos de **Sonido** y **Vibración** guardados localmente en el dispositivo desde la pantalla de inicio.
- **Reacciones en vivo en la tabla de posiciones (`reactions.ts`, `LeaderboardReactionOverlay.tsx`, `GameContext.tsx`, `EmbeddedHostEngine.ts`, `roomEngine.ts`, `results.tsx`)**:
  - Barra de 5 reacciones en la tabla de posiciones (**😄 Feliz**, **😢 Triste**, **🫣 Espiando**, **⏳ Apúrate** y **🎉 Celebración**) sincronizadas en tiempo real en **Wi-Fi local**, **Modo Online** y **Solo**, con validación estricta de lista blanca y protección anti-spam.
  - Al reaccionar, la medalla de posición del jugador cambia con animación por el emoji durante ~3.8 segundos; además, si otro jugador tiene el scroll abajo leyendo el detalle por categoría, aparece una píldora flotante debajo del encabezado con el avatar, nombre y reacción para que nunca se la pierda.
- **Regla opcional "No repetir palabra entre categorías" (`packages/shared`, `setup.tsx`, `play.tsx`, `GameContext.tsx`, `EmbeddedHostEngine.ts`, `roomEngine.ts`)**:
  - Nuevo interruptor en la configuración previa a la partida: cuando está activo, si un jugador escribe la misma palabra en más de una categoría (ej. *Azul* en *Color* y en *Cosa*), solo puntúa la primera ocurrencia y las repetidas valen `0` puntos (sin penalizar a otros jugadores que la hayan usado legítimamente en esa categoría).
  - Aviso visual en vivo durante la partida (`Repetida` / `Ya usada en "…" (0 pts)`) para alertar al jugador mientras escribe.
- **Riel lateral dedicado para iPhone Duo en iOS 27 (`iphoneDuo.ts`, `useIphoneDuoRail.ts`, `DuoSideRail.tsx`, `setup.tsx`, `play.tsx`, `results.tsx`)**:
  - Detecta de forma exclusiva el **iPhone Duo** cuando iOS 27 muestra la barra lateral vertical debajo de la hora y señal Wi-Fi (sin afectar iPhones tradicionales, iPad ni Android).
  - Mueve automáticamente los botones principales (**Jugar**, **Siguiente**, **STOP**, **Jugar de nuevo**, **Finalizar** e **Inicio**) a la columna lateral derecha al alcance del pulgar, liberando espacio vertical para las categorías, el teclado y los resultados.

### Corregido
- **Verificación de Android App Links (`apps/web/.well-known/assetlinks.json`, `package.json`)**: publicado el archivo `.well-known/assetlinks.json` con las huellas SHA-256 de firma de Google Play para verificar el dominio `stopmind.cxvone.com` y habilitar enlaces profundos `/join` en Android.
- **Solicitud de permiso de cámara conforme a Apple Guideline 5.1.1 (`QrScannerView.tsx`)**: reemplazado el botón `"Permitir cámara"` por `"Continuar"` y ajustado el texto previo al diálogo del sistema para describir el uso del escáner QR de forma neutral, manteniendo el enlace a **Ajustes** cuando el acceso está desactivado y la alternativa de código manual.

---

## [1.2.1] - 2026-11-27

### Novedades para usuarios *(listo para App Store / Google Play)*
```text
¡STOPMind! ahora es aún más divertido, personalizable y pulido!

• Avatares y colores.
• Celebración con confeti: quienes queden en 1.er lugar en cada ronda (y en el podio final) celebran con confeti en toda la pantalla.
• Finaliza la partida cuando quieras: cierra el juego en cualquier ronda conservando los puntajes acumulados para ver al ganador al instante.
• Mejora visuales.
```

### Detalle técnico (Agregado)
- **Avatares inclusivos sin fondo + selector de color de fondo personalizable (`apps/mobile/assets/avatars/`, `AvatarPickerModal`, `PlayerAvatar`, `playerStorage.ts`)**:
  - 16 ilustraciones 3D transparentes incluidas en la app cubriendo niños, niñas, jóvenes, adultos (con y sin barba/bigote), calvos (con y sin barba), mujeres de cabello corto/largo/rizos, abuelos y abuelas con diversidad de tonos de piel, y 12 colores de fondo a elección del jugador.
  - Guardado 100 % local en el dispositivo junto al apodo, selector con vista previa en vivo en Inicio y Unirse, y sincronización automática de personaje + color en salas **Wi-Fi local**, **Modo Online** y **Resultados / Podio final** (retrocompatible).
- **Finalizar partida anticipadamente (`GameContext`, `EmbeddedHostEngine`, `OnlineRoomEngine`, `play.tsx`, `results.tsx`)**:
  - Nueva opción **Finalizar partida** (con confirmación) disponible entre rondas en la pantalla de resultados y en la barra superior durante una ronda activa, compatible con **Solo**, **Wi-Fi local** y **Modo Online**.
  - Cierra la partida conservando los puntajes acumulados hasta el momento, muestra inmediatamente el **podio y resultados finales** a todos los jugadores y permite elegir entre **JUGAR DE NUEVO** o volver al **Inicio**; además añade botón **Salir** con confirmación para invitados.
- **Confeti de celebración en pantalla completa para el primer lugar en cada ronda (`ConfettiCelebration`, `celebration.ts`, `results.tsx`)**:
  - Al finalizar cada ronda (y con lluvia reforzada en los resultados finales), los participantes que ocupen el **1.er lugar** en la tabla de posiciones (incluyendo empates en primer puesto) ven una animación fluida de confeti en toda la pantalla sin bloquear botones ni desplazamiento.
  - Respeta la preferencia de accesibilidad **Reducir movimiento** del sistema operativo y no se dispara en rondas sin puntos.
- **Pipeline local de release para macOS (`scripts/release-mobile.mjs`, `docs/pipeline-release-local.md`)**:
  - Automatiza validación (`lint`, `typecheck`, `test`), sincronización nativa, compilación firmada de Android (`.apk` + `.aab`) y archivo/subida de iOS (`.ipa`) a App Store Connect / TestFlight en un solo comando (`npm run release:mobile`).

### Corregido
- **Selector de cantidad de rondas en configuración de partida (`apps/mobile/src/app/setup.tsx`)**: agregado ajuste flexible (`flex: 1`, `minWidth: 0`) al bloque de título/subtítulo y `flexShrink: 0` al contador `− / +` para evitar que los botones se desborden fuera de la tarjeta en pantallas pequeñas.

---

## [1.1.0] - 2026-11-22

### Novedades para usuarios *(listo para App Store / Google Play)*
```text
¡Ahora puedes jugar STOPMind! con tus amigos incluso a distancia! En esta versión mejoramos la forma de conectarte y hacemos cada partida aún más rápida:

• Nuevo Modo Online privado: crea una sala con código de 4 letras y juega con amigos aunque estén en otra ciudad, sin cuentas ni registros.
• Invita en un toque: comparte el código o enlace de tu sala directamente por WhatsApp, Mensajes o el QR en pantalla.
• Tu nombre siempre listo: ahora la app recuerda tu apodo en tu teléfono para que entres a jugar de inmediato cada vez que la abras.
• Cuéntanos qué te parece: incorporamos la opción para calificar STOPMind! directamente desde la app.
• Mejor conexión entre teléfonos en red Wi-Fi local y ajustes generales de diseño y fluidez.

¡Gracias por jugar STOPMind! Si te diviertes con la app, déjanos una reseña.
```

### Detalle técnico (Agregado)
- **Modo Online privado a distancia** (`apps/realtime` + `apps/mobile`):
  - Nuevo servicio en tiempo real (`apps/realtime`) sobre WebSockets cifrados (`WSS` / TLS 1.3) con salas privadas efímeras en memoria RAM, soporte para hasta 16 jugadores por sala, transferencia automática de anfitrión y validación inteligente de palabras reutilizando `@stopmind/shared`.
  - Selector **`Wi-Fi local` / `Online`** en la pantalla de configuración de partida (`setup.tsx`) y en la pestaña de código manual al unirse (`join.tsx`).
  - Botón nativo de **Compartir invitación** (`Share.share`) con enlace HTTPS clickable (`https://stopmind.cxvone.com/join?room=XXXX`) compatible con **Universal Links (iOS)**, **App Links (Android)** y página puente web de respaldo (`apps/web/join.html` + `/.well-known/apple-app-site-association`) para abrir STOPMind! directamente en la sala.
- **Persistencia local del nombre del jugador** (`apps/mobile/src/utils/playerStorage.ts`, `GameContext.tsx`):
  - El apodo del jugador se guarda **exclusivamente en el dispositivo** mediante `expo-file-system` (`Paths.document`, sin llamadas a APIs externas) y `localStorage` en web.
  - Se carga de manera síncrona al abrir la app para mostrar el nombre guardado desde el primer instante, tanto en la pantalla de inicio como al unirse a salas.
- **Solicitud nativa de reseña en tienda** (`expo-store-review`, `apps/mobile/src/utils/storeReview.ts`):
  - Usa la alerta oficial de iOS (`StoreKit`) y Android (*Play In-App Review*) al terminar la 2.ª partida completa (con pausa de 7 días entre solicitudes y sin filtrado de reseñas, 100 % compatible con políticas de Apple y Google).
  - Enlace directo **⭐ Calificar app** en el pie de la pantalla de inicio.
- **Soporte de red local Android para producción (iPhone ↔ Android)**:
  - Nuevo plugin de configuración Expo `apps/mobile/plugins/withAndroidLanNetwork.js` que configura `network_security_config.xml` y agrega los permisos `ACCESS_WIFI_STATE`, `CHANGE_WIFI_MULTICAST_STATE` y `ACCESS_NETWORK_STATE`.
  - Adquisición y liberación automática de `WifiManager.MulticastLock` en `LanServerModule.kt` para descubrimiento confiable `_stopmind._tcp.` entre dispositivos Android y iOS.

### Corregido
- **Tabla de posiciones justa con desempate por STOP y ranking de competencia estándar (`packages/shared/src/scoring.ts`, `EmbeddedHostEngine.ts`, `apps/realtime/src/roomEngine.ts`, `results.tsx`)**: el anfitrión ya no gana empates por defecto; ante igualdad de puntos gana quien presionó STOP primero, y si ninguno presionó STOP ambos comparten posición (ej. `1, 1, 3` o `1, 1, 3, 4`), mostrando banner de empate en resultados finales cuando corresponde.
- **Creación/unión de salas Online y enlaces `stopmind://` en iOS/Android (`apps/mobile/src/utils/security.ts`, `apps/realtime/src/index.ts`)**: sustituido `new URL()` por `parseStrictUrl()` compatible con React Native/Hermes y habilitado `Origin` del mismo origen en `apps/realtime` para el handshake nativo WebSocket de iOS (manteniendo el bloqueo CSWSH contra orígenes de terceros).
- **Detección de respuestas repetidas (`packages/shared/src/scoring.ts`)**: corregidos falsos positivos por similitud laxa de 1–2 letras entre palabras, nombres o apellidos distintos (ej. *Frías* vs *Farías*, *María* vs *Mario*, *Daniel* vs *Daniela*, *Perro* vs *Pero*), conservando la detección exacta por tildes, equivalentes fonéticos en español (*Gómez*/*Gomes*, *Jirafa*/*Girafa*) y trasposiciones accidentales en palabras largas.

### Seguridad y Resiliencia
- **Recuperación segura global (`AppErrorBoundary`)**: pantalla de recuperación amigable con código de correlación opaco (`SM-XXXX-XXXX`), sin exponer trazas ni rutas internas, y hook `setCrashReporter()` listo para conectar Sentry o Crashlytics.
- **Whitelist estricta en Deep Links, QR y WebSockets** (`apps/mobile/src/utils/security.ts`, `network.ts`, `GameContext.tsx`): valida esquema, dominio oficial o IP privada LAN (bloqueando hosts de terceros, `ws://` públicos e IPs de metadatos en nube).
- **Validación de esquemas y cotas anti-DoS**:
  - `BoundedMap` (máx. 500 entradas) y validación/sanitización de salidas en `apiValidator.ts`, además de exigir `https://` en endpoints públicos.
  - `EmbeddedHostEngine.ts`: tope de `16 KB` por mensaje, máximo `12` jugadores, saneamiento de `answers` contra contaminación de prototipos y error opaco sin revelar el código de sala.
  - `GameContext.tsx`: validación en tiempo de ejecución de `RoomSnapshot` y `RoundResults` antes de renderizar.
  - `apps/realtime`: validación de cabecera `Origin` (mitigación CSWSH) y límite de tamaño de frame WebSocket en el borde.
- **Hardening Android y Cadena de Suministro**: `android:allowBackup="false"`, pruebas unitarias de seguridad en `apps/mobile` y scripts `security:audit` / `security:sbom`.


### Cambiado
- **Privacidad y textos visibles sin exposición de proveedores**:
  - Política de Privacidad (`https://stopmind.cxvone.com/app-privacy`, ES/EN) actualizada para cubrir las salas Online privadas efímeras y redactada de forma agnóstica a proveedores externos.
  - Etiqueta de resultados actualizada de `✨ IA Gemini` a **`✨ Revisión IA`** y textos de estado simplificados en la app.

### Corregido
- **Landing web (`https://stopmind.cxvone.com`)**:
  - Se limpió la barra de estado y la *Dynamic Island* (`9:41`) en las capturas promocionales (`screen-splash.png`, `screen-home.png`, `screen-play.png`).
  - Se actualizó el correo de soporte y ajustes visuales de contraste en `apps/web/index.html`.

---

## [1.0.0] - 2026-11-21

### Novedades para usuarios *(listo para App Store / Google Play)*
```text
¡Bienvenido a STOPMind!, el clásico juego de palabras (STOP, Basta y Tutti Frutti) pensado para jugar con amigos y familia desde tu teléfono:

• Juega en grupo por Wi-Fi sin necesidad de internet: crea una sala, muestra el código QR y todos entran en segundos.
• Personaliza tu partida: elige categorías, tiempo, rondas, letras sin repetir y activa el botón de ayuda si quieres un reto distinto.
• Puntuación automática y justa: 100 puntos por palabra única, 50 si coincide con otro jugador y revisión inteligente opcional.
• Sin cuentas, sin contraseñas y sin anuncios invasivos.
```

### Lanzamiento inicial a producción
- **Arquitectura Monorepo Nx**:
  - `packages/shared`: lógica compartida de puntuación (`100 / 50 / 0`), validador local insensible a tildes y errores leves, y mazo Fisher-Yates de letras sin repeticiones entre partidas consecutivas.
  - `apps/mobile`: app móvil iOS y Android con Expo SDK 58, React Native 0.88.1 y Expo Router.
  - `apps/api`: backend serverless HTTPS para validación inteligente opcional de palabras y ayudas, con caché temporal y protección anti-abuso.
  - `apps/web`: landing promocional (`https://stopmind.cxvone.com`) y Política de Privacidad pública (`https://stopmind.cxvone.com/app-privacy`).
- **Multijugador Wi-Fi local sin internet**:
  - Servidor WebSocket embebido en el teléfono anfitrión (`LanServer` nativo en Swift `Network.framework` y Kotlin `ServerSocket`), descubrimiento automático Bonjour/NSD (`_stopmind._tcp`), invitación por código QR y código manual de 4 caracteres.
- **Experiencia de juego y diseño**:
  - Splash screen animado con Lottie (categorías → lluvia de palabras → desenfoque nativo → mano **STOP**) y pantalla principal con fondo difuminado de palabras y botón **JUGAR** adaptable al teclado en dispositivos pequeños (iPhone SE / iPhone 12).
  - Categorías clásicas, extras y personalizadas, selección de las 27 letras del español, temporizador sincronizado, rondas configurables y botón de ayuda con penalización personalizable (puntos, bloqueo o ambas).
  - Sistema centralizado de tokens de diseño en `apps/mobile/src/theme/tokens.ts`.
  - Preparación completa para App Store Connect: ícono opaco `1024×1024`, capturas (`1206×2622`), encabezados (`3840×1646`), cumplimiento de encriptación exenta (`ITSAppUsesNonExemptEncryption: false`) y textos ASO en español.
