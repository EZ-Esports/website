import type { Metadata } from 'next';
import { renderStandings, standingsMetadata } from './StandingsView';

// The current season. Admin saves revalidate sooner; this bounds how stale anything else can get.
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
  return standingsMetadata(game);
}

export default async function Page({ params }: PageProps) {
  const { game } = await params;
  return renderStandings(game);
}
