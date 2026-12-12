import { describe, it, expect, vi, beforeEach } from 'vitest';
import { firstPictures } from './firstPictures';

vi.mock('../../services/api', () => ({
  fetchMasiContactPictures: vi.fn(),
  fetchMasiContactPictureBlob: vi.fn(),
}));

const api = await import('../../services/api');

const row = (id: number) =>
  ({ id }) as Awaited<ReturnType<typeof api.fetchMasiContactPictures>>[number];

beforeEach(() => {
  vi.mocked(api.fetchMasiContactPictures).mockReset();
  vi.mocked(api.fetchMasiContactPictureBlob).mockReset();
  URL.createObjectURL = vi.fn((blob: Blob | MediaSource) => `blob:${(blob as Blob).size}`);
});

describe('firstPictures', () => {
  it("each contact's first picture, keyed by the contact", async () => {
    vi.mocked(api.fetchMasiContactPictures).mockImplementation((contactId) =>
      Promise.resolve([row(contactId * 10), row(contactId * 10 + 1)]),
    );
    vi.mocked(api.fetchMasiContactPictureBlob).mockImplementation((_contactId, pictureId) =>
      Promise.resolve(new Blob(['x'.repeat(pictureId)])),
    );
    const urls = await firstPictures([1, 2], new AbortController().signal);
    expect([...urls]).toEqual([
      [1, 'blob:10'],
      [2, 'blob:20'],
    ]);
    expect(api.fetchMasiContactPictureBlob).toHaveBeenCalledTimes(2);
  });

  it("asks one contact at a time: the next contact's list waits for the one before", async () => {
    let releaseFirst: (rows: ReturnType<typeof row>[]) => void = () => {};
    vi.mocked(api.fetchMasiContactPictures).mockImplementation((contactId) =>
      contactId === 1 ? new Promise((resolve) => (releaseFirst = resolve)) : Promise.resolve([]),
    );
    const done = firstPictures([1, 2], new AbortController().signal);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(vi.mocked(api.fetchMasiContactPictures).mock.calls.map((c) => c[0])).toEqual([1]);
    releaseFirst([]);
    await done;
    expect(vi.mocked(api.fetchMasiContactPictures).mock.calls.map((c) => c[0])).toEqual([1, 2]);
  });

  it('a contact named twice is asked once', async () => {
    vi.mocked(api.fetchMasiContactPictures).mockResolvedValue([]);
    await firstPictures([7, 7, 8, 7], new AbortController().signal);
    expect(vi.mocked(api.fetchMasiContactPictures).mock.calls.map((c) => c[0])).toEqual([7, 8]);
  });

  it('a contact with no picture, or whose picture fails, is left out and the others kept', async () => {
    vi.mocked(api.fetchMasiContactPictures).mockImplementation((contactId) => {
      if (contactId === 1) return Promise.resolve([]);
      if (contactId === 2) return Promise.reject(new Error('down'));
      return Promise.resolve([row(30)]);
    });
    vi.mocked(api.fetchMasiContactPictureBlob).mockResolvedValue(new Blob(['abc']));
    const urls = await firstPictures([1, 2, 3], new AbortController().signal);
    expect([...urls]).toEqual([[3, 'blob:3']]);
  });

  it('passes the signal to every request', async () => {
    const signal = new AbortController().signal;
    vi.mocked(api.fetchMasiContactPictures).mockResolvedValue([row(5)]);
    vi.mocked(api.fetchMasiContactPictureBlob).mockResolvedValue(new Blob(['a']));
    await firstPictures([4], signal);
    expect(api.fetchMasiContactPictures).toHaveBeenCalledWith(4, signal);
    expect(api.fetchMasiContactPictureBlob).toHaveBeenCalledWith(4, 5, signal);
  });
});
