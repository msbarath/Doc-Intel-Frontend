import defaultTheme from 'tailwindcss/defaultTheme.js'
import colors from 'tailwindcss/colors.js'

/* eslint-disable @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-return -- config-time scale helpers over untyped default-theme objects. */

// Every palette entry resolves to a CSS variable (see src/styles/tokens.css)
// so `:root` <-> `.dark` re-themes the whole app. Custom brand values are
// merged OVER Tailwind defaults — never replace whole scales (replacing
// silently drops utilities like rounded-full/h-14/green-900 and collapses
// the layout with no warning; see tests/tailwind-theme.test.js).
const varScale = (name, shades) =>
  Object.fromEntries(shades.map((s) => [s, `rgb(var(--c-${name}-${s}) / <alpha-value>)`]))

const NEUTRAL = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950']
const RAMP = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900']

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  corePlugins: {
    preflight: true,
  },
  theme: {
    // NOTE: custom values are merged OVER Tailwind defaults (never replacing
    // whole scales). Replacing e.g. `spacing` or `borderRadius` outright
    // silently drops utilities used across the app (rounded-full, h-14,
    // w-96, px-1.5, green-900 …) and collapses the layout with no warning.
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      inherit: colors.inherit,
      white: '#ffffff',
      black: '#000000',
      neutral: varScale('neutral', NEUTRAL),
      blue: varScale('blue', RAMP),
      indigo: varScale('indigo', RAMP),
      red: varScale('red', RAMP),
      green: varScale('green', RAMP),
      amber: varScale('amber', RAMP),
    },
    spacing: {
      ...defaultTheme.spacing,
      1: '4px',
      2: '8px',
      3: '12px',
      4: '16px',
      6: '24px',
      8: '32px',
      10: '40px',
      12: '48px',
      16: '64px',
      20: '80px',
      24: '96px',
      32: '128px',
      40: '160px',
      48: '192px',
      64: '256px',
    },
    fontSize: {
      ...defaultTheme.fontSize,
      xs: ['12px', { lineHeight: '16px' }],
      sm: ['14px', { lineHeight: '20px' }],
      base: ['16px', { lineHeight: '24px' }],
      lg: ['18px', { lineHeight: '28px' }],
      xl: ['20px', { lineHeight: '28px' }],
      '2xl': ['24px', { lineHeight: '32px' }],
      '3xl': ['30px', { lineHeight: '36px' }],
      '4xl': ['36px', { lineHeight: '44px' }],
      '5xl': ['48px', { lineHeight: '56px' }],
    },
    fontWeight: {
      ...defaultTheme.fontWeight,
      normal: '400',
      medium: '500',
      semibold: '600',
      bold: '700',
    },
    borderRadius: {
      ...defaultTheme.borderRadius,
      none: '0px',
      sm: '2px',
      DEFAULT: '4px',
      md: '6px',
      lg: '8px',
      xl: '12px',
    },
    boxShadow: {
      ...defaultTheme.boxShadow,
      sm: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
      DEFAULT: '0 1px 3px 0 rgba(0, 0, 0, 0.1), 0 1px 2px -1px rgba(0, 0, 0, 0.1)',
      md: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -2px rgba(0, 0, 0, 0.1)',
    },
    fontFamily: {
      ...defaultTheme.fontFamily,
      sans: [
        '-apple-system',
        'BlinkMacSystemFont',
        '"Segoe UI"',
        'Roboto',
        '"Helvetica Neue"',
        'Arial',
        'sans-serif',
      ],
    },
    extend: {
      boxShadow: {
        elegant: '0 1px 2px 0 rgb(9 9 11 / 0.05), 0 4px 16px -4px rgb(9 9 11 / 0.08)',
        float: '0 8px 30px -8px rgb(9 9 11 / 0.18), 0 2px 8px -2px rgb(9 9 11 / 0.08)',
        glow: '0 0 0 3px rgb(99 102 241 / 0.18)',
      },
      borderRadius: {
        '2xl': '16px',
        '3xl': '20px',
      },
    },
  },
  plugins: [],
}
