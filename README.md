# 🎓 Nodus Academy IA

Plataforma de cursos prácticos para **implementación de IA en empresas**. Diseñado por profesionales que han implementado IA exitosamente en empresas reales.

## 🚀 Stack Tecnológico

- **Frontend**: Next.js 15 + React 19 + TypeScript
- **Styling**: Tailwind CSS
- **Backend**: Next.js API Routes
- **Database**: Firebase Firestore
- **Auth**: Firebase Authentication
- **Payments**: Stripe
- **Hosting**: Vercel

## 📁 Estructura del Proyecto

```
nodus-academy/
├── src/
│   ├── app/              # Rutas y páginas Next.js
│   │   ├── layout.tsx    # Layout principal
│   │   ├── page.tsx      # Home / Landing page
│   │   ├── cursos/       # Rutas de cursos
│   │   ├── dashboard/    # Dashboard de usuario
│   │   └── api/          # API endpoints
│   ├── components/       # Componentes reutilizables
│   └── lib/              # Utilidades y helpers
├── public/               # Assets estáticos
├── docs/                 # Documentación
└── package.json
```

## 🎯 Casos de Éxito Incluidos

- Agrovida (agrovidacol.com)
- INNOVA (innovaloft.com)
- Agrovida Token (agrovidatoken.com)
- Soy Fungi (soyfungi.com)
- iAgro (iagro.bio)

Los logos van en `public/logos/` y se declaran en `CASOS` de `src/app/page.tsx`.

## 🏃 Quick Start

```bash
# Instalar dependencias
npm install

# Ejecutar en desarrollo
npm run dev

# Build para producción
npm run build
npm start
```

La aplicación estará disponible en: http://localhost:3000

## 📝 Configuración

Crear archivo `.env.local`:

```env
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
FIREBASE_PRIVATE_KEY=
FIREBASE_CLIENT_EMAIL=
STRIPE_PUBLIC_KEY=
STRIPE_SECRET_KEY=
```

## 📚 Rutas Principales

- `/` - Landing page con casos de éxito
- `/cursos` - Catálogo de cursos
- `/cursos/[courseId]` - Detalle del curso
- `/dashboard` - Panel del usuario
- `/certificados` - Descargar certificados

## 🔄 Fases de Desarrollo

- [x] Fase 1: Landing page con casos de éxito
- [ ] Fase 2: Detalle de cursos
- [ ] Fase 3: Sistema de pagos
- [ ] Fase 4: Dashboard de usuario
- [ ] Fase 5: Certificados

## 👥 Contribuidores

- Claude Haiku 4.5

## 📄 Licencia

Privado - Agrovida39/Innovaloft

## Modo real de la academia (Firebase propio + PSE por InnovaPay)

Nodus Academy es independiente de INNOVA: tiene su propio proyecto de Firebase (`project-658171035605`) para los
usuarios, los cursos, la wallet de cada estudiante y el súper admin. InnovaPay es solo la pasarela de pago: el servidor
de Nodus crea el cobro PSE con la API «Cobros desde otro sitio» y acredita la wallet cuando InnovaPay confirma el pago.

El sitio tiene dos modos:

- **Demostración** (por defecto): datos de ejemplo en el navegador; ningún pago es real.
- **Real**: login con correo o Google, cursos guardados en Firestore, recargas reales por PSE.

Variables en Netlify → Site configuration → Environment variables (los secretos nunca van al repositorio):

| Variable | Valor |
| --- | --- |
| `NEXT_PUBLIC_ACADEMIA_REAL` | `1` para encender el modo real. |
| `FIREBASE_SERVICE_ACCOUNT` | Clave privada de la cuenta de servicio del proyecto (el JSON completo o en base64). Secreta. |
| `INNOVAPAY_KEY` | Llave de comercio `ipk_…` que da InnovaPay → «Cobros desde otro sitio». Secreta. |
| `INNOVAPAY_WEBHOOK_SECRET` | Secreto del aviso firmado de InnovaPay. Secreto. |
| `INNOVAPAY_API` | Opcional. Por defecto `https://innovaloft.com`. |
| `NODUS_SITIO` | Opcional. Por defecto `https://nodus-academy.netlify.app` (a donde vuelve el estudiante tras pagar). |

Videos protegidos con Bunny Stream (opcional; sin esto se pegan enlaces de YouTube o Vimeo):

| Variable | Valor |
| --- | --- |
| `BUNNY_LIBRARY_ID` | ID de la biblioteca de video (Bunny → Stream → la biblioteca → API). |
| `BUNNY_API_KEY` | API Key de esa biblioteca (misma pantalla). Secreta. |
| `BUNNY_TOKEN_KEY` | Token Authentication Key (la biblioteca → Security). Con ella el enlace del reproductor vence. Secreta. |

En InnovaPay, la URL del aviso es `https://nodus-academy.netlify.app/api/webhooks/innovapay`.

### Conector de Claude (MCP)

`POST /api/mcp` es un conector MCP (HTTP, sin sesión) para que Claude revise y pruebe la academia en vivo: estado de la
base, de Bunny y de InnovaPay, cursos, videos de Bunny y recargas. La llave se crea en el súper admin → pestaña
**Claude**; se ve una sola vez y en la base solo queda su huella (colección `llaves_claude`). Va en la cabecera
`X-Nodus-Key: nds_…` (o `Authorization: Bearer nds_…`). Cada llamada queda en `auditoria_claude`. El conector crea
cursos en borrador y solo publica con la herramienta `cambiar_estado`, después de confirmarlo con la persona.

