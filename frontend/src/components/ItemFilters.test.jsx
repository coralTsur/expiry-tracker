// @vitest-environment jsdom
import { describe, test, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ItemFilters from './ItemFilters';

afterEach(() => {
  cleanup();
});

function renderFilters({ category = null, activeOnly = false } = {}) {
  const onCategoryChange = vi.fn();
  const onActiveOnlyChange = vi.fn();
  render(
    <ItemFilters
      category={category}
      activeOnly={activeOnly}
      onCategoryChange={onCategoryChange}
      onActiveOnlyChange={onActiveOnlyChange}
    />,
  );
  return { onCategoryChange, onActiveOnlyChange };
}

describe('ItemFilters', () => {
  test('shows the all tab and the five category tabs in the spec order', () => {
    renderFilters();

    const group = screen.getByRole('group', { name: 'סינון לפי קטגוריה' });
    const labels = Array.from(group.querySelectorAll('button')).map((b) => b.textContent);
    expect(labels).toStrictEqual(['הכל', 'גיפטקארד', 'ביטוח', 'שכירות', 'טסט לרכב', 'אחר']);
  });

  test('marks only the selected tab as pressed', () => {
    renderFilters({ category: 'RENT' });

    expect(screen.getByRole('button', { name: 'שכירות', pressed: true })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'הכל', pressed: false })).toBeTruthy();
  });

  test('with no category the all tab is pressed', () => {
    renderFilters({ category: null });

    expect(screen.getByRole('button', { name: 'הכל', pressed: true })).toBeTruthy();
  });

  test('clicking a category tab reports the category name', async () => {
    const user = userEvent.setup();
    const { onCategoryChange } = renderFilters();

    await user.click(screen.getByRole('button', { name: 'טסט לרכב' }));

    expect(onCategoryChange).toHaveBeenCalledWith('CAR_TEST');
  });

  test('clicking the all tab reports null', async () => {
    const user = userEvent.setup();
    const { onCategoryChange } = renderFilters({ category: 'INSURANCE' });

    await user.click(screen.getByRole('button', { name: 'הכל' }));

    expect(onCategoryChange).toHaveBeenCalledWith(null);
  });

  test('the checkbox shows the value it gets and reports a change', async () => {
    const user = userEvent.setup();
    const { onActiveOnlyChange } = renderFilters({ activeOnly: false });
    const checkbox = screen.getByRole('checkbox', { name: 'הסתר פריטים שמומשו או שפג תוקפם' });
    expect(checkbox.checked).toBe(false);

    await user.click(checkbox);

    expect(onActiveOnlyChange).toHaveBeenCalledWith(true);
  });
});
