import { describe, expect, it } from 'vitest'
import resolveConfig from 'tailwindcss/resolveConfig.js'
import tailwindConfig from '../tailwind.config.js'

/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access -- resolveConfig() is untyped by design; assertions below validate the shape at runtime. */

// Guards the layout-collapsed incident: the custom theme must MERGE over
// Tailwind defaults, never replace whole scales (which silently drops
// utilities like rounded-full, h-14, w-96, green-900 with no warning).
describe('tailwind theme scales', () => {
  const theme = resolveConfig(tailwindConfig).theme

  it('keeps default border radius scale (rounded-full)', () => {
    expect(theme.borderRadius.full).toBe('9999px')
    expect(theme.borderRadius.md).toBe('6px')
  })

  it('keeps default spacing steps used across pages', () => {
    for (const step of ['14', '96', '1.5', '0.5', '7', '9', '52', '56', '60']) {
      expect(theme.spacing[step], `spacing[${step}]`).toBeTruthy()
    }
  })

  it('keeps full color ramps for status styling', () => {
    const ramps = [
      ['green', '200'],
      ['green', '700'],
      ['green', '900'],
      ['red', '800'],
      ['red', '900'],
    ]
    for (const [color, shade] of ramps) {
      expect(theme.colors[color][shade], `${color}-${shade}`).toBeTruthy()
    }
  })

  it('keeps custom brand values on top of defaults', () => {
    expect(theme.colors.neutral[900]).toContain('--c-neutral-900')
    expect(theme.colors.blue[600]).toContain('--c-blue-600')
  })

  it('exposes the single indigo brand accent ramp', () => {
    for (const shade of ['50', '100', '500', '600', '700']) {
      expect(theme.colors.indigo[shade], `indigo-${shade}`).toContain(`--c-indigo-${shade}`)
    }
  })

  it('routes the whole palette through CSS variables', () => {
    expect(theme.colors.green[900]).toContain('--c-green-900')
    expect(theme.colors.red[200]).toContain('--c-red-200')
  })
})
