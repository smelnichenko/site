import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import type { MasiRowPlace } from '../../services/api';
import RowPlaces from './RowPlaces';

const tartu: MasiRowPlace = { town: 'Tartu linn', country: 'Estonia', km: null };
const berlin: MasiRowPlace = { town: 'Berlin', country: 'Germany', km: null };

/** The cell's lines, a no-break space read as a space. */
function linesOf(element: React.ReactElement): string[] {
  const { container } = render(element);
  return [...container.children].map((line) => line.textContent.replaceAll('\u00a0', ' '));
}

describe('RowPlaces', () => {
  it('each town with its country on a line of its own; a country alone where the address names no town', () => {
    expect(
      linesOf(<RowPlaces places={[tartu, { town: null, country: 'Germany', km: null }]} />),
    ).toEqual(['Tartu linn, Estonia', 'Germany']);
  });

  it('how far each is, to the hundred metres under ten km', () => {
    expect(
      linesOf(
        <RowPlaces
          places={[
            { ...tartu, km: 0 },
            { ...tartu, town: 'Elva linn', km: 9.44 },
            { ...berlin, km: 1034.6 },
          ]}
        />,
      ),
    ).toEqual([
      'Tartu linn, Estonia · 0 km',
      'Elva linn, Estonia · 9.4 km',
      'Berlin, Germany · 1,035 km',
    ]);
  });

  it('a job’s "remote" after its last place, once', () => {
    expect(linesOf(<RowPlaces places={[berlin, tartu]} after="hybrid" />)).toEqual([
      'Berlin, Germany',
      'Tartu linn, Estonia · hybrid',
    ]);
  });

  it.each([[undefined], [null], [[]]])('no place (%j): what the row says otherwise', (places) => {
    expect(linesOf(<RowPlaces places={places} otherwise="Europe" after="remote" />)).toEqual([
      'Europe · remote',
    ]);
    expect(linesOf(<RowPlaces places={places} otherwise={null} after="remote" />)).toEqual([
      'remote',
    ]);
    expect(linesOf(<RowPlaces places={places} />)).toEqual(['']);
  });
});
