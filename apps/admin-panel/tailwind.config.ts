import type { Config } from 'tailwindcss';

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
          50: '#fff5ed',
          100: '#ffe8d4',
          200: '#ffd0a8',
          300: '#ffae70',
          400: '#ff8236',
          500: '#fc8019', // Swiggy Signature Orange
          600: '#f15700', // Swiggy Primary CTA Orange
          700: '#c94500',
          800: '#b33b00',
          900: '#7c2d12',
        },
      },
    },
  },
  plugins: [],
};
export default config;
