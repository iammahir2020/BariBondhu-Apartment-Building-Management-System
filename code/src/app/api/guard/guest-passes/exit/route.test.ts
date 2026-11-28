/**
 * Tests for `POST /api/guard/guest-passes/exit` (BB-1804, SG-04): only guards may record an exit, the guard is the
 * signed-in account, and bad input is refused before the service runs. The role check uses the real permissions table.
 *
 * @author Mahir Al Kamal
 */
import { requireRole } from '@/lib/auth';
import { AppError } from '@/lib/errors';
import { checkRole } from '@/lib/permissions';
import { ROLES, type Role } from '@/lib/roles';
import { recordGuestExit } from '@/services/guestExitService';
import { makeProfile } from '@/services/testFakes';
import { POST } from './route';

jest.mock('@/lib/auth', () => ({ requireRole: jest.fn() }));
jest.mock('@/lib/db', () => ({ db: {} }));
jest.mock('@/lib/adapters/guestVisitAdapters', () => ({
  databaseGuestExitStore: jest.fn(() => ({})),
}));
jest.mock('@/services/guestExitService', () => ({ recordGuestExit: jest.fn() }));

/** Signs in as a role, checked against the real permissions table; null means signed out. */
function signInAs(role: Role | null): void {
  jest.mocked(requireRole).mockImplementation(async (_request, action) => {
    if (role === null) throw new AppError('UNAUTHORIZED', 'Log in to continue.');
    return checkRole(makeProfile({ id: `${role}-1`, role }), action);
  });
}

function exitRequest(body: unknown): Request {
  return new Request('http://localhost/api/guard/guest-passes/exit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(recordGuestExit).mockResolvedValue({ guestsOut: 1, stillInside: 1 });
});

describe('POST /api/guard/guest-passes/exit', () => {
  it('records the exit for the signed-in guard', async () => {
    signInAs('guard');
    const response = await POST(
      exitRequest({ passId: 'pass-1', guestsOut: 1, guardId: 'someone-else' }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ guestsOut: 1, stillInside: 1 });
    expect(requireRole).toHaveBeenCalledWith(expect.any(Request), 'runGate');
    expect(recordGuestExit).toHaveBeenCalledWith(
      {},
      { passId: 'pass-1', guardId: 'guard-1', guestsOut: 1 },
    );
  });

  it.each(ROLES.filter((role) => role !== 'guard'))(
    'refuses a %s with 403 (NFR-06)',
    async (role) => {
      signInAs(role);
      const response = await POST(exitRequest({ passId: 'pass-1', guestsOut: 1 }));
      expect(response.status).toBe(403);
      expect(recordGuestExit).not.toHaveBeenCalled();
    },
  );

  it('refuses a signed-out request with 401', async () => {
    signInAs(null);
    const response = await POST(exitRequest({ passId: 'pass-1', guestsOut: 1 }));
    expect(response.status).toBe(401);
  });

  it('refuses a missing pass ID (invalid)', async () => {
    signInAs('guard');
    const response = await POST(exitRequest({ guestsOut: 1 }));
    expect(response.status).toBe(400);
    expect(recordGuestExit).not.toHaveBeenCalled();
  });

  it('refuses a count that is not a number (invalid)', async () => {
    signInAs('guard');
    const response = await POST(exitRequest({ passId: 'pass-1', guestsOut: '2' }));
    expect(response.status).toBe(400);
    expect((await response.json()).error.message).toBe('Enter how many guests are leaving.');
  });

  it('passes on "No guests from this pass are inside" as 409 (exception)', async () => {
    signInAs('guard');
    jest
      .mocked(recordGuestExit)
      .mockRejectedValue(new AppError('CONFLICT', 'No guests from this pass are inside'));
    const response = await POST(exitRequest({ passId: 'pass-1', guestsOut: 1 }));
    expect(response.status).toBe(409);
    expect((await response.json()).error.message).toBe('No guests from this pass are inside');
  });
});
