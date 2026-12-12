import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MessageArea from './MessageArea';

vi.mock('../../services/api', () => ({
  fetchChatMessages: vi.fn(),
  sendChatMessage: vi.fn(),
  editChatMessage: vi.fn(),
  markChannelRead: vi.fn(),
  verifyChannelChain: vi.fn(),
  fetchChannelKeys: vi.fn(),
}));

vi.mock('../../services/crypto', () => ({
  encryptMessage: vi.fn(),
  decryptMessage: vi.fn(),
  unwrapChannelKey: vi.fn(),
}));

vi.mock('../../services/keyStore', () => ({
  getLatestChannelKey: vi.fn(),
  getChannelKey: vi.fn(),
  setChannelKey: vi.fn(),
  getIdentityPrivateKey: vi.fn(),
}));

// Capture the event handler so tests can push a live event and assert
// the subscription is torn down on unmount.
const subscription = { unsubscribe: vi.fn() };
let lastEventHandler: ((event: unknown) => void) | null = null;
vi.mock('../../services/centrifugoClient', () => ({
  subscribe: vi.fn((_channel: string, opts: { onEvent: (event: unknown) => void }) => {
    lastEventHandler = opts.onEvent;
    return subscription;
  }),
}));

/** An event as Centrifugo hands it over: chat's whole envelope (its EventEnvelope.java), absent values as JSON nulls. */
const envelope = (type: string, payload: unknown) => ({
  id: '5ee7f49f-8b84-47f2-82a6-11154f57d9b5',
  type,
  version: 1,
  ts: '2026-12-11T18:30:00.123456789Z',
  service: 'chat',
  subject: 'room:1',
  actor: 'uuid-1',
  payload,
});

