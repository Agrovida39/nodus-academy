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

## Pagos reales de la academia (PSE por InnovaPay)

El panel del estudiante (`/academia/estudiante`) tiene dos modos:

- **Demostración** (por defecto): datos de ejemplo guardados en el navegador; ningún pago es real.
- **Real**: el estudiante entra con su usuario de INNOVA, recarga su wallet con PSE (InnovaPay) y desbloquea cursos o
  módulos con ese saldo. El saldo, los cobros y los videos viven en INNOVA; este sitio solo llama a su API a través de
  `/api/innova/*` (ver `next.config.js`).

Para pasar a modo real, en Netlify → Site configuration → Environment variables:

| Variable | Valor |
| --- | --- |
| `NEXT_PUBLIC_INNOVA_CUENTA` | ID de la empresa de Nodus Academy en INNOVA (la que recibe el dinero). |
| `INNOVA_API` | Opcional. Por defecto `https://innovaloft.com`. |

Antes de activarlo, en INNOVA deben estar: la empresa con su cuenta InnovaPay certificada, la wallet de la academia
activada para esa empresa, y los cursos publicados con sus lecciones y precios por módulo.
