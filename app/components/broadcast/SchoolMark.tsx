import { cx } from '@/app/lib/cx';
import styles from './broadcast.module.css';

interface SchoolMarkProps {
  name: string;
  logoUrl: string | null;
  /** One of the `mark*` size classes. */
  className: string;
  eager?: boolean;
}

/**
 * A school's logo on a white slanted plate, or its initial on a pink one when it has none. School
 * logos are mostly dark wordmarks and white seals, made for paper: straight on graphite the first
 * disappear. The plate sits behind the logo and never crops it.
 *
 * One letter on purpose: initialisms of school names spell unfortunate words. Decorative, since the
 * name is always beside it.
 */
export default function SchoolMark({ name, logoUrl, className, eager = false }: SchoolMarkProps) {
  return (
    <span aria-hidden="true" className={cx(styles.mark, !logoUrl && styles.markInitial, className)}>
      {logoUrl ? (
        // Logos load straight from storage, not through Vercel image optimisation (spec-071).
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" />
      ) : (
        <span className={styles.display}>{name.trim().charAt(0).toUpperCase()}</span>
      )}
    </span>
  );
}
