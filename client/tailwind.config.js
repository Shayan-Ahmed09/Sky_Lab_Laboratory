/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    container: {
      center: true,
      padding: {
        DEFAULT: '1rem',
        sm: '1.5rem',
        lg: '2rem',
      },
      screens: {
        '2xl': '1280px',
      },
    },
    extend: {
      colors: {
        // Adaptive neutral palette: values are defined in index.css and invert
        // automatically when the `dark` class is present on <html>.
        navy: {
          50: 'rgb(var(--navy-50) / <alpha-value>)',
          100: 'rgb(var(--navy-100) / <alpha-value>)',
          200: 'rgb(var(--navy-200) / <alpha-value>)',
          300: 'rgb(var(--navy-300) / <alpha-value>)',
          400: 'rgb(var(--navy-400) / <alpha-value>)',
          500: 'rgb(var(--navy-500) / <alpha-value>)',
          600: 'rgb(var(--navy-600) / <alpha-value>)',
          700: 'rgb(var(--navy-700) / <alpha-value>)',
          800: 'rgb(var(--navy-800) / <alpha-value>)',
          900: 'rgb(var(--navy-900) / <alpha-value>)',
          950: 'rgb(var(--navy-950) / <alpha-value>)',
        },
        // Semantic surfaces that follow the active theme.
        surface: 'rgb(var(--surface) / <alpha-value>)',
        canvas: 'rgb(var(--canvas) / <alpha-value>)',
        panel: 'rgb(var(--panel) / <alpha-value>)',
        // Fixed dark palette for intentionally dark areas (admin sidebar, hero
        // panels, primary buttons) so they stay dark in both themes.
        ink: {
          50: '#f4f7fb',
          100: '#e8eef7',
          200: '#c9d6e8',
          300: '#9fb4d1',
          400: '#6c89b0',
          500: '#4a6b96',
          600: '#375477',
          700: '#2b4260',
          800: '#1d3049',
          900: '#112138',
          950: '#071426',
        },
        brand: {
          50: '#effcfb',
          100: '#d5f7f4',
          200: '#aeefe9',
          300: '#77e1da',
          400: '#3dcbc4',
          500: '#20b1ad',
          600: '#158e8c',
          700: '#157272',
          800: '#165b5c',
          900: '#164b4c',
          950: '#052e31',
        },
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: [
          '"Plus Jakarta Sans Variable"',
          '"Plus Jakarta Sans"',
          '"Inter Variable"',
          'system-ui',
          'sans-serif',
        ],
      },
      boxShadow: {
        soft: '0 10px 30px -14px rgba(7, 20, 38, 0.18)',
        card: '0 1px 2px rgba(7,20,38,0.04), 0 16px 40px -24px rgba(7,20,38,0.22)',
        lift: '0 24px 60px -28px rgba(7, 20, 38, 0.32)',
        glow: '0 0 0 1px rgba(32,177,173,0.16), 0 20px 50px -20px rgba(32,177,173,0.45)',
      },
      backgroundImage: {
        'hero-glow':
          'radial-gradient(60% 60% at 70% 30%, rgba(32,177,173,0.20) 0%, rgba(99,102,241,0.14) 45%, rgba(255,255,255,0) 75%)',
        'grid-faint':
          'linear-gradient(to right, rgba(17,33,56,0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(17,33,56,0.045) 1px, transparent 1px)',
      },
      backgroundSize: {
        grid: '44px 44px',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        shimmer: {
          '100%': { transform: 'translateX(100%)' },
        },
        'pulse-ring': {
          '0%': { transform: 'scale(0.9)', opacity: '0.7' },
          '70%': { transform: 'scale(1.6)', opacity: '0' },
          '100%': { transform: 'scale(1.6)', opacity: '0' },
        },
      },
      animation: {
        float: 'float 7s ease-in-out infinite',
        shimmer: 'shimmer 1.8s infinite',
        'pulse-ring': 'pulse-ring 2.6s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
    },
  },
  plugins: [],
};
