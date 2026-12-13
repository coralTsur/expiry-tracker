# items-filter
Tier: 3 | Stage: QA verified (round 2), waiting for the owner to commit and open the PR, then CI and the Security PR review | Gates: G1 approved 2026-11-20, G2 approved 2026-11-20, G3 pending | Open findings: none (SD-1 and SD-2, both low, accepted by the owner) | Waiting on: owner

Idea (from the owner): Add server-side filtering to GET /api/items with optional `category` and `activeOnly` (hide used/expired) query parameters, plus category filter tabs and a "hide used/expired items" checkbox above the items table.

## Brief                      (Product)

### Round 1

#### 1. Problem and goal
The "All items" list shows every item the user ever added. This includes redeemed items and items that have already expired. As the list grows, the user has to scroll past dead items to find the gift cards or insurance policies that still matter. The goal is for the user to narrow the list in one click, by category and by hiding items that are no longer useful. The filtering happens on the server, so it works the same for any client calling the API.

Two terms must be pinned down, because the idea uses "used/expired" loosely:
- **used** means `redeemed` is true. It does not mean a partly spent `currentAmount`.
- **expired** means the status is "פג" (`expirationDate` before today).

An item with `expirationDate` today counts as "פג בקרוב", so it is not hidden.

The default view stays exactly as today: all items, nothing hidden.

#### 2. User stories
- As the user, I want to view only the items of one category, so that I can find my gift cards without scrolling past insurance and rent.
- As the user, I want to hide items that are redeemed or expired, so that I only see items that still matter.
- As the user, I want to combine the category and the hide option, so that I see, for example, only valid gift cards.
- As the user, I want to get back to the full list with one click, so that I can still see everything when I need to.

#### 3. Acceptance criteria

**Server: `GET /api/items`**
- AC-1: Given items exist, when `GET /api/items` is called with no query parameters, then all items are returned, sorted by `expirationDate` from nearest to farthest, including redeemed and expired items (unchanged behavior).
- AC-2: Given items of several categories, when `category=GIFT_CARD` is sent, then only items whose `category` is `GIFT_CARD` are returned, sorted by `expirationDate`. Redeemed and expired items of that category are still included.
- AC-3: Given no item has `category` `RENT`, when `category=RENT` is sent, then the response is 200 with an empty list.
- AC-4: Given a redeemed item with a future `expirationDate`, when `activeOnly=true` is sent, then that item is not returned.
- AC-5: Given a non-redeemed item with `expirationDate` yesterday, when `activeOnly=true` is sent, then that item is not returned.
- AC-6: Given a non-redeemed item with `expirationDate` today, when `activeOnly=true` is sent, then that item is returned. Its status is "פג בקרוב".
- AC-7: Given non-redeemed items expiring in 30 days and in 31 days, when `activeOnly=true` is sent, then both are returned. Hiding only removes "מומש" and "פג", never "פג בקרוב" or "בתוקף".
- AC-8: Given a redeemed item that is also expired, when `activeOnly=true` is sent, then it is not returned.
- AC-9: Given items in various states, when `activeOnly=false` is sent, then the result is identical to AC-1.
- AC-10: Given items in several categories and states, when `category=INSURANCE&activeOnly=true` is sent, then only items that are `INSURANCE` and neither redeemed nor expired are returned, sorted by `expirationDate`.
- AC-11: Given an unsupported `category` value or an unsupported `activeOnly` value, when `GET /api/items` is called, then the response follows the owner's answer to DECISION NEEDED 1. This criterion is pending that decision.
- AC-12: Given any filter combination, when the response is returned, then the items have the same fields as today (spec section 8, "פריט בתשובה"). No field is added, renamed or removed.
- AC-13: Given `GET /api/items/expiring-soon` and `GET /api/items/{id}`, when they are called after this feature, then their behavior is unchanged.

**Screen: "כל הפריטים" (`/`)**
- AC-14: Given the user opens `/`, then above the items table there are category tabs: "הכל" plus the five category names from the spec (גיפטקארד, ביטוח, שכירות, טסט לרכב, אחר). Below them there is a checkbox with the label "הסתר פריטים שמומשו או שפג תוקפם".
- AC-15: Given the user opens `/`, then the "הכל" tab is selected and the checkbox is unchecked, and all items are shown.
- AC-16: Given the user selects a category tab, then the table shows only items of that category, and that tab is indicated as selected.
- AC-17: Given a category tab is selected, when the user selects "הכל", then all items are shown again.
- AC-18: Given the user checks the checkbox, then redeemed and expired items disappear from the table. Unchecking brings them back.
- AC-19: Given a category tab is selected and the checkbox is checked, then the table shows only items matching both.
- AC-20: Given any filter is active, then each shown row still displays its status in the "סטטוס" column, and the order is still by `expirationDate`.
- AC-21: Given a filter combination matches no items, then the table is replaced by the message "אין פריטים שמתאימים לסינון." The existing text "אין עדיין פריטים." appears only when the user has no items at all.
- AC-22: Given the checkbox is checked, when the user marks a visible item as redeemed, then the item disappears from the table and the success message "הפריט "<שם>" סומן כמומש" is shown.
- AC-23: Given a filter is active, when the user deletes a visible item and confirms, then the item disappears, the existing success message is shown, and the filter stays as it was.
- AC-24: Given the user is on `/expiring-soon`, then no tabs and no checkbox are shown there.
- AC-25: Given a phone-width screen (600 px or less), then the tabs and checkbox are usable, and the checkbox and each tab are at least 44 by 44 pixels, as the spec requires for other controls.

#### 4. Out of scope
- Filtering the "פג בקרוב" page.
- Free-text search, sorting options, and filtering by other fields (amount, reminder, date range).
- Selecting more than one category at once.
- A separate list of expired items (already listed in spec section 6 as not in the first version).
- Any change to status calculation, the 30-day rule, validation, or the other endpoints.
- Pagination.
- Saving the filter in the database or per user.

#### 5. Proposed spec changes

1. **Section 5, rule about the full list.**
   - Current: "ברשימת כל הפריטים מופיעים כל הפריטים, כולל פריטים שתוקפם פג ופריטים שמומשו."
   - Proposed: "ברשימת כל הפריטים, כשלא נבחר סינון, מופיעים כל הפריטים, כולל פריטים שתוקפם פג ופריטים שמומשו. הסינון הוא בחירת המשתמשת בלבד: פריט לא נמחק ולא משתנה בגלל סינון. 'מומש' פירושו `redeemed` שווה true. 'פג' פירושו תאריך תוקף לפני היום. סינון 'הסתר פריטים שמומשו או שפג תוקפם' מסתיר פריטים בסטטוס 'מומש' או 'פג' בלבד, ופריט שתוקפו היום נשאר."
   - Why: the current text says "all items, including expired and redeemed", which directly conflicts with hiding them. The change keeps the default unchanged and defines the two terms.

2. **Section 5, status rule (last bullet).**
   - Current ends: "הסטטוס מחושב בצד הלקוח."
   - Proposed: add "הכלל 'מומש או פג' משמש גם את השרת בסינון `activeOnly` ברשימת כל הפריטים, ולכן יש לו הגדרה אחת בשני המקומות, כמו המספר 30."
   - Why: the spec says status is computed only on the client. The server now needs the "expired" rule to filter, so the spec must say the rule exists on both sides and must stay the same.

3. **Section 8, operations table, row "כל הפריטים".**
   - Current: `GET /api/items`, no parameters.
   - Proposed: `GET /api/items?category=<קטגוריה>&activeOnly=<true/false>`. Both parameters are optional and may be combined. `category` is one of the five enum values. `activeOnly=true` returns only items that are not "מומש" and not "פג". A missing parameter, or `activeOnly=false`, means no filtering on that dimension. The sort order is unchanged. The error behavior for invalid values follows DECISION NEEDED 1.
   - Why: the API contract changes.

4. **Section 9, screens and texts.**
   - Current: the table lists the empty text "אין עדיין פריטים." only.
   - Proposed: add to the "כל הפריטים" screen the category tabs ("הכל" plus the five categories, "הכל" selected by default), the checkbox "הסתר פריטים שמומשו או שפג תוקפם" (unchecked by default), and the empty-result text "אין פריטים שמתאימים לסינון." when a filter matches nothing. The controls do not appear on "פג בקרוב".
   - Why: the existing empty text would be wrong, because it says the user has no items when they only have none matching.

5. **Section 4, actions.**
   - Proposed: add "בתור משתמשת, אני רוצה לסנן את רשימת כל הפריטים לפי קטגוריה ולהסתיר פריטים שמומשו או שפג תוקפם, כדי למצוא מהר את מה שרלוונטי."

6. **Section 7, acceptance criteria.**
   - Proposed: add short Hebrew lines for the main cases. They are: category only, hide only, both together, a boundary where an item expiring today stays visible and one expiring yesterday disappears, and no matches showing the new empty text.

#### 6. Notes for Security
1. **Personal or sensitive data:** no new data is collected or stored. The filter exposes the same item fields as today: names, categories, expiration dates, amounts, `lastFourDigits` and `acceptedStores`. `lastFourDigits` is the most sensitive field, and the spec already forbids full card numbers or codes. The filter values (a category, true or false) are not sensitive, but they will appear in the request address and may end up in server and browser history.
2. **Who may view, edit or delete:** today there is a single user and no login, so anyone who can reach the app sees all items. A filter must never return more than the unfiltered list, and must never change or delete an item. When multiple users arrive (spec section 6), filtering must stay limited to each user's own items.
3. **Impact if leaked or misused:** a leak of filtered results is the same as a leak of the full list: exposed gift card names, last four digits, and insurance and rent details. This is moderate for privacy and low for money, since no full numbers are stored. The new risk is invalid or unexpected parameter values causing errors that reveal internal details. The user should get a clear, plain error instead.

#### 7. Open questions

```
DECISION NEEDED: Invalid filter values
Question: What should GET /api/items do when category is not one of the five values (for example category=FOOD), or activeOnly is not true or false (for example activeOnly=maybe)? The spec already returns 400 for an undecodable category in the item body, so this must be consistent. QA cannot write AC-11 until this is decided.
Option A: Return 400 (same error body as other "cannot be parsed" errors, no fieldErrors)
  Pros: consistent with the spec's existing handling of unknown categories; a typo or a stale client is noticed immediately; the filter never silently shows the wrong list.
  Cons: slightly more work and one more error case to test.
  Cost / risk: low. The error message text would need to be added to the spec.
Option B: Ignore the invalid value and return the unfiltered list
  Pros: simplest for the client; the page never fails because of a bad parameter.
  Cons: hides mistakes; the user may think she sees "only X" while she sees everything; differs from how the spec treats a bad category elsewhere.
  Cost / risk: low effort, but a silent wrong result is harder to debug.
Recommendation: Option A because it matches the spec's existing rule for unknown categories and avoids silently wrong lists. Confidence: high
Blocks: Gate 1 (AC-11 and the spec change for section 8); Architect and QA cannot finalize error behavior.
```

