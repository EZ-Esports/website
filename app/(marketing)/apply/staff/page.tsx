import { redirect } from 'next/navigation';

// The CSP nonce is per request, so this page cannot be cached.
export const dynamic = 'force-dynamic';

export default function StaffApplyPage() {
  redirect('/careers');
}
