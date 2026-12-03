/**
 * Tailwind lee todos los valores de src/styles/tokens.css (los tokens de gfit + los colores de datos del proyecto).
 * fontSize y borderRadius REEMPLAZAN la escala de Tailwind: un `text-sm` suelto no genera CSS.
 * @type {import('tailwindcss').Config}
 */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    fontSize: {
      hero: ['var(--text-hero)', { lineHeight: '1.05', letterSpacing: '-0.025em', fontWeight: '600' }],
      title: ['var(--text-title)', { lineHeight: '1.1', letterSpacing: '-0.02em', fontWeight: '600' }],
      headline: ['var(--text-headline)', { lineHeight: '1.3', letterSpacing: '-0.01em', fontWeight: '600' }],
      body: ['var(--text-body)', { lineHeight: '1.45', letterSpacing: '-0.005em' }],
      label: ['var(--text-label)', { lineHeight: '1.35', fontWeight: '500' }],
      caption: ['var(--text-caption)', { lineHeight: '1.3', letterSpacing: '0.01em' }],
    },
    borderRadius: {
      none: '0',
      panel: 'var(--radius-panel)',
      glass: 'var(--radius-glass)',
      segment: 'var(--radius-segment)',
      'segment-pill': 'var(--radius-segment-pill)',
      control: 'var(--radius-control)',
      pill: 'var(--radius-pill)',
      bar: '4px',
    },
    extend: {
      colors: {
        canvas: 'var(--canvas)',
        panel: 'var(--panel)',
        'panel-sunken': 'var(--panel-sunken)',
        fill: 'var(--fill)',
        ink: {
          DEFAULT: 'var(--ink)',
          secondary: 'var(--ink-secondary)',
          tertiary: 'var(--ink-tertiary)',
          segment: 'var(--ink-segment)',
          glass: 'var(--ink-on-glass)',
        },
        'on-ink': 'var(--on-ink)',
        separator: 'var(--separator)',
        hover: 'var(--hover)',
        'status-over': 'var(--status-over)',
        'status-within': 'var(--status-within)',
        'status-within-soft': 'var(--status-within-soft)',
        earth: { DEFAULT: 'var(--earth)', soft: 'var(--earth-soft)' },
        'grid-soft': 'var(--grid-soft)',
        'grid-line': 'var(--grid-line)',
      },
      spacing: {
        1: 'var(--space-1)',
        2: 'var(--space-2)',
        3: 'var(--space-3)',
        4: 'var(--space-4)',
        5: 'var(--space-5)',
        6: 'var(--space-6)',
        7: 'var(--space-7)',
        8: 'var(--space-8)',
        gutter: 'var(--gutter)',
        'panel-pad': 'var(--panel-pad)',
        row: 'var(--row-h)',
        'side-panel': 'var(--dash-panel-w)',
      },
      boxShadow: {
        panel: 'var(--shadow-panel)',
        glass: 'var(--shadow-glass)',
        control: 'var(--shadow-control)',
        sheet: 'var(--shadow-sheet)',
      },
      fontFamily: { sans: 'var(--font-sans)' },
      transitionDuration: { fast: 'var(--dur-fast)', DEFAULT: 'var(--dur)', sheet: 'var(--dur-sheet)' },
      transitionTimingFunction: { DEFAULT: 'var(--ease)', sheet: 'var(--ease-sheet)' },
    },
  },
  plugins: [],
}
