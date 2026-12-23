/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    container: {
      center: true,
      padding: '1.5rem',
      screens: {
        '2xl': '1400px',
      },
    },
    extend: {
      colors: {
        cherry: {
          DEFAULT: '#300008',
          50: '#FDF2F4',
          100: '#F9E1E5',
          200: '#F2C3CC',
          300: '#DF8B9B',
          400: '#C44D64',
          500: '#9B1F37',
          600: '#640819',
          700: '#300008',
          800: '#240006',
          900: '#1A0004',
        },
        cream: {
          DEFAULT: '#F5E8D0',
          50: '#FCF9F2',
          100: '#F8F1E3',
          200: '#F5E8D0',
          300: '#EBD4AD',
          400: '#DFBC82',
          500: '#CFA15A',
        },
        chocolate: {
          DEFAULT: '#4D1315',
          50: '#F8F0F0',
          100: '#EDD8D9',
          200: '#D3A8AA',
          300: '#B17275',
          400: '#843F42',
          500: '#4D1315',
          600: '#3C0E10',
          700: '#2C0A0B',
        },
        obsidian: '#120809',
        ivory: '#FAF6EE',
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
      },
      fontFamily: {
        serif: ['var(--font-display)', 'Striper', 'sans-serif'],
        display: ['var(--font-display)', 'Striper', 'sans-serif'],
        sans: ['var(--font-body)', 'Stardom', 'serif'],
      },
      keyframes: {
        'accordion-down': {
          from: { height: '0' },
          to: { height: 'var(--radix-accordion-content-height)' },
        },
        'accordion-up': {
          from: { height: 'var(--radix-accordion-content-height)' },
          to: { height: '0' },
        },
      },
      animation: {
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
};
