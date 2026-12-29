/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      // Colors come from src/styles/tokens.css, so Tailwind classes and inline styles match.
      colors: {
        navy:    'var(--color-navy)',
        bg:      'var(--color-bg)',
        surface: 'var(--color-surface)',
        ink:     'var(--color-text)',
        muted:   'var(--color-text-muted)',
        blue:    { DEFAULT: 'var(--color-blue)', text: 'var(--color-blue-text)' },
        pink:    { DEFAULT: 'var(--color-pink)', text: 'var(--color-pink-text)' },
        good:    { DEFAULT: 'var(--color-good)', text: 'var(--color-good-text)' },
        medium:  { DEFAULT: 'var(--color-medium)', text: 'var(--color-medium-text)' },
        bad:     { DEFAULT: 'var(--color-bad)', text: 'var(--color-bad-text)' },
      },
      fontFamily: {
        ui:   ['Barlow', 'system-ui', 'sans-serif'],
        data: ['Barlow Semi Condensed', 'Barlow', 'system-ui', 'sans-serif'],
      },
      // Instrument (CIQ-99): small, consistent corners. Controls 4px, panels 6px, overlays 8px.
      borderRadius: {
        sm: '3px',
        DEFAULT: '4px',
        md: '4px',
        lg: '4px',
        xl: '14px',
        '2xl': '18px',
        '3xl': '22px',
        full: '9999px',
      },
      borderWidth: {
        thin: '0.5px',
      },
    },
  },
  plugins: [],
}
