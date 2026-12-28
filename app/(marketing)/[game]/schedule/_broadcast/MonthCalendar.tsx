import { FiChevronLeft, FiChevronRight } from 'react-icons/fi';
import { cx } from '@/app/lib/cx';
import { getMonthGrid } from '@/app/lib/schedule-calendar';
import b from '@/app/components/broadcast/broadcast.module.css';
import styles from './schedule.module.css';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const parse = (month: string) => month.split('-').map(Number) as [number, number];
const monthName = (month: string) => {
  const [year, m] = parse(month);
  return new Date(Date.UTC(year, m - 1, 1)).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });
};
const shift = (month: string, by: number) => {
  const [year, m] = parse(month);
  return new Date(Date.UTC(year, m - 1 + by, 1)).toISOString().slice(0, 7);
};

interface MonthCalendarProps {
  /** Matches per day, keyed YYYY-MM-DD in Eastern Time. */
  counts: Map<string, number>;
  /** YYYY-MM. */
  month: string;
  onMonth: (month: string) => void;
  today: string;
  selected: string | null;
  onSelect: (day: string | null) => void;
}

/** A small month for finding a date: only days with matches can be chosen. */
export default function MonthCalendar({ counts, month, onMonth, today, selected, onSelect }: MonthCalendarProps) {
  const [year, m] = parse(month);
  const { daysInMonth, firstDayOfWeek } = getMonthGrid(year, m - 1);
  const cells = [...Array(firstDayOfWeek).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  const weeks = Array.from({ length: Math.ceil(cells.length / 7) }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  const months = [...counts.keys()].map((day) => day.slice(0, 7)).sort();

  const arrow = (by: 1 | -1) => {
    // aria-disabled, not disabled: a disabled button would drop keyboard focus at the last month.
    const atEdge = by < 0 ? month <= months[0] : month >= months[months.length - 1];
    return (
      <button
        type="button"
        aria-label={by < 0 ? 'Earlier month' : 'Later month'}
        aria-disabled={atEdge}
        onClick={() => !atEdge && onMonth(shift(month, by))}
        className={cx(b.focus, 'grid h-11 w-11 place-items-center text-xl', atEdge ? 'cursor-default text-foreground-muted/50' : 'cursor-pointer hover:bg-accent hover:text-on-accent')}
      >
        {by < 0 ? <FiChevronLeft aria-hidden="true" /> : <FiChevronRight aria-hidden="true" />}
      </button>
    );
  };

  return (
    <div className={styles.calendar}>
      <div className="flex items-center justify-between">
        <h2 aria-live="polite" className="pl-3 text-lg font-extrabold">{monthName(month)}</h2>
        <div className="flex">{arrow(-1)}{arrow(1)}</div>
      </div>
      <table className="mt-1 w-full table-fixed text-center">
        <caption className="sr-only">Match days in {monthName(month)}</caption>
        <thead>
          <tr>
            {WEEKDAYS.map((day) => (
              <th key={day} scope="col" abbr={day} className="h-8 text-[13px] font-semibold text-foreground-muted">{day.slice(0, 2)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, i) => (
            <tr key={i}>
              {Array.from({ length: 7 }, (_, column) => {
                const date: number | null = week[column] ?? null;
                if (!date) return <td key={column} />;
                const key = `${month}-${String(date).padStart(2, '0')}`;
                const count = counts.get(key);
                return (
                  <td key={column} aria-current={key === today ? 'date' : undefined} className={cx(b.digits, 'p-0')}>
                    {count ? (
                      <button
                        type="button"
                        aria-pressed={key === selected}
                        aria-label={`${WEEKDAYS[column]}, ${monthName(month).split(' ')[0]} ${date}: ${count} ${count === 1 ? 'match' : 'matches'}`}
                        onClick={() => onSelect(key === selected ? null : key)}
                        className={cx(styles.day, key < today && styles.dayPast)}
                      >
                        {date}
                      </button>
                    ) : (
                      <span className={cx(styles.dayEmpty, key === today && styles.dayToday)}>{date}</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
