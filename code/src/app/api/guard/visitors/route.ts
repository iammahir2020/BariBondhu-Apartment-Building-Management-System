/**
 * `GET /api/guard/visitors`: the guard's Visitors inside list (BB-1804, SG-07).
 *
 * @author Mahir Al Kamal
 */
import { databaseVisitorsInsideStore } from '@/lib/adapters/guestVisitAdapters';
import { requireRole } from '@/lib/auth';
import { db } from '@/lib/db';
import { toErrorResponse } from '@/lib/errors';
import { listVisitorsInside } from '@/services/visitorsInsideService';

/**
 * Every pass with guests still inside, Overstayed first.
 * @param request - The request; its cookies carry the session.
 * @returns 200 with `{ passes, people }`, or an error (401 signed out, 403 not a guard).
 */
export async function GET(request: Request): Promise<Response> {
  try {
    await requireRole(request, 'runGate');
    return Response.json(await listVisitorsInside(databaseVisitorsInsideStore(db)));
  } catch (error) {
    return toErrorResponse(error);
  }
}
