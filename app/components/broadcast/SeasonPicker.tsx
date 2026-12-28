'use client';

import type { SeasonOption } from '@/app/components/ui/SeasonSelect';
import { useSeasonNavigation } from '@/app/components/ui/useSeasonNavigation';
import { cx } from '@/app/lib/cx';
import Picker from './Picker';
import styles from './broadcast.module.css';

const LOOK = cx(styles.lockupCell, styles.display, styles.digits, 'text-[0.95rem] sm:text-[1.9rem]');

/** The season half of a masthead. With one season it is only its name. */
export default function SeasonPicker({ seasons, selected }: { seasons: SeasonOption[]; selected: string }) {
  const { navigate, isPending } = useSeasonNavigation(seasons);
  if (seasons.length < 2) return <p className={LOOK}><span className="sr-only">Season</span>{' '}{selected}</p>;
  return (
    <Picker
      label="Season"
      options={seasons.map((s) => ({ value: s.name, label: s.name, note: s.isActive ? 'Current' : undefined }))}
      selected={selected}
      onSelect={navigate}
      isDisabled={isPending}
      className={LOOK}
    />
  );
}
