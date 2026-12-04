// Generated from the checked token source for docs/design/direction.md (temporary preview).
// The only place colour values for this direction live; components read CSS variables.
import type { DirectionTokens } from '../_components/types';

export const tokens = {
  slug: 'cartograph',
  name: 'Cartograph',
  tagline: 'Editorial and cartographic: data read like a well-made atlas.',
  color: {
    light: {
      background: '#F8F6F1',
      foreground: '#1C1A16',
      surface: '#FFFEFB',
      muted: '#EFEBE2',
      mutedForeground: '#5C5549',
      border: '#E2DCCF',
      input: '#8A8172',
      primary: '#0D6B5B',
      primaryForeground: '#FFFFFF',
      accent: '#B04E26',
      accentForeground: '#FFFFFF',
      ring: '#0D6B5B',
      success: '#2E7337',
      warning: '#8E5B08',
      danger: '#B0281F',
      mapWater: '#D5E3E2',
      mapLand: '#F1EDE4',
      mapRoad: '#FFFEFB',
      mapLabel: '#5C5549'
    },
    dark: {
      background: '#13120F',
      foreground: '#ECE6DA',
      surface: '#1B1A16',
      muted: '#25231E',
      mutedForeground: '#A89F90',
      border: '#302D27',
      input: '#6C6558',
      primary: '#4FBFA4',
      primaryForeground: '#07170F',
      accent: '#E8926A',
      accentForeground: '#1E0C04',
      ring: '#4FBFA4',
      success: '#7CC489',
      warning: '#E2B35C',
      danger: '#F2826D',
      mapWater: '#0F1D1D',
      mapLand: '#1B1A16',
      mapRoad: '#2C2A24',
      mapLabel: '#A89F90'
    }
  },
  viz: {
    categorical: {
      light: [
        '#0D6B5B',
        '#CF813E',
        '#2F95ED',
        '#5E4209',
        '#9C3E95',
        '#677345',
        '#7D3E3E',
        '#518787'
      ],
      dark: [
        '#4FBFA4',
        '#A65611',
        '#5864B0',
        '#EDDA5F',
        '#E388E3',
        '#90A653',
        '#B0736A',
        '#3A8C91'
      ]
    },
    sequential: {
      light: [
        '#F6F3E2',
        '#D2DFBC',
        '#A2C6A2',
        '#6DA993',
        '#3E8A7E',
        '#1B6965',
        '#0C464B'
      ],
      dark: [
        '#14231F',
        '#173A33',
        '#1D5448',
        '#2A705D',
        '#3F8F73',
        '#6DB38E',
        '#B7DDB2'
      ]
    },
    diverging: {
      light: [
        '#0F5F57',
        '#4E9A8D',
        '#A9D3C8',
        '#F4F1EA',
        '#E9BE9A',
        '#C77A4B',
        '#8C3F1C'
      ],
      dark: [
        '#6FD0BA',
        '#2F8C7A',
        '#1E4A42',
        '#24221E',
        '#6A3D26',
        '#B8693E',
        '#F2A57E'
      ]
    }
  },
  shadow: {
    light: {
      sm: '0 1px 2px rgba(60, 44, 20, 0.06)',
      md: '0 2px 8px -2px rgba(60, 44, 20, 0.10), 0 1px 2px rgba(60, 44, 20, 0.06)',
      lg: '0 18px 40px -18px rgba(60, 44, 20, 0.28)'
    },
    dark: {
      sm: '0 1px 2px rgba(0, 0, 0, 0.45)',
      md: '0 2px 8px -2px rgba(0, 0, 0, 0.55), 0 1px 2px rgba(0, 0, 0, 0.4)',
      lg: '0 18px 40px -18px rgba(0, 0, 0, 0.75)'
    }
  },
  radius: {
    sm: 4,
    md: 8,
    lg: 12,
    xl: 16
  },
  motion: {
    fast: 150,
    base: 240,
    slow: 400,
    ease: 'cubic-bezier(0.32, 0.72, 0, 1)',
    emphasis: 'cubic-bezier(0.32, 0.72, 0, 1)'
  },
  type: {
    displayWeight: 500,
    displayTracking: '-0.015em',
    headingWeight: 600,
    lineHeight: 1.6,
    scale: {
      display: 61,
      h1: 39,
      h2: 25,
      h3: 20,
      body: 16,
      small: 14,
      caption: 12
    }
  },
  flavour: {
    backdrop: 'contour',
    heroAlign: 'left',
    card: 'paper',
    nodeShape: 'rounded',
    eyebrowCase: 'none'
  }
} as const satisfies DirectionTokens;
