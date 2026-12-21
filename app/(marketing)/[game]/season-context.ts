import { notFound, redirect } from 'next/navigation';
import { getGameSeasonList } from '@/app/lib/db/season-pages';
import { resolveSelectedSeason } from '@/app/lib/db/match-page';
import { decodeSegment, seasonPath, type SeasonView } from '@/app/lib/season-routes';
import { seasonListTag, seasonTag, tagPage } from '@/app/lib/season-tags';

/**
 * The season a page shows, tagged on the page. `seasonParam` is the `[season]` segment, absent on
 * the bare URL, which is the current season (the active one, else the newest). The current season
 * has no second address: its `seasons/` path redirects to the bare one, as does an unknown season
 * of the standings or schedule (Teams answers 404).
 */
export async function loadSeason(game: string, view: SeasonView, seasonParam?: string) {
  await tagPage(seasonListTag(game));
  const seasons = await getGameSeasonList(game);
  const current = resolveSelectedSeason(seasons, undefined);

  let season = current;
  if (seasonParam !== undefined) {
    const name = decodeSegment(seasonParam);
    season = seasons.find((s) => s.name === name);
    if (!season) {
      if (view === 'teams') notFound();
      // Usually an old `?season=` link to a renamed season. Temporary: the name may exist later.
      redirect(seasonPath(game, view));
    }
    if (season.id === current?.id) redirect(seasonPath(game, view));
  }
  if (season) await tagPage(seasonTag(season.id));

  return {
    seasons,
    season,
    /** The path key of the shown season: null for the current one. */
    pathSeason: season && season.id !== current?.id ? season.name : null,
    options: seasons.map((s) => ({
      name: s.name,
      isActive: s.isActive,
      href: seasonPath(game, view, s.id === current?.id ? null : s.name),
    })),
  };
}
