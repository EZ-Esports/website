'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Label, Radio, RadioGroup } from 'react-aria-components';
import CutCTA from '@/app/components/ui/CutCTA';
import { CONTACT_TOPICS, mailtoHref } from './topics';

const SECONDARY_LINK =
  'inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-line px-4 text-sm font-bold text-foreground transition-colors hover:border-accent/60 hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent';

/** "What are you reaching out about?" picker that routes each topic to the page or email that handles it. */
export default function ContactRouter() {
  const [topicId, setTopicId] = useState(CONTACT_TOPICS[0].id);
  const topic = CONTACT_TOPICS.find((t) => t.id === topicId) ?? CONTACT_TOPICS[0];
  const mailto = mailtoHref(topic);

  return (
    <div className="grid gap-6 lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-8">
      <RadioGroup value={topicId} onChange={setTopicId}>
        <Label className="mb-3 block text-xs font-bold uppercase tracking-widest text-accent">
          What are you reaching out about?
        </Label>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
          {CONTACT_TOPICS.map((t) => (
            <Radio
              key={t.id}
              value={t.id}
              className="group flex min-h-[64px] cursor-pointer flex-col justify-center rounded-lg border border-line bg-surface-raised/40 px-4 py-2.5 transition-colors last:col-span-2 data-[hovered]:border-accent/50 data-[selected]:border-accent data-[selected]:bg-accent/10 data-[focus-visible]:ring-2 data-[focus-visible]:ring-accent lg:last:col-span-1"
            >
              <span className="text-sm font-black tracking-wide text-foreground group-data-[selected]:text-accent sm:text-[15px]">
                {t.label}
              </span>
              <span className="text-xs text-foreground-secondary">{t.hint}</span>
            </Radio>
          ))}
        </div>
      </RadioGroup>

      <section
        aria-labelledby="contact-topic-title"
        className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface-raised/60 shadow-2xl shadow-black/20 lg:mt-7"
      >
        <div className="h-0.5 bg-gradient-to-r from-accent to-accent-secondary" aria-hidden="true" />
        <div className="flex flex-1 flex-col items-start justify-center gap-6 p-6 sm:p-10">
          <div aria-live="polite">
            <h2 id="contact-topic-title" className="text-2xl font-black tracking-tight text-foreground sm:text-3xl">
              {topic.title}
            </h2>
            <p className="mt-3 max-w-xl leading-relaxed text-foreground-secondary">{topic.description}</p>
          </div>

          <CutCTA
            href={topic.primary?.href ?? mailto}
            external={topic.primary?.external}
            className="w-full sm:w-auto"
          >
            {topic.primary?.label ?? 'Write the email'}
          </CutCTA>

          <ul className="flex flex-wrap gap-2">
            {topic.links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className={SECONDARY_LINK}
                  {...(link.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                >
                  {link.label}
                  {link.external && <span className="sr-only"> (opens in new tab)</span>}
                </Link>
              </li>
            ))}
            {topic.primary && (
              <li>
                <a href={mailto} className={SECONDARY_LINK}>
                  Email us instead
                </a>
              </li>
            )}
          </ul>

          <p className="text-xs text-foreground-muted">
            Emailing us? The subject &ldquo;{topic.subject}&rdquo; is filled in for you.
          </p>
        </div>
      </section>
    </div>
  );
}
