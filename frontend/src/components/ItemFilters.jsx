import { CATEGORY_LABELS } from '../utils/categoryLabels';
import './ItemFilters.css';

// Controlled component: it shows the values it receives and reports changes upward.
// The state lives in AllItemsPage, so the page can use it to load the list.
// category: a category name, or null for "הכל". activeOnly: true when the checkbox is checked.
function ItemFilters({ category, activeOnly, onCategoryChange, onActiveOnlyChange }) {
  return (
    <div className="item-filters">
      {/* Toggle buttons, not role="tab": there is no tab panel, the table is the same one for every choice. */}
      <div role="group" aria-label="סינון לפי קטגוריה" className="item-filters-tabs">
        <button
          type="button"
          aria-pressed={category === null}
          className="item-filters-tab"
          onClick={() => onCategoryChange(null)}
        >
          הכל
        </button>
        {Object.entries(CATEGORY_LABELS).map(([categoryName, label]) => (
          <button
            key={categoryName}
            type="button"
            aria-pressed={category === categoryName}
            className="item-filters-tab"
            onClick={() => onCategoryChange(categoryName)}
          >
            {label}
          </button>
        ))}
      </div>
      <label className="item-filters-checkbox">
        <input
          type="checkbox"
          checked={activeOnly}
          onChange={(event) => onActiveOnlyChange(event.target.checked)}
        />
        הסתר פריטים שמומשו או שפג תוקפם
      </label>
    </div>
  );
}

export default ItemFilters;
