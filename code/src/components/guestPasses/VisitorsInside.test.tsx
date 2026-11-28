/**
 * @jest-environment jsdom
 */
/**
 * Tests for the guard's Visitors inside screen (SG-07, SG-04): the list and its summary, Overstayed and cancelled
 * passes, recording an exit with the how-many stepper, and the empty, error and "nobody inside" cases.
 *
 * @author Mahir Al Kamal
 */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { answerFetch, answerFetchByRoute } from '@/components/auth/testFetch';
import { insideSummary, peopleWord, VisitorsInside, type VisitorRow } from './VisitorsInside';

const OVER: VisitorRow = {
  passId: 'p-over',
  guestName: 'Tanvir Ahmed',
  flat: 'A-3A',
  inside: 1,
  enteredAt: '2026-11-28T08:10:00.000Z',
  state: 'Overstayed',
  cancelled: false,
};
const PARTY: VisitorRow = {
  passId: 'p-party',
  guestName: 'Rafiq Hasan',
  flat: 'B-2B',
  inside: 3,
  enteredAt: '2026-11-28T12:42:00.000Z',
  state: 'Guests inside',
  cancelled: false,
};
const CANCELLED: VisitorRow = {
  ...PARTY,
  passId: 'p-cancel',
  guestName: 'Imran Khan',
  cancelled: true,
};

function list(passes: VisitorRow[]) {
  return { passes, people: passes.reduce((sum, row) => sum + row.inside, 0) };
}

describe('peopleWord and insideSummary', () => {
  it('uses the singular for one', () => {
    expect(peopleWord(1)).toBe('1 person');
    expect(insideSummary(1, 1)).toBe('1 person on 1 pass');
  });

  it('uses the plural for more than one', () => {
    expect(insideSummary(7, 4)).toBe('7 people on 4 passes');
  });
});

describe('VisitorsInside', () => {
  it('lists each pass with name, flat, number inside and entry time (TC-SG07-01)', async () => {
    answerFetch(200, list([OVER, PARTY]));
    render(<VisitorsInside />);

    expect(await screen.findByText('4 people on 2 passes')).toBeInTheDocument();
    const rows = within(
      screen.getByRole('list', { name: 'Passes with guests inside' }),
    ).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[1]).toHaveTextContent('B-2B');
    expect(rows[1]).toHaveTextContent('Rafiq Hasan');
    expect(rows[1]).toHaveTextContent('3 people inside · came in 28 Nov, 6:42 pm');
  });

  it('highlights an Overstayed pass (TC-SG07-02)', async () => {
    answerFetch(200, list([OVER]));
    render(<VisitorsInside />);
    expect(await screen.findByText('Overstayed')).toBeInTheDocument();
  });

  it('says a cancelled pass can still be checked out (BR-11)', async () => {
    answerFetch(200, list([CANCELLED]));
    render(<VisitorsInside />);
    expect(
      await screen.findByText('Pass cancelled · exit can still be recorded'),
    ).toBeInTheDocument();
  });

  it('records everyone leaving by default and reloads the list (TC-SG04-01, TC-SG04-02)', async () => {
    const user = userEvent.setup();
    const fetchMock = answerFetchByRoute([
      { method: 'GET', url: '/api/guard/visitors', status: 200, body: list([PARTY]) },
      {
        method: 'POST',
        url: '/api/guard/guest-passes/exit',
        status: 200,
        body: { guestsOut: 3, stillInside: 0 },
      },
    ]);
    render(<VisitorsInside />);
    await user.click(await screen.findByRole('button', { name: 'Record exit' }));
    await user.click(screen.getByRole('button', { name: 'Confirm 3 people left' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      "Everyone from Rafiq Hasan's pass has left.",
    );
    const post = fetchMock.mock.calls.find(([, init]) => (init as RequestInit)?.method === 'POST');
    expect(JSON.parse(String((post?.[1] as RequestInit).body))).toEqual({
      passId: 'p-party',
      guestsOut: 3,
    });
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/guard/visitors')).toHaveLength(2);
  });

  it('lets the guard record only some of the party leaving', async () => {
    const user = userEvent.setup();
    const fetchMock = answerFetchByRoute([
      { method: 'GET', url: '/api/guard/visitors', status: 200, body: list([PARTY]) },
      {
        method: 'POST',
        url: '/api/guard/guest-passes/exit',
        status: 200,
        body: { guestsOut: 1, stillInside: 2 },
      },
    ]);
    render(<VisitorsInside />);
    await user.click(await screen.findByRole('button', { name: 'Record exit' }));
    await user.click(screen.getByRole('button', { name: 'One fewer' }));
    await user.click(screen.getByRole('button', { name: 'One fewer' }));
    await user.click(screen.getByRole('button', { name: 'Confirm 1 person left' }));

    expect(await screen.findByRole('status')).toHaveTextContent('1 person left. 2 still inside.');
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([, init]) => (init as RequestInit)?.body === '{"passId":"p-party","guestsOut":1}',
        ),
      ).toBe(true),
    );
  });

  it('keeps the stepper between 1 and the number inside (boundary)', async () => {
    const user = userEvent.setup();
    answerFetch(200, list([OVER]));
    render(<VisitorsInside />);
    await user.click(await screen.findByRole('button', { name: 'Record exit' }));
    expect(screen.getByRole('button', { name: 'One fewer' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'One more' })).toBeDisabled();
  });

  it('closes the form without saving on Keep inside', async () => {
    const user = userEvent.setup();
    const fetchMock = answerFetch(200, list([PARTY]));
    render(<VisitorsInside />);
    await user.click(await screen.findByRole('button', { name: 'Record exit' }));
    await user.click(screen.getByRole('button', { name: 'Keep inside' }));
    expect(screen.getByRole('button', { name: 'Record exit' })).toBeInTheDocument();
    expect(fetchMock.mock.calls.every(([, init]) => (init as RequestInit)?.method !== 'POST')).toBe(
      true,
    );
  });

  it('shows "No guests from this pass are inside" on the row when the save is refused (TC-SG04-03)', async () => {
    const user = userEvent.setup();
    answerFetchByRoute([
      { method: 'GET', url: '/api/guard/visitors', status: 200, body: list([PARTY]) },
      {
        method: 'POST',
        url: '/api/guard/guest-passes/exit',
        status: 409,
        body: { error: { code: 'CONFLICT', message: 'No guests from this pass are inside' } },
      },
    ]);
    render(<VisitorsInside />);
    await user.click(await screen.findByRole('button', { name: 'Record exit' }));
    await user.click(screen.getByRole('button', { name: 'Confirm 3 people left' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No guests from this pass are inside',
    );
  });

  it('says nobody is inside when the list is empty (boundary)', async () => {
    answerFetch(200, list([]));
    render(<VisitorsInside />);
    expect(
      await screen.findByText('Nobody from a guest pass is inside right now.'),
    ).toBeInTheDocument();
  });

  it('shows a loading placeholder until the list arrives', () => {
    global.fetch = jest.fn(() => new Promise<never>(() => undefined)) as unknown as typeof fetch;
    render(<VisitorsInside />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading visitors inside…');
  });

  it('shows the error when the list fails (exception)', async () => {
    answerFetch(403, { error: { code: 'FORBIDDEN', message: "You don't have access to this." } });
    render(<VisitorsInside />);
    expect(await screen.findByRole('alert')).toHaveTextContent("You don't have access to this.");
  });
});
