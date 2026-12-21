import type { Metadata } from 'next';
import { GAME_SLUGS } from '@/app/lib/constants';
import { renderArchives } from './ArchivesView';

// Admin saves revalidate sooner; this bounds how stale anything else can get.
export const revalidate = 1800;

export const metadata: Metadata = {
  title: 'Archives | EZ Esports',
  description: 'Explore past EZ Esports match results, standings, and seasonal records from previous league seasons.',
  alternates: { canonical: '/archives' },
};

export default function ArchivesPage() {
  return renderArchives(GAME_SLUGS[0]);
}
