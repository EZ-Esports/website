'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { HiCheck } from 'react-icons/hi2';
import { AdminSpinner } from '@/app/components/admin/AdminUI';
import { input, saveBtn } from '@/app/components/admin/styles';
import { checkHandbookFile, checkHandbookSelection, HANDBOOK_ACCEPT, HANDBOOK_MAX_BYTES } from '@/app/lib/handbook';
import { formatBytes } from '@/app/lib/staff-resume';
import { cx } from '@/app/lib/cx';
import { saveHandbookPdf } from './actions';

interface HandbookUploaderProps {
  /** Public URL of the live handbook PDF, or null when none has been uploaded. */
  currentUrl: string | null;
}

/**
 * Replace-in-place PDF upload for the public /handbook page. Two steps, same
 * shape as gallery images: the file goes to /api/handbook (storage), then a
 * server action records it as live, so a failed upload never clobbers the
 * current handbook.
 */
export default function HandbookUploader({ currentUrl }: HandbookUploaderProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sizeNote, setSizeNote] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const file = inputRef.current?.files?.[0] ?? null;
    setDone(false);
    const problem = checkHandbookSelection(file);
    if (problem || !file) {
      setError(problem ?? 'Choose a PDF to upload.');
      return;
    }

    setBusy(true);
    setError(null);
    setStatus(null);
    setSizeNote(null);
    try {
      // Photos are recompressed here, in the browser, for every file; big exports are also shrunk to fit,
      // because the platform rejects large request bodies before the route runs.
      let upload = file;
      try {
        const { prepareHandbookFile } = await import('@/app/lib/handbook-compress-browser');
        const prepared = await prepareHandbookFile(file, setStatus);
        upload = prepared.file;
        if (prepared.compressed) setSizeNote(`Photos recompressed: ${formatBytes(prepared.originalSize)} to ${formatBytes(prepared.file.size)}.`);
      } catch (err) {
        // Optimising is optional when the original already fits; only a file that cannot fit is an error.
        if (file.size > HANDBOOK_MAX_BYTES) throw err;
        console.error('Handbook PDF optimisation skipped', err);
      }
      const tooBig = checkHandbookFile(upload);
      if (tooBig) {
        setError(tooBig);
        return;
      }
      setStatus('Uploading…');
      const body = new FormData();
      body.append('file', upload);
      const res = await fetch('/api/handbook', { method: 'POST', body });
      const json = (await res.json().catch(() => ({}))) as { storageKey?: string; error?: string };
      if (!res.ok || !json.storageKey) {
        setError(json.error ?? 'Upload failed. Please try again.');
        return;
      }
      const saved = await saveHandbookPdf(json.storageKey);
      if (!saved.success) {
        setError(saved.error || 'Save failed. Please try again.');
        return;
      }
      if (inputRef.current) inputRef.current.value = '';
      setDone(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed. Please try again.');
    } finally {
      setBusy(false);
      setStatus(null);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div>
        <h2 id="handbook-heading" className="flex items-center gap-2 text-base font-semibold text-foreground">
          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-accent" />
          Student Handbook PDF
        </h2>
        <p className="mt-0.5 text-xs text-foreground-secondary">
          Export the handbook document as a PDF and upload it. Photos are recompressed in your browser for faster loading (text and links are untouched), and the saved file is never larger than the one you picked. PDFs up to 50 MB are accepted and shrunk to fit the 4 MB limit. It replaces the previous file and appears on{' '}
          <span className="font-medium text-accent">the Student Handbook page</span> as a page viewer (with search, zoom and Download PDF).
          Until one is uploaded, that page shows the bundled 2026-27 pages.
        </p>
      </div>

      <p className="text-sm text-foreground-secondary">
        {currentUrl ? (
          <>
            Current file:{' '}
            <a href={currentUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-accent hover:underline">
              Open live PDF
            </a>
          </>
        ) : (
          'No PDF uploaded yet. The page is showing the bundled 2026-27 pages.'
        )}
      </p>

      <div>
        <label htmlFor="handbook-file" className="sr-only">
          Handbook PDF file
        </label>
        <input
          ref={inputRef}
          id="handbook-file"
          type="file"
          accept={HANDBOOK_ACCEPT}
          onChange={() => {
            setError(null);
            setDone(false);
          }}
          className={cx(input, 'cursor-pointer file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-accent/15 file:px-3 file:py-1 file:text-xs file:font-medium file:text-accent')}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} aria-busy={busy} className={saveBtn}>
          {busy ? (
            <>
              <AdminSpinner className="mr-1.5" />
              Uploading…
            </>
          ) : currentUrl ? (
            'Replace PDF'
          ) : (
            'Upload PDF'
          )}
        </button>
        {status && (
          <span role="status" aria-live="polite" className="text-xs font-medium text-foreground-secondary">
            {status}
          </span>
        )}
        {done && (
          <span role="status" className="admin-fade-in inline-flex items-center gap-1 text-xs font-medium text-success">
            <HiCheck aria-hidden className="h-4 w-4" /> Published!
            {sizeNote && <span className="ml-1 font-normal text-foreground-secondary">{sizeNote}</span>}
          </span>
        )}
        {error && (
          <span role="alert" className="admin-fade-in text-xs font-medium text-danger-on-tint">
            {error}
          </span>
        )}
      </div>
    </form>
  );
}
