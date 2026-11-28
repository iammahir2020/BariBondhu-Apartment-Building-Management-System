/**
 * The guard's Visitors inside page (`/guard/inside`, prototype `G-Inside.html`, SG-07 and SG-04). The guard layout
 * checks the role.
 *
 * @author Mahir Al Kamal
 */
import { VisitorsInside } from '@/components/guestPasses/VisitorsInside';

/**
 * Visitors inside, with Record exit.
 * @returns The page.
 */
export default function GuardInsidePage() {
  return <VisitorsInside />;
}
