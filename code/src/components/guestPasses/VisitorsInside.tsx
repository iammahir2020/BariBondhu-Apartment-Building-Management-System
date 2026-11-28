'use client';

/**
 * The guard's Visitors inside screen (`/guard/inside`, prototype `G-Inside.html`, SG-07 and SG-04): every pass with
 * guests still inside, Overstayed ones first and tinted, and Record exit on each. Exit asks how many are leaving,
 * starting at everyone inside, since a party usually leaves together. A cancelled pass says its exit can still be
 * recorded (BR-11). Only pass guests are listed and no phone numbers are shown.
 *
 * @author Mahir Al Kamal
 */
import { useCallback, useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { LoadingRows } from '@/components/Loading';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatPassMoment } from '@/components/guestPasses/passView';
import { callApi } from '@/lib/apiClient';
import type { VisitState } from '@/services/visitorsInsideService';

/** One row as `/api/guard/visitors` sends it. */
export interface VisitorRow {
  passId: string;
  guestName: string;
  flat: string;
  inside: number;
  enteredAt: string;
  state: VisitState;
  cancelled: boolean;
}

interface VisitorsResponse {
  passes: VisitorRow[];
  people: number;
}

type Loaded =
  | { state: 'loading' }
  | { state: 'error'; message: string }
  | ({ state: 'ready' } & VisitorsResponse);

/**
 * "1 person" or "3 people".
 * @param count - How many.
 * @returns The count with the right word.
 */
export function peopleWord(count: number): string {
  return `${count} ${count === 1 ? 'person' : 'people'}`;
}

/**
 * The line under the heading, like the prototype's "7 people on 4 passes".
 * @param people - Guests inside.
 * @param passes - Passes they came on.
 * @returns The summary line.
 */
export function insideSummary(people: number, passes: number): string {
  return `${peopleWord(people)} on ${passes} ${passes === 1 ? 'pass' : 'passes'}`;
}

/** The how-many-are-leaving form under a row. */
function ExitForm({
  row,
  busy,
  onConfirm,
  onCancel,
}: {
  row: VisitorRow;
  busy: boolean;
  onConfirm: (guestsOut: number) => void;
  onCancel: () => void;
}) {
  const [count, setCount] = useState(row.inside);
  return (
    <fieldset className="flex flex-col gap-3 border-t border-border px-4 py-3.5">
      <legend className="sr-only">How many are leaving from {row.guestName}&apos;s pass</legend>
      <p className="font-semibold">How many are leaving?</p>
      <div className="flex items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="One fewer"
          disabled={busy || count <= 1}
          onClick={() => setCount((n) => Math.max(1, n - 1))}
        >
          <Minus aria-hidden="true" />
        </Button>
        <span className="min-w-8 text-center text-xl font-semibold" aria-live="polite">
          {count}
        </span>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="One more"
          disabled={busy || count >= row.inside}
          onClick={() => setCount((n) => Math.min(row.inside, n + 1))}
        >
          <Plus aria-hidden="true" />
        </Button>
        <span className="text-sm text-muted-foreground">of {row.inside} inside</span>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button className="min-h-12 sm:flex-1" disabled={busy} onClick={() => onConfirm(count)}>
          {busy ? 'Saving…' : `Confirm ${peopleWord(count)} left`}
        </Button>
        <Button variant="outline" className="min-h-12" disabled={busy} onClick={onCancel}>
          Keep inside
        </Button>
      </div>
    </fieldset>
  );
}

