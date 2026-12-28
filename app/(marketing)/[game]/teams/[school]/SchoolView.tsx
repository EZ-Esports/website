import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import type { Metadata } from 'next';
import { GAMES, GAME_SLUGS, usesBroadcast } from '@/app/lib/constants';
import type { GameSlug } from '@/app/types';
import Section from '@/app/components/ui/Section';
import { slugify } from '@/app/lib/text-utils';
import { getSchoolGameTeamsPageData } from '@/app/lib/db/queries';
import { getGameSeasonList, getPublicSchools } from '@/app/lib/db/season-pages';
import { resolveSelectedSeason } from '@/app/lib/db/match-page';
import { rethrowUnlessBuild } from '@/app/lib/build-phase';
import { decodeSegment, seasonPath } from '@/app/lib/season-routes';
import { SCHOOL_MISSING_TAG, schoolTag, seasonListTag, seasonTag, tagPage } from '@/app/lib/season-tags';
import SchoolPage from './_broadcast/SchoolPage';
import SchoolSnapshotsClient from './SchoolSnapshotsClient';

async function findSchool(param: string) {
  const schools = await getPublicSchools();
  return schools.find((s) => s.slug === param || slugify(s.name) === param || s.id === param);
}

export async function schoolMetadata(game: string, school: string, seasonParam?: string): Promise<Metadata> {
  if (!GAME_SLUGS.includes(game as GameSlug)) return {};
  const gameConfig = GAMES[game as GameSlug];
  const season = seasonParam === undefined ? null : decodeSegment(seasonParam);
  const alternates = { canonical: seasonPath(game, 'teams', season, school) };

  try {
    const schoolName = (await findSchool(school))?.name ?? 'School';
    return {
      title: `${schoolName} - ${gameConfig.displayName} ${season ? `${season} ` : ''}Teams & Rosters | EZ Esports`,
      description: `View ${schoolName} ${season ? `${season} ` : ''}division rosters and registered player profiles for EZ Esports ${gameConfig.displayName}.`,
      alternates,
    };
  } catch (error) {
    rethrowUnlessBuild(error);
    return {
      title: `${gameConfig.displayName} School Teams & Rosters | EZ Esports`,
      alternates,
    };
  }
}

/**
 * One school in one season. The bare URL shows the current season, or the school's latest one when
 * it is not in the current season. The season tabs link to the school's other seasons.
 */
export async function renderSchool(game: string, schoolParam: string, seasonParam?: string) {
  if (!GAME_SLUGS.includes(game as GameSlug)) {
    notFound();
  }

  const gameConfig = GAMES[game as GameSlug];

  await tagPage(seasonListTag(game));
  const school = await findSchool(schoolParam);
  if (!school) {
    await tagPage(SCHOOL_MISSING_TAG);
    notFound();
  }
  await tagPage(schoolTag(school.id));

  const [seasons, schoolData] = await Promise.all([
    getGameSeasonList(game),
    getSchoolGameTeamsPageData(game, schoolParam),
  ]);
  if (!schoolData) {
    notFound();
  }

  const current = resolveSelectedSeason(seasons, undefined);
  let shown = schoolData.seasons.find((s) => s.seasonId === current?.id) ?? schoolData.seasons[0];
  let pathSeason: string | null = null;
  if (seasonParam !== undefined) {
    const name = decodeSegment(seasonParam);
    if (name === current?.name) redirect(seasonPath(game, 'teams', null, schoolParam));
    const found = schoolData.seasons.find((s) => s.seasonName === name);
    if (!found) notFound();
    shown = found;
    pathSeason = name;
  }
  if (shown) await tagPage(seasonTag(shown.seasonId));

  // Seasons whose outcomes are hidden: their team records read 0-0 (display only).
  const hidden = seasons.some((s) => s.id === shown?.seasonId && !s.outcomesPublic);

  const seasonLinks = schoolData.seasons.map((s) => ({
    name: s.seasonName,
    isCurrent: s.seasonId === current?.id,
    isSelected: s.seasonId === shown?.seasonId,
    href: seasonPath(game, 'teams', s.seasonId === current?.id ? null : s.seasonName, schoolParam),
  }));

  if (usesBroadcast(game)) {
    return (
      <SchoolPage
        game={game as GameSlug}
        school={schoolData}
        snapshot={shown}
        seasonLinks={seasonLinks}
        pathSeason={pathSeason}
        outcomesHidden={hidden}
      />
    );
  }

  return (
    <main>
      <Section className="pt-20 md:pt-24">
        {/* Navigation Breadcrumb */}
        <div className="mb-6">
          <Link
            href={seasonPath(game, 'teams', pathSeason)}
            className="inline-flex items-center gap-2 text-xs font-bold text-accent hover:underline transition-colors group"
          >
            <span className="group-hover:-translate-x-0.5 transition-transform">←</span>
            <span>Back to All {gameConfig.displayName} Schools</span>
          </Link>
        </div>

        <SchoolSnapshotsClient
          school={schoolData}
          snapshot={shown}
          seasonLinks={seasonLinks}
          gameDisplayName={gameConfig.displayName}
          outcomesHidden={hidden}
        />
      </Section>
    </main>
  );
}
