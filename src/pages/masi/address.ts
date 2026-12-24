import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { MasiAddressQuery, MasiAddressSuggestion, MasiRowPlace } from '../../services/api';

/** What the address filter keeps in the page's address: `address` its words, the rest what the lists are asked with. */
const KEYS = ['address', 'place', 'postal', 'street', 'house', 'near', 'km'] as const;

export interface AddressChoice {
  /** The chosen place in words, "Tartu linn, Tartu maakond, Estonia"; empty when none is chosen. */
  words: string;
  /** Whether a distance of it can be asked: masi holds a point of it. */
  measurable: boolean;
  /** How far around it, in km as typed; empty: in the place itself. */
  km: string;
  /** What the list is asked for. */
  query: MasiAddressQuery;
  /** The list's order: the Location column's is by the distance while one is chosen. */
  order: (sort: string) => string;
  choose: (chosen: MasiAddressSuggestion | null) => void;
  /** `replace`: in place of the last one in the browser's history, not a step of its own. */
  setKm: (km: string, replace?: boolean) => void;
}

/** "Halle, Holzminden, Germany"; a country is its name alone. */
export function addressWords({ name, where }: MasiAddressSuggestion): string {
  return where ? `${name}, ${where}` : name;
}

/**
 * The address filter of a masi list (ops plan 115): it lives in the page's address like the list's other filters, so a
 * view can be shared and comes back after a reload.
 */
export function useAddress(): AddressChoice {
  const [params, setParams] = useSearchParams();
  const [words, place, postal, street, house, near, km] = KEYS.map((key) => params.get(key) ?? '');
  const asked = km.trim().replace(',', '.'); // "12,5" is twelve and a half; anything else goes to masi as typed
  const query = useMemo<MasiAddressQuery>(() => {
    if (!asked) {
      return {
        place: place || undefined,
        postal: postal || undefined,
        street: street || undefined,
        house: house || undefined,
        // a link written by hand may hold nothing else: masi then says what it lacks
        near: place || postal || street || house ? undefined : near || undefined,
      };
    }
    // a place is measured from its edge, by its id; a postcode, a street or a house - a village's may be in no street -
    // has no edge: from its point
    return postal || street || house || !place
      ? { near: near || undefined, km: asked }
      : { place, km: asked };
  }, [place, postal, street, house, near, asked]);

  function change(values: Partial<Record<(typeof KEYS)[number], string | null>>, replace = false) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    next.delete('page'); // a new filter starts at the first page
    setParams(next, { replace });
  }

  return {
    // a link written by hand may hold no words, but a place's id or name, or an address: the filter is on, so it shows
    words: words || place || near || [street, house, postal].filter(Boolean).join(' '),
    measurable: near !== '' || km !== '',
    km,
    query,
    order: (sort) => (asked ? sort.replace(/^location,/, 'distance,') : sort),
    choose: (chosen) =>
      change({
        address: chosen && addressWords(chosen),
        place: chosen?.place,
        // a whole address is its place, street and house: a posting may carry an older postcode than its register
        postal: chosen?.house ? null : chosen?.postal,
        street: chosen?.street,
        house: chosen?.house,
        near: chosen?.near,
        km: null,
      }),
    setKm: (typed, replace) => change({ km: typed }, replace),
  };
}

/** What a list and the field say in the place of their results while masi's search index is down. */
export const SEARCH_DOWN = 'Search by place is not available now.';

/** Whether masi refused because its search index is down (503): only what asks by address needs it. */
export function isSearchDown(e: unknown): boolean {
  return e instanceof Error && 'status' in e && e.status === 503;
}

/** Whether a list was asked by address, and could not be: its line stands where the results would. */
export function isListDown(e: unknown, asked: MasiAddressQuery): boolean {
  return isSearchDown(e) && Object.values(asked).some(Boolean);
}

/** "Tartu linn, Estonia"; an address with no town is its country. */
export function placeWords({ town, country }: MasiRowPlace): string {
  return town ? `${town}, ${country}` : country;
}

/** "32 km"; to the hundred metres under ten. */
export function kmWords(km: number): string {
  return `${km.toLocaleString('en-GB', { maximumFractionDigits: km < 10 ? 1 : 0 })}\u00a0km`;
}
