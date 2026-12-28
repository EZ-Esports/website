import { Archivo } from 'next/font/google';

/**
 * The broadcast pages' face: Archivo at its widest and heaviest for the lockup, countdown, scores
 * and ranks. Not preloaded, because these route modules also serve the other games.
 */
export const archivo = Archivo({
  subsets: ['latin'],
  axes: ['wdth'],
  variable: '--font-archivo',
  display: 'swap',
  preload: false,
});
