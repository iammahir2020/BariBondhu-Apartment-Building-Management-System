/**
 * Tests for the guard's Visitors inside list (SG-07, BB-1803), with the case IDs from docs/test-cases.md.
 *
 * @author Mahir Al Kamal
 */
import type { PassVisitCount } from './guestExitService';
import {
  listVisitorsInside,
  visitStateAt,
  type InsidePassRecord,
  type VisitorsInsideStore,
} from './visitorsInsideService';

const NOW = new Date('2026-11-28T14:00:00.000Z');

function visit(
  guestsIn: number,
  guestsOut: number,
  enteredAt: string,
  visitId = enteredAt,
): PassVisitCount {
  return { visitId, guestsIn, guestsOut, enteredAt: new Date(enteredAt) };
}

function pass(passId: string, visits: PassVisitCount[], extra: Partial<InsidePassRecord> = {}) {
  return {
    passId,
    guestName: `Guest ${passId}`,
    blockName: 'A',
    flatNumber: '3A',
    endsAt: new Date('2026-11-28T18:00:00.000Z'),
    cancelledAt: null,
    visits,
    ...extra,
  } satisfies InsidePassRecord;
}

function store(passes: InsidePassRecord[]): VisitorsInsideStore {
  return { passesWithGuestsInside: jest.fn(async () => passes) };
}

describe('visitStateAt', () => {
  const ends = new Date('2026-11-28T18:00:00.000Z');

  it('is Guests inside when nobody has left yet', () => {
    expect(visitStateAt({ endsAt: ends, visits: [visit(3, 0, '2026-11-28T10:00Z')] }, NOW)).toBe(
      'Guests inside',
    );
  });

  it('is Some left once some guests have left', () => {
    expect(visitStateAt({ endsAt: ends, visits: [visit(3, 1, '2026-11-28T10:00Z')] }, NOW)).toBe(
      'Some left',
    );
  });

  it('is All left when everyone has left, even after the end time', () => {
    const later = new Date('2026-11-28T20:00:00.000Z');
    expect(visitStateAt({ endsAt: ends, visits: [visit(2, 2, '2026-11-28T10:00Z')] }, later)).toBe(
      'All left',
    );
  });

  it('is Overstayed from the exact end time while guests are inside (boundary)', () => {
    expect(visitStateAt({ endsAt: ends, visits: [visit(1, 0, '2026-11-28T10:00Z')] }, ends)).toBe(
      'Overstayed',
    );
  });
});

describe('listVisitorsInside', () => {
  it('shows each pass with guest name, flat, number inside and entry time (TC-SG07-01)', async () => {
    const result = await listVisitorsInside(
      store([pass('p1', [visit(3, 1, '2026-11-28T10:00Z'), visit(2, 0, '2026-11-28T12:00Z')])]),
      NOW,
    );

    expect(result.people).toBe(4);
    expect(result.passes).toEqual([
      {
        passId: 'p1',
        guestName: 'Guest p1',
        flat: 'A-3A',
        inside: 4,
        enteredAt: new Date('2026-11-28T10:00Z'),
        state: 'Some left',
        cancelled: false,
      },
    ]);
  });

  it('marks a pass past its end time as Overstayed and lists it first (TC-SG07-02)', async () => {
    const early = pass('early', [visit(1, 0, '2026-11-28T09:00Z')]);
    const over = pass('over', [visit(1, 0, '2026-11-28T11:00Z')], {
      endsAt: new Date('2026-11-28T13:00:00.000Z'),
    });
    const result = await listVisitorsInside(store([early, over]), NOW);
    expect(result.passes.map((row) => [row.passId, row.state])).toEqual([
      ['over', 'Overstayed'],
      ['early', 'Guests inside'],
    ]);
  });

  it('sorts the rest by entry time, oldest first', async () => {
    const result = await listVisitorsInside(
      store([
        pass('b', [visit(1, 0, '2026-11-28T12:00Z')]),
        pass('a', [visit(1, 0, '2026-11-28T10:00Z')]),
      ]),
      NOW,
    );
    expect(result.passes.map((row) => row.passId)).toEqual(['a', 'b']);
  });

  it('shows when the earliest guests still inside came in, not an entry that has fully left', async () => {
    const result = await listVisitorsInside(
      store([pass('p', [visit(2, 2, '2026-11-28T09:00Z'), visit(1, 0, '2026-11-28T11:30Z')])]),
      NOW,
    );
    expect(result.passes[0]?.enteredAt).toEqual(new Date('2026-11-28T11:30Z'));
  });

  it('flags a cancelled pass so its guests can still be checked out (BR-11)', async () => {
    const cancelled = pass('c', [visit(1, 0, '2026-11-28T10:00Z')], {
      cancelledAt: new Date('2026-11-28T12:00:00.000Z'),
    });
    const result = await listVisitorsInside(store([cancelled]), NOW);
    expect(result.passes[0]?.cancelled).toBe(true);
  });

  it('does not flag a pass whose cancellation is still in the future (boundary)', async () => {
    const later = pass('c', [visit(1, 0, '2026-11-28T10:00Z')], {
      cancelledAt: new Date('2026-11-28T15:00:00.000Z'),
    });
    const result = await listVisitorsInside(store([later]), NOW);
    expect(result.passes[0]?.cancelled).toBe(false);
  });

  it('leaves out a pass whose guests have all left (TC-SG04-02)', async () => {
    const result = await listVisitorsInside(
      store([pass('gone', [visit(2, 2, '2026-11-28T10:00Z')])]),
      NOW,
    );
    expect(result).toEqual({ passes: [], people: 0 });
  });

  it('gives an empty list when nobody is inside (boundary)', async () => {
    await expect(listVisitorsInside(store([]), NOW)).resolves.toEqual({ passes: [], people: 0 });
  });

  it('shows no phone numbers or resident details, only gate details (TC-SG07-03)', async () => {
    const result = await listVisitorsInside(
      store([pass('p', [visit(1, 0, '2026-11-28T10:00Z')])]),
      NOW,
    );
    expect(Object.keys(result.passes[0] ?? {}).sort()).toEqual(
      ['cancelled', 'enteredAt', 'flat', 'guestName', 'inside', 'passId', 'state'].sort(),
    );
  });

  it('passes a store failure on to the route (exception)', async () => {
    const failing: VisitorsInsideStore = {
      passesWithGuestsInside: jest.fn(async () => {
        throw new Error('database down');
      }),
    };
    await expect(listVisitorsInside(failing, NOW)).rejects.toThrow('database down');
  });
});
