/**
 * Tests for the gate audit log entries (NFR-27): who recorded the entry or exit, which visit, and the old and new
 * values.
 *
 * @author Mahir Al Kamal
 */
import { entryAuditEntry, exitAuditEntries } from './gateAudit';

const AT = new Date('2026-11-28T14:40:00.000Z');

describe('entryAuditEntry', () => {
  it('names the guard, the visit and what was let in', () => {
    expect(
      entryAuditEntry(
        {
          id: 'v1',
          guestPassId: 'p1',
          guestsIn: 3,
          enteredAt: AT,
          guardId: 'g1',
          enteredLater: false,
        },
        3,
      ),
    ).toEqual({
      actorId: 'g1',
      action: 'visit.enter',
      entityType: 'visits',
      entityId: 'v1',
      oldValues: null,
      newValues: {
        guestPassId: 'p1',
        guestsIn: 3,
        enteredAt: '2026-11-28T14:40:00.000Z',
        enteredLater: false,
        passGuestsUsed: 3,
      },
    });
  });

  it('records a paper-register entry as entered later, at its real entry time', () => {
    const entry = entryAuditEntry(
      {
        id: 'v2',
        guestPassId: 'p1',
        guestsIn: 1,
        enteredAt: AT,
        guardId: 'g1',
        enteredLater: true,
      },
      4,
    );
    expect(entry.newValues).toMatchObject({ enteredLater: true, enteredAt: AT.toISOString() });
  });
});

describe('exitAuditEntries', () => {
  it('writes one entry per visit the exit was counted against, with guests out before and after', () => {
    expect(
      exitAuditEntries(
        [
          { visitId: 'v1', guestsOut: 1, guestsOutBefore: 2 },
          { visitId: 'v2', guestsOut: 2, guestsOutBefore: 0 },
        ],
        'g1',
        AT,
      ),
    ).toEqual([
      {
        actorId: 'g1',
        action: 'visit.exit',
        entityType: 'visits',
        entityId: 'v1',
        oldValues: { guestsOut: 2 },
        newValues: { guestsOut: 3, leftNow: 1, exitedAt: AT.toISOString() },
      },
      {
        actorId: 'g1',
        action: 'visit.exit',
        entityType: 'visits',
        entityId: 'v2',
        oldValues: { guestsOut: 0 },
        newValues: { guestsOut: 2, leftNow: 2, exitedAt: AT.toISOString() },
      },
    ]);
  });

  it('writes nothing for an exit with no parts (boundary)', () => {
    expect(exitAuditEntries([], 'g1', AT)).toEqual([]);
  });
});
