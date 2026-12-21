'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from 'react-aria-components';
import { FiCheck, FiCopy, FiX } from 'react-icons/fi';
import { CONTACT_EMAIL } from './topics';

type CopyState = 'idle' | 'copied' | 'failed';

const LABEL: Record<CopyState, string> = { idle: 'Copy', copied: 'Copied', failed: "Couldn't copy" };
const ANNOUNCE: Record<CopyState, string> = {
  idle: '',
  copied: 'Address copied.',
  failed: 'Copy failed. Select the address instead.',
};
const ICON = { idle: FiCopy, copied: FiCheck, failed: FiX };

/**
 * Fallback for visitors with no mail app, where a `mailto:` link does nothing.
 * The button itself shows the result, then resets; the visually hidden status
 * carries the same result to screen readers.
 */
export default function CopyEmailButton() {
  const [state, setState] = useState<CopyState>('idle');
  const reset = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(reset.current), []);

  const copy = async () => {
    let next: CopyState;
    try {
      await navigator.clipboard.writeText(CONTACT_EMAIL);
      next = 'copied';
    } catch {
      next = 'failed';
    }
    setState(next);
    clearTimeout(reset.current);
    reset.current = setTimeout(() => setState('idle'), 2000);
  };

  const Icon = ICON[state];

  return (
    <>
      <Button
        onPress={copy}
        aria-label={`${LABEL[state]} address`}
        className={`inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-md px-2 text-sm font-bold outline-none transition-colors data-[focus-visible]:ring-2 data-[focus-visible]:ring-accent ${
          state === 'idle'
            ? 'text-foreground-muted data-[hovered]:text-accent'
            : state === 'copied'
              ? 'text-accent'
              : 'text-foreground-secondary'
        }`}
      >
        {/* Label first, so the button's baseline is the text's and it lines up with the email beside it. */}
        {LABEL[state]}
        <Icon className="h-4 w-4" aria-hidden />
      </Button>
      <span role="status" className="sr-only">
        {ANNOUNCE[state]}
      </span>
    </>
  );
}