```
DECISION NEEDED: Does the filter survive leaving the screen?
Question: After the user picks a tab or checks the box, then edits an item and returns to "כל הפריטים", or opens another screen and comes back, should the filter still be applied or reset to "הכל" and unchecked? This changes what the user sees after every edit, so it matters now.
Option A: Reset on every visit to the screen
  Pros: simplest; matches the spec's current behavior that a screen starts fresh; no risk of the user forgetting a hidden filter and thinking items are missing.
  Cons: after editing an item, the user has to select the tab again.
  Cost / risk: lowest. A hidden filter cannot cause confusion.
Option B: Keep the filter while the app is open (including after edit, add and delete)
  Pros: smoother for repeated work in one category.
  Cons: an item the user just added may not appear, because it is in a different category than the selected tab (confusing, since spec section 9 says that after add the user goes to "כל הפריטים" and sees the success message); needs extra rules for that case.
  Cost / risk: medium. More states to test and more spec text.
Recommendation: Option A because it keeps the first version simple and avoids a just-added item seeming to vanish. Confidence: medium
Blocks: Gate 1 (adds or removes acceptance criteria for returning to the screen).
```

#### 8. LOG lines
LOG: type=choice | stage=brief | by=product-agent | summary=Scope drawn as server-side category and activeOnly filtering on GET /api/items plus tabs and a checkbox on the all-items screen only | options=also filter expiring-soon, include search and sorting, minimal scope | outcome=minimal scope, one screen, one endpoint | status=decided
LOG: type=finding | stage=brief | by=product-agent | summary=Idea conflicts with spec section 5 rule that the full list shows all items including expired and redeemed | options=change the rule to say all items when no filter is selected, drop the activeOnly part | outcome=proposed spec change 1 keeps default unchanged | status=open
LOG: type=choice | stage=brief | by=product-agent | summary=Defined used as redeemed true and expired as status פג, so an item expiring today stays visible | options=hide items with current amount 0 too, hide פג בקרוב too, redeemed and פג only | outcome=redeemed and פג only | status=open
LOG: type=finding | stage=brief | by=product-agent | summary=Spec says status is computed only on the client but activeOnly makes the server apply the expired rule, so the rule must be shared and documented | options=state it in the spec, leave unstated | outcome=proposed spec change 2 | status=open
LOG: type=finding | stage=brief | by=product-agent | summary=Existing empty text says the user has no items, which is wrong when a filter matches nothing, so a new empty-result text is proposed | options=reuse existing text, new text | outcome=new text proposed in spec change 4 | status=open
LOG: type=escalation | stage=brief | by=product-agent | summary=DECISION NEEDED on how invalid category or activeOnly values are handled | options=return 400, ignore the value | outcome=recommended 400 | status=open
LOG: type=escalation | stage=brief | by=product-agent | summary=DECISION NEEDED on whether the filter resets or persists when the user leaves the screen | options=reset on every visit, keep while app is open | outcome=recommended reset on every visit | status=open
LOG: type=choice | stage=brief | by=product-agent | summary=Proposed spec changes 1 to 6 covering sections 4, 5, 7, 8 and 9 | options=none | outcome=waiting for owner approval at Gate 1 | status=open

### Round 2

Round 2 changes the following sections. Everything else in the Round 1 Brief stays as written. It follows the owner's answers D-0019 (invalid values return 400) and D-0020 (the filter resets on every visit).

#### 1. Final AC-11 (replaces the pending AC-11)

Decision D-0019 applies: an invalid value returns 400 in the existing error body style, without `fieldErrors`. This is the "400 בלי `fieldErrors`" style from spec section 8. The `fieldErrors` key is absent from the body, not empty. The body has the same three fields as other errors: `status`, `error`, `message`. The `message` does not repeat the value the caller sent.

- **AC-11a (category):** Given any of these `category` values: `FOOD`, `gift_card`, an empty value (`category=`), or a value with spaces, when `GET /api/items` is called, then the response is 400 and the body is `{"status": 400, "error": "Bad Request", "message": "הקטגוריה שנבחרה אינה חוקית"}`, with no `fieldErrors` key. Only the five exact enum values are valid, and matching is case-sensitive.
- **AC-11b (activeOnly):** Given any of these `activeOnly` values: `maybe`, `1`, `TRUE`, or an empty value (`activeOnly=`), when `GET /api/items` is called, then the response is 400 and the body is `{"status": 400, "error": "Bad Request", "message": "הערך של activeOnly חייב להיות true או false"}`, with no `fieldErrors` key. Only the exact lowercase `true` and `false` are valid.
- **AC-11c (both invalid):** Given both `category` and `activeOnly` have invalid values, when `GET /api/items` is called, then the response is 400 with the category message from AC-11a. One error is returned, and the category is checked first.
- **AC-11d (no side effects):** Given a 400 response from an invalid filter value, then no item was changed, and the next call without parameters returns the same list as before.

The message text is a proposal. The owner approves it at Gate 1 together with spec change 3.

#### 2. New acceptance criteria for the reset rule (continuing after AC-25)

Rule from D-0020: every arrival at `/` starts with the "הכל" tab selected and the checkbox unchecked. Leaving the screen is what ends a visit.

- **AC-26 (after editing):** Given the user selected a category tab and checked the checkbox, when she opens an item for editing, saves successfully and is taken back to `/`, then the "הכל" tab is selected, the checkbox is unchecked, all items are shown, and the message "הפריט "<שם>" עודכן" is shown.
- **AC-27 (after adding):** Given the user selected a category tab and checked the checkbox, when she goes to "הוספת פריט", saves a new item with a category other than the selected tab and is taken back to `/`, then the "הכל" tab is selected, the checkbox is unchecked, the new item is in the table, and the message "הפריט "<שם>" נוסף" is shown.
- **AC-28 (after another screen):** Given the user selected a category tab and checked the checkbox, when she opens "פג בקרוב" from the navigation and then returns with the "כל הפריטים" link, then the "הכל" tab is selected, the checkbox is unchecked, and all items are shown.
- **AC-29 (other ways back):** Given a filter is active, when the user leaves `/` and arrives back at `/` by the browser back button, by the "חזרה לכל הפריטים" link, or by reloading the page, then the "הכל" tab is selected and the checkbox is unchecked.
- **AC-30 (no reset without leaving):** Given a filter is active and the user is on `/`, when she clicks the "כל הפריטים" navigation link, then the filter stays as it was, because she did not leave the screen.
- **AC-31 (edit without saving):** Given a filter is active, when the user opens the edit screen and leaves it without saving (the save fails validation, or she uses the browser back button), then arriving at `/` shows "הכל" and an unchecked checkbox.

AC-30 and the reload case in AC-29 are the agent's choices, not part of the owner's D-0020. They are logged below and the owner can override them at Gate 1.

#### 3. Existing criteria checked against the reset rule

- **AC-22 (redeem with the checkbox checked):** no change. It happens on `/` without leaving, so the filter stays and the item disappears.
- **AC-23 (delete with a filter active):** no change. Its text "the filter stays as it was" is still correct, because deleting happens on the same screen.
- **AC-15 changes.** It only covered "the user opens `/`", which does not say what happens on a return visit.
  - New text: "Given the user arrives at `/` by any route (first load, the navigation, a link, the browser back button, reload, or after saving an edit or an add), then the "הכל" tab is selected, the checkbox is unchecked, and all items are shown."
- **AC-14, AC-16 to AC-21, AC-24, AC-25:** no change.
- **AC-11:** replaced by AC-11a to AC-11d above.

#### 4. Updated proposed spec changes

Only the changed ones are listed. Changes 1, 2 and 5 stay as in Round 1.

**Change 3 (section 8, operations table, row "כל הפריטים", and the errors section)**
- Current (table): `GET /api/items`, no parameters and no errors in the errors column.
- Proposed (table): `GET /api/items?category=<קטגוריה>&activeOnly=<true/false>`. Both parameters are optional and may be combined. `category` is exactly one of the five enum values. `activeOnly` is exactly `true` or `false`. `activeOnly=true` returns only items that are not "מומש" and not "פג". A missing parameter, or `activeOnly=false`, means no filtering on that dimension. The sort order is unchanged. The errors column says: 400.
- Current (the errors section, bullet "400 בלי `fieldErrors`"): "גוף בקשה שאי אפשר לפענח, למשל JSON שבור, קטגוריה שלא ברשימה או תאריך בפורמט אחר. ה-`message` הוא "הפריט לא נשמר"."
- Proposed (add to the bullet): "גם ב-`GET /api/items`, ערך לא חוקי ב-`category` או ב-`activeOnly` מחזיר 400 בלי `fieldErrors`. ה-`message` הוא "הקטגוריה שנבחרה אינה חוקית" או "הערך של activeOnly חייב להיות true או false", והוא לא כולל את הערך ששלחו. אם שניהם לא חוקיים, מוחזרת ההודעה על הקטגוריה."
- Why: the API contract changes. The existing message "הפריט לא נשמר" is wrong for a read request, because nothing was being saved.

**Change 4 (section 9, screens and texts)**
- Current: the screens table lists only the empty text "אין עדיין פריטים." for "כל הפריטים".
- Proposed: add to the "כל הפריטים" screen the category tabs ("הכל" plus the five categories), the checkbox "הסתר פריטים שמומשו או שפג תוקפם", and the empty-result text "אין פריטים שמתאימים לסינון." when a filter matches nothing. The controls do not appear on "פג בקרוב". Add a new subsection "סינון ברשימת כל הפריטים": "בכל כניסה למסך "כל הפריטים" הסינון מתחיל מאפס: הלשונית "הכל" נבחרת ותיבת הסימון לא מסומנת. זה חל גם אחרי הוספה ועדכון, אחרי מעבר למסך אחר, אחרי כפתור החזרה של הדפדפן וברענון הדף. פעולה במסך עצמו (מחיקה, סימון כמומש, לחיצה על הקישור "כל הפריטים" כשכבר נמצאים בו) לא מאפסת את הסינון. הסינון לא נשמר בין כניסות."
- Why: it records the owner's decision D-0020 and the empty text.

**Change 6 (section 7, acceptance criteria)**
- Proposed: in addition to the Round 1 lines (category only, hide only, both together, the boundary where an item expiring today stays visible and one expiring yesterday disappears, no matches), add these short Hebrew lines:
  - "שולחת בקשה לרשימה עם קטגוריה שלא ברשימה ← 400, ההודעה "הקטגוריה שנבחרה אינה חוקית", בלי `fieldErrors`."
  - "שולחת בקשה לרשימה עם `activeOnly` שאינו true או false ← 400, ההודעה "הערך של activeOnly חייב להיות true או false", בלי `fieldErrors`."
  - "בוחרת סינון, מעדכנת פריט ושומרת ← חוזרת ל"כל הפריטים" עם "הכל" נבחר ותיבה לא מסומנת."
  - "בוחרת סינון, מוסיפה פריט ← חוזרת ל"כל הפריטים" בלי סינון, והפריט החדש מופיע."
  - "בוחרת סינון, עוברת ל"פג בקרוב" וחוזרת ← הסינון התאפס."
- Why: section 7 is the short Hebrew list that mirrors the acceptance criteria.

Section 4 (change 5) needs no new text for the reset rule, because the rule is about how the screen behaves, not a new user action.

#### 5. Open questions

None. The two decisions from Round 1 are resolved (D-0019 and D-0020). The choices made in this round (message wording, strict value matching, category checked first, AC-30 and the reload case in AC-29) are logged as `open` so the owner can confirm or override them at Gate 1.

#### 6. LOG lines

