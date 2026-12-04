// Generated from the checked token source for docs/design/direction.md (temporary preview).
// The only place colour values for this direction live; components read CSS variables.
import type { DirectionTokens } from '../_components/types';

export const tokens = {
  slug: 'schematic',
  name: 'Schematic',
  tagline: 'Engineered precision: a technical drawing for your data.',
  color: {
    light: {
      background: '#F6F7F9',
      foreground: '#0D1522',
      surface: '#FFFFFF',
      muted: '#ECEFF3',
      mutedForeground: '#4A5567',
      border: '#DCE1E8',
      input: '#7A8495',
      primary: '#1F4FD1',
      primaryForeground: '#FFFFFF',
      accent: '#B45309',
      accentForeground: '#FFFFFF',
      ring: '#1F4FD1',
      success: '#0F7046',
      warning: '#965400',
      danger: '#C0262D',
      mapWater: '#DCE6F2',
      mapLand: '#F3F4F6',
      mapRoad: '#FFFFFF',
      mapLabel: '#4A5567'
    },
    dark: {
      background: '#0A0D12',
      foreground: '#E6EBF2',
      surface: '#11161E',
      muted: '#19202A',
      mutedForeground: '#9AA5B5',
      border: '#242D39',
      input: '#5F6B7D',
      primary: '#6F9BFF',
      primaryForeground: '#06101F',
      accent: '#F0A24A',
      accentForeground: '#1A0F02',
      ring: '#6F9BFF',
      success: '#3CCB8A',
      warning: '#F0B44C',
      danger: '#FF6E6E',
      mapWater: '#0B1726',
      mapLand: '#141A22',
      mapRoad: '#232B36',
      mapLabel: '#9AA5B5'
    }
  },
  viz: {
    categorical: {
      light: [
        '#1F4FD1',
        '#D97400',
        '#00A69B',
        '#7D3125',
        '#A57CF7',
        '#3E7D5C',
        '#875179',
        '#696900'
      ],
      dark: [
        '#6F9BFF',
        '#F7B531',
        '#007D64',
        '#CF0E00',
        '#6E5D9C',
        '#8EEDB4',
        '#C4769A',
        '#A69D63'
      ]
    },
    sequential: {
      light: [
        '#E8EFFC',
        '#C6D6F7',
        '#9DB8F0',
        '#6F94E6',
        '#4570D8',
        '#2552BE',
        '#173A8C'
      ],
      dark: [
        '#13203A',
        '#1A3160',
        '#22468C',
        '#2F5DB8',
        '#4C7FE0',
        '#7FA6F5',
        '#BDD0FF'
      ]
    },
    diverging: {
      light: [
        '#1A4FA8',
        '#5A86CF',
        '#A9C1E8',
        '#F1F1EF',
        '#F0C48F',
        '#D98A2B',
        '#9A5410'
      ],
      dark: [
        '#8DB2FF',
        '#4F7ED6',
        '#2A4677',
        '#22262C',
        '#7A5226',
        '#C98431',
        '#F5B866'
      ]
    }
  },
  shadow: {
    light: {
      sm: '0 1px 0 rgba(13, 21, 34, 0.05)',
      md: '0 1px 2px rgba(13, 21, 34, 0.06), 0 0 0 1px rgba(13, 21, 34, 0.04)',
      lg: '0 12px 28px -12px rgba(13, 21, 34, 0.22)'
    },
    dark: {
      sm: '0 1px 0 rgba(0, 0, 0, 0.5)',
      md: '0 1px 2px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(255, 255, 255, 0.03)',
      lg: '0 16px 32px -12px rgba(0, 0, 0, 0.7)'
    }
  },
  radius: {
    sm: 2,
    md: 4,
    lg: 6,
    xl: 8
  },
  motion: {
    fast: 100,
    base: 160,
    slow: 240,
    ease: 'cubic-bezier(0.2, 0, 0, 1)',
    emphasis: 'cubic-bezier(0.2, 0, 0, 1)'
  },
  type: {
    displayWeight: 600,
    displayTracking: '-0.025em',
    headingWeight: 600,
    lineHeight: 1.5,
    scale: {
      display: 56,
      h1: 36,
      h2: 24,
      h3: 18,
      body: 15,
      small: 13,
      caption: 12
    }
  },
  flavour: {
    backdrop: 'grid',
    heroAlign: 'left',
    card: 'outline',
    nodeShape: 'rect',
    eyebrowCase: 'upper'
  }
} as const satisfies DirectionTokens;
