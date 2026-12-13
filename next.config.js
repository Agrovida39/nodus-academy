// La academia real (ingreso, wallet, recargas por PSE con InnovaPay y aula) corre en la plataforma INNOVA.
// Estas rutas le pasan las llamadas del navegador a su API, así el sitio no guarda dinero ni contraseñas.
const INNOVA = (process.env.INNOVA_API || 'https://innovaloft.com').replace(/\/$/, '');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    formats: ['image/webp', 'image/avif'],
  },
  async rewrites() {
    return [
      { source: '/api/innova/academia/:ruta*', destination: `${INNOVA}/api/academia/:ruta*` },
      { source: '/api/innova/pagos/:ref', destination: `${INNOVA}/api/pagos/:ref` },
    ];
  },
};

module.exports = nextConfig;
