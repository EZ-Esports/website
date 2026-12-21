/**
 * Bundled sponsor logos, used when a sponsor row has no uploaded `logoUrl`.
 *
 * Every file under `public/images/sponsors/` is a single-colour shape on a
 * transparent background. It is drawn as a CSS mask filled with
 * `currentColor`, so the logo takes the site's text colour (and its hover
 * colour) instead of each brand's own palette. Sources are recorded in
 * spec-077.
 */
export interface LocalSponsorLogo {
  src: string;
  /** Width divided by height of the artwork, so the mask box keeps its shape. */
  aspectRatio: number;
  /**
   * The artwork is a symbol without the company's name in it (ByteDance's
   * bars), so the name is set beside it to keep the logo recognisable.
   */
  withName?: boolean;
  /** Relative height in the marquee row: tall marks need more than wordmarks. */
  scale?: number;
}

/**
 * Lower-cases a sponsor name, folds accented letters to their base letter
 * ("Nestlé" to "nestle"), and drops everything but letters and digits.
 */
export function normalizeSponsorName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

const LOCAL_SPONSOR_LOGOS: Record<string, LocalSponsorLogo> = {
  nike: { src: '/images/sponsors/nike.svg', aspectRatio: 24 / 8.8, scale: 1.1 },
  rocnation: { src: '/images/sponsors/roc-nation.png', aspectRatio: 720 / 118 },
  geng: { src: '/images/sponsors/gen-g.svg', aspectRatio: 68.073 / 79.375, scale: 1.7 },
  bytedance: { src: '/images/sponsors/bytedance.svg', aspectRatio: 24 / 21.6, withName: true },
};

export function findLocalSponsorLogo(name: string): LocalSponsorLogo | null {
  return LOCAL_SPONSOR_LOGOS[normalizeSponsorName(name)] ?? null;
}

export type ResolvedSponsorLogo =
  | { kind: 'uploaded'; src: string }
  | ({ kind: 'local' } & LocalSponsorLogo)
  | { kind: 'text' };

/**
 * An uploaded logo always wins; then a bundled logo matched by name; then
 * the sponsor's name as text.
 */
export function resolveSponsorLogo(sponsor: { name: string; logoUrl: string | null }): ResolvedSponsorLogo {
  const uploaded = sponsor.logoUrl?.trim();
  if (uploaded) return { kind: 'uploaded', src: uploaded };
  const local = findLocalSponsorLogo(sponsor.name);
  if (local) return { kind: 'local', ...local };
  return { kind: 'text' };
}
