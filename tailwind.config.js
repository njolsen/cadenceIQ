/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        header:  '#0F1F1C',
        accent:  '#FF2D78',
        'accent-dim': '#D91A60',
        positive: '#00C896',
        warning:  '#F5A623',
        negative: '#E85555',
        bg:      '#F0F2F1',
        surface: '#FFFFFF',
        ink:     '#1A2421',
        muted:   '#637068',
        'surface-raised': '#2C3634',
      },
      fontFamily: {
        ui:   ['DM Sans', 'system-ui', 'sans-serif'],
        data: ['DM Mono', 'Courier New', 'monospace'],
      },
      borderRadius: {
        sm: '6px',
        md: '12px',
        lg: '18px',
        xl: '24px',
        '2xl': '24px',
        full: '9999px',
      },
      borderWidth: {
        thin: '0.5px',
      },
    },
  },
  plugins: [],
}
