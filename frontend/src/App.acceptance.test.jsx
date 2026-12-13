// @vitest-environment jsdom
// Acceptance tests for the items filter (AC-14 to AC-24 and AC-26 to AC-31 of docs/work/items-filter.md).
//
// Black-box: the whole <App /> is rendered inside a MemoryRouter and driven the way the user does it
// (clicking tabs, the checkbox and the navigation links). Only modules that exist today are imported.
//
// The src/api module is mocked, as in the other frontend tests. The mock is a small fake server: it filters and
// sorts by { category, activeOnly } exactly as spec section 8 says, so these tests check that the screen asks for
// the right list and shows what comes back. The call shape fetchItems({ category, activeOnly }) is from
// Design section 2 (frontend-agent). The server's own rules are tested by the backend acceptance test.
//
// "Today" is fixed with a fake Date, so the status column does not depend on the real day.
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useNavigate } from 'react-router';
import App from './App';
import * as api from './api/itemsApi';

// Every function that talks to the server is replaced. The real exports that are not functions
// (for example NOT_FOUND_MESSAGE) are kept.
vi.mock('./api/itemsApi', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    fetchItems: vi.fn(),
    fetchExpiringSoon: vi.fn(),
    fetchItem: vi.fn(),
    createItem: vi.fn(),
    updateItem: vi.fn(),
    redeemItem: vi.fn(),
    deleteItem: vi.fn(),
  };
});

const TODAY = '2030-06-15';
const SOON_LIMIT = '2030-07-15'; // today + 30 days

const FILTER_GROUP = 'סינון לפי קטגוריה';
const CHECKBOX_LABEL = 'הסתר פריטים שמומשו או שפג תוקפם';
const NO_MATCH_TEXT = 'אין פריטים שמתאימים לסינון.';
const NO_ITEMS_TEXT = 'אין עדיין פריטים.';
const TAB_LABELS = ['הכל', 'גיפטקארד', 'ביטוח', 'שכירות', 'טסט לרכב', 'אחר'];

// The fake database. It is rebuilt before every test, so no test depends on another.
let db;

function makeItem(id, category, name, expirationDate, redeemed = false) {
  return {
    id,
    category,
    name,
    expirationDate,
    amount: null,
    currentAmount: null,
    lastFourDigits: null,
    acceptedStores: null,
    reminderEnabled: false,
    daysBeforeReminder: 30,
    redeemed,
  };
}

// No RENT item on purpose: the RENT tab is the "matches nothing" case.
function seedItems() {
  return [
    makeItem(1, 'GIFT_CARD', 'Gift valid', '2030-09-01'),
    makeItem(2, 'GIFT_CARD', 'Gift redeemed', '2030-08-01', true),
    makeItem(3, 'GIFT_CARD', 'Gift expired', '2030-06-01'),
    makeItem(4, 'INSURANCE', 'Insurance today', TODAY),
    makeItem(5, 'INSURANCE', 'Insurance yesterday', '2030-06-14'),
    makeItem(6, 'INSURANCE', 'Insurance soon', '2030-07-10'),
    makeItem(7, 'OTHER', 'Other valid', '2030-12-01'),
  ];
}

// What the real server does for GET /api/items (spec sections 5 and 8).
function serverList({ category = null, activeOnly = false } = {}) {
  return db
    .filter((item) => category === null || item.category === category)
    .filter((item) => !activeOnly || (!item.redeemed && item.expirationDate >= TODAY))
    .sort((a, b) => a.expirationDate.localeCompare(b.expirationDate))
    .map((item) => ({ ...item }));
}

