/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#EFF6FF',
          100: '#DBEAFE',
          200: '#BFDBFE',
          500: '#1D76E8',
          600: '#1677E8',
          700: '#125EC0',
          800: '#104996',
        },
        navy: {
          900: '#172033',
          800: '#1E293B',
          700: '#334155',
        },
        surface: '#F7F9FC',
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(23, 32, 51, 0.04), 0 4px 14px rgba(23, 32, 51, 0.03)',
        soft: '0 6px 24px rgba(23, 32, 51, 0.06)',
      },
    },
  },
  plugins: [],
};
