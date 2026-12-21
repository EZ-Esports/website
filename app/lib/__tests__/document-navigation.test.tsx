// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { render, cleanup } from '@testing-library/react';
import Link from 'next/link';
import { Link as AriaLink, RouterProvider } from 'react-aria-components';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DocumentNavigationGuard from '@/app/components/ui/DocumentNavigationGuard';
import { NONCE_CSP_MATCHER, needsDocumentLoad, prefetchFor, usesNonceCsp } from '@/app/lib/document-navigation';

const route = vi.hoisted(() => ({ pathname: '/' }));
vi.mock('next/navigation', () => ({ usePathname: () => route.pathname }));

const ORIGIN = 'http://localhost:3000';
const assign = vi.fn();
const replace = vi.fn();
let loadedFrom = `${ORIGIN}/`;

/** Puts the browser at `current`, in a document that was loaded from `loaded`. */
function visit(current: string, loaded = current) {
  loadedFrom = ORIGIN + loaded;
  route.pathname = current.split(/[?#]/)[0];
  vi.stubGlobal('location', { href: ORIGIN + current, origin: ORIGIN, assign, replace });
}

beforeEach(() => {
  vi.spyOn(performance, 'getEntriesByType').mockImplementation(
    () => [{ name: loadedFrom }] as unknown as PerformanceEntryList,
  );
  visit('/');
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  assign.mockReset();
  replace.mockReset();
});

describe('nonce page list', () => {
  it('matches the proxy matcher exactly', () => {
    const proxy = fs.readFileSync(path.resolve(process.cwd(), 'proxy.ts'), 'utf-8');
    const block = proxy.match(/matcher:\s*\[([\s\S]*?)\]/)![1];
    expect([...block.matchAll(/'([^']+)'/g)].map((m) => m[1])).toEqual(NONCE_CSP_MATCHER);
  });

  it.each([
    '/admin', '/admin/news/new', '/portal', '/portal/login', '/login', '/accept-invite', '/reset-password',
    '/apply', '/apply/staff', '/careers/caster', '/careers/apply/general', '/join/some-school/valorant',
  ])('%s uses the nonce policy', (pathname) => {
    expect(usesNonceCsp(pathname)).toBe(true);
  });

  it.each(['/', '/careers', '/careers/', '/applying', '/login-help', '/news/1', '/valorant/teams'])(
    '%s uses the public policy',
    (pathname) => {
      expect(usesNonceCsp(pathname)).toBe(false);
    },
  );

  it.each(['/apply/nope', '/careers/x/y', '/join', '/join/a', '/join/a/b/c'])(
    '%s is not a route, so it keeps the public policy and its 404 runs',
    (pathname) => {
      expect(usesNonceCsp(pathname)).toBe(false);
    },
  );

  // A form page missed by the matcher would be served without its nonce.
  it('covers every sign-in and form page that exists', () => {
    const pages = (fs.readdirSync(path.resolve(process.cwd(), 'app'), { recursive: true }) as string[])
      .map((file) => file.replaceAll('\\', '/'))
      .filter((file) => /(^|\/)page\.tsx$/.test(file))
      .map((file) => '/' + file.replace(/\/?page\.tsx$/, ''))
      .map((route) => route.replace(/\/\([^)]+\)/g, '').replace(/\[[^\]]+\]/g, 'x') || '/');
    const forms = pages.filter((route) =>
      /^\/(admin|portal|login|accept-invite|reset-password|apply|join|careers\/)/.test(route),
    );
    expect(forms).toEqual(expect.arrayContaining(['/apply', '/apply/staff', '/careers/x', '/join/x/x']));
    expect(forms.filter((route) => !usesNonceCsp(route))).toEqual([]);
  });

  it('only skips prefetch for nonce pages', () => {
    expect(prefetchFor('/portal/login?email=a')).toBe(false);
    expect(prefetchFor('/careers')).toBeUndefined();
  });
});

describe('needsDocumentLoad', () => {
  it('is true only from a public document to a nonce page on this site', () => {
    expect(needsDocumentLoad('/apply', `${ORIGIN}/`)).toBe(true);
    expect(needsDocumentLoad(`${ORIGIN}/login?message=x`, `${ORIGIN}/about`)).toBe(true);
    expect(needsDocumentLoad('/apply', `${ORIGIN}/login`)).toBe(false);
    expect(needsDocumentLoad('/about', `${ORIGIN}/`)).toBe(false);
    expect(needsDocumentLoad('https://example.com/apply', `${ORIGIN}/`)).toBe(false);
    expect(needsDocumentLoad('#main-content', `${ORIGIN}/`)).toBe(false);
  });
});

describe('documentUrl', () => {
  it('ignores a navigation entry that is not a URL, which would otherwise reload forever', async () => {
    visit('/apply');
    loadedFrom = '';
    vi.mocked(performance.getEntriesByType).mockReturnValue([{ name: 'document' }] as unknown as PerformanceEntryList);
    vi.resetModules();
    const fresh = await import('@/app/lib/document-navigation');
    expect(fresh.documentUrl()).toBe(`${ORIGIN}/apply`);
    expect(fresh.needsDocumentLoad(`${ORIGIN}/apply`)).toBe(false);
  });
});

describe('DocumentNavigationGuard', () => {
  function setup(children?: React.ReactNode) {
    const navigate = vi.fn();
    const view = render(
      <RouterProvider navigate={navigate}>
        <DocumentNavigationGuard />
        {children}
      </RouterProvider>,
    );
    return { navigate, ...view };
  }

  /** Returns false when something cancelled the browser's own handling of the click. */
  function click(element: Element, init: MouseEventInit = {}) {
    let leftToBrowser = false;
    // Cancel after reading the result, so jsdom does not try to navigate.
    const settle = (event: Event) => {
      leftToBrowser = !event.defaultPrevented;
      event.preventDefault();
    };
    window.addEventListener('click', settle);
    element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init }));
    window.removeEventListener('click', settle);
    return leftToBrowser;
  }

  it('loads a next/link and a React Aria link to a nonce page as a document', () => {
    const onClick = vi.fn();
    const { getByText, navigate } = setup(
      <>
        <Link href="/apply" prefetch={false} onClick={onClick}><span>next</span></Link>
        <AriaLink href="/login">aria</AriaLink>
      </>,
    );
    click(getByText('next'));
    expect(assign).toHaveBeenLastCalledWith(expect.stringMatching(/\/apply$/));
    expect(onClick).toHaveBeenCalled();
    click(getByText('aria'));
    expect(assign).toHaveBeenLastCalledWith(expect.stringMatching(/\/login$/));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('leaves other clicks alone', () => {
    const { getByText } = setup(
      <>
        <a href={`${ORIGIN}/about`}>public</a>
        <a href={`${ORIGIN}/apply`} target="_blank">blank</a>
        <a href={`${ORIGIN}/apply`} download>download</a>
        <a href="https://example.com/apply">external</a>
        <a href={`${ORIGIN}/apply`}>modified</a>
      </>,
    );
    for (const label of ['public', 'blank', 'download', 'external']) expect(click(getByText(label))).toBe(true);
    for (const init of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { button: 1 }]) {
      expect(click(getByText('modified'), init)).toBe(true);
    }
    expect(assign).not.toHaveBeenCalled();
  });

  it('does not intercept inside a document that already has a nonce', () => {
    visit('/admin', '/admin');
    const { getByText } = setup(<a href={`${ORIGIN}/admin/news`}>news</a>);
    click(getByText('news'));
    expect(assign).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });

  it('reloads a nonce page reached client-side from a public document', () => {
    visit('/portal/login?email=a', '/');
    setup();
    expect(replace).toHaveBeenCalledWith(`${ORIGIN}/portal/login?email=a`);
  });

  it('does not reload a public page or a directly loaded nonce page', () => {
    visit('/about', '/apply');
    setup();
    cleanup();
    visit('/apply');
    setup();
    expect(replace).not.toHaveBeenCalled();
  });
});
