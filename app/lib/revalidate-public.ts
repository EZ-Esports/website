import { revalidatePath } from 'next/cache';

/*
 * The game pages read the database directly, so no cache tag reaches them. With
 * a `type`, revalidatePath takes the file path, route group included; without
 * `(marketing)` it invalidates nothing.
 */

export function revalidateGameHubs() {
  revalidatePath('/(marketing)/[game]/varsity', 'page');
  revalidatePath('/(marketing)/[game]/junior-varsity', 'page');
}

export function revalidateTeamPages() {
  revalidatePath('/(marketing)/[game]/teams', 'page');
  revalidatePath('/(marketing)/[game]/teams/[school]', 'page');
}
