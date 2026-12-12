# 🚀 Despliegue en Netlify

## Opción 1: Deploy Automático (Más Fácil) ⭐

### Paso 1: Ve a Netlify
👉 https://app.netlify.com/

### Paso 2: Conecta tu Repositorio
1. Clic en **"Add new site"**
2. Selecciona **"Import an existing project"**
3. Elige **GitHub**
4. Autoriza Netlify en GitHub
5. Selecciona: `Agrovida39/nodus-academy`

### Paso 3: Configurar Deploy
En la página de configuración, llena:

**Build command:**
```
npm run build
```

**Publish directory:**
```
.next
```

**Environment variables:**
```
NEXT_PUBLIC_FIREBASE_API_KEY=tu_clave
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=tu_dominio
NEXT_PUBLIC_FIREBASE_PROJECT_ID=tu_proyecto
NEXT_PUBLIC_STRIPE_PUBLIC_KEY=tu_clave_stripe
```

### Paso 4: Deploy
Clic en **"Deploy site"**

¡Listo! Tu sitio estará en vivo en minutos. ✅

---

## Opción 2: Deploy Manual (Más Control)

```bash
# 1. Instalar Netlify CLI
npm install -g netlify-cli

# 2. Ir a la carpeta del proyecto
cd nodus-academy

# 3. Hacer login en Netlify
netlify login

# 4. Inicializar el proyecto
netlify init

# 5. Desplegar
netlify deploy --prod
```

---

## Verificar Deploy

Una vez desplegado, tu sitio estará en:
```
https://[tu-nombre].netlify.app
```

---

## Variables de Entorno en Netlify

1. Ve a **Site settings** → **Build & deploy** → **Environment**
2. Agrega las variables necesarias:
   - `NEXT_PUBLIC_FIREBASE_API_KEY`
   - `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
   - `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
   - `NEXT_PUBLIC_STRIPE_PUBLIC_KEY`

---

## Troubleshooting

**Error: Module not found**
- Solución: Asegurate que `package.json` está en la raíz

**Error: Build failed**
- Revisa los logs de deploy en Netlify
- Verifica que todas las env vars están configuradas

**Sitio en blanco**
- Espera a que el build termine (puede tomar 2-3 minutos)
- Recarga la página (Ctrl+Shift+R)

---

## URLs Útiles

- Dashboard: https://app.netlify.com
- Documentación: https://docs.netlify.com/sites/overview/
- Next.js en Netlify: https://docs.netlify.com/frameworks/next-js/overview/
