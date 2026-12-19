'use client';

import { useState } from 'react';
import { Button } from 'react-aria-components';
import { CONTACT_EMAIL } from './topics';

/** Fallback for visitors with no mail app, where a `mailto:` link does nothing. */
export default function CopyEmailButton() {
  const [status, setStatus] = useState('');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(CONTACT_EMAIL);
      setStatus('Address copied.');
    } catch {
      setStatus('Copy failed. Select the address instead.');
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        onPress={copy}
        className="min-h-[44px] cursor-pointer rounded-lg border border-line px-4 text-sm font-bold text-foreground outline-none transition-colors data-[hovered]:border-accent/60 data-[hovered]:text-accent data-[focus-visible]:ring-2 data-[focus-visible]:ring-accent"
      >
        Copy address
      </Button>
      <span role="status" className="text-xs text-foreground-secondary">
        {status}
      </span>
    </div>
  );
}