LOG: type=choice | stage=brief | by=product-agent | summary=Invalid category returns 400 with message "הקטגוריה שנבחרה אינה חוקית" and invalid activeOnly returns 400 with message "הערך של activeOnly חייב להיות true או false", no fieldErrors key, message does not echo the sent value | options=reuse "הפריט לא נשמר", new messages per parameter, one generic message | outcome=new message per parameter, wording proposed for owner approval at Gate 1 | status=open
LOG: type=choice | stage=brief | by=product-agent | summary=Only the exact enum values and exact lowercase true or false are valid, so empty or wrong-case values return 400, and when both parameters are invalid the category message is returned | options=accept wrong case and trim spaces, strict exact match, return both errors | outcome=strict exact match and category checked first | status=open
LOG: type=choice | stage=brief | by=product-agent | summary=Reset rule applies to every arrival at the all-items screen including back button and reload, while actions on the screen and clicking the nav link while already there do not reset | options=reset also on nav click while on the screen, reset only on arrival from another screen | outcome=reset only on arrival, new AC-26 to AC-31 and AC-15 tightened | status=open
LOG: type=choice | stage=brief | by=product-agent | summary=Round 2 updates proposed spec changes 3, 4 and 6 with the error messages and the reset rule, other changes unchanged | options=none | outcome=waiting for owner approval at Gate 1 | status=open

## Design                     (Architect)

### Round 1

Pre-flight passed. All required documents exist, the feature file has an approved Brief (Gate 1, D-0025), no `brief`-stage decision is open, and the spec changes are already in `docs/spec.md`.

Code the Architect read and relied on:
- **Backend:** `ItemController`, `ItemService`, `ItemRepository`, `ApiExceptionHandler`, `ErrorResponse`, `ClockConfig`, `CorsConfig`, `Item`, `Category`, `schema.sql`, `sample-data.sql`. Spring Boot is 4.1.2 and Java is 21.
- **Frontend:** `AllItemsPage`, `ExpiringSoonPage`, `ItemList`, `ItemTable`, `itemsApi.js`, `itemStatus.js`, `dates.js`, `categoryLabels.js`, `App.jsx`, `Layout.jsx`, `AddItemPage`, `EditItemPage`. React is 19, React Router is 8, and there is no TypeScript.

#### 1. Approach and why

**Server filter.** `GET /api/items` takes two optional raw strings. The service validates them strictly, then runs one database query built with the JPA Criteria API (a `Specification`). The query is built by a single function, `ItemSpecifications.matching(category, activeOnly, today)`. The sort stays `expirationDate` ascending.

**Where the single definition of the rule lives.**
- Server: "redeemed or expired" is defined once, inside `ItemSpecifications`, as hidden when `redeemed = true OR expirationDate < today`. It is written as the negation: active means `redeemed = false AND expirationDate >= today`.
- Client: it is defined once, as `isRedeemedOrExpired(item, today)` in `itemStatus.js`, built on the existing `getItemStatus`.
- Each side carries a comment pointing at the other, as `EXPIRING_SOON_DAYS` does today.

**Invalid values.** The controller takes `String` parameters, not `Category` or `boolean`. The service parses them and throws a new `InvalidFilterException`. `ApiExceptionHandler` turns it into a 400 with a fixed message and no `fieldErrors`.

**Client state.** The filter is plain `useState` inside `AllItemsPage`. `AllItemsPage` is mounted only while the route is `/`, so every arrival creates fresh state, which gives the reset. Actions inside the screen never remount it, so they never reset it. The filter controls are a new component, `ItemFilters`, rendered by `AllItemsPage` outside `ItemList`. `AllItemsPage` passes `ItemList` a `loadItems` function that changes with the filter, and `ItemList` refetches when that function changes.

**Rejected alternatives**
- **Spring converts the parameters (`@RequestParam Category`, `boolean`).**
  - Spring trims spaces, turns an empty value into null, and accepts `TRUE`, `1`, `yes` and `on` as booleans.
  - The spec requires `" GIFT_CARD"`, `category=`, `TRUE` and `1` to be 400. A mismatch would also produce Spring's own error body, not spec section 8's.
- **Four derived repository methods (one per combination).** The "active" predicate would be written in two method names, which breaks "one definition".
- **One `@Query` with `:category IS NULL OR ...`.** A null enum parameter is a known problem on PostgreSQL ("could not determine data type"). The project moves to PostgreSQL in production.
- **Filter in Java after `findAll()`.** This is the simplest option, and it is also a single definition. It was rejected because the Brief says "the server filters", and an in-memory filter does not scale. The cost of the chosen option is a few more lines of Criteria API.
- **Filter state in the URL, `sessionStorage`, or a context above the routes.** These survive back, reload or leaving the screen. D-0020 and AC-29 say the filter must reset in those cases, so they are the wrong tool.
- **Refetch the list after redeem or delete.** The existing screen removes the row locally. That is kept, so the success message and row removal do not flicker.

**How it works under the hood**
- **Specification.** A Specification is a small function that receives the table "root" and a criteria builder, and returns a WHERE condition. Spring Data combines it with the sort and sends it as a parameterized SQL query. Values are bound as parameters, never glued into SQL text, which is why SQL injection is not possible here.
- **Component state.** State created by `useState` lives as long as the component stays mounted. React unmounts a route's component when the route changes, so the state is destroyed on leave and starts from its initial value on arrival. The reset needs no reset code.

#### 2. Components, work split and order

**QA (first, before any developer).** Acceptance tests from the AC list, in the backend `acceptance/` package and `*.acceptance.test.*` files.

**db-agent** (`backend/`, folder `item/`)
- Make `ItemRepository` also extend `JpaSpecificationExecutor<Item>`. This is the same `spring-boot-starter-data-jpa`, so there is no new dependency. The existing `findByRedeemedFalseAndExpirationDateBetween...` method stays untouched.
- Add `ItemSpecifications.java` with one public static method, `Specification<Item> matching(Category category, boolean activeOnly, LocalDate today)`.
  - It ANDs together `category = :category` (only if `category != null`) and the active predicate (only if `activeOnly`): `cb.isFalse(root.get("redeemed"))` AND `cb.greaterThanOrEqualTo(root.<LocalDate>get("expirationDate"), today)`.
  - It uses attribute names as strings, because no JPA metamodel is generated here.
  - It carries a comment: "the one server-side definition of redeemed or expired, spec section 5, keep in sync with `itemStatus.js`".
  - With no category and no activeOnly, it returns a predicate that matches every row (for example `cb.conjunction()`).
- Repository tests in the existing `@DataJpaTest` style (`ItemRepositoryTest`) covering the combinations and the boundaries: today kept, yesterday dropped, redeemed and expired dropped, sort order.
- No schema change. `schema.sql` is untouched.
- No index. A single user has a handful of rows, and an index on a low-cardinality column buys nothing. Revisit when pagination or multi-user arrives.
- Sample data: no change. `sample-data.sql` already has an item that expires today, one that expired yesterday, a redeemed item, and 30 and 31 days out.

**server-agent** (`backend/`)
- `ItemController.findAll`: add `@RequestParam(required = false) String category` and `@RequestParam(required = false) String activeOnly`, and pass them to `service.findAll(category, activeOnly)`. The controller does HTTP only and has no logic.
- `ItemService`:
  - Add the two message constants with a spec reference (`CATEGORY_INVALID = "הקטגוריה שנבחרה אינה חוקית"`, `ACTIVE_ONLY_INVALID = "הערך של activeOnly חייב להיות true או false"`).
  - Add `findAll(String category, String activeOnly)`. It first parses the category, then the activeOnly value, so the category error wins when both are bad (AC-11c). It then reads `LocalDate.now(clock)` once, calls `repository.findAll(ItemSpecifications.matching(...), Sort.by(ASC, "expirationDate"))`, and maps to `ItemResponse`.
  - Parsing is strict. `null` means absent. Anything else must equal exactly one of the five `Category` names (`Category.valueOf` inside try/catch, so `""`, `" GIFT_CARD"`, `"gift_card"` and `"FOOD"` all fail). The activeOnly value must equal exactly `"true"` or `"false"`.
  - A request with a repeated parameter (`category=A&category=B`) arrives as `"A,B"`, so it is not valid and gives a 400. Tests should cover it.
- New `InvalidFilterException extends RuntimeException` that carries a message. It has no `fieldErrors`.
- `ApiExceptionHandler`: new handler that returns `ErrorResponse(400, "Bad Request", exception.getMessage(), null)`. `ErrorResponse` already drops a null `fieldErrors` from the JSON.
- Update the old `findAll()` comment in the service. The method no longer means "no filter".
- Unit and controller tests that cover the new behavior.

**frontend-agent** (`frontend/src/`)
- `api/itemsApi.js`: `fetchItems({ category, activeOnly } = {})`. It builds the query with `URLSearchParams`. It adds `category` only when it is non-null and adds `activeOnly=true` only when checked. Unchecked means no parameter, which the spec treats the same as `false`.
- `utils/itemStatus.js`: add `isRedeemedOrExpired(item, today = todayString())`, which returns true when `getItemStatus` is `REDEEMED` or `EXPIRED`. Add a comment linking it to `ItemSpecifications`, and extend `itemStatus.test.js`.
- New `components/ItemFilters.jsx` and `ItemFilters.css`, a controlled component. Its props are `category`, `activeOnly`, `onCategoryChange` and `onActiveOnlyChange`. Details:
  - Tab list: "הכל" plus the five labels from `CATEGORY_LABELS`, in the object's order, which already matches the spec's order.
  - Markup: `<div role="group" aria-label="סינון לפי קטגוריה">` containing `<button type="button" aria-pressed={selected}>`, styled as tabs.
  - Checkbox: `<label><input type="checkbox" checked={activeOnly}> הסתר פריטים שמומשו או שפג תוקפם</label>`.
  - At 600px or less: every tab and the checkbox label get `min-height` and `min-width` of `var(--tap-target)`, and the tabs wrap onto more lines (flex-wrap).
- `pages/AllItemsPage.jsx`:
  - Hold `const [category, setCategory] = useState(null)` and `const [activeOnly, setActiveOnly] = useState(false)`.
  - Build `loadItems` with `useCallback(() => fetchItems({ category, activeOnly }), [category, activeOnly])`.
  - Render `ItemFilters` above `ItemList`.
  - Pass `emptyText` as "אין פריטים שמתאימים לסינון." when `category !== null || activeOnly`, otherwise "אין עדיין פריטים.".
  - Pass `removeRedeemed={activeOnly}`.
  - Do not add a `key` that changes, do not read `location.key`, and do not reset state in an effect.
- `components/ItemList.jsx`, so a changing `loadItems` works:
  - The effect refetches when `loadItems` changes.
  - A late response from an old request is ignored (cleanup flag).
  - A new successful load clears the old error.
  - While refetching, show "טוען פריטים..." in place of the table. The tabs stay, because they live outside `ItemList`.
  - There is no synchronous `setState` in the effect body, because the lint rules of `eslint-plugin-react-hooks` 7 forbid it. Derive loading from a result keyed by the current `loadItems`.
  - In `handleRedeem`, remove the row when `removeRedeemed && isRedeemedOrExpired(updatedItem)`. The behavior for `ExpiringSoonPage` stays the same.
