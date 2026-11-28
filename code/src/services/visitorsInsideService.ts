/**
 * The guard's Visitors inside list (SG-07, BB-1803): every pass with guests still inside, with the guest name, flat,
 * number inside and entry time, and Overstayed passes highlighted. A pass's visit state is worked out from its counts
 * and times, as the SDS state diagram describes: Guests inside, then Some left, then All left; guests still inside
 * after the pass's end time make it Overstayed. Only pass guests are listed; no phone numbers.
 *
 * @author Mahir Al Kamal
 */
import { guestsInside, type PassVisitCount } from '@/services/guestExitService';

/** The visit states of one pass, named as in the SDS. */
export type VisitState = 'Guests inside' | 'Some left' | 'All left' | 'Overstayed';

/** A pass with at least one entry, as the store reads it. */
export interface InsidePassRecord {
  passId: string;
  guestName: string;
  blockName: string;
  flatNumber: string;
  endsAt: Date;
  cancelledAt: Date | null;
  visits: PassVisitCount[];
}

/** Reads the list needs. */
export interface VisitorsInsideStore {
  /** Passes that have guests inside (the service checks again and drops any that don't). */
  passesWithGuestsInside(): Promise<InsidePassRecord[]>;
}

/** One row of Visitors inside. */
export interface VisitorInside {
  passId: string;
  guestName: string;
  /** Block and flat, like `A-3A`, as the Check a pass screen shows it. */
  flat: string;
  inside: number;
  /** When the earliest guests still inside came in. */
  enteredAt: Date;
  state: VisitState;
  /** The pass was cancelled; the exit can still be recorded (BR-11). */
  cancelled: boolean;
}

/** The whole list with its totals. */
export interface VisitorsInsideList {
  passes: VisitorInside[];
  /** Guests inside across every pass. */
  people: number;
}

/**
 * A pass's visit state at a moment.
 * @param pass - The pass's end time and its entries.
 * @param now - The moment to check.
 * @returns Overstayed when guests are inside after the end time; otherwise Guests inside, Some left or All left.
 */
export function visitStateAt(
  pass: Pick<InsidePassRecord, 'endsAt' | 'visits'>,
  now: Date,
): VisitState {
  const inside = guestsInside(pass.visits);
  if (inside === 0) return 'All left';
  if (now.getTime() >= pass.endsAt.getTime()) return 'Overstayed';
  const anyLeft = pass.visits.some((visit) => visit.guestsOut > 0);
  return anyLeft ? 'Some left' : 'Guests inside';
}

/**
 * When the earliest guests still inside on a pass came in.
 * @param visits - The pass's entries; at least one still has guests inside.
 * @returns The earliest entry time among entries with guests inside.
 */
function earliestStillInside(visits: readonly PassVisitCount[]): Date {
  const open = visits.filter((visit) => visit.guestsIn > visit.guestsOut);
  return open.reduce(
    (earliest, visit) => (visit.enteredAt < earliest ? visit.enteredAt : earliest),
    open[0]?.enteredAt ?? new Date(Number.NaN),
  );
}

/**
 * The Visitors inside list: Overstayed passes first, then the rest by entry time, oldest first.
 * @param store - Where the passes are read.
 * @param now - The current time, injectable for tests.
 * @returns Every pass with guests inside, and how many people that is.
 */
export async function listVisitorsInside(
  store: VisitorsInsideStore,
  now: Date = new Date(),
): Promise<VisitorsInsideList> {
  const passes = (await store.passesWithGuestsInside())
    .map((pass): VisitorInside => ({
      passId: pass.passId,
      guestName: pass.guestName,
      flat: `${pass.blockName}-${pass.flatNumber}`,
      inside: guestsInside(pass.visits),
      enteredAt: earliestStillInside(pass.visits),
      state: visitStateAt(pass, now),
      cancelled: pass.cancelledAt !== null && pass.cancelledAt.getTime() <= now.getTime(),
    }))
    .filter((row) => row.inside > 0)
    .sort((a, b) => {
      const overstayed = Number(b.state === 'Overstayed') - Number(a.state === 'Overstayed');
      return overstayed !== 0 ? overstayed : a.enteredAt.getTime() - b.enteredAt.getTime();
    });

  return { passes, people: passes.reduce((sum, row) => sum + row.inside, 0) };
}
