import type { ReactNode } from 'react';
import { cx } from '@/app/lib/cx';
import Backdrop from './Backdrop';
import { archivo } from './font';
import styles from './broadcast.module.css';

interface BroadcastPageProps {
  /** The masthead has no tabs under it on a phone, so the light ends sooner there. */
  oneLineMasthead?: boolean;
  children: ReactNode;
}

/** Shell of a working page: typeface, tokens, a short slice of the slash backdrop, and the container. */
export default function BroadcastPage({ oneLineMasthead, children }: BroadcastPageProps) {
  return (
    <div className={cx(archivo.variable, styles.page, styles.pageShort, oneLineMasthead && styles.pageOneLine, 'min-h-[80vh]')}>
      <Backdrop />
      {/* The fixed header and tab bar are 138px tall; the layout's pt-[88px] covers the first 88. */}
      <div className="container mx-auto max-w-7xl px-4 pb-16 pt-[70px] sm:pb-24 sm:pt-[86px]">{children}</div>
    </div>
  );
}
