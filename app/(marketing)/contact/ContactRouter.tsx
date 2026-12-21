'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { FiArrowRight, FiArrowUpRight } from 'react-icons/fi';
import { Label, Radio, RadioGroup } from 'react-aria-components';
import CutCTA from '@/app/components/ui/CutCTA';
import { CONTACT_TOPICS, mailtoHref, topicFromHash } from './topics';

const SECONDARY_LINK =
  'inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 sm:w-auto rounded-lg border border-accent/60 px-4 text-sm font-bold text-foreground transition-colors hover:border-accent hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent';

/** "What are you reaching out about?" picker that routes each topic to the page or email that handles it. */
export default function ContactRouter() {
  const [topicId, setTopicId] = useState(CONTACT_TOPICS[0].id);
  const pickerRef = useRef<HTMLDivElement>(null);
  const topic = CONTACT_TOPICS.find((t) => t.id === topicId) ?? CONTACT_TOPICS[0];
  const mailto = mailtoHref(topic);
  const links = topic.links.length > 0 && (
    <ul className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:justify-center">
      {topic.links.map((link) => (
        <li key={link.href}>
          <Link
            href={link.href}
            className={SECONDARY_LINK}
            {...(link.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          >
            {link.icon && <link.icon className="h-4 w-4" aria-hidden />}
            {link.label}
            {link.external && (
              <>
                <FiArrowUpRight className="h-4 w-4" aria-hidden />
                <span className="sr-only"> (opens in new tab)</span>
              </>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );

  const primary = (
    <CutCTA href={topic.primary?.href ?? mailto} external={topic.primary?.external} className="w-full sm:w-auto">
      {topic.primary?.label ?? 'Email us'}
      <FiArrowRight className="h-4 w-4" aria-hidden />
    </CutCTA>
  );

  // A `#topic-<id>` hash (from the hero shortcuts, or a shared link) opens that topic.
  useEffect(() => {
    const sync = () => {
      const id = topicFromHash(window.location.hash);
      if (id) setTopicId(id);
    };
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  // Number keys jump to a topic, only while focus is inside the picker
  // (WCAG 2.1.4: single-key shortcuts must not fire page-wide). Focus moves
  // with the selection so the roving tab stop stays on the checked radio.
  const onPickerKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey || !/^[1-9]$/.test(event.key)) return;
    const next = CONTACT_TOPICS[Number(event.key) - 1];
    if (!next) return;
    event.preventDefault();
    setTopicId(next.id);
    pickerRef.current?.querySelector<HTMLInputElement>(`input[value="${next.id}"]`)?.focus();
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[17rem_minmax(0,44rem)] lg:justify-center xl:grid-cols-[20rem_minmax(0,44rem)] lg:gap-8">
      <div ref={pickerRef} onKeyDown={onPickerKeyDown}>
        <RadioGroup value={topicId} onChange={setTopicId} aria-describedby="contact-picker-keys">
          <Label className="mb-3 block text-xs font-bold uppercase tracking-widest text-accent">
            What are you reaching out about?
          </Label>
          <p id="contact-picker-keys" className="sr-only">
            Use the arrow keys, or press 1 to {CONTACT_TOPICS.length}, to switch topics.
          </p>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
            {CONTACT_TOPICS.map((t, i) => (
              <Radio
                key={t.id}
                value={t.id}
                className="group relative flex min-h-[64px] cursor-pointer items-center gap-3 overflow-hidden rounded-lg border border-line bg-surface-raised/40 px-4 py-2.5 outline-none transition-[transform,background-color,border-color] duration-200 ease-out last:col-span-2 data-[hovered]:border-accent/50 data-[hovered]:not-data-[selected]:translate-x-1 data-[selected]:border-accent data-[selected]:bg-accent/10 data-[focus-visible]:ring-2 data-[focus-visible]:ring-accent lg:last:col-span-1"
              >
                {/* Pink edge bar: slides in on hover and stays on the selected tile. */}
                <span
                  className="absolute inset-y-0 left-0 w-1 origin-left scale-x-0 bg-accent transition-transform duration-200 ease-out group-data-[hovered]:scale-x-100 group-data-[selected]:scale-x-100"
                  aria-hidden="true"
                />
                {/* The number doubles as the shortcut key. */}
                <span
                  className="hidden w-5 shrink-0 text-sm font-black tabular-nums text-foreground-muted transition-colors group-data-[selected]:text-accent sm:block"
                  aria-hidden="true"
                >
                  {i + 1}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-black tracking-wide text-foreground group-data-[selected]:text-accent sm:text-[15px]">
                    {t.label}
                  </span>
                  <span className="block text-xs text-foreground-secondary">{t.hint}</span>
                </span>
              </Radio>
            ))}
          </div>
        </RadioGroup>
      </div>

      <section
        aria-labelledby="contact-topic-title"
        className="flex flex-col self-start overflow-hidden rounded-2xl border border-line bg-surface-raised/60 shadow-2xl shadow-black/20 lg:mt-7"
      >
        {/* Top rule: a faint track, with the solid pink line redrawn (re-keyed) on each topic change. */}
        <div className="h-[3px] bg-accent/20" aria-hidden="true">
          <div key={topic.id} className="contact-draw h-full bg-accent" />
        </div>
        <div className="flex flex-col items-center gap-6 p-6 text-center sm:p-10 lg:p-8 xl:p-10">
          {/* Stable live region, announced once per change; the keyed child inside it swaps and rises in. */}
          <div aria-live="polite">
            <div key={topic.id} className="contact-rise [--contact-delay:120ms]">
              <h3 id="contact-topic-title" className="text-2xl font-black tracking-tight text-foreground sm:text-3xl">
                {topic.title}
              </h3>
              <p className="mx-auto mt-3 max-w-xl leading-relaxed text-foreground-secondary">{topic.description}</p>
            </div>
          </div>

          {/*
            Centred: any secondary links, then the pink button at the bottom of
            every topic (a pre-filled email only for Something else). On phones every button takes the full width.
          */}
          <div key={`actions-${topic.id}`} className="contact-rise flex w-full flex-col items-center gap-6 [--contact-delay:200ms]">
            {links}
            {primary}

            {!topic.primary && (
              <p className="text-xs text-foreground-muted">
                The email opens with the subject &ldquo;{topic.subject}&rdquo; filled in for you.
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