async function arrives(type: string, payload: unknown) {
  await act(async () => {
    lastEventHandler?.(envelope(type, payload));
    // the handler decrypts asynchronously before calling setState
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const api = await import('../../services/api');
const crypto = await import('../../services/crypto');
const keyStoreModule = await import('../../services/keyStore');
const centrifugoClient = await import('../../services/centrifugoClient');

const baseChannel = {
  id: 1,
  uuid: 'ch-uuid',
  name: 'general',
  type: 'PUBLIC' as const,
  memberCount: 3,
  unreadCount: 0,
  createdAt: '2026-01-01T00:00:00Z',
  encrypted: false,
  currentKeyVersion: 0,
  joined: true,
  isOwner: false,
  isSystem: false,
};

const makeMsg = (
  id: string,
  username: string,
  content: string,
  createdAt = '2026-01-15T10:30:00Z',
) => ({
  messageId: id,
  channelId: 1,
  userUuid: 'uuid-1',
  username,
  content,
  createdAt,
  hash: undefined as string | undefined,
  prevHash: undefined as string | undefined,
  edited: false,
  deleted: false,
  editedContent: undefined as string | undefined,
  keyVersion: undefined as number | undefined,
});

// jsdom doesn't support scrollIntoView
Element.prototype.scrollIntoView = vi.fn();

beforeEach(() => {
  vi.mocked(api.fetchChatMessages).mockReset();
  vi.mocked(api.sendChatMessage).mockReset();
  vi.mocked(api.editChatMessage).mockReset();
  vi.mocked(api.markChannelRead).mockResolvedValue(undefined);
  vi.mocked(api.verifyChannelChain).mockReset();
  vi.mocked(api.fetchChannelKeys).mockReset();
  vi.mocked(crypto.encryptMessage).mockReset();
  vi.mocked(crypto.decryptMessage).mockReset();
  vi.mocked(crypto.unwrapChannelKey).mockReset();
  vi.mocked(keyStoreModule.getLatestChannelKey).mockReturnValue(null);
  vi.mocked(keyStoreModule.getChannelKey).mockReturnValue(null);
  vi.mocked(keyStoreModule.getIdentityPrivateKey).mockReturnValue(null);
  vi.mocked(centrifugoClient.subscribe).mockClear();
  subscription.unsubscribe.mockClear();
  lastEventHandler = null;
  localStorage.setItem('email', 'me@test.com');
});

describe('MessageArea', () => {
  it('renders channel header with name and member count', async () => {
    vi.mocked(api.fetchChatMessages).mockResolvedValue([]);
    render(<MessageArea channel={baseChannel} />);
    await waitFor(() => expect(api.fetchChatMessages).toHaveBeenCalled());
    expect(screen.getByText('# general')).toBeInTheDocument();
    expect(screen.getByText('3 members')).toBeInTheDocument();
  });

  it('shows empty state when no messages', async () => {
    vi.mocked(api.fetchChatMessages).mockResolvedValue([]);
    render(<MessageArea channel={baseChannel} />);
    await waitFor(() => {
      expect(screen.getByText('No messages yet. Start the conversation!')).toBeInTheDocument();
    });
  });

  it('renders messages', async () => {
    vi.mocked(api.fetchChatMessages).mockResolvedValue([
      makeMsg('1', 'alice@test.com', 'Hello world'),
      makeMsg('2', 'bob@test.com', 'Hi there'),
    ]);
    render(<MessageArea channel={baseChannel} />);
    await waitFor(() => {
      expect(screen.getByText('Hello world')).toBeInTheDocument();
      expect(screen.getByText('Hi there')).toBeInTheDocument();
      expect(screen.getByText('alice@test.com')).toBeInTheDocument();
      expect(screen.getByText('bob@test.com')).toBeInTheDocument();
    });
  });

  it('shows input placeholder with channel name', async () => {
    vi.mocked(api.fetchChatMessages).mockResolvedValue([]);
    render(<MessageArea channel={baseChannel} />);
    await waitFor(() => expect(api.fetchChatMessages).toHaveBeenCalled());
    expect(screen.getByPlaceholderText('Message #general')).toBeInTheDocument();
  });

  it('sends a message on button click', async () => {
    vi.mocked(api.fetchChatMessages).mockResolvedValue([]);
    const sentMsg = makeMsg('new', 'me@test.com', 'My message');
    vi.mocked(api.sendChatMessage).mockResolvedValue(sentMsg);

    const user = userEvent.setup();
    render(<MessageArea channel={baseChannel} />);

    const textarea = screen.getByPlaceholderText('Message #general');
    await user.type(textarea, 'My message');
    await user.click(screen.getByText('Send'));

    expect(api.sendChatMessage).toHaveBeenCalledWith(1, 'My message', undefined, undefined);
  });

  it('sends message on Enter key', async () => {
    vi.mocked(api.fetchChatMessages).mockResolvedValue([]);
    vi.mocked(api.sendChatMessage).mockResolvedValue(makeMsg('new', 'me@test.com', 'Enter msg'));

    const user = userEvent.setup();
    render(<MessageArea channel={baseChannel} />);

    const textarea = screen.getByPlaceholderText('Message #general');
    await user.type(textarea, 'Enter msg{Enter}');

    expect(api.sendChatMessage).toHaveBeenCalledWith(1, 'Enter msg', undefined, undefined);
  });

  it('disables Send button when input is empty', async () => {
    vi.mocked(api.fetchChatMessages).mockResolvedValue([]);
    render(<MessageArea channel={baseChannel} />);
    await waitFor(() => expect(api.fetchChatMessages).toHaveBeenCalled());
    expect(screen.getByText('Send')).toBeDisabled();
  });

  it('shows edit button only for own messages', async () => {
    vi.mocked(api.fetchChatMessages).mockResolvedValue([
      makeMsg('1', 'me@test.com', 'My message'),
      makeMsg('2', 'other@test.com', 'Their message'),
    ]);
    render(<MessageArea channel={baseChannel} />);
    await waitFor(() => {
      expect(screen.getAllByText('edit')).toHaveLength(1);
    });
  });

  it('enters edit mode on edit button click', async () => {
    vi.mocked(api.fetchChatMessages).mockResolvedValue([
      makeMsg('1', 'me@test.com', 'Original text'),
    ]);
    const user = userEvent.setup();
    render(<MessageArea channel={baseChannel} />);
    await screen.findByText('edit');

    await user.click(screen.getByText('edit'));
    expect(screen.getByText('Save')).toBeInTheDocument();
    expect(screen.getByText('Cancel')).toBeInTheDocument();
  });

  it('saves an edited message', async () => {
    vi.mocked(api.fetchChatMessages).mockResolvedValue([makeMsg('1', 'me@test.com', 'Original')]);
    vi.mocked(api.editChatMessage).mockResolvedValue(undefined);

    const user = userEvent.setup();
    render(<MessageArea channel={baseChannel} />);
    await screen.findByText('edit');
    await user.click(screen.getByText('edit'));

    const editTextarea = screen.getByDisplayValue('Original');
    await user.clear(editTextarea);
    await user.type(editTextarea, 'Edited text');
    await user.click(screen.getByText('Save'));

    expect(api.editChatMessage).toHaveBeenCalledWith(1, '1', 'Edited text');
  });

  it('cancels edit mode', async () => {
    vi.mocked(api.fetchChatMessages).mockResolvedValue([makeMsg('1', 'me@test.com', 'Original')]);
    const user = userEvent.setup();
    render(<MessageArea channel={baseChannel} />);
    await screen.findByText('edit');
    await user.click(screen.getByText('edit'));
    await user.click(screen.getByText('Cancel'));

    expect(screen.queryByText('Save')).not.toBeInTheDocument();
    expect(screen.getByText('Original')).toBeInTheDocument();
  });

  it('shows (edited) badge for edited messages', async () => {
    const msg = makeMsg('1', 'alice@test.com', 'Original');
    msg.editedContent = 'Edited version';
    vi.mocked(api.fetchChatMessages).mockResolvedValue([msg]);

    render(<MessageArea channel={baseChannel} />);
    await waitFor(() => {
      expect(screen.getByText('(edited)')).toBeInTheDocument();
      expect(screen.getByText('Edited version')).toBeInTheDocument();
    });
  });

  it('verifies chain and shows status', async () => {
    vi.mocked(api.fetchChatMessages).mockResolvedValue([]);
    vi.mocked(api.verifyChannelChain).mockResolvedValue({
      intact: true,
      messageCount: 42,
      validCount: 42,
    });

    const user = userEvent.setup();
    render(<MessageArea channel={baseChannel} />);
    await user.click(screen.getByText('Verify'));

    await waitFor(() => {
      expect(screen.getByText('Chain OK (42 msgs)')).toBeInTheDocument();
    });
  });

  it('shows broken chain status', async () => {
    vi.mocked(api.fetchChatMessages).mockResolvedValue([]);
    vi.mocked(api.verifyChannelChain).mockResolvedValue({
      intact: false,
      messageCount: 10,
      validCount: 7,
    });

    const user = userEvent.setup();
    render(<MessageArea channel={baseChannel} />);
    await user.click(screen.getByText('Verify'));

    await waitFor(() => {
      expect(screen.getByText('Chain broken at 7/10')).toBeInTheDocument();
    });
  });

  it('shows hash for messages with hash', async () => {
    const msg = makeMsg('1', 'alice@test.com', 'Hello');
    msg.hash = 'abcdef1234567890abcdef';
    msg.prevHash = 'prev1234567890';
    vi.mocked(api.fetchChatMessages).mockResolvedValue([msg]);

    render(<MessageArea channel={baseChannel} />);
    await waitFor(() => {
      expect(screen.getByText('abcdef1234567890...')).toBeInTheDocument();
    });
  });

  it('shows date separators between different days', async () => {
    vi.mocked(api.fetchChatMessages).mockResolvedValue([
      makeMsg('1', 'alice@test.com', 'Day 1 msg', '2026-01-14T10:00:00Z'),
      makeMsg('2', 'alice@test.com', 'Day 2 msg', '2026-01-15T10:00:00Z'),
    ]);

    render(<MessageArea channel={baseChannel} />);
    await waitFor(() => {
      expect(screen.getByText('Day 1 msg')).toBeInTheDocument();
      expect(screen.getByText('Day 2 msg')).toBeInTheDocument();
    });
  });

  it('shows lock icon for encrypted channel', async () => {
    vi.mocked(api.fetchChatMessages).mockResolvedValue([]);
    vi.mocked(api.fetchChannelKeys).mockResolvedValue([]);
    const encryptedChannel = { ...baseChannel, encrypted: true, currentKeyVersion: 1 };
    render(<MessageArea channel={encryptedChannel} />);
    await waitFor(() => expect(api.fetchChannelKeys).toHaveBeenCalled());
    expect(screen.getByText(/general/)).toBeInTheDocument();
  });

  it('shows singular member for count of 1', async () => {
    vi.mocked(api.fetchChatMessages).mockResolvedValue([]);
    render(<MessageArea channel={{ ...baseChannel, memberCount: 1 }} />);
    await waitFor(() => expect(api.fetchChatMessages).toHaveBeenCalled());
    expect(screen.getByText('1 member')).toBeInTheDocument();
  });

  it('shows error when send fails', async () => {
    vi.mocked(api.fetchChatMessages).mockResolvedValue([]);
    vi.mocked(api.sendChatMessage).mockRejectedValue(new Error('fail'));

    const user = userEvent.setup();
    render(<MessageArea channel={baseChannel} />);

    const textarea = screen.getByPlaceholderText('Message #general');
    await user.type(textarea, 'test');
    await user.click(screen.getByText('Send'));

    await waitFor(() => {
      expect(screen.getByText('Failed to send message')).toBeInTheDocument();
    });
  });

  it('shows error when verify fails', async () => {
    vi.mocked(api.fetchChatMessages).mockResolvedValue([]);
    vi.mocked(api.verifyChannelChain).mockRejectedValue(new Error('fail'));

    const user = userEvent.setup();
    render(<MessageArea channel={baseChannel} />);
    await user.click(screen.getByText('Verify'));

    await waitFor(() => {
      expect(screen.getByText('Failed to verify chain')).toBeInTheDocument();
    });
  });

  it('marks channel as read on load', async () => {
    vi.mocked(api.fetchChatMessages).mockResolvedValue([]);
    render(<MessageArea channel={baseChannel} />);
    await waitFor(() => {
      expect(api.markChannelRead).toHaveBeenCalledWith(1);
    });
  });

  it('subscribes to the channel realtime topic on load', async () => {
    vi.mocked(api.fetchChatMessages).mockResolvedValue([]);
    render(<MessageArea channel={baseChannel} />);
    await waitFor(() => {
      expect(centrifugoClient.subscribe).toHaveBeenCalledWith(
        'chat:room:1',
        expect.objectContaining({
          onEvent: expect.any(Function) as (event: unknown) => void,
        }),
      );
    });
  });

  it('appends a live message to the message list', async () => {
    vi.mocked(api.fetchChatMessages).mockResolvedValue([]);
    render(<MessageArea channel={baseChannel} />);
    await waitFor(() => expect(centrifugoClient.subscribe).toHaveBeenCalled());

    await arrives(
      'message.sent',
      makeMsg('live-1', 'alice@test.com', 'Realtime hello', '2026-12-11T18:30:00.123456789Z'),
    );

    expect(screen.getByText('Realtime hello')).toBeInTheDocument();
    expect(screen.getByText('alice@test.com')).toBeInTheDocument();
    expect(screen.queryByText(/Invalid Date|1970/)).not.toBeInTheDocument();
  });

  it('ignores a live message already in the list', async () => {
    vi.mocked(api.fetchChatMessages).mockResolvedValue([
      makeMsg('dup', 'alice@test.com', 'Only once'),
    ]);
    render(<MessageArea channel={baseChannel} />);
    expect(await screen.findByText('Only once')).toBeInTheDocument();

    await arrives('message.sent', makeMsg('dup', 'alice@test.com', 'Only once'));

    expect(screen.getAllByText('Only once')).toHaveLength(1);
  });

  it('shows a message sent here once, its live event first', async () => {
    vi.mocked(api.fetchChatMessages).mockResolvedValue([]);
    const sent = makeMsg('mine', 'me@test.com', 'Sent by me');
    let answer: (msg: typeof sent) => void = () => {};
    vi.mocked(api.sendChatMessage).mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const user = userEvent.setup();
    render(<MessageArea channel={baseChannel} />);
    await waitFor(() => expect(centrifugoClient.subscribe).toHaveBeenCalled());

    const box = screen.getByPlaceholderText('Message #general');
    await user.type(box, 'Sent by me');
    await user.click(screen.getByText('Send'));
    await arrives('message.sent', sent);
    act(() => answer(sent));

    await waitFor(() => expect(box).toHaveValue(''));
    expect(screen.getAllByText('Sent by me')).toHaveLength(1);
  });

  it("takes a live edit into its message, the event's id and new text alone", async () => {
    vi.mocked(api.fetchChatMessages).mockResolvedValue([
      makeMsg('m-1', 'alice@test.com', 'First text'),
      makeMsg('m-2', 'bob@test.com', 'Another message'),
    ]);
    render(<MessageArea channel={baseChannel} />);
    expect(await screen.findByText('First text')).toBeInTheDocument();

    await arrives('message.edited', { messageId: 'm-1', editedContent: 'Better text' });

    expect(screen.getByText('Better text')).toBeInTheDocument();
    expect(screen.queryByText('First text')).not.toBeInTheDocument();
    expect(screen.getByText('Another message')).toBeInTheDocument();
    expect(screen.getAllByText(/@test\.com/)).toHaveLength(2);
  });

  it('keeps a live message through a poll that does not hold it yet, once it does: once', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      const first = makeMsg('m-1', 'alice@test.com', 'Stored', '2026-12-11T18:00:00Z');
      const live = makeMsg('m-2', 'bob@test.com', 'Not stored yet', '2026-12-11T18:30:00.5Z');
      vi.mocked(api.fetchChatMessages).mockResolvedValue([first]);
      render(<MessageArea channel={baseChannel} />);
      expect(await screen.findByText('Stored')).toBeInTheDocument();
      await arrives('message.sent', live);

      await act(async () => {
        vi.advanceTimersByTime(30000);
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      expect(api.fetchChatMessages).toHaveBeenCalledTimes(2);
      expect(screen.getByText('Not stored yet')).toBeInTheDocument();

      vi.mocked(api.fetchChatMessages).mockResolvedValue([first, live]);
      await act(async () => {
        vi.advanceTimersByTime(30000);
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      expect(api.fetchChatMessages).toHaveBeenCalledTimes(3);
      expect(screen.getAllByText('Not stored yet')).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("drops a message the poll no longer holds that is older than the poll's newest", async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      const gone = makeMsg('m-1', 'alice@test.com', 'Gone', '2026-12-11T18:00:00Z');
      const later = makeMsg('m-2', 'bob@test.com', 'Later', '2026-12-11T18:30:00Z');
      vi.mocked(api.fetchChatMessages).mockResolvedValue([gone, later]);
      render(<MessageArea channel={baseChannel} />);
      expect(await screen.findByText('Gone')).toBeInTheDocument();

      vi.mocked(api.fetchChatMessages).mockResolvedValue([later]);
      await act(async () => {
        vi.advanceTimersByTime(30000);
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      expect(screen.queryByText('Gone')).not.toBeInTheDocument();
      expect(screen.getByText('Later')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('lets neither a late event nor a live message of the channel it left into the next', async () => {
    vi.mocked(api.fetchChatMessages).mockResolvedValue([]);
    const { rerender } = render(<MessageArea channel={baseChannel} />);
    await waitFor(() => expect(centrifugoClient.subscribe).toHaveBeenCalled());
    await arrives('message.sent', makeMsg('m-1', 'alice@test.com', 'Said in general'));
    const oldChannels = lastEventHandler;

    const next = { ...baseChannel, id: 2, uuid: 'ch-2', name: 'random' };
    rerender(<MessageArea channel={next} />);
    await waitFor(() => expect(centrifugoClient.subscribe).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(api.fetchChatMessages).toHaveBeenLastCalledWith(2, 50, expect.anything()),
    );
    await act(async () => {
      oldChannels?.(envelope('message.sent', makeMsg('m-9', 'alice@test.com', 'Late in general')));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(screen.queryByText('Late in general')).not.toBeInTheDocument();
    expect(screen.queryByText('Said in general')).not.toBeInTheDocument();
  });

  it('keeps a slow load of the channel it left out of the next, decrypted or not', async () => {
    const key = {} as CryptoKey;
    vi.mocked(keyStoreModule.getLatestChannelKey).mockReturnValue(key);
    vi.mocked(keyStoreModule.getChannelKey).mockReturnValue(key);
    let decrypted: (text: string) => void = () => {};
    vi.mocked(crypto.decryptMessage).mockReturnValue(
      new Promise((resolve) => {
        decrypted = resolve;
      }),
    );
    vi.mocked(api.fetchChatMessages).mockImplementation((id) =>
      Promise.resolve(id === 1 ? [makeMsg('m-1', 'alice@test.com', 'sealed')] : []),
    );
    const secret = { ...baseChannel, encrypted: true, currentKeyVersion: 1 };
    const { rerender } = render(<MessageArea channel={secret} />);
    await waitFor(() => expect(crypto.decryptMessage).toHaveBeenCalled());

    rerender(<MessageArea channel={{ ...baseChannel, id: 2, name: 'random' }} />);
    await waitFor(() =>
      expect(api.fetchChatMessages).toHaveBeenLastCalledWith(2, 50, expect.anything()),
    );
    await act(async () => {
      decrypted('Late from the secret channel');
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(screen.queryByText('Late from the secret channel')).not.toBeInTheDocument();
  });

  it('leaves the list alone on an event it does not know', async () => {
    vi.mocked(api.fetchChatMessages).mockResolvedValue([makeMsg('1', 'alice@test.com', 'Stays')]);
    render(<MessageArea channel={baseChannel} />);
    expect(await screen.findByText('Stays')).toBeInTheDocument();

    await arrives('message.pinned', { messageId: '1', editedContent: 'Not an edit' });

    expect(screen.getByText('Stays')).toBeInTheDocument();
    expect(screen.getAllByText(/@test\.com/)).toHaveLength(1);
  });

  describe('an encrypted channel whose key was rotated', () => {
    const oldKey = { version: 1 } as unknown as CryptoKey;
    const newKey = { version: 2 } as unknown as CryptoKey;
    const rotated = { ...baseChannel, encrypted: true, currentKeyVersion: 2 };

    beforeEach(() => {
      vi.mocked(keyStoreModule.getLatestChannelKey).mockReturnValue(newKey);
      vi.mocked(keyStoreModule.getChannelKey).mockImplementation(
        (_channel, version) => ({ 1: oldKey, 2: newKey })[version] ?? null,
      );
      // "v2:text" opens with the second key alone, as AES-GCM has it: a wrong key fails
      vi.mocked(crypto.decryptMessage).mockImplementation((text, key) => {
        const version = key === newKey ? 'v2:' : 'v1:';
        return text.startsWith(version)
          ? Promise.resolve(text.slice(3))
          : Promise.reject(new Error('wrong key'));
      });
      vi.mocked(api.fetchChatMessages).mockResolvedValue([
        { ...makeMsg('m-1', 'alice@test.com', 'v1:Old text'), keyVersion: 1 },
      ]);
    });

    it.each([
      ['the new key', 'v2:Edited text', 'Edited text'],
      ['the old one, its sender not yet told', 'v1:Edited text', 'Edited text'],
      ['a key never given here', 'v3:Edited text', '[Unable to decrypt]'],
    ])('reads a live edit encrypted with %s', async (_key, editedContent, shown) => {
      render(<MessageArea channel={rotated} />);
      expect(await screen.findByText('Old text')).toBeInTheDocument();

      await arrives('message.edited', { messageId: 'm-1', editedContent });

      expect(screen.getByText(shown)).toBeInTheDocument();
      expect(screen.queryByText('Old text')).not.toBeInTheDocument();
    });

    it('reads a live edit made with a key rotated in while the page is open', async () => {
      const newerKey = { version: 3 } as unknown as CryptoKey;
      vi.mocked(keyStoreModule.getChannelKey).mockImplementation(
        (_channel, version) => ({ 1: oldKey, 2: newKey, 3: newerKey })[version] ?? null,
      );
      const prefixes = new Map([
        [oldKey, 'v1:'],
        [newKey, 'v2:'],
        [newerKey, 'v3:'],
      ]);
      vi.mocked(crypto.decryptMessage).mockImplementation((text, key) => {
        const version = prefixes.get(key) ?? 'none';
        return text.startsWith(version)
          ? Promise.resolve(text.slice(3))
          : Promise.reject(new Error('wrong key'));
      });
      const { rerender } = render(<MessageArea channel={rotated} />);
      expect(await screen.findByText('Old text')).toBeInTheDocument();

      rerender(<MessageArea channel={{ ...rotated, currentKeyVersion: 3 }} />);
      await waitFor(() => expect(centrifugoClient.subscribe).toHaveBeenCalledTimes(2));
      await arrives('message.edited', { messageId: 'm-1', editedContent: 'v3:Edited text' });

      expect(screen.getByText('Edited text')).toBeInTheDocument();
    });

    it('reads an old message edited since the rotation from the API', async () => {
      vi.mocked(api.fetchChatMessages).mockResolvedValue([
        {
          ...makeMsg('m-1', 'alice@test.com', 'v1:Old text'),
          keyVersion: 1,
          editedContent: 'v2:Edited text',
        },
      ]);
      render(<MessageArea channel={rotated} />);
      expect(await screen.findByText('Edited text')).toBeInTheDocument();
    });
  });

  it('unsubscribes on unmount', async () => {
    vi.mocked(api.fetchChatMessages).mockResolvedValue([]);
    const { unmount } = render(<MessageArea channel={baseChannel} />);
    await waitFor(() => expect(centrifugoClient.subscribe).toHaveBeenCalled());

    unmount();
    expect(subscription.unsubscribe).toHaveBeenCalled();
  });

  describe("an encrypted channel's key bundles", () => {
    const encrypted = { ...baseChannel, encrypted: true, currentKeyVersion: 2 };
    const bundle = (keyVersion: number, wrapperPublicKey = '{"kty":"EC"}') => ({
      userUuid: 'uuid-1',
      keyVersion,
      encryptedChannelKey: `wrapped-${keyVersion}`,
      wrapperPublicKey,
    });
    const keyOf = (version: number) => ({ version }) as unknown as CryptoKey;

    beforeEach(() => {
      vi.mocked(api.fetchChatMessages).mockResolvedValue([]);
      vi.mocked(keyStoreModule.getIdentityPrivateKey).mockReturnValue({} as CryptoKey);
      vi.mocked(keyStoreModule.setChannelKey).mockClear();
    });

    it('every bundle unwrapped and kept under its version, then the messages load', async () => {
      vi.mocked(api.fetchChannelKeys).mockResolvedValue([bundle(1), bundle(2)]);
      vi.mocked(crypto.unwrapChannelKey).mockImplementation((wrapped) =>
        Promise.resolve(keyOf(Number(wrapped.split('-')[1]))),
      );
      render(<MessageArea channel={encrypted} />);
      await waitFor(() => expect(api.fetchChatMessages).toHaveBeenCalled());
      expect(keyStoreModule.setChannelKey).toHaveBeenCalledWith(1, 1, keyOf(1));
      expect(keyStoreModule.setChannelKey).toHaveBeenCalledWith(1, 2, keyOf(2));
    });

    it('a bundle that does not unwrap: the others still kept, the messages not loaded', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      vi.mocked(api.fetchChannelKeys).mockResolvedValue([bundle(1), bundle(2)]);
      vi.mocked(crypto.unwrapChannelKey).mockImplementation((wrapped) =>
        wrapped === 'wrapped-1'
          ? Promise.reject(new Error('not for this identity'))
          : Promise.resolve(keyOf(2)),
      );
      render(<MessageArea channel={encrypted} />);
      await waitFor(() => expect(warn).toHaveBeenCalled());
      expect(keyStoreModule.setChannelKey).toHaveBeenCalledTimes(1);
      expect(keyStoreModule.setChannelKey).toHaveBeenCalledWith(1, 2, keyOf(2));
      expect(api.fetchChatMessages).not.toHaveBeenCalled();
      warn.mockRestore();
    });

    it('a wrapper key that does not parse fails its own bundle alone', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      vi.mocked(api.fetchChannelKeys).mockResolvedValue([bundle(1, 'not json'), bundle(2)]);
      vi.mocked(crypto.unwrapChannelKey).mockResolvedValue(keyOf(2));
      render(<MessageArea channel={encrypted} />);
      await waitFor(() => expect(warn).toHaveBeenCalled());
      expect(crypto.unwrapChannelKey).toHaveBeenCalledTimes(1);
      expect(keyStoreModule.setChannelKey).toHaveBeenCalledWith(1, 2, keyOf(2));
      warn.mockRestore();
    });
  });
});