function installFakeServer() {
  api.fetchItems.mockImplementation(async (args) => serverList(args));
  api.fetchExpiringSoon.mockImplementation(async () =>
    db
      .filter((i) => !i.redeemed && i.expirationDate >= TODAY && i.expirationDate <= SOON_LIMIT)
      .sort((a, b) => a.expirationDate.localeCompare(b.expirationDate))
      .map((i) => ({ ...i })),
  );
  api.fetchItem.mockImplementation(async (id) => {
    const item = db.find((i) => String(i.id) === String(id));
    if (!item) {
      throw Object.assign(new Error(api.NOT_FOUND_MESSAGE), { status: 404 });
    }
    return { ...item };
  });
  api.redeemItem.mockImplementation(async (id) => {
    const item = db.find((i) => i.id === id);
    item.redeemed = true;
    return { ...item };
  });
  api.deleteItem.mockImplementation(async (id) => {
    db = db.filter((i) => i.id !== id);
    return null;
  });
  api.updateItem.mockImplementation(async (id, body) => {
    const item = db.find((i) => String(i.id) === String(id));
    Object.assign(item, body);
    return { ...item };
  });
  api.createItem.mockImplementation(async (body) => {
    const item = { ...body, id: 100 + db.length };
    db.push(item);
    return { ...item };
  });
}

let confirmSpy;

beforeEach(() => {
  // Only Date is faked. Timers stay real, so Testing Library's waiting still works.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2030, 5, 15, 12, 0, 0));
  db = seedItems();
  installFakeServer();
  confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  confirmSpy.mockRestore();
  vi.useRealTimers();
});

// ---- Helpers that act and read like the user ----

// A button that exists only in the tests. It does what the browser's back button does.
function BackButton() {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(-1)}>
      TEST-BACK
    </button>
  );
}

function renderApp(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <BackButton />
      <App />
    </MemoryRouter>,
  );
}

function tab(label, pressed) {
  return screen.getByRole('button', { name: label, pressed });
}

function checkbox() {
  return screen.getByRole('checkbox', { name: CHECKBOX_LABEL });
}

function navLink(name) {
  return within(screen.getByRole('navigation', { name: 'ניווט ראשי' })).getByRole('link', { name });
}

function dataRows() {
  const table = screen.getByRole('table');
  return within(table).getAllByRole('row').slice(1); // the first row is the header
}

function rowNames() {
  return dataRows().map((row) => within(row).getAllByRole('cell')[1].textContent);
}

function rowStatuses() {
  return dataRows().map((row) => within(row).getAllByRole('cell')[3].textContent);
}

function rowByName(name) {
  return dataRows().find((row) => within(row).queryByText(name));
}

// Retries until the list on screen is the expected one (the list is loaded asynchronously).
async function expectRowNames(expected) {
  await waitFor(() => expect(rowNames()).toStrictEqual(expected));
}

// Opens "/" and waits until the first list is on screen.
async function openAllItems() {
  const user = userEvent.setup();
  renderApp('/');
  await screen.findByRole('table');
  return user;
}

async function expectFreshState(allNames) {
  await expectRowNames(allNames);
  expect(tab('הכל', true)).toBeTruthy();
  expect(checkbox().checked).toBe(false);
}

const ALL_NAMES = [
  'Gift expired',
  'Insurance yesterday',
  'Insurance today',
  'Insurance soon',
  'Gift redeemed',
  'Gift valid',
  'Other valid',
];

