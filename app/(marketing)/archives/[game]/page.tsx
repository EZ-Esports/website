import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GAMES, GAME_SLUGS } from '@/app/lib/constants';
import type { GameSlug } from '@/app/types';
import { archivePath } from '@/app/lib/season-routes';
import { renderArchives } from '../ArchivesView';

// Admin saves revalidate sooner; this bounds how stale anything else can get.
export const revalidate = 1800;

// Nothing is prebuilt; each URL is cached on its first visit.
export function generateStaticParams() {
  return [];
}

interface PageProps {
  params: Promise<{ game: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { game } = await params;
  if (!GAME_SLUGS.includes(game as GameSlug)) return {};
  const name = GAMES[game as GameSlug].displayName;
  return {
    title: `${name} Archives | EZ Esports`,
    description: `Past EZ Esports ${name} seasons: match results, standings and champions.`,
    // The first game is also what /archives shows.
    alternates: { canonical: game === GAME_SLUGS[0] ? '/archives' : archivePath(game) },
  };
}

export default async function GameArchivesPage({ params }: PageProps) {
  const { game } = await params;
  if (!GAME_SLUGS.includes(game as GameSlug)) notFound();
  return renderArchives(game as GameSlug);
}
