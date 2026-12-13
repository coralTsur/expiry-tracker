// @vitest-environment jsdom
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import ItemList from './ItemList';
import { redeemItem } from '../api/itemsApi';

vi.mock('../api/itemsApi', () => ({
  redeemItem: vi.fn(),
  deleteItem: vi.fn(),
}));

// Only the date is faked, so promises and testing-library waits keep working.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2030, 5, 15, 12, 0, 0));
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.useRealTimers();
});

function makeItem(id, name, overrides = {}) {
  return {
    id,
    name,
    category: 'OTHER',
    expirationDate: '2031-01-01',
    redeemed: false,
    ...overrides,
  };
}

const itemA = makeItem(1, 'פריט א');
const itemB = makeItem(2, 'פריט ב');
const itemC = makeItem(3, 'פריט ג');

// ItemRow has a Link, so the list needs a router around it.
function ui(props) {
  return (
    <MemoryRouter>
      <ItemList emptyText="אין פריטים" {...props} />
    </MemoryRouter>
  );
}

// A promise the test resolves or rejects by hand.
function controlledPromise() {
  let resolve;
  const promise = new Promise((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe('ItemList', () => {
  test('shows the loading text while the first load is pending, then the rows', async () => {
    const { promise, resolve } = controlledPromise();
    render(ui({ loadItems: () => promise }));

    expect(screen.getByText('טוען פריטים...')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();

    await act(async () => resolve([itemA, itemB]));

    expect(screen.queryByText('טוען פריטים...')).toBeNull();
    expect(screen.getByRole('table')).toBeTruthy();
    expect(screen.getByText('פריט א')).toBeTruthy();
    expect(screen.getByText('פריט ב')).toBeTruthy();
  });

  test('shows the error message when loadItems rejects', async () => {
    render(ui({ loadItems: () => Promise.reject(new Error('שגיאת טעינה')) }));

    expect(await screen.findByText('שגיאת טעינה')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });

  test('shows the empty text and no table when the list is empty', async () => {
    render(ui({ loadItems: () => Promise.resolve([]), emptyText: 'הרשימה ריקה' }));

    expect(await screen.findByText('הרשימה ריקה')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });

  test('a new loadItems prop fetches again and replaces the rows', async () => {
    const loadA = vi.fn().mockResolvedValue([itemA]);
    const loadB = vi.fn().mockResolvedValue([itemB]);
    const { rerender } = render(ui({ loadItems: loadA }));
    await screen.findByText('פריט א');

    rerender(ui({ loadItems: loadB }));

    expect(await screen.findByText('פריט ב')).toBeTruthy();
    expect(screen.queryByText('פריט א')).toBeNull();
    expect(loadA).toHaveBeenCalledTimes(1);
    expect(loadB).toHaveBeenCalledTimes(1);
  });

  test('a late answer from an old loadItems is ignored', async () => {
    const a = controlledPromise();
    const b = controlledPromise();
    const { rerender } = render(ui({ loadItems: () => a.promise }));
    rerender(ui({ loadItems: () => b.promise }));

    await act(async () => b.resolve([itemB]));
    await screen.findByText('פריט ב');
    await act(async () => a.resolve([itemA]));

    expect(screen.getByText('פריט ב')).toBeTruthy();
    expect(screen.queryByText('פריט א')).toBeNull();
  });

  test('a new successful load clears an earlier error', async () => {
    const failing = () => Promise.reject(new Error('שגיאת טעינה'));
    const working = () => Promise.resolve([itemA]);
    const { rerender } = render(ui({ loadItems: failing }));
    await screen.findByText('שגיאת טעינה');

    rerender(ui({ loadItems: working }));

    expect(await screen.findByText('פריט א')).toBeTruthy();
    expect(screen.queryByText('שגיאת טעינה')).toBeNull();
  });

  describe('removeRedeemed', () => {
    test('removes the row when the redeemed item comes back redeemed', async () => {
      const user = userEvent.setup();
      redeemItem.mockResolvedValue({ ...itemA, redeemed: true });
      render(ui({ loadItems: () => Promise.resolve([itemA, itemB]), removeRedeemed: true }));
      await screen.findByText('פריט א');

      await user.click(screen.getAllByRole('button', { name: 'סימון כמומש' })[0]);

      await waitFor(() => expect(screen.queryByText('פריט א')).toBeNull());
      expect(screen.getByText('פריט ב')).toBeTruthy();
      expect(redeemItem).toHaveBeenCalledWith(1);
    });

    test('removes the row when the item comes back expired', async () => {
      const user = userEvent.setup();
      redeemItem.mockResolvedValue({ ...itemC, expirationDate: '2020-01-01' });
      render(ui({ loadItems: () => Promise.resolve([itemC]), removeRedeemed: true }));
      await screen.findByText('פריט ג');

      await user.click(screen.getByRole('button', { name: 'סימון כמומש' }));

      expect(await screen.findByText('אין פריטים')).toBeTruthy();
      expect(screen.queryByText('פריט ג')).toBeNull();
    });

    test('keeps and updates the row when removeRedeemed is false', async () => {
      const user = userEvent.setup();
      redeemItem.mockResolvedValue({ ...itemA, redeemed: true });
      render(ui({ loadItems: () => Promise.resolve([itemA]), removeRedeemed: false }));
      await screen.findByText('פריט א');

      await user.click(screen.getByRole('button', { name: 'סימון כמומש' }));

      // The status pill now says "מומש" (exact match, so the success message does not count).
      expect(await screen.findByText('מומש')).toBeTruthy();
      expect(screen.getByText('פריט א')).toBeTruthy();
    });

    test('keeps the row when removeRedeemed is absent', async () => {
      const user = userEvent.setup();
      redeemItem.mockResolvedValue({ ...itemA, redeemed: true });
      render(ui({ loadItems: () => Promise.resolve([itemA]) }));
      await screen.findByText('פריט א');

      await user.click(screen.getByRole('button', { name: 'סימון כמומש' }));

      expect(await screen.findByText('מומש')).toBeTruthy();
      expect(screen.getByText('פריט א')).toBeTruthy();
    });
  });
});
