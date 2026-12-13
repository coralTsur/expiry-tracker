import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchItems } from './itemsApi';
import { API_BASE_URL } from './config';

// This file tests the api module itself, so here (and only here) the global fetch is replaced.
beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => [] }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// The address that fetchItems asked for, without the server part.
function requestedPath() {
  return fetch.mock.calls[0][0].replace(API_BASE_URL, '');
}

describe('fetchItems query building', () => {
  test('without a filter it asks for the plain list', async () => {
    await fetchItems();

    expect(requestedPath()).toBe('/api/items');
  });

  test('category null and activeOnly false send no parameters', async () => {
    await fetchItems({ category: null, activeOnly: false });

    expect(requestedPath()).toBe('/api/items');
  });

  test('a category is sent as the category parameter', async () => {
    await fetchItems({ category: 'GIFT_CARD', activeOnly: false });

    expect(requestedPath()).toBe('/api/items?category=GIFT_CARD');
  });

  test('activeOnly true is sent as activeOnly=true', async () => {
    await fetchItems({ category: null, activeOnly: true });

    expect(requestedPath()).toBe('/api/items?activeOnly=true');
  });

  test('both filters are sent together', async () => {
    await fetchItems({ category: 'INSURANCE', activeOnly: true });

    expect(requestedPath()).toBe('/api/items?category=INSURANCE&activeOnly=true');
  });
});
