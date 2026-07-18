/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        gold: {
          50: '#fdfbeb',
          100: '#fcf6c7',
          200: '#f9ec8b',
          300: '#f5dd4f',
          400: '#f0ca22',
          500: '#d4a311',
          600: '#b27f0b',
          700: '#8e5c0b',
          800: '#754a0e',
          900: '#643f11',
          950: '#3a2105',
        },
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        display: ['Outfit', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
