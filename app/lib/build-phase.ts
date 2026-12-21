import { PHASE_PRODUCTION_BUILD } from 'next/constants';

export function isProductionBuild(): boolean {
  return process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD;
}

/**
 * For the `catch` around a data read on a cached page. At runtime the error has
 * to escape: ISR then keeps serving the last good page, where a fallback would
 * be cached in its place. At build there is no last good page and CI has no
 * database, so the caller carries on with its fallback.
 */
export function rethrowUnlessBuild(error: unknown): void {
  if (!isProductionBuild()) throw error;
}
