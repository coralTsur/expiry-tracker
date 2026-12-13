import { useEffect, useState } from 'react';
import { deleteItem, redeemItem } from '../api/itemsApi';
import { isRedeemedOrExpired } from '../utils/itemStatus';
import ItemTable from './ItemTable';

// How long a success message stays on screen (spec section 9, "הודעות אחרי פעולה").
const SUCCESS_MESSAGE_MS = 5000;

// loadItems: the API function that fetches this screen's list (fetchItems or fetchExpiringSoon).
// removeRedeemed: true on lists that must not show redeemed items, so a redeemed row is removed.
// initialSuccessMessage: a success message to show on mount (after add or edit), or null.
function ItemList({ loadItems, emptyText, removeRedeemed, initialSuccessMessage }) {
  // The last finished load: which loadItems it answered, and the items or the error it produced.
  // Starts with source null, which matches no loadItems, so the first render already shows the loading text.
  const [result, setResult] = useState({ source: null, items: [], error: null });
  const { items, error } = result;
  // Loading is derived, not stored: the result belongs to an older loadItems (or none yet) until the new load answers.
  // This way the effect never calls setState synchronously (a lint rule of eslint-plugin-react-hooks 7).
  const loading = result.source !== loadItems;
  // Errors from redeem/delete. Shown above the table, so the list stays visible.
  const [actionError, setActionError] = useState(null);
  // useState reads the initial value only on mount. The list page mounts fresh after
  // navigate('/'), so it picks up the message, and from then on ItemList owns it.
  const [successMessage, setSuccessMessage] = useState(initialSuccessMessage ?? null);
  // True while a redeem or delete request is running. Disables every action button.
  const [actionPending, setActionPending] = useState(false);

  useEffect(() => {
    // Set by the cleanup below when loadItems changes or the component unmounts.
    // A late answer from an old request is then thrown away, so it cannot replace the newer list.
    let ignore = false;

    // Named load, not loadItems, so it does not hide the loadItems prop.
    async function load() {
      try {
        const data = await loadItems();
        // A successful load replaces the whole result, so an old error disappears too.
        if (!ignore) setResult({ source: loadItems, items: data, error: null });
      } catch (err) {
        if (!ignore) setResult({ source: loadItems, items: [], error: err });
      }
    }

    load();
    return () => {
      ignore = true;
    };
    // ExpiringSoonPage passes a module-level function and AllItemsPage passes a useCallback,
    // so loadItems changes only when the filter changes, and then the list is loaded again.
  }, [loadItems]);

  // Hides a success message after SUCCESS_MESSAGE_MS. Errors get no timer.
  useEffect(() => {
    // Start only after the list has loaded, so a message from add or edit
    // (which arrives while the list is still loading) gets its full 5 seconds on screen.
    if (!successMessage || loading) {
      return;
    }

    const timerId = setTimeout(() => setSuccessMessage(null), SUCCESS_MESSAGE_MS);
    // The cleanup clears the old timer when the message changes (a new message restarts
    // the 5 seconds) and when the component unmounts (screen change). So setState never
    // runs on an unmounted component, and an old timer never hides a newer message.
    // Two messages with the same text also restart the timer: each action first sets the
    // message to null, and the await gives a render in between, so this effect runs again.
    return () => clearTimeout(timerId);
  }, [successMessage, loading]);

  // Changes only the items inside the result. prevResult is the latest result, even after an await.
  function updateItems(change) {
    setResult((prevResult) => ({ ...prevResult, items: change(prevResult.items) }));
  }

  async function handleRedeem(item) {
    setActionError(null);
    setSuccessMessage(null);
    setActionPending(true);
    try {
      const updatedItem = await redeemItem(item.id);
      // Functional updates: after the await, the items from this render may be stale.
      // The row is removed only when the list hides this kind of item: always on the "פג בקרוב" list,
      // and on the all-items list only while the checkbox is checked. A redeemed item is always hidden by it.
      if (removeRedeemed && isRedeemedOrExpired(updatedItem)) {
        updateItems((prevItems) => prevItems.filter((i) => i.id !== updatedItem.id));
      } else {
        updateItems((prevItems) =>
          prevItems.map((i) => (i.id === updatedItem.id ? updatedItem : i)),
        );
      }
      setSuccessMessage(`הפריט "${item.name}" סומן כמומש`);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setActionPending(false);
    }
  }

  async function handleDelete(item) {
    if (!window.confirm(`למחוק את "${item.name}"?`)) {
      return;
    }

    // Cleared only after the confirm, so Cancel leaves the current message as it is.
    setActionError(null);
    setSuccessMessage(null);
    setActionPending(true);
    try {
      await deleteItem(item.id);
      updateItems((prevItems) => prevItems.filter((i) => i.id !== item.id));
      setSuccessMessage(`הפריט "${item.name}" נמחק`);
    } catch (err) {
      // 404: the item is already gone on the server, so remove the row as well.
      if (err.status === 404) {
        updateItems((prevItems) => prevItems.filter((i) => i.id !== item.id));
      }
      setActionError(err.message);
    } finally {
      setActionPending(false);
    }
  }

  if (loading) {
    return <p className="loading" role="status">טוען פריטים...</p>;
  }

  if (error) {
    return <p className="alert" role="alert">{error.message}</p>;
  }

  return (
    <>
      {actionError && <p className="alert" role="alert">{actionError}</p>}
      {/* Always mounted, so screen readers announce the text when it appears inside. */}
      <div role="status">
        {successMessage && <p className="success">{successMessage}</p>}
      </div>
      {items.length === 0 ? (
        <p className="empty-state">{emptyText}</p>
      ) : (
        <ItemTable
          items={items}
          onRedeem={handleRedeem}
          onDelete={handleDelete}
          actionPending={actionPending}
        />
      )}
    </>
  );
}

export default ItemList;
