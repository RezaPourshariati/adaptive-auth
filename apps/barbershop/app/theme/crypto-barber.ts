import { definePreset } from '@primeuix/themes'
import Aura from '@primeuix/themes/aura'

/**
 * Aura tuned to the shop palette: copper primary on warm stone surfaces,
 * with the same radii and focus ring as the public pages. Light scheme only.
 */
export const cryptoBarberPreset = definePreset(Aura, {
  primitive: {
    borderRadius: {
      none: '0',
      xs: '0.25rem',
      sm: '0.5rem',
      md: '0.75rem',
      lg: '1rem',
      xl: '1.125rem',
    },
  },
  semantic: {
    primary: {
      50: '#fdf6f3',
      100: '#f8e8e1',
      200: '#efc9b8',
      300: '#e3a285',
      400: '#c96a42',
      500: '#9a3412',
      600: '#852d10',
      700: '#6b240d',
      800: '#521c0b',
      900: '#3b1408',
      950: '#210b04',
    },
    focusRing: {
      width: '2px',
      style: 'solid',
      color: '{primary.color}',
      offset: '2px',
      shadow: 'none',
    },
    formField: {
      paddingX: '0.875rem',
      paddingY: '0.625rem',
      borderRadius: '{border.radius.md}',
    },
    colorScheme: {
      light: {
        surface: {
          0: '#ffffff',
          50: '#faf7f2',
          100: '#f1eae0',
          200: '#e7e5e4',
          300: '#d6d3d1',
          400: '#a8a29e',
          500: '#78716c',
          600: '#57534e',
          700: '#44403c',
          800: '#292524',
          900: '#1c1917',
          950: '#0c0a09',
        },
        primary: {
          color: '{primary.500}',
          contrastColor: '#ffffff',
          hoverColor: '{primary.600}',
          activeColor: '{primary.700}',
        },
        highlight: {
          background: '{primary.50}',
          focusBackground: '{primary.100}',
          color: '{primary.700}',
          focusColor: '{primary.800}',
        },
      },
    },
  },
  components: {
    card: {
      root: {
        borderRadius: '{border.radius.xl}',
        shadow: '0 1px 2px rgb(28 25 23 / 0.04), 0 14px 36px -20px rgb(28 25 23 / 0.22)',
      },
      body: {
        padding: '1.5rem',
      },
      title: {
        fontSize: '1.0625rem',
        fontWeight: '600',
      },
    },
    button: {
      root: {
        borderRadius: '{border.radius.md}',
        paddingX: '1rem',
        paddingY: '0.625rem',
      },
    },
    datatable: {
      headerCell: {
        background: '{surface.50}',
      },
    },
  },
})
