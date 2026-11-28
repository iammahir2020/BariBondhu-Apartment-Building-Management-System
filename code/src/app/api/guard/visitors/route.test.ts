/**
 * Tests for `GET /api/guard/visitors` (BB-1804, SG-07): only guards may see Visitors inside. The role check uses the
 * real permissions table.
 *
 * @author Mahir Al Kamal
 */
import { requireRole } from '@/lib/auth';
import { AppError } from '@/lib/errors';
import { checkRole } from '@/lib/permissions';
import { ROLES, type Role } from '@/lib/roles';
import { makeProfile } from '@/services/testFakes';
import { listVisitorsInside } from '@/services/visitorsInsideService';
import { GET } from './route';

jest.mock('@/lib/auth', () => ({ requireRole: jest.fn() }));
jest.mock('@/lib/db', () => ({ db: {} }));
jest.mock('@/lib/adapters/guestVisitAdapters', () => ({
  databaseVisitorsInsideStore: jest.fn(() => ({})),
}));
jest.mock('@/services/visitorsInsideService', () => ({ listVisitorsInside: jest.fn() }));

/** Signs in as a role, checked against the real permissions table; null means signed out. */
function signInAs(role: Role | null): void {
  jest.mocked(requireRole).mockImplementation(async (_request, action) => {
    if (role === null) throw new AppError('UNAUTHORIZED', 'Log in to continue.');
    return checkRole(makeProfile({ id: `${role}-1`, role }), action);
  });
}

const request = () => new Request('http://localhost/api/guard/visitors');

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(listVisitorsInside).mockResolvedValue({
    passes: [
      {
        passId: 'pass-1',
        guestName: 'Tanvir Ahmed',
        flat: 'A-3A',
        inside: 1,
        enteredAt: new Date('2026-11-28T08:10:00.000Z'),
        state: 'Overstayed',
        cancelled: false,
      },
    ],
    people: 1,
  });
});

describe('GET /api/guard/visitors', () => {
  it('gives a guard the list with times as ISO strings', async () => {
    signInAs('guard');
    const response = await GET(request());
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.people).toBe(1);
    expect(body.passes[0]).toMatchObject({ flat: 'A-3A', state: 'Overstayed' });
    expect(body.passes[0].enteredAt).toBe('2026-11-28T08:10:00.000Z');
    expect(requireRole).toHaveBeenCalledWith(expect.any(Request), 'runGate');
  });

  it.each(ROLES.filter((role) => role !== 'guard'))(
    'refuses a %s with 403 (NFR-06)',
    async (role) => {
      signInAs(role);
      expect((await GET(request())).status).toBe(403);
      expect(listVisitorsInside).not.toHaveBeenCalled();
    },
  );

  it('refuses a signed-out request with 401', async () => {
    signInAs(null);
    expect((await GET(request())).status).toBe(401);
  });

  it('answers 500 without details when the list fails (exception)', async () => {
    signInAs('guard');
    jest.mocked(listVisitorsInside).mockRejectedValue(new Error('database down'));
    const response = await GET(request());
    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toContain('database down');
  });
});