- `ExpiringSoonPage`: no change, so there are no controls there (AC-24).
- Unit tests next to the code (`ItemFilters`, `AllItemsPage` reset behavior, `itemsApi` query building).

**Execution order and dependencies**
1. QA writes the acceptance tests, which fail at first.
2. db-agent builds the repository and specification. server-agent needs this.
3. server-agent builds the service, controller and handler, after db-agent.
4. frontend-agent builds in parallel with steps 2 and 3. It depends only on the contract in section 3, not on backend code.
5. The orchestrator runs the backend tests, the frontend lint and the frontend tests, and then does the combined check by running the app.

#### 3. Data and API contract (PROPOSAL until the owner approves)

**Database: No change.** There is no new table, column, index or migration, so existing rows are unaffected.

**Spec: No change.** The approved changes are already applied. The one place the Architect relies on interpretation is spec section 5's "מחושב בצד הלקוח". It stays true for the status shown in rows, and the filter rule is now on both sides, which section 5 already states.

**`GET /api/items`**

| Query parameter | Type | Required | Valid values |
|---|---|---|---|
| `category` | string | no | exactly `GIFT_CARD`, `INSURANCE`, `RENT`, `CAR_TEST` or `OTHER` (case-sensitive, no spaces) |
| `activeOnly` | string | no | exactly `true` or `false` (lowercase) |

**Semantics**
- Missing parameter, or `activeOnly=false`: no filtering on that dimension.
- `activeOnly=true`: returns items that are not redeemed and have `expirationDate >= today`. Today is read once from the injected `Clock` (Asia/Jerusalem).
- The two parameters can be combined. Unknown extra parameters are ignored, as today.
- Sort: `expirationDate` ascending, always.
- No request body. The response items are exactly as today (`ItemResponse`), with no field added, renamed or removed.

**Success: 200**
```
GET /api/items?category=GIFT_CARD&activeOnly=true
[
  { "id": 2, "category": "GIFT_CARD", "name": "Supermarket gift card", "expirationDate": "2026-12-10",
    "amount": 200.00, "currentAmount": 150.00, "lastFourDigits": "1234", "acceptedStores": "Shufersal, Rami Levy",
    "reminderEnabled": true, "daysBeforeReminder": 30, "redeemed": false }
]
```
A valid filter that matches nothing returns `200` with `[]`.

**Errors**

| Case | Status | Body |
|---|---|---|
| Invalid `category` (`FOOD`, `gift_card`, `category=`, `" GIFT_CARD"`, repeated) | 400 | `{"status":400,"error":"Bad Request","message":"הקטגוריה שנבחרה אינה חוקית"}` |
| Invalid `activeOnly` (`maybe`, `1`, `TRUE`, `activeOnly=`, repeated) | 400 | `{"status":400,"error":"Bad Request","message":"הערך של activeOnly חייב להיות true או false"}` |
| Both invalid | 400 | the category message only |

The `fieldErrors` key is absent from the body (not empty), the message never repeats the value that was sent, and nothing is changed or stored on a 400.

Unchanged endpoints: `GET /api/items/{id}`, `GET /api/items/expiring-soon`, POST, PUT, PATCH redeem, DELETE.

#### 4. Criteria coverage

| AC | Covered by |
|---|---|
| AC-1 | `ItemService.findAll(null, null)` calls the specification with no condition and ASC sort (same result as today) |
| AC-2 | `ItemSpecifications` category condition; service parse |
| AC-3 | Valid category with no rows gives `200 []` (service and specification) |
| AC-4 | Active predicate: `redeemed = false` |
| AC-5 | Active predicate: `expirationDate >= today`, so yesterday is dropped |
| AC-6 | Same predicate, `>=` keeps today |
| AC-7 | The predicate has no upper bound, so day 30 and day 31 are kept |
| AC-8 | `redeemed = false` is part of the AND |
| AC-9 | Service parse: `"false"` means no active condition |
| AC-10 | Specification ANDs category and active; ASC sort |
| AC-11a | `ItemService` category parse, `InvalidFilterException`, `ApiExceptionHandler` |
| AC-11b | `ItemService` activeOnly parse, same exception and handler |
| AC-11c | Category parsed before activeOnly |
| AC-11d | Parsing happens before the query, and the endpoint is read-only |
| AC-12 | `ItemResponse` is unchanged |
| AC-13 | Other endpoints and `findExpiringSoon` untouched |
| AC-14 | `ItemFilters` (tabs and checkbox), rendered by `AllItemsPage` |
| AC-15 | `useState` initial values in `AllItemsPage`, fresh state on every mount (see section 1) |
| AC-16 | `ItemFilters` plus `AllItemsPage` state, `fetchItems({category})`, `aria-pressed` on the selected tab |
| AC-17 | "הכל" sets `category` to null, which refetches without the parameter |
| AC-18 | Checkbox state, `activeOnly=true` or omitted, refetch |
| AC-19 | Both values in one `fetchItems` call, server combines |
| AC-20 | `ItemTable` and `getItemStatus` unchanged, server sorts |
| AC-21 | `emptyText` chosen from the filter state in `AllItemsPage` |
| AC-22 | `ItemList.handleRedeem` with `removeRedeemed={activeOnly}` and `isRedeemedOrExpired`; the existing message code |
| AC-23 | `handleDelete` unchanged; state sits in `AllItemsPage`, so it survives |
| AC-24 | `ExpiringSoonPage` does not render `ItemFilters` |
| AC-25 | `ItemFilters.css` media query at 600px or less. The Architect reads "the checkbox" as the label area, which contains the input and the text, at 44 by 44 or more; flagged in section 7 |
| AC-26 | `EditItemPage` navigates to `/`, which remounts `AllItemsPage` into initial state; the message already travels in `location.state` |
| AC-27 | Same, from `AddItemPage` |
| AC-28 | Leaving `/` unmounts `AllItemsPage` |
| AC-29 | Back and the "חזרה" link remount it. Reload recreates all state. No URL or storage is used |
| AC-30 | Clicking `NavLink to="/"` while on `/` keeps the same route element mounted, so state stays. Nothing resets state on a location change |
| AC-31 | The edit screen is a different route, so `AllItemsPage` is already unmounted. Arrival is fresh |

#### 5. Security considerations

For the Security agent's design review. The Architect does not rate these.

- **Trust boundary.**
  - Callers: the React app, or anyone who can reach the API (single user, no login, per spec section 2).
  - Two new untrusted inputs: `category` and `activeOnly` in the URL.
  - No new body, no new write path. The new code is GET and read-only, so a filter can never change or delete an item.
- **Validation.**
  - Allow-list, exact match on the server (five enum names, `true`, `false`). Anything else, including empty, a different case, extra spaces and repeated parameters, is rejected with a 400.
  - The client sends only values from a closed list, but the server never trusts that (spec section 5: "the server decides").
- **Injection.** Values reach the database only as bound parameters of a Criteria API query. The parsed `Category` enum is used, not the raw string. No string is built into SQL or JPQL.
- **What is returned.**
  - The same item fields as the unfiltered list, and always a subset of that list.
  - No new data is stored or exposed. `lastFourDigits` is the most sensitive field, and the spec already forbids full numbers.
  - Filter values are not sensitive. They appear in the URL, and so in server access logs and any proxy logs. The app does not log them itself. The browser keeps no URL for the filter, because the filter is not in the address bar.
- **What an error can reveal.**
  - Both 400 messages are fixed constants and do not echo the input, so reflected content is not possible.
  - The 400 body has no stack trace, no class name and no parameter names beyond the word `activeOnly` that the spec's message contains.
  - A malformed percent-encoding such as `category=%ZZ` may be rejected by the Tomcat connector before Spring sees it. Its body would not be our format, and it still reveals nothing about the app. See risks.
- **Frontend.** Error and success texts are rendered as React text, not HTML. The query is built with `URLSearchParams`, which encodes values. Nothing from the URL is rendered.
- **Multi-user later.** The specification builder is where an owner condition would be added. This is a note only, not part of this design.
- **Availability.** No pagination (out of scope). The list size is unchanged by filtering, because a filter only reduces it.
- **Dependencies.** None added.
- **CORS.** Unchanged. GET is already allowed for `/api/**`.

#### 6. Options and trade-offs

None. The stack and spec point to one approach for each point listed. Trade-offs the Architect accepted:
- **Tabs as toggle buttons.** `aria-pressed` buttons styled as tabs, not the full ARIA `role="tab"` pattern. The full pattern needs arrow-key navigation and a tab panel. The table is not a swapped panel, so it would be more code for no gain. The cost is that tests and screen readers see buttons, not tabs. QA should query `getByRole('button', { name: 'גיפטקארד', pressed: true })`.
- **Criteria API.** It is slightly harder to read than derived method names. In exchange, the rule is written once.

#### 7. Risks and unknowns

- **Stale list on quick clicks.** Two quick tab clicks can return responses out of order. This is handled by ignoring old responses in `ItemList`. It would show up as a table that does not match the selected tab. Tests must cover it.
- **Reset depends on not remounting wrongly.** If someone later adds a changing `key` to `AllItemsPage`, or moves the state above the routes, AC-26 to AC-31 break. A frontend test that selects a filter, redeems or deletes, and checks the filter stays covers this. Another test navigates away and back and checks it reset.
- **Empty text after the last delete.** With a filter active, deleting the last visible row shows "אין פריטים שמתאימים לסינון." even if that was the user's only item. The client does not know the total. It is rare and cosmetic. Fixing it would need an extra request, which was not added.
- **Time zone.** The server uses Asia/Jerusalem for "today" and the client uses the browser's. Near midnight they can differ for a short time. The same mismatch already exists between the status column and "פג בקרוב".
- **Filter change and messages.** Success and error messages are left untouched when the user changes a tab or the checkbox. Spec section 9 does not say whether that counts as "the next action". No rule was invented. If the owner wants the message to clear, it is a one-line change.
- **44 by 44 for the checkbox.** The native checkbox square stays small. The requirement is read as the clickable label area. If the owner means the square itself, the design changes.
- **Tie order.** Items with the same `expirationDate` have no defined order, as today. Tests must not depend on it.
- **Tomcat 400.** A malformed `%` sequence may produce a 400 body in a different format. This is an existing server behavior. It would show up as a 400 without `message`, and the client then falls back to its default text.
- **Repeated parameters.** They arrive joined by commas and give a 400. This is intended, but the spec does not mention it explicitly.

#### 8. Scope check

Items from the Brief's "Out of scope":
- **Filtering the "פג בקרוב" page.** Not introduced. `ExpiringSoonPage` and its endpoint are untouched.
- **Free-text search, sorting options, other filter fields.** Not introduced. Only `category` and `activeOnly`, and one fixed sort.
- **Multiple categories at once.** Not introduced. `category` is a single value and the UI selects one tab.
- **A separate list of expired items.** Not introduced.
- **Changes to status calculation, the 30-day rule, validation or other endpoints.** Not introduced. `getItemStatus` and `EXPIRING_SOON_DAYS` are reused as they are, and only a new helper is added. Create, update, redeem and delete are untouched.
- **Pagination.** Not introduced.
- **Saving the filter in the database or per user.** Not introduced. The filter lives only in component state.

No schema change, no new dependency, no new field or enum value.

#### 9. LOG lines

