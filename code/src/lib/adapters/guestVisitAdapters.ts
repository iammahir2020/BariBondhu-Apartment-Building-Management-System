/**
 * Database adapter for guest exits and the Visitors inside list (BB-1804, SG-04, SG-07). Guests out per entry are
 * the sum of its saved exits; an exit locks its pass's row and recounts before saving, so two guards can't check out
 * the same guests twice. Each exit writes its audit log rows in the same transaction (NFR-27).
 *
 * @author Mahir Al Kamal
 */
import 'server-only';
import { eq, inArray, sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import { auditLogs, blocks, flats, guestPasses, occupancies, visitExits, visits } from '@/models';
import { exitAuditEntries } from '@/services/gateAudit';
import {
  guestsInside,
  type GuestExitStore,
  type PassVisitCount,
  type RecordExitCommand,
} from '@/services/guestExitService';
import type { InsidePassRecord, VisitorsInsideStore } from '@/services/visitorsInsideService';

/** A database connection or an open transaction. */
type Queryable = Pick<Database, 'select'>;

/** Guests out per entry, from the saved exits. */
function exitTotals(db: Queryable) {
  return db
    .select({
      visitId: visitExits.visitId,
      guestsOut: sql<number>`sum(${visitExits.guestsOut})::int`.as('guests_out'),
    })
    .from(visitExits)
    .groupBy(visitExits.visitId)
    .as('exit_totals');
}

/**
 * Every entry on these passes with its guests out.
 * @param db - Connection or transaction.
 * @param passIds - The passes.
 * @returns One row per entry.
 */
async function visitCounts(db: Queryable, passIds: string[]) {
  if (passIds.length === 0) return [];
  const totals = exitTotals(db);
  return db
    .select({
      passId: visits.guestPassId,
      visitId: visits.id,
      guestsIn: visits.guestsIn,
      guestsOut: sql<number>`coalesce(${totals.guestsOut}, 0)::int`,
      enteredAt: visits.enteredAt,
    })
    .from(visits)
    .leftJoin(totals, eq(totals.visitId, visits.id))
    .where(inArray(visits.guestPassId, passIds));
}

/** Drops the pass ID from an entry row. */
function toCount({ visitId, guestsIn, guestsOut, enteredAt }: PassVisitCount & { passId: string }) {
  return { visitId, guestsIn, guestsOut, enteredAt };
}

/**
 * The database version of the exit service's store.
 * @param db - Database connection.
 * @returns The store.
 */
export function databaseGuestExitStore(db: Database): GuestExitStore {
  return {
    async visitsForPass(passId) {
      const [pass] = await db
        .select({ id: guestPasses.id })
        .from(guestPasses)
        .where(eq(guestPasses.id, passId));
      if (!pass) return null;
      return (await visitCounts(db, [passId])).map(toCount);
    },

    async recordExit(command: RecordExitCommand) {
      return db.transaction(async (tx) => {
        // Lock the pass so a second exit or entry on it waits, then recount who is inside.
        await tx
          .select({ id: guestPasses.id })
          .from(guestPasses)
          .where(eq(guestPasses.id, command.passId))
          .for('update');
        const counts = (await visitCounts(tx, [command.passId])).map(toCount);
        if (guestsInside(counts) !== command.expectedInside) return false;

        await tx.insert(visitExits).values(
          command.parts.map((part) => ({
            visitId: part.visitId,
            guestsOut: part.guestsOut,
            exitedAt: command.exitedAt,
            guardId: command.guardId,
          })),
        );

        // NFR-27: one audit entry per visit, in the same transaction as the exit.
        const outBefore = new Map(counts.map((visit) => [visit.visitId, visit.guestsOut]));
        const entries = exitAuditEntries(
          command.parts.map((part) => ({
            ...part,
            guestsOutBefore: outBefore.get(part.visitId) ?? 0,
          })),
          command.guardId,
          command.exitedAt,
        );
        if (entries.length > 0) await tx.insert(auditLogs).values(entries);
        return true;
      });
    },
  };
}

/**
 * The database version of the Visitors inside store.
 * @param db - Database connection.
 * @returns The store.
 */
export function databaseVisitorsInsideStore(db: Database): VisitorsInsideStore {
  return {
    async passesWithGuestsInside(): Promise<InsidePassRecord[]> {
      const totals = exitTotals(db);
      const open = await db
        .selectDistinct({ passId: visits.guestPassId })
        .from(visits)
        .leftJoin(totals, eq(totals.visitId, visits.id))
        .where(sql`${visits.guestsIn} > coalesce(${totals.guestsOut}, 0)`);
      const passIds = open.map((row) => row.passId);
      if (passIds.length === 0) return [];

      const [passes, counts] = await Promise.all([
        db
          .select({
            passId: guestPasses.id,
            guestName: guestPasses.guestName,
            blockName: blocks.name,
            flatNumber: flats.number,
            endsAt: guestPasses.endsAt,
            cancelledAt: guestPasses.cancelledAt,
          })
          .from(guestPasses)
          .innerJoin(occupancies, eq(guestPasses.occupancyId, occupancies.id))
          .innerJoin(flats, eq(occupancies.flatId, flats.id))
          .innerJoin(blocks, eq(flats.blockId, blocks.id))
          .where(inArray(guestPasses.id, passIds)),
        visitCounts(db, passIds),
      ]);

      return passes.map((pass) => ({
        ...pass,
        visits: counts.filter((row) => row.passId === pass.passId).map(toCount),
      }));
    },
  };
}
