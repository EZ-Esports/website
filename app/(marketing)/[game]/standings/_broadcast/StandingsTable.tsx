import Link from 'next/link';
import SchoolMark from '@/app/components/broadcast/SchoolMark';
import { cx } from '@/app/lib/cx';
import { standingsTeamLabel, type SeasonStandingsResult } from '@/app/lib/db/match-page';
import b from '@/app/components/broadcast/broadcast.module.css';
import styles from './standings.module.css';

interface StandingsTableProps {
  result: SeasonStandingsResult;
  caption: string;
  logos: Map<string, string | null>;
  schoolHref: (slug: string) => string;
}

/**
 * The whole table, ranked exactly as supplied. While a season's results are hidden its rows arrive
 * alphabetical and without numbers, and every number reads 0.
 */
export default function StandingsTable({ result, caption, logos, schoolHref }: StandingsTableProps) {
  const { rows, standingsFormat, outcomesPublic } = result;
  return (
    <div className="overflow-hidden">
      <table className={cx(styles.table, b.digits)}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Rank</th>
            <th scope="col">Team</th>
            <th scope="col">Record</th>
            <th scope="col" className="whitespace-nowrap">Win <span className="lg:hidden">%</span><span className="max-lg:hidden">Percentage</span></th>
            <th scope="col">Games</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const label = standingsTeamLabel(row, standingsFormat);
            const winPct = outcomesPublic ? row.winPct : 0;
            return (
              // The division is part of the key: in a combined table one school can be two rows.
              <tr key={`${row.rank}-${row.division}-${row.schoolName}`} className={outcomesPublic && row.rank === 1 ? styles.leader : undefined}>
                <td className={cx(b.display, styles.rank)}>{outcomesPublic ? (row.rank ?? '—') : 0}</td>
                <th scope="row">
                  <span className={styles.team}>
                    <SchoolMark name={row.schoolName} logoUrl={logos.get(row.schoolName) ?? null} className={styles.mark} />
                    {row.schoolSlug ? (
                      <Link href={schoolHref(row.schoolSlug)} className={cx(b.textLink, 'underline-offset-4 hover:underline')}>{label}</Link>
                    ) : (
                      <span>{label}</span>
                    )}
                  </span>
                </th>
                <td className={cx(b.display, styles.record)}>{outcomesPublic ? `${row.wins ?? 0}-${row.losses ?? 0}` : '0-0'}</td>
                <td className={styles.pct}>
                  {winPct === null ? '—' : outcomesPublic ? `${(winPct * 100).toFixed(1)}%` : '0%'}
                  <span aria-hidden="true" className={styles.meter}><span style={{ width: `${(winPct ?? 0) * 100}%` }} /></span>
                </td>
                <td>{outcomesPublic ? (row.gamesPlayed ?? '—') : 0}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
