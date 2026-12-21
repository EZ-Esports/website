import type { Metadata } from 'next';
import { renderStandings, standingsMetadata } from '../../../standings/StandingsView';

// A past season changes only through an admin save, which revalidates it at once.
export const revalidate = 86400;

// Nothing is prebuilt; each URL is cached on its first visit.
export function generateStaticParams() {
  return [];
}

interface PageProps {
  params: Promise<{ game: string; season: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { game, season } = await params;
  return standingsMetadata(game, season);
}

export default async function Page({ params }: PageProps) {
  const { game, season } = await params;
  return renderStandings(game, season);
}
