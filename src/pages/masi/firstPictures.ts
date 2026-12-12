import { fetchMasiContactPictureBlob, fetchMasiContactPictures } from '../../services/api';

/**
 * Each contact's first picture, as an object URL, keyed by the contact. The contacts are asked one after another, never
 * at once - a page of people is one request at a time to masi, as it was when this was a loop. A contact asked once is
 * not asked again, and one with no picture, or whose picture fails, is left out: no reason to fail the page.
 * The bytes come as blobs - an <img> cannot send the token.
 */
export function firstPictures(
  contactIds: readonly number[],
  signal: AbortSignal,
): Promise<Map<number, string>> {
  const urls = new Map<number, string>();

  async function addFirst(contactId: number) {
    try {
      const rows = await fetchMasiContactPictures(contactId, signal);
      if (rows.length > 0) {
        const blob = await fetchMasiContactPictureBlob(contactId, rows[0].id, signal);
        urls.set(contactId, URL.createObjectURL(blob));
      }
    } catch {
      // one contact without a picture is no reason to fail the page
    }
  }

  // in turn: each contact's requests start when the one before has finished
  return [...new Set(contactIds)]
    .reduce<Promise<void>>(
      (before, contactId) => before.then(() => addFirst(contactId)),
      Promise.resolve(),
    )
    .then(() => urls);
}
