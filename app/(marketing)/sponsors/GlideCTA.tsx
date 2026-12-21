'use client';

import type { ReactNode } from 'react';
import CutCTA from '@/app/components/ui/CutCTA';
import { glideTo } from '@/app/lib/glide';

interface GlideCTAProps {
  /** Id of the section to glide to; it should carry `tabIndex={-1}` so it can take focus. */
  target: string;
  variant?: 'primary' | 'outline';
  className?: string;
  children: ReactNode;
}

/** The site's cut-corner button as an in-page link that glides to its section (same behaviour as /contact's hero button). */
export default function GlideCTA({ target, variant = 'primary', className, children }: GlideCTAProps) {
  return (
    <CutCTA href={`#${target}`} variant={variant} className={className} onClick={(event) => glideTo(event, target)}>
      {children}
    </CutCTA>
  );
}
