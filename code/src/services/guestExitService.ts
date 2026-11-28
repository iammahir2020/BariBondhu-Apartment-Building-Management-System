/**
 * Records guests leaving through the gate (SG-04, BB-1802). An exit is counted against the pass's entries, oldest
 * first, because each saved exit belongs to one entry (visit). Exits stay allowed after the pass is cancelled or has
 * expired, since guests already inside can always be checked out (BR-11).
 *
 * @author Mahir Al Kamal
 */
import { AppError } from '@/lib/errors';

/** One entry on a pass, with how many of its guests have already left. */
export interface PassVisitCount {
  visitId: string;
  guestsIn: number;
  guestsOut: number;
  enteredAt: Date;
}

/** How many guests leave from one entry in this exit. */
export interface VisitExitPart {
  visitId: string;
  guestsOut: number;
}

/** What the store saves for one exit, all or nothing. */
export interface RecordExitCommand {
  passId: string;
  /** Guests inside when the guard looked; the store refuses the save if it changed since. */
  expectedInside: number;
  parts: VisitExitPart[];
  exitedAt: Date;
  guardId: string;
}

/** Reads and writes the exit service needs. */
export interface GuestExitStore {
  /** The pass's entries with their exits so far, or null when there is no such pass. */
  visitsForPass(passId: string): Promise<PassVisitCount[] | null>;
  /** Saves every part in one transaction. Returns false when the guests inside changed meanwhile. */
  recordExit(command: RecordExitCommand): Promise<boolean>;
}

/** What the guard sends to record an exit. */
export interface RecordGuestExitInput {
  passId: string;
  guardId: string;
  guestsOut: number;
}

/** A saved exit. */
export interface RecordGuestExitResult {
  guestsOut: number;
  /** Guests from this pass still inside after the exit. */
  stillInside: number;
}

/** SG-04's wording when a pass has nobody inside. */
export const NOBODY_INSIDE = 'No guests from this pass are inside';

/**
 * How many guests from these entries are still inside.
 * @param visits - The pass's entries with their exits.
 * @returns Guests in minus guests out, never below 0.
 */
export function guestsInside(visits: readonly PassVisitCount[]): number {
  return visits.reduce((sum, visit) => sum + Math.max(0, visit.guestsIn - visit.guestsOut), 0);
}

/**
 * Splits an exit across the pass's entries, oldest entry first, so each part fits the guests still inside it.
 * @param visits - The pass's entries with their exits.
 * @param guestsOut - How many guests are leaving; at most {@link guestsInside}.
 * @returns One part per entry that guests leave from.
 */
export function splitExit(visits: readonly PassVisitCount[], guestsOut: number): VisitExitPart[] {
  const parts: VisitExitPart[] = [];
  let left = guestsOut;
  const oldestFirst = [...visits].sort((a, b) => a.enteredAt.getTime() - b.enteredAt.getTime());
  for (const visit of oldestFirst) {
    if (left === 0) break;
    const inside = Math.max(0, visit.guestsIn - visit.guestsOut);
    const out = Math.min(inside, left);
    if (out > 0) {
      parts.push({ visitId: visit.visitId, guestsOut: out });
      left -= out;
    }
  }
  return parts;
}

/**
 * Records guests leaving on a pass (SG-04).
 * @param store - Where the pass's entries are read and the exit saved.
 * @param input - The pass, the guard and how many are leaving.
 * @param now - The exit time, injectable for tests.
 * @returns How many left and how many are still inside.
 * @throws AppError 400 for a count that isn't a whole number of 1 or more, or more than are inside.
 * @throws AppError 404 when there is no such pass.
 * @throws AppError 409 "No guests from this pass are inside" when nobody is inside, or when another exit or entry
 * changed the pass while this one was saved.
 */
export async function recordGuestExit(
  store: GuestExitStore,
  input: RecordGuestExitInput,
  now: Date = new Date(),
): Promise<RecordGuestExitResult> {
  if (!Number.isInteger(input.guestsOut) || input.guestsOut <= 0) {
    throw new AppError('BAD_REQUEST', 'Enter how many guests are leaving.');
  }

  const visits = await store.visitsForPass(input.passId);
  if (visits === null) {
    throw new AppError('NOT_FOUND', 'No pass with this ID');
  }

  const inside = guestsInside(visits);
  if (inside === 0) {
    throw new AppError('CONFLICT', NOBODY_INSIDE);
  }
  if (input.guestsOut > inside) {
    throw new AppError(
      'BAD_REQUEST',
      `Only ${inside} ${inside === 1 ? 'guest' : 'guests'} from this pass ${inside === 1 ? 'is' : 'are'} inside.`,
      { inside },
    );
  }

  const saved = await store.recordExit({
    passId: input.passId,
    expectedInside: inside,
    parts: splitExit(visits, input.guestsOut),
    exitedAt: now,
    guardId: input.guardId,
  });
  if (!saved) {
    throw new AppError('CONFLICT', 'The pass changed. Check Visitors inside again.');
  }

  return { guestsOut: input.guestsOut, stillInside: inside - input.guestsOut };
}
