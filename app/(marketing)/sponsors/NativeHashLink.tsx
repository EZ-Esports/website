'use client';

import type { ReactNode } from 'react';

/**
 * Lets an in-page `#id` CutCTA behave like a native anchor. CutCTA renders
 * next/link, and Next's router ignores a click on a hash that is already in
 * the URL, so the same button only worked once. Stopping the click in the
 * capture phase keeps it from reaching next/link's handler; nothing calls
 * preventDefault, so the browser follows the anchor itself, every time, with
 * the page's CSS smooth scrolling and scroll-margin.
 */
export default function NativeHashLink({ children }: { children: ReactNode }) {
  return (
    <span className="contents" onClickCapture={(event) => event.stopPropagation()}>
      {children}
    </span>
  );
}
