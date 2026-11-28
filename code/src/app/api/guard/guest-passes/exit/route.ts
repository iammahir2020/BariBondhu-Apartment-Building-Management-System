/**
 * `POST /api/guard/guest-passes/exit`: the guard records guests leaving on a pass (BB-1804, SG-04).
 *
 * @author Mahir Al Kamal
 */
import { databaseGuestExitStore } from '@/lib/adapters/guestVisitAdapters';
import { requireRole } from '@/lib/auth';
import { db } from '@/lib/db';
import { AppError, toErrorResponse } from '@/lib/errors';
import { readJsonObject, requireString } from '@/lib/parse';
import { recordGuestExit } from '@/services/guestExitService';

/**
 * Records an exit from `{ passId, guestsOut }`. The guard is the signed-in account, never a value in the body.
 * @param request - The request; its cookies carry the session.
 * @returns 200 with `{ guestsOut, stillInside }`, or an error (400, 401, 403, 404, 409 "No guests from this pass are
 * inside").
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const { actor } = await requireRole(request, 'runGate');
    const body = await readJsonObject(request);
    const passId = requireString(body, 'passId', 'guest pass ID');
    if (typeof body.guestsOut !== 'number') {
      throw new AppError('BAD_REQUEST', 'Enter how many guests are leaving.');
    }

    const result = await recordGuestExit(databaseGuestExitStore(db), {
      passId,
      guardId: actor.id,
      guestsOut: body.guestsOut,
    });
    return Response.json(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}
