'use client';

import { useEffect, useLayoutEffect } from 'react';
import { usePathname } from 'next/navigation';
import { needsDocumentLoad } from '@/app/lib/document-navigation';

/**
 * Turns a plain click on a link into a full page load when the target needs the
 * nonce policy. It runs on `window` in the capture phase, ahead of next/link and
 * React Aria, which both leave an already-prevented click alone.
 */
function loadLinkAsDocument(event: MouseEvent) {
  if (event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

  const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
  if (!(link instanceof HTMLAnchorElement) || link.hasAttribute('download')) return;
  const target = link.getAttribute('target');
  if ((target && target !== '_self') || !needsDocumentLoad(link.href)) return;

  event.preventDefault();
  window.location.assign(link.href);
}

export default function DocumentNavigationGuard() {
  const pathname = usePathname();

  useEffect(() => {
    window.addEventListener('click', loadLinkAsDocument, true);
    return () => window.removeEventListener('click', loadLinkAsDocument, true);
  }, []);

  // The backstop for routes that are not link clicks (router.push, redirect(),
  // server actions, history): reload a nonce page that was reached client-side.
  useLayoutEffect(() => {
    if (needsDocumentLoad(window.location.href)) window.location.replace(window.location.href);
  }, [pathname]);

  return null;
}
