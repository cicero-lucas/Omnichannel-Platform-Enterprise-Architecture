/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{vue,ts}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50:  '#fdf2f8',
          100: '#fce7f3',
          500: '#c026d3',
          600: '#a21caf',
          700: '#86198f',
        },
      },
    },
  },
  plugins: [require('@tailwindcss/forms')],
}
