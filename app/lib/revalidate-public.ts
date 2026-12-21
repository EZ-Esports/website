import { revalidatePath } from 'next/cache';

/*
 * The game pages read the database directly, so no cache tag reaches them. (Season
 * pages are targeted by tag instead: see revalidate-seasons.ts.) With
 * a `type`, revalidatePath takes the file path, route group included; without
 * `(marketing)` it invalidates nothing.
 */

export function revalidateGameHubs() {
  revalidatePath('/(marketing)/[game]/varsity', 'page');
  revalidatePath('/(marketing)/[game]/junior-varsity', 'page');
}
