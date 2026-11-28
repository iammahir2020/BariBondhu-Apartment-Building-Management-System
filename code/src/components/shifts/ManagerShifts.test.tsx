/**
 * @jest-environment jsdom
 */
/**
 * Tests for the manager's Guard shifts page (BM-09): the next 7 days with their gaps, the planned shifts, and adding a
 * shift with the form.
 *
 * @author Mahir Al Kamal
 */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { answerFetch, answerFetchByRoute } from '@/components/auth/testFetch';
import { ManagerShifts } from './ManagerShifts';

const WEEK = {
  startsAt: '2026-11-27T18:00:00.000Z',
  endsAt: '2026-12-04T18:00:00.000Z',
  shifts: [
    {
      id: 's1',
      guardId: 'g1',
      startsAt: '2026-11-28T12:00:00.000Z',
      endsAt: '2026-11-29T00:00:00.000Z',
      status: 'On duty',
    },
  ],
  gaps: [{ startsAt: '2026-11-29T00:00:00.000Z', endsAt: '2026-12-04T18:00:00.000Z' }],
};
const GUARDS = { guards: [{ id: 'g1', displayName: 'Karim (guard)' }] };

function routes(extra: Parameters<typeof answerFetchByRoute>[0] = []) {
  return answerFetchByRoute([
    { method: 'GET', url: '/api/manager/shifts', status: 200, body: WEEK },
    { method: 'GET', url: '/api/manager/shifts/guards', status: 200, body: GUARDS },
    ...extra,
  ]);
}

describe('ManagerShifts', () => {
  it('shows the planned shifts and highlights the uncovered gap', async () => {
    routes();
    render(<ManagerShifts />);
    expect(await screen.findByRole('heading', { name: 'Karim (guard)' })).toBeInTheDocument();
    expect(screen.getByText('On duty')).toBeInTheDocument();
    expect(screen.getByText('1 gap')).toBeInTheDocument();
    expect(screen.getByText('No guard planned')).toBeInTheDocument();
  });

  it('says the week is fully covered when there are no gaps (boundary)', async () => {
    answerFetchByRoute([
      { method: 'GET', url: '/api/manager/shifts', status: 200, body: { ...WEEK, gaps: [] } },
      { method: 'GET', url: '/api/manager/shifts/guards', status: 200, body: GUARDS },
    ]);
    render(<ManagerShifts />);
    expect(await screen.findByText('0 gaps')).toBeInTheDocument();
    expect(screen.queryByText('No guard planned')).not.toBeInTheDocument();
  });

  it('saves a new shift for the chosen guard', async () => {
    const user = userEvent.setup();
    const fetchMock = routes([
      { method: 'POST', url: '/api/manager/shifts', status: 201, body: { shift: WEEK.shifts[0] } },
    ]);
    render(<ManagerShifts />);
    await screen.findByRole('heading', { name: 'Karim (guard)' });
    await user.type(screen.getByLabelText('Starts'), '2026-11-30T18:00');
    await user.type(screen.getByLabelText('Ends'), '2026-12-01T06:00');
    await user.click(screen.getByRole('button', { name: 'Save shift' }));

    expect(await screen.findByText('Shift saved successfully.')).toBeInTheDocument();
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([, init]) => (init as RequestInit)?.method === 'POST'),
      ).toBe(true),
    );
  });

  it('asks for the times before saving (invalid input)', async () => {
    const user = userEvent.setup();
    const fetchMock = routes();
    render(<ManagerShifts />);
    await screen.findByRole('heading', { name: 'Karim (guard)' });
    await user.click(screen.getByRole('button', { name: 'Save shift' }));
    expect(fetchMock.mock.calls.every(([, init]) => (init as RequestInit)?.method !== 'POST')).toBe(
      true,
    );
  });

  it('shows the error when the week fails to load (exception)', async () => {
    answerFetch(500, { error: { code: 'INTERNAL', message: 'Something went wrong. Try again.' } });
    render(<ManagerShifts />);
    expect(await screen.findByText('Something went wrong. Try again.')).toBeInTheDocument();
  });
});
