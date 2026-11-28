/**
 * Tests for recording guests leaving (SG-04, BB-1802), with the case IDs from docs/test-cases.md.
 *
 * @author Mahir Al Kamal
 */
import { AppError } from '@/lib/errors';
import {
  guestsInside,
  NOBODY_INSIDE,
  recordGuestExit,
  splitExit,
  type GuestExitStore,
  type PassVisitCount,
  type RecordExitCommand,
} from './guestExitService';

const NOW = new Date('2026-11-28T14:00:00.000Z');

function visit(
  visitId: string,
  guestsIn: number,
  guestsOut: number,
  enteredAt: string,
): PassVisitCount {
  return { visitId, guestsIn, guestsOut, enteredAt: new Date(enteredAt) };
}

function store(visits: PassVisitCount[] | null, saved = true) {
  const recordExit = jest.fn<Promise<boolean>, [RecordExitCommand]>(async () => saved);
  const fake: GuestExitStore = { visitsForPass: jest.fn(async () => visits), recordExit };
  return { fake, recordExit };
}

async function rejection(promise: Promise<unknown>): Promise<AppError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof AppError) return error;
    throw error;
  }
  throw new Error('Expected an AppError');
}

describe('guestsInside', () => {
  it('adds up guests in minus guests out over every entry', () => {
    expect(
      guestsInside([visit('a', 3, 1, '2026-11-28T10:00Z'), visit('b', 2, 0, '2026-11-28T11:00Z')]),
    ).toBe(4);
  });

  it('is 0 when everyone has left (boundary)', () => {
    expect(guestsInside([visit('a', 2, 2, '2026-11-28T10:00Z')])).toBe(0);
  });
});

describe('splitExit', () => {
  it('takes guests from the oldest entry first', () => {
    const visits = [
      visit('late', 2, 0, '2026-11-28T12:00Z'),
      visit('early', 2, 1, '2026-11-28T10:00Z'),
    ];
    expect(splitExit(visits, 2)).toEqual([
      { visitId: 'early', guestsOut: 1 },
      { visitId: 'late', guestsOut: 1 },
    ]);
  });

  it('skips entries whose guests have all left', () => {
    const visits = [
      visit('gone', 2, 2, '2026-11-28T10:00Z'),
      visit('here', 1, 0, '2026-11-28T11:00Z'),
    ];
    expect(splitExit(visits, 1)).toEqual([{ visitId: 'here', guestsOut: 1 }]);
  });

  it('empties every entry when all inside leave (boundary)', () => {
    const visits = [visit('a', 1, 0, '2026-11-28T10:00Z'), visit('b', 2, 0, '2026-11-28T11:00Z')];
    expect(splitExit(visits, 3)).toEqual([
      { visitId: 'a', guestsOut: 1 },
      { visitId: 'b', guestsOut: 2 },
    ]);
  });
});

describe('recordGuestExit', () => {
  it('saves the exit time, count and guard account (TC-SG04-01)', async () => {
    const { fake, recordExit } = store([visit('v1', 3, 0, '2026-11-28T10:00Z')]);
    const result = await recordGuestExit(fake, { passId: 'p1', guardId: 'g1', guestsOut: 2 }, NOW);

    expect(result).toEqual({ guestsOut: 2, stillInside: 1 });
    expect(recordExit).toHaveBeenCalledWith({
      passId: 'p1',
      expectedInside: 3,
      parts: [{ visitId: 'v1', guestsOut: 2 }],
      exitedAt: NOW,
      guardId: 'g1',
    });
  });

  it('leaves nobody inside when the last guests leave (TC-SG04-02, boundary)', async () => {
    const { fake } = store([visit('v1', 2, 1, '2026-11-28T10:00Z')]);
    await expect(
      recordGuestExit(fake, { passId: 'p1', guardId: 'g1', guestsOut: 1 }, NOW),
    ).resolves.toEqual({ guestsOut: 1, stillInside: 0 });
  });

  it('refuses an exit when nobody is inside and saves nothing (TC-SG04-03)', async () => {
    const { fake, recordExit } = store([visit('v1', 2, 2, '2026-11-28T10:00Z')]);
    const error = await rejection(
      recordGuestExit(fake, { passId: 'p1', guardId: 'g1', guestsOut: 1 }, NOW),
    );
    expect(error.code).toBe('CONFLICT');
    expect(error.message).toBe(NOBODY_INSIDE);
    expect(recordExit).not.toHaveBeenCalled();
  });

  it('refuses a pass with no entries at all (exception)', async () => {
    const { fake } = store([]);
    const error = await rejection(
      recordGuestExit(fake, { passId: 'p1', guardId: 'g1', guestsOut: 1 }, NOW),
    );
    expect(error.message).toBe(NOBODY_INSIDE);
  });

  it('refuses more guests than are inside (boundary)', async () => {
    const { fake, recordExit } = store([visit('v1', 2, 0, '2026-11-28T10:00Z')]);
    const error = await rejection(
      recordGuestExit(fake, { passId: 'p1', guardId: 'g1', guestsOut: 3 }, NOW),
    );
    expect(error.code).toBe('BAD_REQUEST');
    expect(error.message).toBe('Only 2 guests from this pass are inside.');
    expect(recordExit).not.toHaveBeenCalled();
  });

  it('uses the singular when one guest is inside', async () => {
    const { fake } = store([visit('v1', 1, 0, '2026-11-28T10:00Z')]);
    const error = await rejection(
      recordGuestExit(fake, { passId: 'p1', guardId: 'g1', guestsOut: 2 }, NOW),
    );
    expect(error.message).toBe('Only 1 guest from this pass is inside.');
  });

  it.each([0, -1, 1.5, Number.NaN])('refuses a count of %p (invalid)', async (guestsOut) => {
    const { fake } = store([visit('v1', 2, 0, '2026-11-28T10:00Z')]);
    const error = await rejection(
      recordGuestExit(fake, { passId: 'p1', guardId: 'g1', guestsOut }, NOW),
    );
    expect(error.code).toBe('BAD_REQUEST');
    expect(error.message).toBe('Enter how many guests are leaving.');
  });

  it('says there is no such pass (exception)', async () => {
    const { fake } = store(null);
    const error = await rejection(
      recordGuestExit(fake, { passId: 'missing', guardId: 'g1', guestsOut: 1 }, NOW),
    );
    expect(error.code).toBe('NOT_FOUND');
  });

  it('asks the guard to check again when the pass changed during the save (exception)', async () => {
    const { fake } = store([visit('v1', 2, 0, '2026-11-28T10:00Z')], false);
    const error = await rejection(
      recordGuestExit(fake, { passId: 'p1', guardId: 'g1', guestsOut: 1 }, NOW),
    );
    expect(error.code).toBe('CONFLICT');
    expect(error.message).toBe('The pass changed. Check Visitors inside again.');
  });

  it('does not look at the pass status, so a cancelled or expired pass can still be checked out (BR-11)', async () => {
    // The store only returns entries and exits; nothing about the pass's end time or cancellation reaches the rule.
    const { fake } = store([visit('v1', 1, 0, '2026-11-27T10:00Z')]);
    await expect(
      recordGuestExit(fake, { passId: 'expired', guardId: 'g1', guestsOut: 1 }, NOW),
    ).resolves.toEqual({ guestsOut: 1, stillInside: 0 });
  });
});
