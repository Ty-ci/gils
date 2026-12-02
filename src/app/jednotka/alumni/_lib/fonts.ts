// The alumni CRM's type: Jost (a Futura-like display face, as on field-notes
// covers), IBM Plex Mono for years and stamps, Source Sans 3 for reading.
// Self-hosted by next/font; `latin-ext` carries the Slovak diacritics.

import { IBM_Plex_Mono, Jost, Source_Sans_3 } from 'next/font/google'

const display = Jost({
  subsets: ['latin', 'latin-ext'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-al-display',
})

const mono = IBM_Plex_Mono({
  subsets: ['latin', 'latin-ext'],
  weight: ['400', '500', '600'],
  display: 'swap',
  variable: '--font-al-mono',
})

const body = Source_Sans_3({
  subsets: ['latin', 'latin-ext'],
  display: 'swap',
  variable: '--font-al-body',
})

/** Put on any element whose subtree uses the alumni fonts (the page, and dialogs in portals). */
export const fontVariables = `${display.variable} ${mono.variable} ${body.variable}`