LOG: type=choice | stage=design | by=architect-agent | summary=Server filter is one JPA Specification built by ItemSpecifications.matching(category, activeOnly, today), so the redeemed-or-expired rule is defined once on the server | options=four derived repository methods, one @Query with null parameters, in-memory filter after findAll, Specification | outcome=Specification via JpaSpecificationExecutor with no new dependency | status=decided
LOG: type=choice | stage=design | by=architect-agent | summary=category and activeOnly are taken as raw strings and parsed strictly in ItemService, with a new InvalidFilterException mapped to a 400 without fieldErrors and fixed messages, because Spring conversion trims spaces, accepts empty and accepts TRUE or 1 | options=Spring enum and boolean conversion, manual strict parsing | outcome=manual strict parsing, category checked first | status=decided
LOG: type=choice | stage=design | by=architect-agent | summary=Client rule isRedeemedOrExpired lives in itemStatus.js on top of getItemStatus and is used when a row is redeemed with the checkbox checked | options=refetch after redeem, extra client rule, reuse of getItemStatus | outcome=one helper in itemStatus.js with a comment linking to ItemSpecifications | status=decided
LOG: type=choice | stage=design | by=architect-agent | summary=Filter state is useState in AllItemsPage so it resets on every mount and survives in-screen actions, and ItemList refetches when its loadItems prop changes | options=URL query, sessionStorage, context above routes, useState in the page | outcome=useState in AllItemsPage, filter controls outside ItemList | status=decided
LOG: type=choice | stage=design | by=architect-agent | summary=Category tabs are aria-pressed toggle buttons in a labelled group styled as tabs, not the full ARIA tab pattern, and the 44 by 44 rule is read as the label area for the checkbox | options=role tab with roving focus, toggle buttons | outcome=toggle buttons, flagged for QA and the owner | status=decided

## Security design review     (Security, one subsection per round)

### Round 1

OWASP Top 10 edition used for the category column: 2021.

#### 1. Verdict
**Approved.** No critical or high finding is open. The design adds two read-only, strictly validated GET parameters that reach the database only as bound parameters, and its fixed 400 messages meet the "Notes for Security". Two low findings are open (SD-1 and SD-2), and the owner decides whether to fix or accept them.

#### 2. Scope reviewed
- **Feature file `docs/work/items-filter.md`:**
  - Brief rounds 1 and 2, including "Notes for Security".
  - The whole Design (rounds, sections 1 to 9).
- **Other documents:** `CLAUDE.md`, `docs/spec.md`, `docs/ai-workflow.md`, `docs/decisions/log.md` (D-0019, D-0020, D-0025 to D-0031).
- **Backend code opened to check the Design's claims:** `ItemController`, `ItemService`, `ItemRepository`, `ApiExceptionHandler`, `ErrorResponse`, `CorsConfig`, `application.properties`, `application-prod.properties`.
- **Frontend code opened:** `itemsApi.js`, `ItemList.jsx`, `config.js`. I also grepped the frontend for `dangerouslySetInnerHTML`, `innerHTML` and `href=` and found no matches.
- **Not seen:** `ItemSpecifications` (it does not exist yet), `AllItemsPage`, `ItemTable` and `ItemRow` in detail, the Dockerfile, and runtime behavior. I did not run the app, so how Tomcat handles a malformed `%` is reasoned, not observed.

#### 3. Threat model
**Assets**
- The item list: names, categories, dates, amounts, `lastFourDigits` and `acceptedStores`. Moderate privacy value, low money value, because no full card numbers are stored.
- Integrity of items. The new code is GET only, so it cannot change them.

**Entry points**
- `GET /api/items?category=...&activeOnly=...`, two new untrusted query strings.
- Nothing else changes. There is no new body, no write path and no new endpoint.

**Trust boundaries**
- Browser or any HTTP client to Spring (Tomcat, then the controller, then the service).
- Service to database, through JPA.
- Server response to React, which renders text only.

**Assumed caller**
- Anyone who can reach the API. Version 1 has no login (spec section 2), so this is accepted by the spec. The filter returns a subset of what the unfiltered list already returns, so it adds no exposure.

**Main threats and how the design handles them**
1. **Injection through `category` or `activeOnly`.** Mitigated: the raw string is parsed to an enum or boolean, and the Criteria API binds it as a parameter.
2. **A bad value causing a 500, a stack trace or an echo of the input.** Mitigated: strict parse, a fixed-message 400, and no echo of the value. The residual risk is SD-1 and SD-2.
3. **Malformed or repeated parameters bypassing validation.** Repeated parameters are covered. Malformed `%` is not yet verified (SD-1).
4. **Filter returning more than the unfiltered list.** Not possible: the Specification only ANDs conditions, and an absent filter equals today's list.
5. **Filter values leaking through URLs and logs.** The values are non-sensitive. The app does not log them, and only server or proxy access logs can see them.
6. **Stored or reflected XSS.** Nothing from the URL is rendered. Server messages are fixed constants, and item text is already rendered as React text.
7. **Abuse of the unauthenticated API (scraping, volume).** Pre-existing and accepted by the spec for version 1. Filtering only narrows the result.

#### 4. Findings

| ID | Severity | Status | Location | Problem | Attack scenario | Fix direction | OWASP |
|---|---|---|---|---|---|---|---|
| SD-1 | low | accepted by the owner, D-0036 | Design section 5 ("What an error can reveal") and section 7 ("Tomcat 400") | The design says a malformed percent-encoding such as `category=%ZZ` "may be rejected" by Tomcat with a non-spec body. It never says what actually happens. Tomcat can also skip an undecodable parameter and continue, so `getParameter` returns null. Then `category=%ZZ` would be treated as absent and return 200 with the full list. That breaks the "strict allow-list, anything else is 400" promise (AC-11a). If Tomcat does reject it, the body comes from the container error path, not from `ApiExceptionHandler`. | A buggy or hostile client sends `category=%ZZ` or `activeOnly=%`. It gets the unfiltered list as a success and never learns its filter was ignored, which is the silent-wrong-result case the owner rejected in D-0019. No extra data is exposed, because the unfiltered list is the default. | Make the behavior known: add a controller-level test (MockMvc or `@SpringBootTest` with a real server) for `category=%ZZ` and `activeOnly=%`. Then either document the actual result or enforce a 400, for example by checking the raw query string. Confirm that the container's 400 body shows no version or stack trace. | A05 Security Misconfiguration |
| SD-2 | low | accepted by the owner, D-0037 | Design section 2 (server-agent): `InvalidFilterException` carries a message and the handler returns `exception.getMessage()` | The handler builds the 400 body from the exception's message, as the existing 404 handler does with the id. The no-echo rule therefore depends on every future thrower passing a constant. If someone later writes `new InvalidFilterException("Unknown category " + value)`, the raw URL value is reflected in a JSON body. | Today a fixed constant is used, so nothing is reflected. If that regresses, a crafted link causes attacker-chosen text to appear in the response. It is not exploitable for XSS here, because the client renders text, but it would be reflected content. | Make the handler take its message only from the two constants, for example through a small enum or a constructor that accepts only those constants. Add a test that sends a distinctive payload (for example `<b>x</b>`) in each parameter and asserts the body does not contain it. | A03 Injection (reflected content), weak fit |

**Why this matters, in plain terms**
- **SD-1.** An HTTP URL can contain `%` escapes. A `%` followed by something that is not two hex digits cannot be decoded. Tomcat decodes the query string before Spring runs, so Spring may never see the broken value. If it is dropped silently, the server answers as if the parameter was not sent.
- **SD-2.** "Reflected" means text the attacker puts in a request comes back in the response. Safe code only returns text the server wrote itself, and the design should make that hard to break by accident.

#### 5. Status of earlier findings
N/A (Round 1)

#### 6. Checked and found fine
- **Spring conversion claims are correct.**
  - Spring's `String` to enum conversion trims the value and turns an empty string into null.
  - Its boolean conversion accepts `TRUE`, `1`, `yes` and `on`.
  - Taking `String` and parsing by hand is therefore the right way to meet the strict spec. The Architect's reasoning on this point holds.
- **Repeated parameters.** A `String` `@RequestParam` receives repeated values joined by commas, so `A,B` fails the exact-match parse and gives a 400. The design requires a test for this.
- **Injection.**
  - The parsed `Category` enum, not the raw string, goes into the Specification.
  - `today` comes from the injected `Clock`.
  - The sort is a fixed `Sort.by(ASC, "expirationDate")`, with no user-controlled sort field.
  - Attribute names are string literals, not user input. No query is built from strings.
- **No new dependency.** `JpaSpecificationExecutor` is part of the existing data-jpa starter, and the sort is hardcoded. This also satisfies the workflow rule about new dependencies.
- **Read-only.**
  - The change is `GET` only.
  - Validation runs before the query, so AC-11d (no side effects) holds.
  - Mass assignment does not apply.
- **No entity exposure.** The response stays `ItemResponse`, with no field added or removed (AC-12).
- **Error body.**
  - `ErrorResponse` uses `NON_NULL`, so `fieldErrors` is absent when null, which is what the spec requires.
  - The existing `application*.properties` files set no `server.error.*`, `logging` or `show-sql` values, so Spring Boot's defaults apply. As far as I know those defaults do not expose messages or stack traces, but I did not verify that against the Boot 4.1 sources.
- **Logging.** The design adds no log statement for filter values. The values are not sensitive, and only server or proxy access logs see them.
- **CORS.** `CorsConfig` already allows GET for `/api/**` from one configured origin, with no credentials. A plain GET with no custom header needs no change. CORS only controls browsers and is not access control for other HTTP callers.
- **Frontend.**
  - There is no `dangerouslySetInnerHTML` or `innerHTML`, and no URL-derived `href` in `frontend/src`.
  - Filter values are fixed in the UI (five labels, a boolean) and are encoded by `URLSearchParams`.
  - Error and success texts are rendered as React text. The server's 400 `message` is shown as text only, and it is a fixed constant.
  - Nothing from the URL is rendered.
- **Client-side filtering is not a control.** The server decides and validates everything, which matches spec section 5 ("the server decides").
- **Stale response race.** The design ignores late responses from old requests. This is a correctness issue, not a security one, and it is handled.
- **"Notes for Security" from the Brief.**
  - No new data is stored or collected.
  - A filter never returns more than the full list.
  - There are clear, plain error messages with no internals.
  - The multi-user note is recorded. The Specification builder is where an owner condition would be added later.
- **Outside this design (pre-existing, spec-accepted for version 1, not a finding).** The API has no authentication and no pagination, so anyone who can reach a deployed instance can read every item. Spec section 2 accepts this for now. The owner should treat it as the first item to change before real use or multi-user (spec section 6).

#### 7. Decisions needed
None. SD-1 and SD-2 are small hardening items. The owner may fix or accept them, and acceptance goes in the decision log as an `owner-decision`.

#### 8. LOG lines
LOG: type=verdict | stage=security-design | by=security-agent | summary=Design review round 1 for items-filter: approved, no critical or high finding open, two low findings open | options=approved, rejected | outcome=approved | status=decided
LOG: type=finding | stage=security-design | by=security-agent | summary=SD-1 low: behavior of malformed percent-encoding in category or activeOnly is unverified, Tomcat may drop the parameter and return the unfiltered list with 200 instead of 400 | options=add a test and document the result, enforce 400 by checking the raw query, accept | outcome=open, fix direction given to Architect | status=open
LOG: type=finding | stage=security-design | by=security-agent | summary=SD-2 low: the 400 handler returns exception.getMessage(), so the no-echo rule depends on every thrower passing a constant | options=handler uses only fixed constants plus a payload test, accept | outcome=open, fix direction given to Architect | status=open

