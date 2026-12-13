// @vitest-environment jsdom
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route, Link } from 'react-router';
import AllItemsPage from './AllItemsPage';
import { fetchItems } from '../api/itemsApi';

vi.mock('../api/itemsApi', () => ({
  fetchItems: vi.fn(),
  redeemItem: vi.fn(),
  deleteItem: vi.fn(),
}));

beforeEach(() => {
  fetchItems.mockResolvedValue([]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

// A second route, so a test can leave the all-items screen and come back.
function renderPage() {
  render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route
          path="/"
          element={
            <>
              <AllItemsPage />
              <Link to="/other">go-other</Link>
            </>
          }
        />
        <Route path="/other" element={<Link to="/">go-home</Link>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('AllItemsPage', () => {
  test('first load asks for the unfiltered list and shows the old empty text', async () => {
    renderPage();

    expect(await screen.findByText('אין עדיין פריטים.')).toBeTruthy();
    expect(fetchItems).toHaveBeenCalledWith({ category: null, activeOnly: false });
  });

  test('choosing a tab asks the api for that category and shows the no-match text', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('אין עדיין פריטים.');

    await user.click(screen.getByRole('button', { name: 'ביטוח' }));

    expect(await screen.findByText('אין פריטים שמתאימים לסינון.')).toBeTruthy();
    expect(fetchItems).toHaveBeenLastCalledWith({ category: 'INSURANCE', activeOnly: false });
  });

  test('checking the checkbox asks the api for activeOnly', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('אין עדיין פריטים.');

    await user.click(screen.getByRole('checkbox'));

    await waitFor(() =>
      expect(fetchItems).toHaveBeenLastCalledWith({ category: null, activeOnly: true }),
    );
  });

  test('the filter is reset after leaving the screen and coming back', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('אין עדיין פריטים.');
    await user.click(screen.getByRole('button', { name: 'אחר' }));
    await user.click(screen.getByRole('checkbox'));

    await user.click(screen.getByRole('link', { name: 'go-other' }));
    await user.click(await screen.findByRole('link', { name: 'go-home' }));

    expect(await screen.findByRole('button', { name: 'הכל', pressed: true })).toBeTruthy();
    expect(screen.getByRole('checkbox').checked).toBe(false);
  });
});
