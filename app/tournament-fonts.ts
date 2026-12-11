import { Cinzel, Cormorant_Garamond, Oswald, Yellowtail } from 'next/font/google';

// Lettering for the tournament names (tabs and headers outside the founder league). Free Google
// fonts picked to echo each major's look without copying its wordmark: a Roman-capital serif for
// The Players and the PGA, an upright script for the Masters, a bold condensed sans for the US Open
// and a classic book serif for The Open.
export const romanCaps = Cinzel({ subsets: ['latin'], weight: ['600', '800'], display: 'swap' });
export const script = Yellowtail({ subsets: ['latin'], weight: '400', display: 'swap' });
export const condensed = Oswald({ subsets: ['latin'], weight: '700', display: 'swap' });
export const bookSerif = Cormorant_Garamond({ subsets: ['latin'], weight: '600', display: 'swap' });