## Test plan                  (QA)

### Plan and tests, round 1

QA could not run any test, because it has no shell. The files are written but unrun.

#### 1. Strategy

- **Backend (AC-1 to AC-13).** One black-box test class starts the real application with `@SpringBootTest` and `@AutoConfigureMockMvc`, using the `test` profile, which has an empty in-memory H2 database. Nothing is mocked.
  - The tests call `GET /api/items` with query parameters and check the JSON contract of Design section 3.
  - A fixed `Clock` pins "today" to 2030-01-15, so the boundaries (today, yesterday, 30 and 31 days) never depend on the real date.
  - Rows are seeded through the existing `ItemRepository`, not through POST. The spec requires a future date on create, so POST cannot create an expired item.
- **Frontend (AC-14 to AC-24, AC-26 to AC-31).** The test renders the whole `<App />` inside a `MemoryRouter` and drives it like a user: it clicks tabs, the checkbox and the navigation links.
  - The `src/api` module is mocked, as in the other frontend tests. The mock is a small fake server that filters and sorts by `{category, activeOnly}` as spec section 8 says.
  - `Date` is faked (only `Date`, not the timers), so the status column is stable.
  - Tabs are found with `getByRole('button', { name, pressed })` inside the group "סינון לפי קטגוריה". The checkbox is found by its label.
  - The reset rule is tested by real navigation: the edit screen, the add screen, "פג בקרוב", a back button, the "חזרה לכל הפריטים" link, the nav link while on `/`, and a reload simulated by unmounting and remounting the app.
- **Manual (AC-25).** jsdom does not apply CSS media queries or measure pixels, so a test would be fake. It is listed as a gap.
- **Not tested, by owner decision.** There is no test for a malformed percent-encoded value such as `category=%ZZ` (SD-1, D-0036). There is no payload-reflection test (SD-2, D-0037). The no-echo rule is still covered, because every 400 test checks the exact fixed message and one test checks the body does not contain `FOOD`.

**How it works under the hood.**
- A black-box test knows only the public contract (URLs, JSON fields, visible text), not the code behind it. That is why the files compile before the feature exists and fail for the right reason (an assertion, a 404 or a missing element).
- A fixed `Clock` is a clock that always says the same instant. Anything computed from "today" then gives the same result on every day.

#### 2. Criteria to tests

Expected result right now: every test below fails because the feature is missing. The `ac1` and `ac9` backend tests and the `ac13` tests may already pass, because they check behavior that exists today.

Backend file: `ItemsFilterAcceptanceTest`. Frontend file: `App.acceptance.test.jsx`.

| AC | Test name | Level | File | Expected now |
|---|---|---|---|---|
| AC-1 | `ac1_noParameters_returnsAllItemsSortedByExpirationDate` | Backend | `ItemsFilterAcceptanceTest` | may pass (unchanged behavior) |
| AC-2 | `ac2_filterByGiftCard_listsOnlyGiftCardsIncludingRedeemedAndExpired`, `ac2_filterByEachOfTheFiveCategories_isAccepted` | Backend | same | fails: the `category` parameter is ignored, so all 9 items come back |
| AC-3 | `ac3_categoryWithNoItems_returns200AndEmptyList` | Backend | same | fails: full list returned |
| AC-4 | `ac4_activeOnly_doesNotReturnRedeemedItemWithFutureDate` | Backend | same | fails: redeemed item still returned |
| AC-5 | `ac5_activeOnly_doesNotReturnItemThatExpiredYesterday` | Backend | same | fails |
| AC-6 | `ac6_activeOnly_returnsItemThatExpiresToday` | Backend | same | passes now (the full list contains it), and is kept as a guard against a `>=` mistake |
| AC-7 | `ac7_activeOnly_returnsItemsExpiringIn30And31Days` | Backend | same | passes now, same guard |
| AC-8 | `ac8_activeOnly_doesNotReturnRedeemedItemThatIsAlsoExpired` | Backend | same | fails |
| AC-4 to AC-8 together | `ac4to8_activeOnly_returnsExactlyTheActiveItemsInOrder` | Backend | same | fails: it checks the exact list |
| AC-9 | `ac9_activeOnlyFalse_returnsTheSameAsNoParameters`, `ac9_activeOnlyFalseWithCategory_filtersOnlyByCategory` | Backend | same | the first may pass, the second fails |
| AC-10 | `ac10_insuranceAndActiveOnly_returnsOnlyActiveInsuranceInOrder`, `ac10_combinationThatMatchesNothing_returnsEmptyList` | Backend | same | fails |
| AC-11a | `ac11a_invalidCategory_returns400WithFixedMessageAndNoFieldErrors` (parameterized: `FOOD`, `gift_card`, `Gift_Card`, `GIFT CARD`, leading space, trailing space, empty, two injection strings), `ac11a_emptyCategoryInTheUrl_returns400`, `ac11a_repeatedCategoryParameter_returns400`, `ac11a_invalidCategoryWithValidActiveOnly_returnsTheCategoryMessage` | Backend | same | fails: 200 instead of 400 |
| AC-11b | `ac11b_invalidActiveOnly_returns400WithFixedMessageAndNoFieldErrors` (parameterized: `maybe`, `1`, `0`, `TRUE`, `True`, `FALSE`, spaces, `yes`, `on`, empty, injection string), `ac11b_emptyActiveOnlyInTheUrl_returns400`, `ac11b_repeatedActiveOnlyParameter_returns400`, `ac11b_invalidActiveOnlyWithValidCategory_returnsTheActiveOnlyMessage` | Backend | same | fails: 200 instead of 400 |
| AC-11c | `ac11c_bothInvalid_returnsOnlyTheCategoryMessage` | Backend | same | fails |
| AC-11d | `ac11d_afterA400_noItemChangedAndTheNextCallReturnsTheSameList`, `ac11d_validFilteredRequests_neverChangeOrDeleteAnItem` | Backend | same | the first fails (no 400), the second may pass |
| AC-12 | `ac12_filteredItems_haveExactlyTheSame11FieldsAsToday`, `ac12_everyFilterCombination_keepsTheSameFieldCount` | Backend | same | the first fails (wrong first item); the second may pass |
| AC-13 | `ac13_expiringSoon_isUnchanged`, `ac13_expiringSoon_ignoresFilterParameters`, `ac13_getById_isUnchanged`, `ac13_getById_unknownId_stillReturns404WithItsOwnMessage` | Backend | same | expected to pass now (regression guard) |
| Design section 5 abuse cases | `unknownExtraParameter_isIgnored_asToday`, `invalidFilter_responseDoesNotLeakInternals` | Backend | same | the first may pass, the second fails (200, no 400) |
| AC-14 | `ac14_allItemsScreen_showsSixTabsAndTheCheckboxAboveTheTable` | Frontend | `App.acceptance.test.jsx` | fails: group "סינון לפי קטגוריה" not found |
| AC-15 (changed) | `ac15_firstLoad_allTabSelectedCheckboxUncheckedAllItemsShown`, plus `expectFreshState` in the AC-26 to AC-31 tests (add, edit, nav, back, link, reload) | Frontend | same | fails: no tabs |
| AC-16 | `ac16_selectingACategoryTab_showsOnlyThatCategorySortedByDateAndMarksTheTab` | Frontend | same | fails |
| AC-17 | `ac17_selectingAllAfterACategory_showsAllItemsAgain` | Frontend | same | fails |
| AC-18 | `ac18_checkingTheCheckbox_hidesRedeemedAndExpired_uncheckingBringsThemBack`, `ac18_anItemThatExpiresToday_staysVisible_andOneThatExpiredYesterdayDisappears` | Frontend | same | fails |
| AC-19 | `ac19_categoryAndCheckbox_showOnlyItemsMatchingBoth`, `ac19_checkboxThenCategory_givesTheSameResultAsCategoryThenCheckbox` | Frontend | same | fails |
| AC-20 | `ac20_withACategoryFilter_...`, `ac20_withBothFilters_...`, `ac20_withTheCheckbox_theStatusesAreOnlySoonOrValid` | Frontend | same | fails |
| AC-21 | `ac21_categoryWithNoItems_showsTheNoMatchTextInsteadOfTheTable`, `ac21_checkboxThatHidesEverything_...`, `ac21_userWithNoItemsAtAll_showsTheOldEmptyText`, `ac21_afterAnEmptyResult_goingBackToAllShowsTheTableAgain` | Frontend | same | the "no items at all" test may pass now, the others fail |
| AC-22 | `ac22_redeemWithCheckboxChecked_removesTheRowAndShowsTheMessage` | Frontend | same | fails: no checkbox |
| AC-23 | `ac23_deleteWithAFilterActive_removesTheRow_showsTheMessage_andKeepsTheFilter`, `ac23_cancelingTheDelete_keepsTheItemAndTheFilter` | Frontend | same | fails: no tabs |
| AC-24 | `ac24_expiringSoonScreen_hasNoTabsAndNoCheckbox`, `ac24_arrivingAtExpiringSoonFromAllItems_hasNoControlsEither` | Frontend | same | pass now, and guard against adding the controls to the wrong screen |
| AC-25 | none, see gaps | Manual | | |
| AC-26 | `ac26_afterEditingAndSaving_allTabCheckboxUncheckedAllItemsAndUpdatedMessage` | Frontend | same | fails: no tabs |
| AC-27 | `ac27_afterAddingAnItemOfAnotherCategory_filterIsResetAndTheNewItemIsInTheTable` | Frontend | same | fails |
| AC-28 | `ac28_afterOpeningExpiringSoonAndReturningWithTheNavLink_filterIsReset` | Frontend | same | fails |
| AC-29 | `ac29_returningWithTheBrowserBackButton_filterIsReset`, `ac29_returningWithTheBackToAllItemsLink_filterIsReset`, `ac29_reloadingThePage_filterIsReset` | Frontend | same | fails |
| AC-30 | `ac30_clickingTheAllItemsNavLinkWhileOnTheScreen_keepsTheFilter` | Frontend | same | fails |
| AC-31 | `ac31_leavingTheEditScreenWithoutSaving_failedValidation_filterIsReset`, `ac31_leavingTheEditScreenWithTheBackButton_filterIsReset` | Frontend | same | fails |
| Design section 7, risk 1 (stale answer) | `ac16_aLateAnswerFromAnOlderClick_doesNotReplaceTheListOfTheSelectedTab` | Frontend | same | fails: no tabs |

#### 3. Files created

- `backend/src/test/java/com/coral/expirytracker/acceptance/ItemsFilterAcceptanceTest.java`
- `frontend/src/App.acceptance.test.jsx`

No existing test, production code or resource file was touched (checked by the orchestrator with `git status`).

#### 4. Gaps and manual checks