Desde Claude Code en un computador:

```bash
claude mcp add --transport http nodus https://nodus-academy.netlify.app/api/mcp --header "X-Nodus-Key: <la llave>"
```

En la app de Claude (Configuración → Conectores → Agregar conector personalizado) la URL es
`https://nodus-academy.netlify.app/api/mcp`, sin llave: al oprimir «Conectar» se abre la página
`/academia/conectar`, el súper admin entra con su cuenta y oprime «Permitir» (OAuth 2.1 con PKCE; la app de Claude se
registra sola). Nodus le entrega una llave que aparece en la pestaña **Claude** como «App de Claude · …» y se revoca
allí; volver a conectar la misma app revoca la anterior. También sirve la forma vieja, con la llave en la dirección
(`/api/mcp/<la llave>`), que es secreta como la llave.

**Celeste (solo lectura).** El panel personal del dueño entra al mismo `POST /api/mcp` con
`Authorization: Bearer <CLAUDE_CELESTE_KEY>` (variable de entorno de Netlify; nunca va al repositorio ni a la base).
Con esa llave `tools/list` muestra solo las herramientas de lectura (`readOnlyHint: true`), incluidas las que se
agreguen después: cada herramienta nueva debe marcarse como lectura o escritura (en el estudio, las nuevas quedan como
escritura hasta agregarlas a `LECTURA_ESTUDIO`). Lo que escribe, publica, borra, cobra o gasta créditos responde
«No autorizado». Los correos salen enmascarados; `negocio` da ventas, recargas y estudiantes solo en cifras. Sin la variable,
o si mide menos de 24 caracteres, esa entrada queda cerrada.

### Nodus IA y la fábrica de cursos

**Tutoriales de INNOVA.** En un proyecto de INNOVA, cada clase tiene el botón «Publicar en INNOVA» (o la herramienta
`publicar_en_innova` en el chat y en el conector). La clase queda en `tutoriales_innova` y sale en
`/api/innova/tutoriales`, que es público y que innovaloft.com lee cada minuto. No se cambia el código de INNOVA.

En el súper admin, la pestaña **Nodus IA** es el chat para crear cursos completos (OpenAI, la misma llave de INNOVA).
Cada curso es un proyecto (`proyectos_ia`) con su memoria, su pensum, el guion de cada clase en el molde fijo
(portada, objetivo, pizarra, ejemplo real, resumen y «Tu turno») y la conversación guardada. Aprobar un guion y mandar
una clase a la fábrica salen como tarjeta con el costo y solo se hacen con «Sí, hazlo». El curso se crea en borrador;
publicarlo sigue siendo un paso de la persona. Las mismas herramientas están en el conector de Claude.

La pestaña **Conexiones** dice qué servicio está listo (sin mostrar llaves). Variables en Netlify:

| Variable | Para qué |
| --- | --- |
| `OPENAI_API_KEY` | Cerebro de Nodus IA (la misma de INNOVA). Secreta. |
| `OPENAI_MODEL_NODUS` | Opcional. Modelo del chat (por defecto `gpt-5.6-sol`; si no está, `OPENAI_MODEL` o `gpt-5.5`). |
| `ELEVENLABS_API_KEY` | Voces y sincronía de palabras. Secreta. |
| `MAGNIFIC_API_KEY` | Voz de Alejo (id 76), imágenes y música. Secreta. |
| `APIMART_API_KEY` | Imágenes y clips con IA. Secreta. |
| `GITHUB_TOKEN_FABRICA` | Token de GitHub (permiso Actions: escritura en este repositorio) para mandar clases a la fábrica de video. Secreto. |

### Fábrica de video

«Armar clase» dispara el flujo `.github/workflows/fabrica.yml` de este repositorio con el proyecto y la clase. El flujo
corre `herramientas/fabrica/armar.mjs`:

1. Pide a Nodus el guion aprobado (`POST /api/fabrica`, acción `clase`).
2. Hace la voz de cada escena: Magnific (Alejo, id 76) y el tiempo de cada palabra con Whisper de OpenAI
   (`/api/fabrica/tiempos`), o ElevenLabs con sus tiempos. Las voces se guardan en la caché de Actions: una escena
   cuyo texto no cambió no se vuelve a pagar.
3. Baja los clips (enlaces https) y pinta la pizarra con `herramientas/pizarra/render.mjs`. Un clip sin enlace sale
   como tarjeta con su rótulo.
4. Revisa que el primer cuadro no sea negro, sube el MP4 a Bunny (TUS, con la firma que da Nodus) y avisa el resultado:
   la clase queda «listo» con su video y, si el curso ya existe, el video queda en su lección (el curso sigue en
   borrador). Si algo falla, la clase queda en «error» con el motivo y se puede reintentar.

El flujo no guarda llaves: cada petición lleva el certificado OIDC de GitHub de esa corrida, y Nodus solo lo acepta si
viene de `fabrica.yml` en la rama `main` de este repositorio. Las llaves de Magnific, ElevenLabs, OpenAI y Bunny se
quedan en Netlify. Para dispararlo, Netlify necesita `GITHUB_TOKEN_FABRICA`: un token *fine-grained* con acceso solo a
este repositorio y el permiso **Actions: Read and write**.

Pruebas: `npm test` (corre las reglas y la base contra el emulador de Firestore).
