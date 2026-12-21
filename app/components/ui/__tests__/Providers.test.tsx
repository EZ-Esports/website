// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Providers from '@/app/components/ui/Providers';

const { push, provider } = vi.hoisted(() => ({
  push: vi.fn(),
  provider: { navigate: (() => {}) as (href: string) => void },
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push }), usePathname: () => '/' }));
vi.mock('react-aria-components', () => ({
  RouterProvider: ({ navigate, children }: { navigate: (href: string) => void; children: React.ReactNode }) => {
    provider.navigate = navigate;
    return children;
  },
}));

const assign = vi.fn();

beforeEach(() => {
  const href = 'http://localhost:3000/';
  vi.stubGlobal('location', { href, origin: 'http://localhost:3000', assign, replace: vi.fn() });
  render(<Providers>page</Providers>);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('React Aria navigation', () => {
  it('loads a nonce page as a document', () => {
    provider.navigate('/apply');
    expect(assign).toHaveBeenCalledWith('/apply');
    expect(push).not.toHaveBeenCalled();
  });

  it('keeps other pages client-side', () => {
    provider.navigate('/about');
    expect(push).toHaveBeenCalledWith('/about', undefined);
    expect(assign).not.toHaveBeenCalled();
  });
});