- **AC-25 (phone layout, not automated).** Manual check with the browser dev tools at a width of 600 px or less. The owner marks it done.
  1. Open `/`. Check that the tabs wrap onto more lines and do not overflow sideways.
  2. Check that each tab is at least 44 by 44 px (inspect the element).
  3. Check that the checkbox label area, which contains the checkbox and its text, is at least 44 by 44 px. This is the reading approved in D-0035.
  4. Tap each control with the dev tools in touch mode. It must be easy to hit and must not overlap its neighbor.
  5. Check that at a width above 600 px the desktop look is unchanged.
- **AC-29, reload (partly automated).** jsdom cannot press the browser's reload button. The test unmounts and remounts the whole app, which has the same effect on React state. A real reload is part of the orchestrator's combined run of the app.
- **AC-29, back button (partly automated).** The test uses `navigate(-1)` in a `MemoryRouter`, which is how React Router does "back". It is not the real browser button.
- **Frontend tests use a fake server.** They prove the screen asks for the right filter and shows the answer. They do not prove that the real frontend and real backend work together. That is the orchestrator's combined check.
- **AC-6 "its status is פג בקרוב".** The backend test checks that the item is returned with today's date. The status text is client-side, and the frontend tests cover it (`ac18_anItemThatExpiresToday...`).
- **Frontend tests rely on the Design's call shape `fetchItems({ category, activeOnly })`** (Design section 2, frontend-agent). If the frontend agent changes that shape, the fake server does not understand it and the tests fail. The orchestrator should send such a failure to the frontend agent, not edit the tests.
- **Existing developer tests will break.** `ItemControllerTest` and `CorsConfigTest` mock `service.findAll()` with no arguments. When the server agent changes the signature to `findAll(String, String)`, those tests will not compile. They belong to the developers, and QA may not edit them. The server agent must update them.

#### 5. How to run

Run once before the developers start.

- Backend, from `backend/`: `.\mvnw.cmd test "-Dtest=*AcceptanceTest"`
- Frontend, from `frontend/`: `npm.cmd test -- acceptance`

**How to read the output.** A failing run is expected, because the feature does not exist yet.
- **The test is correct** if it fails with an assertion (`Status expected:<400> but was:<200>`, `JSON path "$.length()" expected ... but was ...`, `Expected: ... but: was ...`), or with `Unable to find an accessible element with the role "group"` or `"checkbox"`.
- **The test is broken (a QA bug to fix)** if the output shows any of these:
  - A compile error (`cannot find symbol`, `package ... does not exist`).
  - A Spring context failure (`APPLICATION FAILED TO START`, `NoUniqueBeanDefinitionException`, schema validation errors).
  - A missing import in the frontend (`Failed to resolve import`).
  - A `vi.mock` or `useFakeTimers` error.
  - A React Router error such as `useNavigate() may be used only in the context of a <Router>`.
  - A failure in the seed step of the backend (`@BeforeEach`).
- Tests marked "may pass now" in section 2 passing is not a problem. They guard existing behavior.

The full suites (`.\mvnw.cmd test` and `npm.cmd test`) are for verify mode.

#### 6. Decisions needed

None.

#### 7. LOG lines

LOG: type=choice | stage=qa-plan | by=qa-agent | summary=Test plan written: 41 of 42 acceptance criteria entries (AC-1 to AC-24, AC-11a to AC-11d, AC-26 to AC-31) have automated tests, backend in ItemsFilterAcceptanceTest with a fixed Clock and frontend in App.acceptance.test.jsx with a mocked api module, AC-25 is manual | options=automate all, automate all except AC-25 | outcome=all automated except AC-25 | status=decided
LOG: type=finding | stage=qa-plan | by=qa-agent | summary=AC-25 (tabs and checkbox at least 44 by 44 px on a phone) has no automated test because jsdom does not apply media queries or measure pixels, manual checklist given to the owner | options=fake CSS test, manual check | outcome=manual check, owner must mark it done before verified | status=open
LOG: type=finding | stage=qa-plan | by=qa-agent | summary=AC-29 reload and browser back are tested by remounting the app and by navigate(-1) in a MemoryRouter, not by a real browser, so a real reload is left to the combined run of the app | options=browser end-to-end test needs a new dependency, simulate in jsdom | outcome=simulated in jsdom, gap noted | status=open
LOG: type=choice | stage=qa-plan | by=qa-agent | summary=Backend rows are seeded through the existing ItemRepository because POST rejects expired dates, and the 400 tests assert the exact body with exactly three fields and no fieldErrors key | options=seed through POST, seed through repository, mock the service | outcome=repository seeding with real service and H2 | status=decided
LOG: type=choice | stage=qa-plan | by=qa-agent | summary=No tests for malformed percent-encoding (SD-1) or payload reflection (SD-2) as the owner accepted both risks, repeated parameters and strict values are still tested | options=test anyway, skip as accepted | outcome=skipped per D-0036 and D-0037 | status=decided
LOG: type=finding | stage=qa-plan | by=qa-agent | summary=Existing ItemControllerTest and CorsConfigTest mock service.findAll() with no arguments and will stop compiling when the service signature changes, the server-agent must update them since QA may not edit existing tests | options=QA edits them, server-agent updates them | outcome=handed to the orchestrator for the server-agent task | status=open
LOG: type=choice | stage=qa-plan | by=qa-agent | summary=Frontend fake server relies on the Design call shape fetchItems with category and activeOnly object, a different shape from the frontend agent will fail the tests | options=assert on fetch URLs instead, mock the api module as in other tests | outcome=api module mock per the orchestrator instruction, dependency documented | status=decided

#### Run before development (orchestrator, 2026-11-20)

Command: only the acceptance tests. The result was expected to be red.
- **Backend** (`.\mvnw.cmd test "-Dtest=*AcceptanceTest"`): 52 tests, 40 failed, 12 passed, 0 errors. Failures are assertions (for example `Status expected:<400> but was:<200>`, unfiltered lists). The application context starts and everything compiles.
- **Frontend** (`npm.cmd test -- acceptance`): 30 tests, 27 failed, 3 passed. All 27 failures are "Unable to find an accessible element": the tabs (`button`, 19), the checkbox (6) and the "סינון לפי קטגוריה" group (1) plus the "הכל" tab (1) are missing. No import, mock, timer or Router errors.
- **Reading:** QA's tests are correct and red for the right reason. The passing tests are the guards of existing behavior that QA announced.

### Verification, round 1

#### 1. Result

**Not verified.** Every automated criterion has a passing test in the real output, but the manual check for AC-25 has not been marked done by the owner. The verify rule needs that mark.

#### 2. Criteria status

Test results used (run by the orchestrator, 2026-11-20): backend `.\mvnw.cmd test` 222 tests, 0 failures (acceptance class 52 of 52); frontend `npm.cmd test` 74 tests, 0 failures (acceptance file 30 of 30); `npm.cmd run lint` exit 0.

The output gives per-class counts only, not individual test names. QA maps the criteria through the test plan. Both acceptance classes ran in full, the same totals as before development, so no test was skipped or dropped.

| AC | Test (from the plan) | Result |
|---|---|---|
| AC-1 | `ac1_noParameters_returnsAllItemsSortedByExpirationDate` | passed |
| AC-2 | `ac2_filterByGiftCard_...`, `ac2_filterByEachOfTheFiveCategories_isAccepted` | passed |
| AC-3 | `ac3_categoryWithNoItems_returns200AndEmptyList` | passed |
| AC-4 | `ac4_activeOnly_doesNotReturnRedeemedItemWithFutureDate` | passed |
| AC-5 | `ac5_activeOnly_doesNotReturnItemThatExpiredYesterday` | passed |
| AC-6 | `ac6_activeOnly_returnsItemThatExpiresToday` | passed |
| AC-7 | `ac7_activeOnly_returnsItemsExpiringIn30And31Days` | passed |
| AC-8 | `ac8_activeOnly_doesNotReturnRedeemedItemThatIsAlsoExpired`, `ac4to8_...` | passed |
| AC-9 | both `ac9_...` tests | passed |
| AC-10 | both `ac10_...` tests | passed |
| AC-11a | parameterized and 3 further `ac11a_...` tests | passed |
| AC-11b | parameterized and 3 further `ac11b_...` tests | passed |
| AC-11c | `ac11c_bothInvalid_returnsOnlyTheCategoryMessage` | passed |
| AC-11d | both `ac11d_...` tests | passed |
| AC-12 | both `ac12_...` tests | passed |
| AC-13 | 4 `ac13_...` tests | passed |
| AC-14 | `ac14_allItemsScreen_showsSixTabsAndTheCheckboxAboveTheTable` | passed |
| AC-15 | `ac15_firstLoad_...` and the fresh-state checks in the AC-26 to AC-31 tests | passed |
| AC-16 | `ac16_selectingACategoryTab_...` and the stale-answer test | passed |
| AC-17 | `ac17_selectingAllAfterACategory_...` | passed |
| AC-18 | both `ac18_...` tests | passed |
| AC-19 | both `ac19_...` tests | passed |
| AC-20 | 3 `ac20_...` tests | passed |
| AC-21 | 4 `ac21_...` tests | passed |
| AC-22 | `ac22_redeemWithCheckboxChecked_...` | passed |
| AC-23 | both `ac23_...` tests | passed |
| AC-24 | both `ac24_...` tests | passed |
| AC-25 | manual check, no automated test | **not done** (the owner has not marked it) |
| AC-26 | `ac26_afterEditingAndSaving_...` | passed |
| AC-27 | `ac27_afterAddingAnItemOfAnotherCategory_...` | passed |
| AC-28 | `ac28_afterOpeningExpiringSoon..._filterIsReset` | passed |
| AC-29 | 3 `ac29_...` tests (back, link, reload) | passed, simulated in jsdom |
| AC-30 | `ac30_clickingTheAllItemsNavLink...` | passed |
| AC-31 | both `ac31_...` tests | passed |

The rest of the output is clean:
- The existing suites, including the updated `ItemControllerTest` and `CorsConfigTest`, all pass.
- Lint exits with code 0.
- No test in the acceptance classes was changed after the red run (that run was accepted in D-0045). The same 52 and 30 tests are green now.

#### 3. Failures

None in the automated suites.

#### 4. Gaps

1. **AC-25 is open.** It is a manual check, so the report is `not verified` until the owner marks it done. The orchestrator's browser run at phone width can support it. It does not replace the owner's mark. Remember the reading approved in D-0035: the checkbox is the label area, at least 44 by 44 px.
2. **Real frontend with real backend is untested by the automated suites.**
   - The frontend acceptance tests use a fake server.
   - The real reload and the real browser back button are only simulated (D-0040).
   - The orchestrator's combined run is the only evidence for these. The owner should see its result before the final decision.
3. **`ItemList` has no unit test.** The planned `components/ItemList.test.jsx` was never created. These behaviours are covered only indirectly:
   - Refetching when `loadItems` changes.
   - Ignoring a late answer.
   - Removing a redeemed row only when `removeRedeemed` is set.
   - A new successful load clearing the old error.

   The acceptance tests cover the stale-answer case (`ac16_aLateAnswer...`) and AC-22. Nothing checks the clearing of the old error. A later change to `ItemList` could break that without any test noticing. QA recommends that the frontend-agent adds the unit test.
4. **The two reported behaviours are not covered.**
   - A filter change makes `loading` true, which clears the 5-second success-message timer, so the timer restarts after the reload. No test checks this. Design section 7 and D-0035 accepted that messages stay when the filter changes. The restart is a small side effect of that choice.
   - A row redeemed while a filter reload is still running has its update dropped when the reload result replaces the list. The server state is correct, but the screen can briefly show a stale row. Nothing tests it. It is a rare timing case. QA recommends that the owner decides whether to accept it or give it a test. It is not a failure of any criterion.
