/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        rose: {
          50: '#fcf6f6',
          100: '#f8ebeb',
          200: '#f0d7d8',
          300: '#e2b8ba',
          400: '#cf8f93',
          500: '#b86b71',
          600: '#9e5258',
          700: '#834247',
          800: '#6d393d',
          900: '#5b3336',
          950: '#311719',
        },
        ivory: {
          50: '#fdfcf9',
          100: '#faf7f2',
          200: '#f3ede3',
          300: '#e8dfd0',
          400: '#d7c9b4',
          500: '#c3b096',
          600: '#ad9679',
          700: '#8f7960',
          800: '#74624f',
          900: '#5f5143',
        },
        charcoal: {
          50: '#f6f6f6',
          100: '#e7e6e5',
          200: '#d1cecc',
          300: '#b2adab',
          400: '#8c8582',
          500: '#6f6966',
          600: '#5b5654',
          700: '#4a4644',
          800: '#3d3a39',
          900: '#2d2b2a',
          950: '#1c1a1a',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['"DM Serif Display"', 'Georgia', 'serif'],
      },
    },
  },
  plugins: [],
};
