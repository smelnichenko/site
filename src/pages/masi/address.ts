import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { MasiAddressQuery, MasiAddressSuggestion, MasiRowPlace } from '../../services/api';

/** What the address filter keeps in the page's address: `address` its words, the rest what the lists are asked with. */
const KEYS = ['address', 'place', 'postal', 'street', 'near', 'km'] as const;

export interface AddressChoice {
  /** The chosen place in words, "Tartu, Estonia"; empty when none is chosen. */
  words: string;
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

/** "Halle (Saale), Saxony-Anhalt, Germany". */
export function addressWords({ name, where }: MasiAddressSuggestion): string {
  return `${name}, ${where}`;
}

/**
 * The address filter of a masi list (ops plan 115): it lives in the page's address like the list's other filters, so a
 * view can be shared and comes back after a reload.
 */
export function useAddress(): AddressChoice {
  const [params, setParams] = useSearchParams();
  const [words, place, postal, street, near, km] = KEYS.map((key) => params.get(key) ?? '');
  const query = useMemo<MasiAddressQuery>(
    () =>
      km
        ? { near: near || undefined, km }
        : {
            place: place || undefined,
            postal: postal || undefined,
            street: street || undefined,
          },
    [place, postal, street, near, km],
  );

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
    words,
    km,
    query,
    order: (sort) => (km ? sort.replace(/^location,/, 'distance,') : sort),
    choose: (chosen) =>
      change({
        address: chosen && addressWords(chosen),
        place: chosen?.place,
        postal: chosen?.postal,
        street: chosen?.street,
        near: chosen?.near,
        km: null,
      }),
    setKm: (typed, replace) => change({ km: typed }, replace),
  };
}

/** "Tartu, Estonia"; a place with no town is its country. */
export function placeWords({ town, country }: MasiRowPlace): string {
  return town ? `${town}, ${country}` : country;
}

/** "32 km"; to the hundred metres under ten. */
export function kmWords(km: number): string {
  return `${km.toLocaleString('en-GB', { maximumFractionDigits: km < 10 ? 1 : 0 })}\u00a0km`;
}
