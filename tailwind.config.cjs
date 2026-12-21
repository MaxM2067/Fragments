const colors = require('tailwindcss/colors');

// Keep the existing light shades and give each use (ink, surface, border) a dark token.
function themedShades(palette, roles) {
  return Object.fromEntries(Object.entries(roles).map(([shade, role]) => {
    const hex = colors[palette][shade].slice(1);
    const rgb = hex.match(/../g).map(channel => parseInt(channel, 16)).join(' ');
    return [shade, `rgb(var(--tone-${role}, ${rgb}) / <alpha-value>)`];
  }));
}

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './index.html',
    './App.tsx',
    './index.tsx',
    './components/**/*.{ts,tsx}',
    './utils/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      backgroundColor: {
        card: 'var(--color-card)',
        slate: themedShades('slate', { 50: 'inset', 100: 'raised', 200: 'line', 300: 'muted', 800: 'tooltip', 900: 'solid-neutral' }),
        emerald: themedShades('emerald', { 50: 'green-surface', 100: 'green-selected', 500: 'green-solid', 600: 'green-solid' }),
        amber: themedShades('amber', { 50: 'amber-surface', 500: 'amber-solid', 600: 'amber-solid' }),
        rose: themedShades('rose', { 50: 'rose-surface', 100: 'rose-selected' }),
      },
      textColor: {
        slate: themedShades('slate', { 300: 'muted', 400: 'muted', 500: 'muted', 600: 'secondary', 700: 'secondary', 800: 'ink' }),
        emerald: themedShades('emerald', { 500: 'green', 600: 'green', 700: 'green', 800: 'green' }),
        amber: themedShades('amber', { 400: 'amber', 500: 'amber', 600: 'amber', 700: 'amber', 800: 'amber' }),
        rose: themedShades('rose', { 400: 'rose', 500: 'rose', 600: 'rose' }),
        blue: themedShades('blue', { 400: 'blue', 500: 'blue' }),
      },
      borderColor: {
        slate: themedShades('slate', { 100: 'line', 200: 'line', 300: 'strong-line', 800: 'strong-line', 900: 'strong-line' }),
        emerald: themedShades('emerald', { 100: 'green-line', 200: 'green-line', 300: 'green-line', 600: 'green-line', 700: 'green-line' }),
        amber: themedShades('amber', { 200: 'amber-line', 300: 'amber-line', 600: 'amber-line' }),
        rose: themedShades('rose', { 100: 'rose-line', 200: 'rose-line' }),
      },
      borderRadius: {
        cozy: '2rem',
        bubble: '3rem',
        block: 'var(--radius-block, 1rem)',
      },
      boxShadow: {
        block: 'var(--shadow-block)',
        header: 'var(--shadow-header)',
      },
      colors: {
        'cozy-bg': '#FBFCFE',
        'cozy-indigo': '#6366F1',
        'cozy-cerulean': '#38BDF8',
        'cozy-slate': '#94A3B8',
        'cozy-purple': '#A5B4FC',
        'cozy-sage': '#94A3B8',
        'cozy-text': 'var(--color-text)',
      },
    },
  },
};
