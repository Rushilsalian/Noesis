// Generated from the checked token source for docs/design/direction.md (temporary preview).
// The only place colour values for this direction live; components read CSS variables.
import type { DirectionTokens } from '../_components/types';

export const tokens = {
  slug: 'prism',
  name: 'Prism',
  tagline: 'Bright, kinetic product polish: dashboards that feel alive.',
  color: {
    light: {
      background: '#FBFBFD',
      foreground: '#0B0B12',
      surface: '#FFFFFF',
      muted: '#F1F1F6',
      mutedForeground: '#555469',
      border: '#E4E4EC',
      input: '#838298',
      primary: '#5B3DF5',
      primaryForeground: '#FFFFFF',
      accent: '#C8F542',
      accentForeground: '#141A05',
      ring: '#5B3DF5',
      success: '#0B7A4B',
      warning: '#9A5800',
      danger: '#D0213C',
      mapWater: '#E3E1F7',
      mapLand: '#F6F6FA',
      mapRoad: '#FFFFFF',
      mapLabel: '#555469'
    },
    dark: {
      background: '#08080C',
      foreground: '#EDEDF5',
      surface: '#111118',
      muted: '#1A1A23',
      mutedForeground: '#A2A1B6',
      border: '#26262F',
      input: '#636276',
      primary: '#9D8BFF',
      primaryForeground: '#0C0718',
      accent: '#C8F542',
      accentForeground: '#141A05',
      ring: '#9D8BFF',
      success: '#4ADE9A',
      warning: '#F5B84A',
      danger: '#FF6B81',
      mapWater: '#100E22',
      mapLand: '#14141C',
      mapRoad: '#22222D',
      mapLabel: '#A2A1B6'
    }
  },
  viz: {
    categorical: {
      light: [
        '#5B3DF5',
        '#ED6F00',
        '#11A692',
        '#911D44',
        '#3F6900',
        '#1D4C91',
        '#BE7CCF',
        '#7D7725'
      ],
      dark: [
        '#9D8BFF',
        '#BA3E00',
        '#00F7D6',
        '#D96C91',
        '#B6D957',
        '#3566B0',
        '#BA70BA',
        '#A69842'
      ]
    },
    sequential: {
      light: [
        '#EFEBFF',
        '#D6CCFF',
        '#B6A5FF',
        '#937BFB',
        '#7156EE',
        '#5236D2',
        '#37219A'
      ],
      dark: [
        '#17132E',
        '#241C4F',
        '#33287A',
        '#4836A8',
        '#6750D6',
        '#9480F5',
        '#CFC4FF'
      ]
    },
    diverging: {
      light: [
        '#4A2EC9',
        '#8A74EE',
        '#CCC2F7',
        '#F3F2F7',
        '#F7C39C',
        '#E57F3A',
        '#A8470A'
      ],
      dark: [
        '#B4A6FF',
        '#6E58DC',
        '#352A6E',
        '#1E1E26',
        '#7A3E1A',
        '#D9702E',
        '#FFB27A'
      ]
    }
  },
  shadow: {
    light: {
      sm: '0 1px 2px rgba(20, 16, 60, 0.06)',
      md: '0 4px 12px -4px rgba(20, 16, 60, 0.12), 0 1px 3px rgba(20, 16, 60, 0.06)',
      lg: '0 28px 56px -20px rgba(60, 30, 180, 0.30)'
    },
    dark: {
      sm: '0 1px 2px rgba(0, 0, 0, 0.5)',
      md: '0 4px 12px -4px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(157, 139, 255, 0.06)',
      lg: '0 28px 56px -20px rgba(90, 60, 255, 0.35)'
    }
  },
  radius: {
    sm: 6,
    md: 10,
    lg: 16,
    xl: 24
  },
  motion: {
    fast: 120,
    base: 220,
    slow: 420,
    ease: 'cubic-bezier(0.16, 1, 0.3, 1)',
    emphasis: 'cubic-bezier(0.34, 1.56, 0.64, 1)'
  },
  type: {
    displayWeight: 600,
    displayTracking: '-0.045em',
    headingWeight: 600,
    lineHeight: 1.55,
    scale: {
      display: 67,
      h1: 37,
      h2: 28,
      h3: 21,
      body: 16,
      small: 14,
      caption: 12
    }
  },
  flavour: {
    backdrop: 'glow',
    heroAlign: 'center',
    card: 'elevated',
    nodeShape: 'pill',
    eyebrowCase: 'none'
  }
} as const satisfies DirectionTokens;
