import { useCallback, useState } from 'react';
import { useLocation } from 'react-router';
import { fetchItems } from '../api/itemsApi';
import ItemFilters from '../components/ItemFilters';
import ItemList from '../components/ItemList';

function AllItemsPage() {
  const location = useLocation();
  // Read here and not in ItemList: only "/" receives a message from add and edit,
  // and ItemList stays unaware of routing.
  const initialSuccessMessage = location.state?.message ?? null;

  // The filter lives here, in plain state. This page is mounted only while the route is "/",
  // so every arrival starts with these initial values (spec section 9) and no reset code is needed.
  const [category, setCategory] = useState(null);
  const [activeOnly, setActiveOnly] = useState(false);

  // A new function only when the filter changes. ItemList reloads whenever it gets a new loadItems.
  const loadItems = useCallback(() => fetchItems({ category, activeOnly }), [category, activeOnly]);

  const filterActive = category !== null || activeOnly;

  return (
    <>
      {/* React 19 moves <title> into <head> automatically. */}
      <title>כל הפריטים | מעקב אחרי פריטים עם תוקף</title>
      <h1>כל הפריטים</h1>
      <ItemFilters
        category={category}
        activeOnly={activeOnly}
        onCategoryChange={setCategory}
        onActiveOnlyChange={setActiveOnly}
      />
      <ItemList
        loadItems={loadItems}
        emptyText={filterActive ? 'אין פריטים שמתאימים לסינון.' : 'אין עדיין פריטים.'}
        removeRedeemed={activeOnly}
        initialSuccessMessage={initialSuccessMessage}
      />
    </>
  );
}

export default AllItemsPage;