5. **Tests that may assert too little.**
   - AC-6 on the backend checks that the item is returned. The status text "פג בקרוב" is checked only on the frontend (`ac18_anItemThatExpiresToday...`). The two halves together cover it, but nothing joins them end to end. This is the same gap noted in the plan.
   - The percent-encoding case (SD-1) and payload reflection (SD-2) are untested by owner decision (D-0036, D-0037). That is accepted, not a gap.
6. **Time zone.** The server uses Asia/Jerusalem and the browser uses its own zone. All tests use a fixed date, so they do not show the difference near midnight. This was known in Design section 7.

#### 5. Decisions needed

None. The only open item is the owner marking AC-25.

#### 6. LOG lines

LOG: type=verdict | stage=qa-verify | by=qa-agent | summary=Round 1 not verified: all automated criteria pass (backend 222 of 222, acceptance 52 of 52, frontend 74 of 74, acceptance 30 of 30, lint clean) but the AC-25 manual check is not marked done by the owner | options=verified, not verified | outcome=not verified until the owner marks AC-25 done | status=open
LOG: type=finding | stage=qa-verify | by=qa-agent | summary=AC-25 (tabs and checkbox at least 44 by 44 px on a phone) is still a manual check with no owner mark, the orchestrator's browser run at phone width can support it | options=owner marks it done, change the criterion | outcome=waiting for the owner | status=open
LOG: type=finding | stage=qa-verify | by=qa-agent | summary=ItemList has no unit test of its own, so clearing the old error after a successful reload is not tested anywhere, and refetch, stale answer and row removal are covered only by acceptance tests | options=frontend-agent adds ItemList.test.jsx, accept the gap | outcome=recommended to add the test, owner to decide | status=open
LOG: type=finding | stage=qa-verify | by=qa-agent | summary=Two reported frontend side effects are untested: a filter reload restarts the success-message timer, and a row redeemed during a running reload is dropped from the screen though the server state is correct | options=add tests, accept as rare and cosmetic | outcome=owner to decide, no criterion fails | status=open
LOG: type=finding | stage=qa-verify | by=qa-agent | summary=Real reload, real browser back and real frontend with real backend are only simulated in jsdom with a fake server, the orchestrator's combined run is the only evidence | options=combined browser run, new end-to-end dependency | outcome=rely on the combined run, owner to see its result | status=open

#### Combined run in the real app (orchestrator, 2026-11-20)

Real backend (`dev` profile, sample data, 11 items) and real frontend (Vite dev server), driven in the built-in browser. Both servers were stopped afterwards.

**Real API (PowerShell `Invoke-WebRequest`)**
- No parameters: 200, 11 items. `?category=INSURANCE`: 2. `?category=GIFT_CARD&activeOnly=true`: 2. `?activeOnly=true`: 8. `?activeOnly=false`: 11. `?category=RENT`: 1. `/expiring-soon`: 4 (unchanged).
- 400 with the exact spec message and no `fieldErrors`: `category=FOOD`, `gift_card`, an empty `category=`, `category=GIFT_CARD&category=RENT`. 400 with the `activeOnly` message: `activeOnly=maybe`, `TRUE`. Both invalid: the category message.

**SD-1 observed (accepted risk, D-0036).** Sent with raw `curl.exe` so the characters reach the server unchanged: `?category=%ZZ` and `?activeOnly=%` return **HTTP 400 with Spring Boot's default body** `{"timestamp":...,"status":400,"error":"Bad Request","path":"/api/items"}`. So the parameter is not silently ignored and the full list is not returned. The body is not the spec format (no `message`) and shows no stack trace or version. The client falls back to its default error text, as the Design expected. (PowerShell had re-encoded the `%` in the first attempt, so that result was not used.)

**Real UI**
- AC-14, AC-15: the group "סינון לפי קטגוריה" has the six buttons הכל, גיפטקארד, ביטוח, שכירות, טסט לרכב, אחר, with "הכל" pressed and the checkbox unchecked, and all 11 items are shown.
- AC-16, AC-18, AC-19, AC-17: ביטוח gives 2 rows, the checkbox on all items gives the 8 active rows, "הכל" and unchecking give the 11 rows again. The rows match the API results above.
- AC-30: clicking "כל הפריטים" while on the screen keeps the filter.
- AC-24: no tabs and no checkbox on "פג בקרוב".
- AC-28: filter set, "פג בקרוב", then "כל הפריטים": reset (הכל, unchecked, 11 rows).
- AC-29, back button: filter set, "הוספת פריט", browser back: reset.
- AC-29, reload: filter set, then a full page load (a `sessionStorage` marker survived, which proves it was a real reload, not a re-render): reset.
- Not exercised in the real app: AC-26 and AC-27 (saving an edit or an add) and the empty-result text, because the sample data has an item in every category. They are covered by the acceptance tests.

**AC-25 measured at 375 px wide (the `max-width: 600px` rule active, `--tap-target` = 44px)**
- All six tabs are 44 px high, 59.5 to 99.6 px wide. They wrap onto 2 rows.
- The checkbox label (the clickable area, D-0035) is 288.6 by 44 px. The native checkbox square is 13 by 13 px and is not the target (D-0035).
- No horizontal overflow (page width 375). The screenshot looks correct.
- The owner still has to mark AC-25 done.

### Verification, round 2

#### 1. Result

**Verified.** Every `AC-n` has a passing automated test in the real output, except AC-25. AC-25 is a manual check, and the owner marked it done in D-0054. The remaining gaps are either accepted by the owner or covered by the orchestrator's combined run.

QA did not run anything. The results below come from the output the orchestrator pasted.

- **Backend (unchanged since round 1):** `.\mvnw.cmd test` gave BUILD SUCCESS, 222 tests and 0 failures. `ItemsFilterAcceptanceTest` passed 52 of 52.
- **Frontend:** `npm.cmd test` gave 8 files, 84 tests and 0 failures. `src/App.acceptance.test.jsx` passed 30 of 30.
- **Lint:** `npm.cmd run lint` exited with code 0.
- **Change from round 1:** the frontend went from 74 to 84 tests. The extra 10 are exactly the new `ItemList.test.jsx`. The acceptance file keeps its 30 tests, the same count as in round 1 and in the red run, so no acceptance test was dropped, skipped or edited.

#### 2. Criteria status

The output gives counts per class or file, not individual test names. The mapping to criteria comes from the test plan. Both acceptance files ran in full. Every AC from AC-1 to AC-31 (including AC-11a to AC-11d) is `passed`, with the same tests as in the round 1 table above, except:

| AC | Test (from the plan) | Result |
|---|---|---|
| AC-25 | manual check, no automated test | **done** (owner mark, D-0054) |
| AC-29 | 3 `ac29_...` tests (back, link, reload) | passed, simulated in jsdom, and also checked by the orchestrator in the real browser (D-0051) |

**AC-25 evidence.**
- The orchestrator measured the real app at 375 px with the `max-width: 600px` rule active.
- All six tabs are 44 px high and 59.5 to 99.6 px wide, so each is at least 44 by 44.
- The checkbox label is 288.6 by 44 px. This is the reading approved in D-0035, where the target is the label area and not the 13 by 13 px native square.
- The tabs wrap onto 2 rows with no horizontal overflow.
- The measurements were taken by the orchestrator and accepted by the owner. QA did not take them.

**Supporting results.**
- The new `ItemList.test.jsx` (10 tests) passed. It covers refetch on a `loadItems` change, a late answer ignored, the error cleared after a successful reload, and four `removeRedeemed` cases. This closes round 1 gap 3.
- The existing suites, including the updated `ItemControllerTest` and `CorsConfigTest`, all pass.

#### 3. Failures

None.

#### 4. Gaps

**Closed since round 1**
1. AC-25 is marked done by the owner (D-0054), with browser measurements as evidence.
2. `ItemList` now has its own unit test file (D-0055). This includes the "old error cleared after a successful reload" case, which nothing tested before.
3. The combined run in the real app passed (D-0051). It covers the real API results, the 400 messages, the filter, the reset on leaving the screen, on the real back button and on a real page reload, and the controls being absent on expiring-soon.

**Accepted by the owner**
4. Two side effects have no test (D-0056). Both are rare and cosmetic. The server state is correct in both.
   - The success-message timer restarts on a filter change.
   - A row redeemed during a running reload can be dropped from the screen.
5. SD-1 (malformed percent-encoding) and SD-2 (payload reflection) have no tests (D-0036, D-0037). The combined run observed SD-1. The server returns a 400 with Spring's default body, with no stack trace and no `message`, which matches what the Design expected.

**Remaining, not failures, and not blocking `verified`**
6. AC-26 and AC-27 (saving an edit or an add) and the empty-result text were not exercised in the real app, because the sample data has an item in every category. They rest on the acceptance tests, which use a fake server.
7. The frontend acceptance tests use a fake server, so they do not prove the real frontend and backend agree in every case. The combined run covers the main flows.
8. AC-6 ("status is פג בקרוב") is split between the backend test (the item is returned) and the frontend test (the status text). Nothing joins them end to end. The combined run showed 8 active rows in the real app, but it did not check this item by name.
9. The time zone difference between the server (Asia/Jerusalem) and the browser is not visible to tests, because all tests use a fixed date. It was known in Design section 7. It already exists between the status column and "פג בקרוב".

#### 5. Decisions needed

None.

#### 6. LOG lines

LOG: type=verdict | stage=qa-verify | by=qa-agent | summary=Round 2 verified: every automated criterion passes (backend 222 of 222, acceptance 52 of 52, frontend 84 of 84, acceptance 30 of 30, lint exit 0) and the AC-25 manual check is marked done by the owner | options=verified, not verified | outcome=verified | status=decided
LOG: type=finding | stage=qa-verify | by=qa-agent | summary=AC-25 closed: owner marked it done in D-0054 based on orchestrator measurements at 375 px (tabs 44 px high and 59.5 to 99.6 px wide, checkbox label 288.6 by 44 px, no horizontal overflow) | options=owner marks it done, change the criterion | outcome=done | status=decided
LOG: type=finding | stage=qa-verify | by=qa-agent | summary=ItemList.test.jsx now exists with 10 passing tests including clearing the old error after a successful reload, so the round 1 gap is closed | options=add the test, accept the gap | outcome=added and passing | status=decided
LOG: type=finding | stage=qa-verify | by=qa-agent | summary=Two untested side effects (success-message timer restart on a filter change, a row redeemed during a running reload dropped from the screen) stay without tests as accepted by the owner in D-0056 | options=add tests, accept as rare and cosmetic | outcome=accepted by the owner | status=decided
LOG: type=finding | stage=qa-verify | by=qa-agent | summary=Real reload, real back button and real frontend with real backend were checked in the orchestrator's combined run (D-0051), only AC-26, AC-27 and the empty-result text rely on jsdom tests with a fake server alone | options=extend the combined run, rely on acceptance tests | outcome=rely on acceptance tests, noted as a remaining gap | status=decided

## Security PR review         (Security, one subsection per round, each finding with severity and status)

## Retrospective and interview card
