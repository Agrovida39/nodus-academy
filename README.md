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

- **Agrovida** (agrovidacol.com) - 45% mejora de eficiencia
- **Innovaloft** (innovaloft.com) - 60% reducción en tiempo de análisis
- **Agrovida Token** (agrovidatoken.com) - 91% precisión predictiva
- **Soy Fungi** (soyfungi.com) - 78% automatización
- **iAgro** (iagro.bio) - 41% aumento de productividad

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
