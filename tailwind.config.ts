import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          '300': '#00d9ff',
          '400': '#00b8d4',
          '500': '#0099bb',
        },
        ink: {
          '800': '#1a1a2e',
          '900': '#0f0f23',
          '950': '#050510',
        },
        fg: '#e8e8f0',
      },
      fontFamily: {
        display: ['system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
export default config
