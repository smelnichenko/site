import { Fragment } from 'react';
import type { MasiRowPlace } from '../../services/api';
import { kmWords, placeWords } from './address';

/**
 * The Location column of the jobs, the companies and the people: each place's town and country on a line of its own,
 * with how far it is when the list was asked around a place. `otherwise`: what the row says when it names no place;
 * `after`: what stands after the last one (a job's "remote").
 */
export default function RowPlaces({
  places,
  otherwise,
  after,
}: Readonly<{
  places: MasiRowPlace[] | null | undefined;
  otherwise?: string | null;
  after?: string;
}>) {
  const lines = places?.length
    ? places.map((p) => [placeWords(p), ...(p.km == null ? [] : [kmWords(p.km)])])
    : [otherwise ? [otherwise] : []];
  if (after) lines[lines.length - 1].push(after);
  return lines.map(([first, ...rest]) => (
    <div key={first ?? ''}>
      {first}
      {rest.map((part) => (
        <Fragment key={part}>
          {'\u00a0· '}
          <span className="masi-whole">{part}</span>
        </Fragment>
      ))}
    </div>
  ));
}