/** One pass with guests inside. */
function VisitorItem({
  row,
  open,
  busy,
  error,
  onOpen,
  onConfirm,
  onCancel,
}: {
  row: VisitorRow;
  open: boolean;
  busy: boolean;
  error: string | null;
  onOpen: () => void;
  onConfirm: (guestsOut: number) => void;
  onCancel: () => void;
}) {
  const overstayed = row.state === 'Overstayed';
  return (
    <li className={overstayed ? 'bg-bad-bg/40' : undefined}>
      <div className="flex flex-wrap items-center gap-3 px-4 py-3.5">
        <span className="grid size-13 shrink-0 place-items-center rounded-xl bg-brand-50 text-base font-bold text-brand-900">
          {row.flat}
        </span>
        <span className="min-w-36 flex-1">
          <span className="block font-semibold wrap-break-word">{row.guestName}</span>
          <span className="block text-sm text-muted-foreground">
            {peopleWord(row.inside)} inside · came in {formatPassMoment(row.enteredAt)}
          </span>
          {row.cancelled && (
            <span className="block text-sm text-muted-foreground">
              Pass cancelled · exit can still be recorded
            </span>
          )}
          {overstayed && (
            <Badge variant="bad" className="mt-1.5">
              Overstayed
            </Badge>
          )}
        </span>
        {!open && (
          <Button variant="secondary" className="min-h-12 shrink-0" onClick={onOpen}>
            Record exit
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="px-4 pb-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {open && <ExitForm row={row} busy={busy} onConfirm={onConfirm} onCancel={onCancel} />}
    </li>
  );
}

/**
 * Visitors inside, with Record exit on each pass.
 * @returns The screen.
 */
export function VisitorsInside() {
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' });
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [rowError, setRowError] = useState<{ passId: string; message: string } | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await callApi<VisitorsResponse>('/api/guard/visitors', 'GET');
    setLoaded(
      result.ok
        ? { state: 'ready', ...result.data }
        : { state: 'error', message: result.error.message },
    );
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function recordExit(row: VisitorRow, guestsOut: number): Promise<void> {
    setBusy(true);
    setRowError(null);
    setMessage(null);
    const result = await callApi<{ guestsOut: number; stillInside: number }>(
      '/api/guard/guest-passes/exit',
      'POST',
      { passId: row.passId, guestsOut },
    );
    setBusy(false);
    if (!result.ok) {
      setRowError({ passId: row.passId, message: result.error.message });
      await load();
      return;
    }
    setOpenId(null);
    setMessage(
      result.data.stillInside === 0
        ? `Everyone from ${row.guestName}'s pass has left.`
        : `${peopleWord(guestsOut)} left. ${result.data.stillInside} still inside.`,
    );
    await load();
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <div>
        <h1 className="text-xl font-bold">Visitors inside</h1>
        {loaded.state === 'ready' && loaded.passes.length > 0 && (
          <p className="text-muted-foreground">
            {insideSummary(loaded.people, loaded.passes.length)}
          </p>
        )}
      </div>

      {message && (
        <p role="status" className="rounded-lg bg-ok-bg px-4 py-3 text-ok">
          {message}
        </p>
      )}
      {loaded.state === 'loading' && <LoadingRows label="Loading visitors inside…" rows={3} />}
      {loaded.state === 'error' && (
        <p role="alert" className="text-destructive">
          {loaded.message}
        </p>
      )}
      {loaded.state === 'ready' && loaded.passes.length === 0 && (
        <p className="text-muted-foreground">Nobody from a guest pass is inside right now.</p>
      )}
      {loaded.state === 'ready' && loaded.passes.length > 0 && (
        <Card className="gap-0 overflow-hidden p-0">
          <ul className="divide-y divide-border" aria-label="Passes with guests inside">
            {loaded.passes.map((row) => (
              <VisitorItem
                key={row.passId}
                row={row}
                open={openId === row.passId}
                busy={busy}
                error={rowError?.passId === row.passId ? rowError.message : null}
                onOpen={() => {
                  setOpenId(row.passId);
                  setRowError(null);
                }}
                onConfirm={(guestsOut) => void recordExit(row, guestsOut)}
                onCancel={() => setOpenId(null)}
              />
            ))}
          </ul>
        </Card>
      )}
      <p className="text-sm text-muted-foreground">
        Only guest pass visitors are listed. Walk-in visitors go in the paper register.
      </p>
    </div>
  );
}
