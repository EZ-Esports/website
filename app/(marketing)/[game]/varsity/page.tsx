import type { Metadata } from 'next';
import GameHubView, { generateGameHubMetadata } from '../GameHubView';

// Admin saves revalidate sooner; this bounds how stale anything else can get.
export const revalidate = 1800;

// Nothing is prebuilt; each URL is cached on its first visit.
export function generateStaticParams() {
  return [];
}

interface PageProps {
  params: Promise<{ game: string }>;
}

export function generateMetadata({ params }: PageProps): Promise<Metadata> {
  return generateGameHubMetadata(params, 'Varsity');
}

export default function VarsityHubPage({ params }: PageProps) {
  return <GameHubView params={params} division="Varsity" />;
}
