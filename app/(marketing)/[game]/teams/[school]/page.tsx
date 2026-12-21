import type { Metadata } from 'next';
import { renderSchool, schoolMetadata } from './SchoolView';

// The current season. Admin saves revalidate sooner; this bounds how stale anything else can get.
export const revalidate = 1800;

// Nothing is prebuilt; each URL is cached on its first visit.
export function generateStaticParams() {
  return [];
}

interface PageProps {
  params: Promise<{ game: string; school: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { game, school } = await params;
  return schoolMetadata(game, school);
}

export default async function Page({ params }: PageProps) {
  const { game, school } = await params;
  return renderSchool(game, school);
}
