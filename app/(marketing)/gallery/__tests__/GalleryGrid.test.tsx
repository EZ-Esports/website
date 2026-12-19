// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import GalleryGrid from '../GalleryGrid';
import { GALLERY_PAGE_SIZE } from '@/app/lib/gallery-paging';
import type { Image as ImageType } from '@/app/types';

const makeItems = (n: number): ImageType[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `id-${i}`,
    src: `https://x.supabase.co/storage/v1/object/public/admin-uploads/gallery/${i}.webp`,
    thumbnailSrc: null,
    alt: `Photo ${i}`,
  }));

const cards = () => screen.queryAllByRole('button', { name: /^View photo:/ });

beforeEach(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('GalleryGrid paging', () => {
  it('renders only one page of cards initially and says how many exist', () => {
    render(<GalleryGrid items={makeItems(120)} />);
    expect(cards()).toHaveLength(GALLERY_PAGE_SIZE);
    const status = screen.getByText('Showing 48 of 120');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByRole('button', { name: 'Load more photos' })).toBeInTheDocument();
  });

  it('reveals the next page on Load more and hides the button when all are shown', async () => {
    const user = userEvent.setup();
    render(<GalleryGrid items={makeItems(120)} />);
    await user.click(screen.getByRole('button', { name: 'Load more photos' }));
    expect(cards()).toHaveLength(96);
    // The button unmounts with its page; focus must land on the first newly shown card, not on <body>.
    expect(cards()[GALLERY_PAGE_SIZE]).toHaveFocus();
    // Grid tiles stay direct-from-Supabase: nothing may route through the metered /_next/image.
    expect(document.body.innerHTML).not.toContain('/_next/image');
    expect(screen.getByText('Showing 96 of 120')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Load more photos' }));
    expect(cards()).toHaveLength(120);
    expect(screen.getByText('Showing 120 of 120')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more photos' })).toBeNull();
  });

  it('has no Load more button when everything fits on one page', () => {
    render(<GalleryGrid items={makeItems(GALLERY_PAGE_SIZE)} />);
    expect(cards()).toHaveLength(GALLERY_PAGE_SIZE);
    expect(screen.queryByRole('button', { name: 'Load more photos' })).toBeNull();
  });

  it('lightbox Previous from the first card wraps to the last item, beyond the visible page', async () => {
    const user = userEvent.setup();
    render(<GalleryGrid items={makeItems(120)} />);
    await user.click(cards()[0]);
    await user.click(await screen.findByRole('button', { name: 'Previous photo' }));
    expect(await screen.findByText(/120 \/ 120/)).toBeInTheDocument();
  });
});
