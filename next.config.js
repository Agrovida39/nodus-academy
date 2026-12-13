/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    formats: ['image/webp', 'image/avif'],
  },
  // El servidor de la academia usa la librería de Firebase para servidores: se deja fuera del empaquetado.
  serverExternalPackages: ['firebase-admin'],
};

module.exports = nextConfig;
