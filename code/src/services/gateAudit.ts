/**
 * Audit log entries for gate records (NFR-27): a guest entry (SG-03) and a guest exit (SG-04). The adapters save
 * these in the same transaction as the visit or exit, so a gate record is never saved without its entry. Each entry
 * names the guard who recorded it and the visit's old and new values. No resident details go in.
 *
 * @author Mahir Al Kamal
 */
import type { NewAuditLog } from '@/models';
import type { VisitExitPart } from '@/services/guestExitService';

/** A saved entry, as the audit needs it. */
export interface EnteredVisit {
  id: string;
  guestPassId: string;
  guestsIn: number;
  enteredAt: Date;
  guardId: string;
  enteredLater: boolean;
}

/**
 * The audit entry for guests let in on a pass.
 * @param visit - The visit just saved.
 * @param passGuestsUsed - The pass's guests used after this entry.
 * @returns A `visit.enter` entry with no old values, since the visit is new.
 */
export function entryAuditEntry(visit: EnteredVisit, passGuestsUsed: number): NewAuditLog {
  return {
    actorId: visit.guardId,
    action: 'visit.enter',
    entityType: 'visits',
    entityId: visit.id,
    oldValues: null,
    newValues: {
      guestPassId: visit.guestPassId,
      guestsIn: visit.guestsIn,
      enteredAt: visit.enteredAt.toISOString(),
      enteredLater: visit.enteredLater,
      passGuestsUsed,
    },
  };
}

/** One part of an exit with how many from that visit had already left. */
export interface ExitPartBefore extends VisitExitPart {
  guestsOutBefore: number;
}

/**
 * The audit entries for guests leaving: one per visit the exit was counted against.
 * @param parts - Each visit's share of the exit, with its guests out before.
 * @param guardId - The guard who recorded the exit.
 * @param exitedAt - When they left.
 * @returns A `visit.exit` entry per part, with guests out before and after.
 */
export function exitAuditEntries(
  parts: readonly ExitPartBefore[],
  guardId: string,
  exitedAt: Date,
): NewAuditLog[] {
  return parts.map((part) => ({
    actorId: guardId,
    action: 'visit.exit',
    entityType: 'visits',
    entityId: part.visitId,
    oldValues: { guestsOut: part.guestsOutBefore },
    newValues: {
      guestsOut: part.guestsOutBefore + part.guestsOut,
      leftNow: part.guestsOut,
      exitedAt: exitedAt.toISOString(),
    },
  }));
}
