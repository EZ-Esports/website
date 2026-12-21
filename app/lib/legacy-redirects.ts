// Imported by next.config.ts, which resolves relative paths only.
import { GAMES, GAME_SLUGS } from './constants';

/**
 * Addresses from before each season had its own path (`?season=`, `?tournament=`, `?game=`), and
 * the standings and schedule of tournament games, which live on the bracket. Answered by the router,
 * so none of them renders a page. Next passes the old query along; the pages ignore it and the
 * browser drops it from the address.
 */
export function legacyRedirects() {
  const redirect = (source: string, destination: string, has?: { key: string; value: string }) => ({
    source,
    destination,
    // Whether a season or tournament still exists is the database's business, so a browser must
    // not remember where an old `?season=` link led. Which game has which page does not change.
    permanent: !has || has.key === 'game',
    ...(has ? { has: [{ type: 'query' as const, ...has }] } : {}),
  });
  // The value becomes a path segment in the Location header, so only what a season name or
  // tournament slug is made of: `..` would redirect to itself for ever, and non-ASCII is not a
  // legal header. Anything else matches no rule and gets the current page.
  const param = (key: string) => ({ key, value: '(?<key>[A-Za-z0-9][A-Za-z0-9 _.-]*)' });

  const gameRules = GAME_SLUGS.flatMap((slug) => {
    if (GAMES[slug].competitionModel !== 'tournament') {
      return ['standings', 'schedule'].map((view) =>
        redirect(`/${slug}/${view}`, `/${slug}/seasons/:key/${view}`, param('season'))
      );
    }
    const bracket = `/${slug}/bracket`;
    const seasonBracket = `/${slug}/seasons/:key/bracket`;
    return [
      redirect(bracket, seasonBracket, param('tournament')),
      redirect(bracket, seasonBracket, param('season')),
      ...['standings', 'schedule'].flatMap((view) => [
        redirect(`/${slug}/${view}`, seasonBracket, param('season')),
        redirect(`/${slug}/${view}`, bracket),
        redirect(`/${slug}/seasons/:season/${view}`, `/${slug}/seasons/:season/bracket`),
      ]),
    ];
  });

  const aliases: [string, string][] = [
    ['tetr-io', 'tetris'],
    ['tetrio', 'tetris'],
  ];
  const archiveRules = [
    ...[...GAME_SLUGS.map((slug): [string, string] => [slug, slug]), ...aliases].map(([from, to]) =>
      redirect('/archives', `/archives/${to}`, { key: 'game', value: from })
    ),
    ...aliases.map(([from, to]) => redirect(`/archives/${from}`, `/archives/${to}`)),
  ];

  return [...gameRules, ...archiveRules];
}
