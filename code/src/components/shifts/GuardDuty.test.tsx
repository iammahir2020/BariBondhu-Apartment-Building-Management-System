/**
 * @jest-environment jsdom
 */
/**
 * Tests for the guard's My shifts page (SG-05): the guard's shifts with their status, "No shift today", the empty
 * week, and the error state.
 *
 * @author Mahir Al Kamal
 */
import { render, screen } from '@testing-library/react';
import { answerFetch } from '@/components/auth/testFetch';
import { GuardDuty } from './GuardDuty';

const TONIGHT = {
  id: 's1',
  guardId: 'g1',
  startsAt: '2026-11-28T12:00:00.000Z',
  endsAt: '2026-11-29T00:00:00.000Z',
  status: 'On duty',
};

describe('GuardDuty', () => {
  it("lists the guard's shifts with their status, and says when one ends the next day", async () => {
    answerFetch(200, { shifts: [TONIGHT], noShiftToday: false });
    render(<GuardDuty />);
    expect(await screen.findByText('On duty')).toBeInTheDocument();
    expect(screen.getByText(/Ends next day/)).toBeInTheDocument();
    expect(screen.queryByText('No shift today')).not.toBeInTheDocument();
  });

  it('says there is no shift today when the guard is only on later in the week', async () => {
    answerFetch(200, {
      shifts: [
        {
          ...TONIGHT,
          startsAt: '2026-11-30T12:00:00.000Z',
          endsAt: '2026-11-30T20:00:00.000Z',
          status: 'Planned',
        },
      ],
      noShiftToday: true,
    });
    render(<GuardDuty />);
    expect(await screen.findByText('No shift today')).toBeInTheDocument();
    expect(screen.getByText('Planned')).toBeInTheDocument();
  });

  it('says nothing is planned for an empty week (boundary)', async () => {
    answerFetch(200, { shifts: [], noShiftToday: true });
    render(<GuardDuty />);
    expect(await screen.findByText('No shifts scheduled in the next 7 days.')).toBeInTheDocument();
    expect(screen.getByText(/Only the manager can change shifts/)).toBeInTheDocument();
  });

  it('shows the error when the shifts fail to load (exception)', async () => {
    answerFetch(500, { error: { code: 'INTERNAL', message: 'Something went wrong. Try again.' } });
    render(<GuardDuty />);
    expect(await screen.findByText('Something went wrong. Try again.')).toBeInTheDocument();
  });
});