describe('AC-14: the controls above the table', () => {
  test('ac14_allItemsScreen_showsSixTabsAndTheCheckboxAboveTheTable', async () => {
    await openAllItems();

    const group = screen.getByRole('group', { name: FILTER_GROUP });
    const buttons = within(group).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toStrictEqual(TAB_LABELS);

    const box = checkbox();
    expect(box).toBeTruthy();

    // DOCUMENT_POSITION_FOLLOWING (4): the table comes after the tabs and after the checkbox.
    const table = screen.getByRole('table');
    expect(group.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(box.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // "Below them there is a checkbox": the checkbox comes after the tabs.
    expect(group.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('AC-15: every arrival starts fresh (first load)', () => {
  test('ac15_firstLoad_allTabSelectedCheckboxUncheckedAllItemsShown', async () => {
    await openAllItems();

    await expectFreshState(ALL_NAMES);
    for (const label of TAB_LABELS.slice(1)) {
      expect(tab(label, false)).toBeTruthy();
    }
  });
});

describe('AC-16 to AC-19: filtering the list', () => {
  test('ac16_selectingACategoryTab_showsOnlyThatCategorySortedByDateAndMarksTheTab', async () => {
    const user = await openAllItems();

    await user.click(tab('גיפטקארד', false));

    await expectRowNames(['Gift expired', 'Gift redeemed', 'Gift valid']);
    expect(tab('גיפטקארד', true)).toBeTruthy();
    expect(tab('הכל', false)).toBeTruthy();
  });

  test('ac17_selectingAllAfterACategory_showsAllItemsAgain', async () => {
    const user = await openAllItems();
    await user.click(tab('ביטוח', false));
    await expectRowNames(['Insurance yesterday', 'Insurance today', 'Insurance soon']);

    await user.click(tab('הכל', false));

    await expectRowNames(ALL_NAMES);
    expect(tab('הכל', true)).toBeTruthy();
  });

  test('ac18_checkingTheCheckbox_hidesRedeemedAndExpired_uncheckingBringsThemBack', async () => {
    const user = await openAllItems();

    await user.click(checkbox());

    await expectRowNames(['Insurance today', 'Insurance soon', 'Gift valid', 'Other valid']);
    expect(checkbox().checked).toBe(true);

    await user.click(checkbox());

    await expectRowNames(ALL_NAMES);
    expect(checkbox().checked).toBe(false);
  });

  test('ac18_anItemThatExpiresToday_staysVisible_andOneThatExpiredYesterdayDisappears', async () => {
    const user = await openAllItems();

    await user.click(checkbox());

    await expectRowNames(['Insurance today', 'Insurance soon', 'Gift valid', 'Other valid']);
    expect(rowNames()).not.toContain('Insurance yesterday');
    expect(rowStatuses()[0]).toBe('פג בקרוב');
  });

  test('ac19_categoryAndCheckbox_showOnlyItemsMatchingBoth', async () => {
    const user = await openAllItems();

    await user.click(tab('ביטוח', false));
    await user.click(checkbox());

    await expectRowNames(['Insurance today', 'Insurance soon']);
    expect(tab('ביטוח', true)).toBeTruthy();
    expect(checkbox().checked).toBe(true);
  });

  test('ac19_checkboxThenCategory_givesTheSameResultAsCategoryThenCheckbox', async () => {
    const user = await openAllItems();

    await user.click(checkbox());
    await user.click(tab('גיפטקארד', false));

    await expectRowNames(['Gift valid']);
  });
});

describe('AC-20: status column and order under a filter', () => {
  test('ac20_withACategoryFilter_everyRowShowsItsStatusInDateOrder', async () => {
    const user = await openAllItems();

    await user.click(tab('גיפטקארד', false));

    await expectRowNames(['Gift expired', 'Gift redeemed', 'Gift valid']);
    expect(rowStatuses()).toStrictEqual(['פג', 'מומש', 'בתוקף']);
  });

  test('ac20_withBothFilters_everyRowShowsItsStatusInDateOrder', async () => {
    const user = await openAllItems();

    await user.click(tab('ביטוח', false));
    await user.click(checkbox());

    await expectRowNames(['Insurance today', 'Insurance soon']);
    expect(rowStatuses()).toStrictEqual(['פג בקרוב', 'פג בקרוב']);
  });

  test('ac20_withTheCheckbox_theStatusesAreOnlySoonOrValid', async () => {
    const user = await openAllItems();

    await user.click(checkbox());

    await expectRowNames(['Insurance today', 'Insurance soon', 'Gift valid', 'Other valid']);
    expect(rowStatuses()).toStrictEqual(['פג בקרוב', 'פג בקרוב', 'בתוקף', 'בתוקף']);
  });
});

describe('AC-21: nothing matches', () => {
  test('ac21_categoryWithNoItems_showsTheNoMatchTextInsteadOfTheTable', async () => {
    const user = await openAllItems();

    await user.click(tab('שכירות', false));

    expect(await screen.findByText(NO_MATCH_TEXT)).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByText(NO_ITEMS_TEXT)).toBeNull();
    // The tabs stay, so the user can go back.
    expect(tab('שכירות', true)).toBeTruthy();
  });

  test('ac21_checkboxThatHidesEverything_showsTheNoMatchText', async () => {
    db = [makeItem(1, 'GIFT_CARD', 'Only expired', '2030-06-01'), makeItem(2, 'OTHER', 'Only redeemed', '2030-09-01', true)];
    const user = await openAllItems();

    await user.click(checkbox());

    expect(await screen.findByText(NO_MATCH_TEXT)).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByText(NO_ITEMS_TEXT)).toBeNull();
  });

  test('ac21_userWithNoItemsAtAll_showsTheOldEmptyText', async () => {
    db = [];
    renderApp('/');

    expect(await screen.findByText(NO_ITEMS_TEXT)).toBeTruthy();
    expect(screen.queryByText(NO_MATCH_TEXT)).toBeNull();
  });

  test('ac21_afterAnEmptyResult_goingBackToAllShowsTheTableAgain', async () => {
    const user = await openAllItems();
    await user.click(tab('שכירות', false));
    await screen.findByText(NO_MATCH_TEXT);

    await user.click(tab('הכל', false));

    await expectRowNames(ALL_NAMES);
    expect(screen.queryByText(NO_MATCH_TEXT)).toBeNull();
  });
});

describe('AC-22 and AC-23: actions on the screen keep the filter', () => {
  test('ac22_redeemWithCheckboxChecked_removesTheRowAndShowsTheMessage', async () => {
    const user = await openAllItems();
    await user.click(checkbox());
    await expectRowNames(['Insurance today', 'Insurance soon', 'Gift valid', 'Other valid']);

    await user.click(within(rowByName('Insurance soon')).getByRole('button', { name: 'סימון כמומש' }));

    expect(await screen.findByText('הפריט "Insurance soon" סומן כמומש')).toBeTruthy();
    expect(rowNames()).toStrictEqual(['Insurance today', 'Gift valid', 'Other valid']);
    // Redeeming happens on the screen, so the checkbox stays checked.
    expect(checkbox().checked).toBe(true);
  });

  test('ac23_deleteWithAFilterActive_removesTheRow_showsTheMessage_andKeepsTheFilter', async () => {
    const user = await openAllItems();
    await user.click(tab('ביטוח', false));
    await user.click(checkbox());
    await expectRowNames(['Insurance today', 'Insurance soon']);

    await user.click(within(rowByName('Insurance today')).getByRole('button', { name: 'מחיקה' }));

    expect(await screen.findByText('הפריט "Insurance today" נמחק')).toBeTruthy();
    expect(confirmSpy).toHaveBeenCalledWith('למחוק את "Insurance today"?');
    expect(rowNames()).toStrictEqual(['Insurance soon']);
    expect(tab('ביטוח', true)).toBeTruthy();
    expect(checkbox().checked).toBe(true);
  });

  test('ac23_cancelingTheDelete_keepsTheItemAndTheFilter', async () => {
    confirmSpy.mockReturnValue(false);
    const user = await openAllItems();
    await user.click(tab('ביטוח', false));
    await expectRowNames(['Insurance yesterday', 'Insurance today', 'Insurance soon']);

    await user.click(within(rowByName('Insurance today')).getByRole('button', { name: 'מחיקה' }));

    expect(rowNames()).toStrictEqual(['Insurance yesterday', 'Insurance today', 'Insurance soon']);
    expect(tab('ביטוח', true)).toBeTruthy();
  });
});

describe('AC-24: no controls on the "פג בקרוב" screen', () => {
  test('ac24_expiringSoonScreen_hasNoTabsAndNoCheckbox', async () => {
    renderApp('/expiring-soon');

    await screen.findByRole('table');
    expect(screen.queryByRole('group', { name: FILTER_GROUP })).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'הכל' })).toBeNull();
  });

  test('ac24_arrivingAtExpiringSoonFromAllItems_hasNoControlsEither', async () => {
    const user = await openAllItems();

    await user.click(navLink('פג בקרוב'));

    await screen.findByRole('heading', { name: 'פג בקרוב', level: 1 });
    await screen.findByRole('table');
    expect(screen.queryByRole('group', { name: FILTER_GROUP })).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });
});

// Risk from Design section 7: two quick clicks can return answers in the wrong order.
describe('Stale answers (Design section 7, risk 1)', () => {
  test('ac16_aLateAnswerFromAnOlderClick_doesNotReplaceTheListOfTheSelectedTab', async () => {
    const user = await openAllItems();
    // From now on the fake server answers only when the test says so.
    const answers = [];
    api.fetchItems.mockImplementation(
      (args) => new Promise((resolve) => answers.push(() => resolve(serverList(args)))),
    );

    await user.click(tab('גיפטקארד', false));
    await user.click(tab('ביטוח', false));
    await waitFor(() => expect(answers).toHaveLength(2));

    await act(async () => answers[1]()); // the answer for the insurance tab arrives first
    await expectRowNames(['Insurance yesterday', 'Insurance today', 'Insurance soon']);
    await act(async () => answers[0]()); // the old answer for the gift card tab arrives late

    expect(rowNames()).toStrictEqual(['Insurance yesterday', 'Insurance today', 'Insurance soon']);
    expect(tab('ביטוח', true)).toBeTruthy();
  });
});

describe('AC-26 and AC-27: after saving, the filter is reset', () => {
  test('ac26_afterEditingAndSaving_allTabCheckboxUncheckedAllItemsAndUpdatedMessage', async () => {
    const user = await openAllItems();
    await user.click(tab('גיפטקארד', false));
    await user.click(checkbox());
    await expectRowNames(['Gift valid']);

    await user.click(within(rowByName('Gift valid')).getByRole('link', { name: 'עריכה' }));
    const nameInput = await screen.findByLabelText('שם');
    await user.clear(nameInput);
    await user.type(nameInput, 'Gift renamed');
    await user.click(screen.getByRole('button', { name: 'שמור' }));

    expect(await screen.findByText('הפריט "Gift renamed" עודכן')).toBeTruthy();
    await expectFreshState(ALL_NAMES.map((name) => (name === 'Gift valid' ? 'Gift renamed' : name)));
  });

  test('ac27_afterAddingAnItemOfAnotherCategory_filterIsResetAndTheNewItemIsInTheTable', async () => {
    const user = await openAllItems();
    await user.click(tab('גיפטקארד', false));
    await user.click(checkbox());
    await expectRowNames(['Gift valid']);

    await user.click(navLink('הוספת פריט'));
    await user.selectOptions(await screen.findByLabelText('קטגוריה'), 'RENT');
    await user.type(screen.getByLabelText('שם'), 'New rent');
    // A date input is filled with a change event, which is more stable in jsdom than typing.
    fireEvent.change(screen.getByLabelText('תאריך תוקף'), { target: { value: '2031-01-01' } });
    await user.click(screen.getByLabelText('לא'));
    await user.click(screen.getByRole('button', { name: 'הוסף' }));

    expect(await screen.findByText('הפריט "New rent" נוסף')).toBeTruthy();
    await expectFreshState([...ALL_NAMES, 'New rent']);
  });
});

describe('AC-28 to AC-31: leaving the screen resets, staying does not', () => {
  test('ac28_afterOpeningExpiringSoonAndReturningWithTheNavLink_filterIsReset', async () => {
    const user = await openAllItems();
    await user.click(tab('גיפטקארד', false));
    await user.click(checkbox());
    await expectRowNames(['Gift valid']);

    await user.click(navLink('פג בקרוב'));
    await screen.findByRole('heading', { name: 'פג בקרוב', level: 1 });
    await user.click(navLink('כל הפריטים'));

    await screen.findByRole('heading', { name: 'כל הפריטים', level: 1 });
    await expectFreshState(ALL_NAMES);
  });

  test('ac29_returningWithTheBrowserBackButton_filterIsReset', async () => {
    const user = await openAllItems();
    await user.click(tab('ביטוח', false));
    await user.click(checkbox());
    await expectRowNames(['Insurance today', 'Insurance soon']);
    await user.click(navLink('פג בקרוב'));
    await screen.findByRole('heading', { name: 'פג בקרוב', level: 1 });

    await user.click(screen.getByRole('button', { name: 'TEST-BACK' }));

    await screen.findByRole('heading', { name: 'כל הפריטים', level: 1 });
    await expectFreshState(ALL_NAMES);
  });

  test('ac29_returningWithTheBackToAllItemsLink_filterIsReset', async () => {
    const user = await openAllItems();
    await user.click(tab('גיפטקארד', false));
    await expectRowNames(['Gift expired', 'Gift redeemed', 'Gift valid']);
    // The edit screen shows the link "חזרה לכל הפריטים" when the item cannot be loaded.
    api.fetchItem.mockRejectedValueOnce(Object.assign(new Error(api.NOT_FOUND_MESSAGE), { status: 404 }));
    await user.click(within(rowByName('Gift valid')).getByRole('link', { name: 'עריכה' }));

    await user.click(await screen.findByRole('link', { name: 'חזרה לכל הפריטים' }));

    await screen.findByRole('heading', { name: 'כל הפריטים', level: 1 });
    await expectFreshState(ALL_NAMES);
  });

  test('ac29_reloadingThePage_filterIsReset', async () => {
    const user = await openAllItems();
    await user.click(tab('ביטוח', false));
    await user.click(checkbox());
    await expectRowNames(['Insurance today', 'Insurance soon']);

    // A reload destroys the whole React app and starts a new one at the same address.
    cleanup();
    renderApp('/');

    await screen.findByRole('table');
    await expectFreshState(ALL_NAMES);
  });

  test('ac30_clickingTheAllItemsNavLinkWhileOnTheScreen_keepsTheFilter', async () => {
    const user = await openAllItems();
    await user.click(tab('ביטוח', false));
    await user.click(checkbox());
    await expectRowNames(['Insurance today', 'Insurance soon']);

    await user.click(navLink('כל הפריטים'));

    await expectRowNames(['Insurance today', 'Insurance soon']);
    expect(tab('ביטוח', true)).toBeTruthy();
    expect(checkbox().checked).toBe(true);
  });

  test('ac31_leavingTheEditScreenWithoutSaving_failedValidation_filterIsReset', async () => {
    const user = await openAllItems();
    await user.click(tab('גיפטקארד', false));
    await user.click(checkbox());
    await expectRowNames(['Gift valid']);
    await user.click(within(rowByName('Gift valid')).getByRole('link', { name: 'עריכה' }));
    const nameInput = await screen.findByLabelText('שם');
    await user.clear(nameInput);
    await user.click(screen.getByRole('button', { name: 'שמור' }));
    expect(await screen.findByText('יש להזין שם')).toBeTruthy();
    expect(api.updateItem).not.toHaveBeenCalled();

    await user.click(navLink('כל הפריטים'));

    await screen.findByRole('heading', { name: 'כל הפריטים', level: 1 });
    await expectFreshState(ALL_NAMES);
  });

  test('ac31_leavingTheEditScreenWithTheBackButton_filterIsReset', async () => {
    const user = await openAllItems();
    await user.click(tab('ביטוח', false));
    await user.click(checkbox());
    await expectRowNames(['Insurance today', 'Insurance soon']);
    await user.click(within(rowByName('Insurance soon')).getByRole('link', { name: 'עריכה' }));
    await screen.findByRole('heading', { name: 'עריכת פריט', level: 1 });

    await user.click(screen.getByRole('button', { name: 'TEST-BACK' }));

    await screen.findByRole('heading', { name: 'כל הפריטים', level: 1 });
    await expectFreshState(ALL_NAMES);
  });
});
