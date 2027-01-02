import { useState } from 'react';

/**
 * Where around the chosen place a list looks: in it, or within the km typed - applied as they are typed. A text box: a
 * browser's number box drops the comma many write ("12,5" becomes 125).
 */
export default function AddressDistance({
  km,
  onChange,
}: Readonly<{ km: string; onChange: (km: string, replace?: boolean) => void }>) {
  const [within, setWithin] = useState(km !== '');
  const [typed, setTyped] = useState(km);
  // a distance the page's address changes (back, a link) is shown in place of what was typed
  const [seen, setSeen] = useState(km);
  if (km !== seen) {
    setSeen(km);
    setTyped(km);
    if (km) setWithin(true);
  }
  return (
    <div className="masi-distance">
      <select
        aria-label="How far"
        value={within ? 'within' : 'in'}
        onChange={(e) => {
          setWithin(e.target.value === 'within');
          if (e.target.value === 'in' && km) onChange('');
        }}
      >
        <option value="in">in this place</option>
        <option value="within">within</option>
      </select>
      {within && (
        <label>
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            className="masi-km"
            aria-label="Distance in km"
            value={typed}
            onChange={(e) => {
              setTyped(e.target.value);
              onChange(e.target.value, typed !== ''); // one step back for a distance, not one per digit
            }}
          />{' '}
          km
        </label>
      )}
    </div>
  );
}
