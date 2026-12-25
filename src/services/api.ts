export interface MonitorResult {
  id: number;
  pageName: string;
  url: string;
  pattern: string;
  extractedValue: number | null;
  matched: boolean;
  rawMatch: string | null;
  checkedAt: string;
  responseTimeMs: number;
  httpStatus: number;
  errorMessage: string | null;
  createdAt: string;
}

export interface PagedResponse<T> {
  content: T[];
  pageable: {
    pageNumber: number;
    pageSize: number;
  };
  totalElements: number;
  totalPages: number;
  last: boolean;
  first: boolean;
}

export interface PageConfig {
  name: string;
  url: string;
  pattern: string;
  cron: string;
}

export interface PageMonitorConfig {
  id: number;
  name: string;
  url: string;
  pattern: string;
  cron: string;
  enabled: boolean;
}

export interface PageMonitorRequest {
  name: string;
  url: string;
  pattern: string;
  cron: string;
  enabled: boolean;
}

/** What a feed's chart period and count window may be (span codes: "1h", "7d"), and what a new feed gets - the API's own. */
export interface RssOptions {
  chartPeriods: string[];
  defaultChartPeriod: string;
  countWindows: string[];
  defaultCountWindow: string;
}

/** A span code said in words: "1h" is "1 hour", "7d" "7 days"; a code of another shape is shown as it is. */
export function spanLabel(code: string): string {
  const m = /^(\d+)([hd])$/.exec(code);
  if (!m) return code;
  const n = Number(m[1]);
  return `${n} ${m[2] === 'h' ? 'hour' : 'day'}${n === 1 ? '' : 's'}`;
}

export interface RssFeedMonitorConfig {
  id: number;
  name: string;
  url: string;
  cron: string;
  fetchContent: boolean;
  countWindow: string;
  enabled: boolean;
  collections: MetricsCollectionConfig[];
  chartPeriod: string;
}

export interface RssFeedMonitorRequest {
  name: string;
  url: string;
  cron: string;
  fetchContent: boolean;
  /** Left out, the feed keeps its window (a new one: 1 day). */
  countWindow?: string;
  enabled: boolean;
  collections: { name: string; metrics: { name: string; keywords: string[] }[] }[];
}

export interface PageStats {
  pageName: string;
  last24Hours: {
    total: number;
    matches: number;
    noMatches: number;
  };
}

import { getAccessToken, login } from './oidcClient';

const API_BASE = '/api';

async function apiFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };

  // Add Bearer token
  const token = await getAccessToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(url, { ...options, headers });

  if (response.status === 401) {
    if (token) {
      // A token that the server refused: it is expired or was minted for another realm. The page says so.
      console.error('API 401:', url);
    } else {
      // No token at all, and the refresh token went with it: the login is over. Send the operator back to Keycloak and
      // return here afterwards; the caller's catch still sees the error as the browser leaves for the login.
      void login(globalThis.location.pathname + globalThis.location.search);
    }
    throw new Error('Unauthorized');
  }

  return response;
}

/**
 * Parse a JSON body as `T`.
 *
 * `Response.json()` is typed `Promise<any>`, so `return response.json()` silently hands an untyped
 * value to a caller that believes it has a `MonitorResult`. Confining that one cast here means the
 * `any` cannot spread: `T` is inferred from each caller's declared return type. It is still an
 * unchecked assertion — the server's contract is the guarantee, not the compiler.
 */
async function readJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

/**
 * Best-effort parse of an error body. A failing endpoint may answer HTML or nothing at all, so the
 * parse is allowed to fail — but the fallback must stay typed, or `err.error` reads through `any`
 * and a later typo in the field name compiles clean.
 */
async function readErrorBody(response: Response): Promise<{ error?: string }> {
  return (await response.json().catch(() => ({}))) as { error?: string };
}

export async function fetchPages(signal?: AbortSignal): Promise<string[]> {
  const response = await apiFetch(`${API_BASE}/monitor/pages`, { signal });
  if (!response.ok) throw new Error('Failed to fetch pages');
  return readJson(response);
}

export async function fetchPageConfig(signal?: AbortSignal): Promise<PageConfig[]> {
  const response = await apiFetch(`${API_BASE}/monitor/config`, { signal });
  if (!response.ok) throw new Error('Failed to fetch config');
  return readJson(response);
}

export async function fetchResults(
  pageName?: string,
  page = 0,
  size = 100,
  signal?: AbortSignal,
): Promise<PagedResponse<MonitorResult>> {
  const endpoint = pageName
    ? `${API_BASE}/monitor/results/${encodeURIComponent(pageName)}`
    : `${API_BASE}/monitor/results`;
  const response = await apiFetch(`${endpoint}?page=${page}&size=${size}`, { signal });
  if (!response.ok) throw new Error('Failed to fetch results');
  return readJson(response);
}

export async function fetchLatestResult(
  pageName: string,
  signal?: AbortSignal,
): Promise<MonitorResult | null> {
  const response = await apiFetch(
    `${API_BASE}/monitor/results/${encodeURIComponent(pageName)}/latest`,
    { signal },
  );
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Failed to fetch latest result');
  return readJson(response);
}

export async function fetchPageStats(pageName: string, signal?: AbortSignal): Promise<PageStats> {
  const response = await apiFetch(`${API_BASE}/monitor/stats/${encodeURIComponent(pageName)}`, {
    signal,
  });
  if (!response.ok) throw new Error('Failed to fetch stats');
  return readJson(response);
}

export async function triggerCheck(pageName: string): Promise<MonitorResult> {
  const response = await apiFetch(`${API_BASE}/monitor/check/${encodeURIComponent(pageName)}`, {
    method: 'POST',
  });
  if (!response.ok) throw new Error('Failed to trigger check');
  return readJson(response);
}

// RSS Feed Types

export interface RssMetricCount {
  collectionName: string;
  metricName: string;
  count: number;
}

export interface RssFeedResult {
  id: number;
  feedName: string;
  url: string;
  checkedAt: string;
  responseTimeMs: number | null;
  httpStatus: number | null;
  articleCount: number | null;
  errorMessage: string | null;
  metricCounts: RssMetricCount[];
}

export interface MetricConfig {
  name: string;
  keywords: string[];
}

export interface MetricsCollectionConfig {
  name: string;
  metrics: MetricConfig[];
}

export interface RssFeedConfig {
  id: number;
  name: string;
  url: string;
  collections: MetricsCollectionConfig[];
  cron: string;
  fetchContent: boolean;
  countWindow: string;
  chartPeriod: string;
}

export interface MetricChartPoint {
  time: string;
  timestamp: number;
  [metricName: string]: string | number;
}

export type ChartDataByCollection = Record<string, MetricChartPoint[]>;

// RSS Feed API Functions

export async function fetchRssFeeds(signal?: AbortSignal): Promise<string[]> {
  const response = await apiFetch(`${API_BASE}/rss/feeds`, { signal });
  if (!response.ok) throw new Error('Failed to fetch RSS feeds');
  return readJson(response);
}

export async function fetchRssConfig(signal?: AbortSignal): Promise<RssFeedConfig[]> {
  const response = await apiFetch(`${API_BASE}/rss/config`, { signal });
  if (!response.ok) throw new Error('Failed to fetch RSS config');
  return readJson(response);
}

export async function fetchRssResults(
  feedName: string,
  page = 0,
  size = 100,
  signal?: AbortSignal,
): Promise<PagedResponse<RssFeedResult>> {
  const response = await apiFetch(
    `${API_BASE}/rss/results/${encodeURIComponent(feedName)}?page=${page}&size=${size}`,
    { signal },
  );
  if (!response.ok) throw new Error('Failed to fetch RSS results');
  return readJson(response);
}

export async function fetchRssLatestResult(
  feedName: string,
  signal?: AbortSignal,
): Promise<RssFeedResult | null> {
  const response = await apiFetch(
    `${API_BASE}/rss/results/${encodeURIComponent(feedName)}/latest`,
    { signal },
  );
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Failed to fetch latest RSS result');
  return readJson(response);
}

/** The feed's chart over the period kept with the feed (averaged into at most a few hundred points). */
export async function fetchRssChartData(
  feedName: string,
  signal?: AbortSignal,
): Promise<ChartDataByCollection> {
  const response = await apiFetch(
    `${API_BASE}/rss/results/${encodeURIComponent(feedName)}/chart-data`,
    { signal },
  );
  if (!response.ok) throw new Error('Failed to fetch RSS chart data');
  return readJson(response);
}

export async function fetchRssOptions(signal?: AbortSignal): Promise<RssOptions> {
  const response = await apiFetch(`${API_BASE}/rss/config/options`, { signal });
  if (!response.ok) throw new Error('Failed to fetch RSS options');
  return readJson(response);
}

/** Keeps the chart's period with the feed: every screen charts it from now on. */
export async function setRssChartPeriod(
  id: number,
  chartPeriod: string,
): Promise<RssFeedMonitorConfig> {
  const response = await apiFetch(`${API_BASE}/rss/config/${id}/chart-period`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chartPeriod }),
  });
  if (!response.ok) throw new Error('Failed to save the chart period');
  return readJson(response);
}

export async function triggerRssCheck(feedName: string): Promise<RssFeedResult> {
  const response = await apiFetch(`${API_BASE}/rss/check/${encodeURIComponent(feedName)}`, {
    method: 'POST',
  });
  if (!response.ok) throw new Error('Failed to trigger RSS check');
  return readJson(response);
}

// Page Monitor CRUD

export async function fetchPageMonitorConfigs(signal?: AbortSignal): Promise<PageMonitorConfig[]> {
  const response = await apiFetch(`${API_BASE}/monitor/config`, { signal });
  if (!response.ok) throw new Error('Failed to fetch page monitor configs');
  return readJson(response);
}

export async function createPageMonitor(request: PageMonitorRequest): Promise<PageMonitorConfig> {
  const response = await apiFetch(`${API_BASE}/monitor/config`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  if (!response.ok) {
    const err = await readErrorBody(response);
    throw new Error(err.error || 'Failed to create page monitor');
  }
  return readJson(response);
}

export async function updatePageMonitor(
  id: number,
  request: PageMonitorRequest,
): Promise<PageMonitorConfig> {
  const response = await apiFetch(`${API_BASE}/monitor/config/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  if (!response.ok) throw new Error('Failed to update page monitor');
  return readJson(response);
}

export async function deletePageMonitor(id: number): Promise<void> {
  const response = await apiFetch(`${API_BASE}/monitor/config/${id}`, { method: 'DELETE' });
  if (!response.ok) throw new Error('Failed to delete page monitor');
}

// RSS Feed Monitor CRUD

export async function fetchRssFeedMonitorConfigs(
  signal?: AbortSignal,
): Promise<RssFeedMonitorConfig[]> {
  const response = await apiFetch(`${API_BASE}/rss/config`, { signal });
  if (!response.ok) throw new Error('Failed to fetch RSS feed monitor configs');
  return readJson(response);
}

export async function createRssFeedMonitor(
  request: RssFeedMonitorRequest,
): Promise<RssFeedMonitorConfig> {
  const response = await apiFetch(`${API_BASE}/rss/config`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  if (!response.ok) {
    const err = await readErrorBody(response);
    throw new Error(err.error || 'Failed to create RSS feed monitor');
  }
  return readJson(response);
}

export async function updateRssFeedMonitor(
  id: number,
  request: RssFeedMonitorRequest,
): Promise<RssFeedMonitorConfig> {
  const response = await apiFetch(`${API_BASE}/rss/config/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  if (!response.ok) throw new Error('Failed to update RSS feed monitor');
  return readJson(response);
}

export async function deleteRssFeedMonitor(id: number): Promise<void> {
  const response = await apiFetch(`${API_BASE}/rss/config/${id}`, { method: 'DELETE' });
  if (!response.ok) throw new Error('Failed to delete RSS feed monitor');
}

// AI Collection Generation

export interface GenerateCollectionsRequest {
  url: string;
  prompt: string;
}
export interface GeneratedCollection {
  name: string;
  metrics: { name: string; keywords: string[] }[];
}

export async function generateRssCollections(
  request: GenerateCollectionsRequest,
): Promise<GeneratedCollection[]> {
  const response = await apiFetch(`${API_BASE}/rss/generate-collections`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  if (!response.ok) {
    const err = await readErrorBody(response);
    throw new Error(err.error || 'Generation failed');
  }
  return (await readJson<{ collections: GeneratedCollection[] }>(response)).collections;
}

// Game Types & API

export interface GameState {
  id: number;
  player1Position: number;
  player2Position: number;
  currentTurn: number;
  totalSpins: number;
  completed: boolean;
  winner: number | null;
}

export interface SpinResult {
  colors: string[];
  player1Position: number;
  player2Position: number;
  currentTurn: number;
  completed: boolean;
  winner: number;
  totalSpins: number;
}

export async function fetchGameState(signal?: AbortSignal): Promise<GameState> {
  const response = await apiFetch(`${API_BASE}/game/state`, { signal });
  if (!response.ok) throw new Error('Failed to fetch game state');
  return readJson(response);
}

export async function spinGame(): Promise<SpinResult> {
  const response = await apiFetch(`${API_BASE}/game/spin`, { method: 'POST' });
  if (!response.ok) {
    const err = await readErrorBody(response);
    throw new Error(err.error || 'Spin failed');
  }
  return readJson(response);
}

export async function resetGame(): Promise<GameState> {
  const response = await apiFetch(`${API_BASE}/game/reset`, { method: 'POST' });
  if (!response.ok) throw new Error('Failed to reset game');
  return readJson(response);
}

// User preferences

export async function saveLastPath(path: string): Promise<void> {
  await apiFetch(`${API_BASE}/user/last-path`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path }),
  });
}

// Inbox (received emails)

export interface ReceivedEmail {
  id: number;
  resendEmailId: string;
  fromAddress: string;
  toAddresses: string;
  subject: string | null;
  bodyHtml: string | null;
  bodyText: string | null;
  receivedAt: string;
  createdAt: string;
}

export async function fetchInboxEmails(
  page = 0,
  size = 20,
  signal?: AbortSignal,
): Promise<PagedResponse<ReceivedEmail>> {
  const response = await apiFetch(`${API_BASE}/inbox/emails?page=${page}&size=${size}`, { signal });
  if (!response.ok) throw new Error('Failed to fetch emails');
  return readJson(response);
}

export async function fetchInboxEmail(id: number, signal?: AbortSignal): Promise<ReceivedEmail> {
  const response = await apiFetch(`${API_BASE}/inbox/emails/${id}`, { signal });
  if (!response.ok) throw new Error('Failed to fetch email');
  return readJson(response);
}

export interface EmailAttachment {
  id: number;
  emailId: number;
  filename: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
}

export async function fetchEmailAttachments(
  emailId: number,
  signal?: AbortSignal,
): Promise<EmailAttachment[]> {
  const response = await apiFetch(`${API_BASE}/inbox/emails/${emailId}/attachments`, { signal });
  if (!response.ok) throw new Error('Failed to fetch attachments');
  return readJson(response);
}

export function getAttachmentDownloadUrl(emailId: number, attachmentId: number): string {
  return `${API_BASE}/inbox/emails/${emailId}/attachments/${attachmentId}`;
}

// Chat API

export interface ChatChannel {
  id: number;
  name: string;
  createdAt: string;
  memberCount: number;
  joined: boolean;
  isOwner: boolean;
  isSystem: boolean;
  unreadCount: number;
  encrypted: boolean;
  currentKeyVersion: number;
}

export interface ChatUser {
  id: number;
  uuid: string;
  email: string;
}

export interface ChatMessage {
  messageId: string;
  channelId: number;
  userUuid: string;
  username: string;
  content: string;
  parentMessageId?: string;
  createdAt: string;
  hash?: string;
  prevHash?: string;
  editedContent?: string;
  keyVersion?: number;
  messageType?: string;
  metadata?: string;
}

export interface MessageEdit {
  editId: string;
  userUuid: string;
  content: string;
  hash: string;
  createdAt: string;
}

export interface ChainVerification {
  messageCount: number;
  validCount: number;
  intact: boolean;
  firstBrokenMessageId?: string;
}

export async function fetchChatChannels(signal?: AbortSignal): Promise<ChatChannel[]> {
  const response = await apiFetch(`${API_BASE}/chat/channels`, { signal });
  if (!response.ok) throw new Error('Failed to fetch channels');
  return readJson(response);
}

export async function createChatChannel(name: string, encrypted?: boolean): Promise<ChatChannel> {
  const response = await apiFetch(`${API_BASE}/chat/channels`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, encrypted }),
  });
  if (!response.ok) {
    const err = await readErrorBody(response);
    throw new Error(err.error || 'Failed to create channel');
  }
  return readJson(response);
}

export async function leaveChatChannel(channelId: number): Promise<void> {
  const response = await apiFetch(`${API_BASE}/chat/channels/${channelId}/leave`, {
    method: 'POST',
  });
  if (!response.ok) throw new Error('Failed to leave channel');
}

export async function deleteChatChannel(channelId: number): Promise<void> {
  const response = await apiFetch(`${API_BASE}/chat/channels/${channelId}`, { method: 'DELETE' });
  if (!response.ok) throw new Error('Failed to delete channel');
}

export async function fetchChatMessages(
  channelId: number,
  limit = 50,
  signal?: AbortSignal,
): Promise<ChatMessage[]> {
  const response = await apiFetch(
    `${API_BASE}/chat/channels/${channelId}/messages?limit=${limit}`,
    { signal },
  );
  if (!response.ok) throw new Error('Failed to fetch messages');
  return readJson(response);
}

export async function sendChatMessage(
  channelId: number,
  content: string,
  parentMessageId?: string,
  keyVersion?: number,
): Promise<ChatMessage> {
  const response = await apiFetch(`${API_BASE}/chat/channels/${channelId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content, parentMessageId, keyVersion }),
  });
  if (!response.ok) throw new Error('Failed to send message');
  return readJson(response);
}

export async function markChannelRead(channelId: number): Promise<void> {
  await apiFetch(`${API_BASE}/chat/channels/${channelId}/read`, { method: 'POST' });
}

export async function editChatMessage(
  channelId: number,
  messageId: string,
  content: string,
): Promise<void> {
  const response = await apiFetch(`${API_BASE}/chat/channels/${channelId}/messages/${messageId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content }),
  });
  if (!response.ok) {
    const err = await readErrorBody(response);
    throw new Error(err.error || 'Failed to edit message');
  }
}

export async function fetchMessageEdits(
  channelId: number,
  messageId: string,
  signal?: AbortSignal,
): Promise<MessageEdit[]> {
  const response = await apiFetch(
    `${API_BASE}/chat/channels/${channelId}/messages/${messageId}/edits`,
    { signal },
  );
  if (!response.ok) throw new Error('Failed to fetch edits');
  return readJson(response);
}

export async function verifyChannelChain(
  channelId: number,
  signal?: AbortSignal,
): Promise<ChainVerification> {
  const response = await apiFetch(`${API_BASE}/chat/channels/${channelId}/verify`, { signal });
  if (!response.ok) throw new Error('Failed to verify chain');
  return readJson(response);
}

export async function fetchChatUsers(signal?: AbortSignal): Promise<ChatUser[]> {
  const response = await apiFetch(`${API_BASE}/chat/users`, { signal });
  if (!response.ok) throw new Error('Failed to fetch users');
  return readJson(response);
}

export async function inviteToChannel(channelId: number, userUuid: string): Promise<void> {
  const response = await apiFetch(`${API_BASE}/chat/channels/${channelId}/invite`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userUuid }),
  });
  if (!response.ok) {
    const err = await readErrorBody(response);
    throw new Error(err.error || 'Failed to invite user');
  }
}

export interface ChannelMember {
  id: number;
  uuid: string;
  email: string;
  joinedAt: string;
}

export async function fetchChannelMembers(
  channelId: number,
  signal?: AbortSignal,
): Promise<ChannelMember[]> {
  const response = await apiFetch(`${API_BASE}/chat/channels/${channelId}/members`, { signal });
  if (!response.ok) throw new Error('Failed to fetch members');
  return readJson(response);
}

export async function kickFromChannel(channelId: number, userUuid: string): Promise<void> {
  const response = await apiFetch(`${API_BASE}/chat/channels/${channelId}/kick`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userUuid }),
  });
  if (!response.ok) {
    const err = await readErrorBody(response);
    throw new Error(err.error || 'Failed to kick user');
  }
}

// E2E Encryption Key Management

export interface UserKeysResponse {
  publicKey: string;
  encryptedPrivateKey: string;
  pbkdf2Salt: string;
  pbkdf2Iterations: number;
  keyVersion: number;
}

export interface PublicKeyInfo {
  userUuid: string;
  publicKey: string;
  keyVersion: number;
}

export interface ChannelKeyBundleResponse {
  userUuid: string;
  keyVersion: number;
  encryptedChannelKey: string;
  wrapperPublicKey: string;
}

export interface MemberKeyBundle {
  userUuid: string;
  encryptedChannelKey: string;
  wrapperPublicKey: string;
}

export async function fetchUserKeys(signal?: AbortSignal): Promise<UserKeysResponse | null> {
  const response = await apiFetch(`${API_BASE}/chat/keys`, { signal });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Failed to fetch keys');
  return readJson(response);
}

export async function uploadUserKeys(request: {
  publicKey: string;
  encryptedPrivateKey: string;
  pbkdf2Salt: string;
  pbkdf2Iterations: number;
}): Promise<UserKeysResponse> {
  const response = await apiFetch(`${API_BASE}/chat/keys`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  if (!response.ok) throw new Error('Failed to upload keys');
  return readJson(response);
}

export async function updateUserKeys(request: {
  publicKey: string;
  encryptedPrivateKey: string;
  pbkdf2Salt: string;
  pbkdf2Iterations: number;
}): Promise<void> {
  const response = await apiFetch(`${API_BASE}/chat/keys`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  if (!response.ok) throw new Error('Failed to update keys');
}

export async function fetchPublicKeys(
  userUuids: string[],
  signal?: AbortSignal,
): Promise<PublicKeyInfo[]> {
  const params = userUuids.map((id) => `userUuids=${id}`).join('&');
  const response = await apiFetch(`${API_BASE}/chat/keys/public?${params}`, { signal });
  if (!response.ok) throw new Error('Failed to fetch public keys');
  return readJson(response);
}

export async function fetchChannelKeys(
  channelId: number,
  keyVersion?: number,
  signal?: AbortSignal,
): Promise<ChannelKeyBundleResponse[]> {
  const params = keyVersion == null ? '' : `?keyVersion=${keyVersion}`;
  const response = await apiFetch(`${API_BASE}/chat/channels/${channelId}/keys${params}`, {
    signal,
  });
  if (!response.ok) throw new Error('Failed to fetch channel keys');
  return readJson(response);
}

export async function setChannelKeys(channelId: number, bundles: MemberKeyBundle[]): Promise<void> {
  const response = await apiFetch(`${API_BASE}/chat/channels/${channelId}/keys`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ bundles }),
  });
  if (!response.ok) throw new Error('Failed to set channel keys');
}

export async function rotateChannelKeys(
  channelId: number,
  bundles: MemberKeyBundle[],
): Promise<{ newKeyVersion: number }> {
  const response = await apiFetch(`${API_BASE}/chat/channels/${channelId}/keys/rotate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ bundles }),
  });
  if (!response.ok) throw new Error('Failed to rotate channel keys');
  return readJson(response);
}

// Chess API

export interface ChessGameDto {
  gameUuid: string;
  fen: string;
  pgn: string | null;
  status: 'WAITING_FOR_OPPONENT' | 'IN_PROGRESS' | 'FINISHED' | 'ABANDONED';
  result: 'WHITE_WINS' | 'BLACK_WINS' | 'DRAW' | null;
  resultReason:
    'CHECKMATE' | 'RESIGNATION' | 'STALEMATE' | 'AGREEMENT' | 'INSUFFICIENT_MATERIAL' | null;
  gameType: 'AI' | 'PVP';
  moveCount: number;
  lastMove: string | null;
  whitePlayerUuid: string;
  blackPlayerUuid: string | null;
  drawOfferedByUuid: string | null;
  aiDifficulty: number | null;
  updatedAt: string;
}

export async function createChessGame(
  type: 'AI' | 'PVP',
  difficulty?: number,
): Promise<ChessGameDto> {
  const response = await apiFetch(`${API_BASE}/chess/games`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type, difficulty }),
  });
  if (!response.ok) throw new Error('Failed to create game');
  return readJson(response);
}

export async function fetchChessGame(uuid: string, signal?: AbortSignal): Promise<ChessGameDto> {
  const response = await apiFetch(`${API_BASE}/chess/games/${uuid}`, { signal });
  if (!response.ok) throw new Error('Failed to fetch game');
  return readJson(response);
}

export async function fetchActiveChessGames(signal?: AbortSignal): Promise<ChessGameDto[]> {
  const response = await apiFetch(`${API_BASE}/chess/games`, { signal });
  if (!response.ok) throw new Error('Failed to fetch games');
  return readJson(response);
}

export async function fetchOpenChessGames(signal?: AbortSignal): Promise<ChessGameDto[]> {
  const response = await apiFetch(`${API_BASE}/chess/games/open`, { signal });
  if (!response.ok) throw new Error('Failed to fetch open games');
  return readJson(response);
}

export async function fetchChessHistory(
  page = 0,
  size = 20,
  signal?: AbortSignal,
): Promise<PagedResponse<ChessGameDto>> {
  const response = await apiFetch(`${API_BASE}/chess/games/history?page=${page}&size=${size}`, {
    signal,
  });
  if (!response.ok) throw new Error('Failed to fetch history');
  return readJson(response);
}

export async function joinChessGame(uuid: string): Promise<ChessGameDto> {
  const response = await apiFetch(`${API_BASE}/chess/games/${uuid}/join`, { method: 'POST' });
  if (!response.ok) throw new Error('Failed to join game');
  return readJson(response);
}

export async function makeChessMove(uuid: string, move: string): Promise<ChessGameDto> {
  const response = await apiFetch(`${API_BASE}/chess/games/${uuid}/move`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ move }),
  });
  if (!response.ok) {
    const err = await readErrorBody(response);
    throw new Error(err.error || 'Invalid move');
  }
  return readJson(response);
}

export async function makeChessAiMove(uuid: string, move: string): Promise<ChessGameDto> {
  const response = await apiFetch(`${API_BASE}/chess/games/${uuid}/ai-move`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ move }),
  });
  if (!response.ok) {
    const err = await readErrorBody(response);
    throw new Error(err.error || 'Invalid AI move');
  }
  return readJson(response);
}

export async function resignChessGame(uuid: string): Promise<ChessGameDto> {
  const response = await apiFetch(`${API_BASE}/chess/games/${uuid}/resign`, { method: 'POST' });
  if (!response.ok) throw new Error('Failed to resign');
  return readJson(response);
}

export async function offerChessDraw(uuid: string): Promise<ChessGameDto> {
  const response = await apiFetch(`${API_BASE}/chess/games/${uuid}/draw`, { method: 'POST' });
  if (!response.ok) throw new Error('Failed to offer draw');
  return readJson(response);
}

export async function acceptChessDraw(uuid: string): Promise<ChessGameDto> {
  const response = await apiFetch(`${API_BASE}/chess/games/${uuid}/draw/accept`, {
    method: 'POST',
  });
  if (!response.ok) throw new Error('Failed to accept draw');
  return readJson(response);
}

export async function declineChessDraw(uuid: string): Promise<ChessGameDto> {
  const response = await apiFetch(`${API_BASE}/chess/games/${uuid}/draw/decline`, {
    method: 'POST',
  });
  if (!response.ok) throw new Error('Failed to decline draw');
  return readJson(response);
}

export async function abandonChessGame(uuid: string): Promise<void> {
  const response = await apiFetch(`${API_BASE}/chess/games/${uuid}`, { method: 'DELETE' });
  if (!response.ok) throw new Error('Failed to abandon game');
}

// Test endpoints (run check with inline config, no save)

export async function testPageMonitor(request: PageMonitorRequest): Promise<MonitorResult> {
  const response = await apiFetch(`${API_BASE}/monitor/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  if (!response.ok) throw new Error('Test failed');
  return readJson(response);
}

export async function testRssFeedMonitor(request: RssFeedMonitorRequest): Promise<RssFeedResult> {
  const response = await apiFetch(`${API_BASE}/rss/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  if (!response.ok) throw new Error('Test failed');
  return readJson(response);
}

// Admin API

export interface AdminUser {
  uuid: string;
  email: string;
  enabled: boolean;
  groups: string[];
  permissions: string[];
  createdAt: string;
}

export interface AppGroup {
  id: number;
  name: string;
  description: string | null;
  permissions: { id: number; permission: string }[];
  createdAt: string;
}

export async function fetchAdminUsers(signal?: AbortSignal): Promise<AdminUser[]> {
  const response = await apiFetch(`${API_BASE}/admin/users`, { signal });
  return readJson(response);
}

export async function setUserEnabled(userUuid: string, enabled: boolean): Promise<void> {
  const response = await apiFetch(`${API_BASE}/admin/users/${userUuid}/enabled`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ enabled }),
  });
  if (!response.ok) {
    const data = await readErrorBody(response);
    throw new Error(data.error || 'Failed to update user');
  }
}

export async function setUserGroups(userUuid: string, groupIds: number[]): Promise<void> {
  const response = await apiFetch(`${API_BASE}/admin/users/${userUuid}/groups`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ groupIds }),
  });
  if (!response.ok) {
    const data = await readErrorBody(response);
    throw new Error(data.error || 'Failed to update groups');
  }
}

export async function fetchAdminGroups(signal?: AbortSignal): Promise<AppGroup[]> {
  const response = await apiFetch(`${API_BASE}/admin/groups`, { signal });
  return readJson(response);
}

export async function createGroup(
  name: string,
  description: string,
  permissions: string[],
): Promise<AppGroup> {
  const response = await apiFetch(`${API_BASE}/admin/groups`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, description, permissions }),
  });
  if (!response.ok) {
    const data = await readErrorBody(response);
    throw new Error(data.error || 'Failed to create group');
  }
  return readJson(response);
}

export async function updateGroup(
  id: number,
  name: string,
  description: string,
  permissions: string[],
): Promise<AppGroup> {
  const response = await apiFetch(`${API_BASE}/admin/groups/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, description, permissions }),
  });
  if (!response.ok) {
    const data = await readErrorBody(response);
    throw new Error(data.error || 'Failed to update group');
  }
  return readJson(response);
}

export async function deleteGroup(id: number): Promise<void> {
  const response = await apiFetch(`${API_BASE}/admin/groups/${id}`, { method: 'DELETE' });
  if (!response.ok) {
    const data = await readErrorBody(response);
    throw new Error(data.error || 'Failed to delete group');
  }
}

// Registration Approval API

export interface ApprovalStatus {
  status: string;
  reason?: string;
}

export interface PendingApprovalItem {
  id: number;
  userUuid: string;
  status: string;
  decidedBy: string | null;
  decisionReason: string | null;
  createdAt: string;
  decidedAt: string | null;
}

export async function fetchApprovalStatus(signal?: AbortSignal): Promise<ApprovalStatus> {
  const response = await apiFetch(`${API_BASE}/auth/approval-status`, { signal });
  if (!response.ok) throw new Error('Failed to fetch approval status');
  return readJson(response);
}

export async function fetchApprovalMode(): Promise<{ mode: string }> {
  const response = await fetch(`${API_BASE}/auth/approval-mode`);
  if (!response.ok) throw new Error('Failed to fetch approval mode');
  return readJson(response);
}

export async function fetchPendingApprovals(signal?: AbortSignal): Promise<PendingApprovalItem[]> {
  const response = await apiFetch(`${API_BASE}/admin/approvals`, { signal });
  if (!response.ok) throw new Error('Failed to fetch pending approvals');
  return readJson(response);
}

export async function approveRegistration(id: number): Promise<void> {
  const response = await apiFetch(`${API_BASE}/admin/approvals/${id}/approve`, { method: 'POST' });
  if (!response.ok) {
    const data = await readErrorBody(response);
    throw new Error(data.error || 'Failed to approve');
  }
}

export async function declineRegistration(id: number, reason?: string): Promise<void> {
  const response = await apiFetch(`${API_BASE}/admin/approvals/${id}/decline`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason }),
  });
  if (!response.ok) {
    const data = await readErrorBody(response);
    throw new Error(data.error || 'Failed to decline');
  }
}

// ---------------------------------------------------------------------------
// masi — CV master (the candidate's evidence bank; JOBS permission)
// ---------------------------------------------------------------------------

export interface CvVersionMeta {
  version: number;
  note: string | null;
  active: boolean;
  activatedAt: string | null;
  createdAt: string;
  schemaVersion: string;
  /** The language the version is written in (en, et, ru). */
  language: string | null;
  /** For a translation: the version it was translated from; null for a master the operator wrote. */
  translatedFrom: number | null;
  /** For a translation: when the operator approved it. */
  reviewedAt: string | null;
  /** For a translation: reviewed, still passing, and its source is the active master — packages may be tuned from it. */
  current: boolean | null;
  /** For a translation: what stands between it and its approval; empty when nothing does. */
  parity: string[] | null;
}

/** A translation of the master being made, or the last one made: it takes the model half a minute or more. */
export interface CvTranslationStatus {
  state: 'RUNNING' | 'DONE' | 'FAILED';
  sourceVersion: number;
  language: string;
  version: number | null;
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface CvCompleteness {
  score: number;
  gaps: string[];
}

export interface CvMaster {
  /** The primary CV: the most recently activated one the operator wrote. */
  active: CvVersionMeta | null;
  yaml: string | null;
  completeness: CvCompleteness | null;
  /** Every active version, one per language (absent from a masi older than per-language activation). */
  actives?: CvVersionMeta[];
}

export interface CvValidation {
  valid: boolean;
  errors: string[];
}

export async function fetchCvMaster(signal?: AbortSignal): Promise<CvMaster> {
  const response = await apiFetch(`${API_BASE}/masi/cv`, { signal });
  if (!response.ok) throw new Error('Failed to fetch the CV master');
  return readJson(response);
}

export async function fetchCvVersions(signal?: AbortSignal): Promise<CvVersionMeta[]> {
  const response = await apiFetch(`${API_BASE}/masi/cv/versions`, { signal });
  if (!response.ok) throw new Error('Failed to fetch CV versions');
  return readJson(response);
}

export async function fetchCvVersion(version: number, signal?: AbortSignal): Promise<CvMaster> {
  const response = await apiFetch(`${API_BASE}/masi/cv/versions/${version}`, { signal });
  if (!response.ok) throw new Error('Failed to fetch the CV version');
  return readJson(response);
}

export async function validateCv(yaml: string): Promise<CvValidation> {
  const response = await apiFetch(`${API_BASE}/masi/cv/validate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ yaml }),
  });
  if (!response.ok) throw new Error('Validation request failed');
  return readJson(response);
}

/**
 * Creates a new, inactive version; a schema refusal comes back as the error list, not a throw. With
 * {@code translatedFrom} it is an edited translation of that version, checked for parity the same way.
 */
export async function createCvVersion(
  yaml: string,
  note: string,
  translatedFrom?: number,
): Promise<{ version: CvVersionMeta | null; errors: string[] }> {
  const response = await apiFetch(`${API_BASE}/masi/cv/versions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ yaml, note, translatedFrom }),
  });
  if (response.status === 400 || response.status === 409) {
    const body = (await response.json().catch(() => ({}))) as { errors?: string[]; error?: string };
    return { version: null, errors: body.errors ?? [body.error ?? 'Invalid CV master'] };
  }
  if (!response.ok) throw new Error('Failed to save the CV version');
  return { version: await readJson<CvVersionMeta>(response), errors: [] };
}

export async function activateCvVersion(version: number): Promise<CvVersionMeta> {
  const response = await apiFetch(`${API_BASE}/masi/cv/versions/${version}/activate`, {
    method: 'POST',
  });
  if (!response.ok) throw new Error('Failed to activate the CV version');
  return readJson(response);
}

export async function mergeCvVersions(versions: number[], note?: string): Promise<CvVersionMeta> {
  const response = await apiFetch(`${API_BASE}/masi/cv/merge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ versions, note }),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? 'Failed to merge the CV versions');
  }
  return readJson(response);
}

export async function deleteCvVersion(version: number): Promise<void> {
  const response = await apiFetch(`${API_BASE}/masi/cv/versions/${version}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? 'Failed to delete the CV version');
  }
}

/** Starts translating a version into {@code language}; the model works in the background (202). */
export async function startCvTranslation(
  version: number,
  language: string,
): Promise<CvTranslationStatus> {
  const response = await apiFetch(`${API_BASE}/masi/cv/versions/${version}/translations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ language }),
  });
  if (!response.ok) {
    const data = await readErrorBody(response);
    throw new Error(data.error || 'Failed to start the translation');
  }
  return readJson(response);
}

/** The latest translation since masi started: running, made or failed; null when there has been none. */
export async function fetchCvTranslationStatus(
  signal?: AbortSignal,
): Promise<CvTranslationStatus | null> {
  const response = await apiFetch(`${API_BASE}/masi/cv/translation`, { signal });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Failed to fetch the translation status');
  return readJson(response);
}

/** Approves a translation; refused (with its parity problems) while one stands. */
export async function reviewCvTranslation(version: number): Promise<CvVersionMeta> {
  const response = await apiFetch(`${API_BASE}/masi/cv/versions/${version}/review`, {
    method: 'POST',
  });
  if (!response.ok) {
    const data = await readErrorBody(response);
    throw new Error(data.error || 'Failed to approve the translation');
  }
  return readJson(response);
}

/** The preview is a PDF the browser opens itself; the token rides in a header, so fetch it as a blob. */
export async function fetchCvPreview(version: number): Promise<Blob> {
  const response = await apiFetch(`${API_BASE}/masi/cv/versions/${version}/preview.pdf`);
  if (!response.ok) throw new Error('Failed to render the preview');
  return response.blob();
}

// ---------------------------------------------------------------------------
// masi — registry, companies, contacts, sources, packages, dashboard (JOBS)
// ---------------------------------------------------------------------------

export interface Paged<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
}

/**
 * Where a row of a list is, as its Location column shows it: one of the towns of a job, a company or a person, each once,
 * the nearest first when the list was asked within a distance.
 */
export interface MasiRowPlace {
  /** Its country's own name for it; null for an address that names no town: a country, a region. */
  town: string | null;
  /** The country's English name. */
  country: string;
  /**
   * From the point asked, or the middle of the place asked, to the house or the town's middle. More than was asked where
   * the edge of a place is what lies within it; null when no distance was asked, and for a town masi holds no point of.
   */
  km: number | null;
}

/**
 * What a list is asked for by address (ops plan 115), every part of one and the same address: in a place, a postcode, a
 * street, a house - or within `km` of a place's edge or of a point (`near`). masi answers 503 while its search index is
 * down, or a country's houses cannot be looked up yet, and to nothing else; 400 to a name two places answer to.
 */
export interface MasiAddressQuery {
  place?: string;
  postal?: string;
  street?: string;
  house?: string;
  near?: string;
  km?: string;
}

/** An address or a part of one, offered while it is typed: what it is, where, and what a list is asked for with it. */
export interface MasiAddressSuggestion {
  /** Its country's own name for it, "Tartu linn", "10115", "Luise tn 1" - after the English one typed: "Prague (Praha)". */
  name: string;
  /**
   * "country", "region", "municipality", "town", "village", "district", "postcode", "street"; "area" for one of Germany's
   * uninhabited areas and "common land" for Spain's land held by several municipalities; null for a whole address.
   */
  what: string | null;
  /** What tells it from the others of its name: "Holzminden, Germany"; empty for a country. */
  where: string;
  /** The former name the text matched, when it is none of today's. */
  formerName: string | null;
  /** A place's id: its own, or the one it is in - a postcode's country, a street's too where no town was typed with it. */
  place: string;
  /** A postcode's own; a whole address's too, where its register has one. */
  postal: string | null;
  /** Null too for a house of a village without streets ("Lhota 12"): the village is its place. */
  street: string | null;
  house: string | null;
  /** Its point, "lat,lon"; null where masi holds none (a whole country's street), and no distance from it can be asked. */
  near: string | null;
}

export interface MasiListing {
  id: number;
  sourceId: number;
  sourceKey: string | null;
  url: string;
  titleRaw: string | null;
  companyRaw: string | null;
  postedAt: string | null;
  expiresAt: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  missCount: number;
  closedAt: string | null;
}

/** What a salary figure is paid for, as the source states it. */
export type MasiSalaryPeriod = 'HOUR' | 'DAY' | 'MONTH' | 'YEAR';

/** The form of the work as the posting states it. */
export type MasiEmploymentType =
  'PERMANENT' | 'FIXED_TERM' | 'CONTRACT' | 'FREELANCE' | 'INTERNSHIP' | 'PART_TIME';

export interface MasiJob {
  id: number;
  title: string;
  companyId: number | null;
  companyName: string | null;
  location: string | null;
  /** The towns its location names; none for "Europe". Of a list only: null on the job's own page. */
  places?: MasiRowPlace[] | null;
  remote: string | null;
  /**
   * The source's own amounts in salaryCurrency per salaryPeriod (hourly and daily pay to the cent). A masi from before
   * it read the unit sends whole numbers and none of the fields below: undefined is that masi, null is "not stated".
   */
  salaryMin: number | null;
  salaryMax: number | null;
  /** ISO 4217. */
  salaryCurrency?: string | null;
  salaryPeriod?: MasiSalaryPeriod | null;
  /** The figures as euros a full-time month (40-hour weeks); null unless the currency is EUR and the period is stated. */
  salaryMonthlyEurFteMin?: number | null;
  salaryMonthlyEurFteMax?: number | null;
  employmentType?: MasiEmploymentType | null;
  /** ISO 3166-1 alpha-2. */
  country?: string | null;
  /** The source's own words on where remote work may be done from: "Remote EMEA". */
  remoteScope?: string | null;
  /** MERGED: found to be another job's duplicate; its listings live there, see mergedIntoId. */
  status: 'OPEN' | 'CLOSED' | 'MERGED';
  firstSeenAt: string;
  lastSeenAt: string;
  closedAt: string | null;
  reopenedCount: number;
  userNote: string | null;
  descriptionText: string | null;
  listings: MasiListing[];
  /** The keys of the sources with an open listing of the job — where it is present now, each once, sorted. */
  sources: string[];
  mergedIntoId: number | null;
  /**
   * A merged job's last stop through any chain of merges — where its listings, notes, bookings and log rows are; null
   * when not merged. Sent with the detail only: mergedIntoId is one hop, which may itself be merged.
   */
  becameId: number | null;
  packageId: number | null;
  packageStatus: string | null;
  /** How far the caller's active CV master covers what the posting asks for, 0-100; null = not scored (yet, or not scorable). */
  matchScore: number | null;
  /** The reasons, on the job's own page only. */
  match: MasiMatch | null;
  /** Each active CV's score for the job, the primary first; the job's own page only (null or absent elsewhere). */
  scores?: MasiCvScore[] | null;
}

/** One active CV: its language and version. */
export interface MasiActiveCv {
  language: string;
  version: number;
}

/** One active CV against a job: null when it has no score (yet, or not scorable). */
export interface MasiCvScore extends MasiActiveCv {
  score: number | null;
}

/** Why a job has no score: a zero would be a statement about the candidate, and these are not. */
export type MasiUnscored = 'NOTHING_STATED' | 'OTHER_LANGUAGE' | 'UNREADABLE';

export interface MasiMatch {
  score: number | null;
  supportedMustHave: string[];
  missingMustHave: string[];
  /** Must-haves that are about nothing a CV shows in words ("strong experience"). */
  notScored: string[];
  unscored: MasiUnscored | null;
  /** Who judged: the free word scorer, or the AI match checked against the master. Absent on rows older than the AI match. */
  method?: 'WORDS' | 'AI';
  /** The AI match only: every requirement with its verdict and the evidence it stands on. */
  requirements?: MasiMatchRequirement[];
}

export type MasiMatchVerdict = 'MET' | 'PARTLY' | 'NOT_MET' | 'NOT_A_CV_THING';

/** An item of the CV master a verdict stands on: its catalogue id (S3, R1, R1.A2 …) and what it is. */
export interface MasiMatchEvidence {
  id: string;
  label: string;
}

export interface MasiMatchRequirement {
  id: string;
  category: 'MUST' | 'KEYWORD' | 'NICE';
  /** The posting's own words. */
  text: string;
  /** The model's English for a requirement written in another language; null for one in English. */
  english: string | null;
  kind: string | null;
  verdict: MasiMatchVerdict;
  evidence: MasiMatchEvidence[];
  reason: string | null;
  /** Who decided: the model on its evidence, the master's role dates (years), its languages list (a level), or the operator. */
  decidedBy: 'model' | 'dates' | 'languages' | 'you';
}

export interface MasiManualJob {
  url: string;
  company: string;
  title: string;
  location?: string;
  description?: string;
  /** ISO instant; absent = the server's default lifetime for a pasted posting. */
  expiresAt?: string;
}

export interface MasiSimilarJob {
  id: number;
  title: string;
  similarity: number;
  firstSeenAt: string;
}

export interface MasiJobFilter extends MasiAddressQuery {
  status?: 'OPEN' | 'CLOSED' | 'ALL';
  q?: string;
  company?: number;
  remote?: string;
  packageStatus?: string;
  /** Jobs whose posting states this form of work; a job nobody said it of is not among them. */
  employmentType?: MasiEmploymentType;
  /** An ISO 3166-1 alpha-2 code; masi answers 400 for one that names no country. */
  country?: string;
  /** "match,desc" orders by the caller's score, unscored jobs last; absent = newest first. */
  sort?: string;
  /**
   * A report figure's jobs: what happened to them in [from, to) - the period's instants, from in, to out. masi
   * answers 400 for an event without both ends or ends without an event; with an event and no status, every status.
   */
  event?: MasiJobEvent;
  from?: string;
  to?: string;
  /** The new jobs whose posted salary the stats read (COUNTED) or left out (EXCLUDED). */
  salary?: MasiSalaryFigure;
  /** A report bar's value: the normalised title, the seniority, one tech tag. */
  titleNorm?: string;
  seniority?: string;
  tag?: string;
  page?: number;
  size?: number;
}

export type MasiJobEvent = 'NEW' | 'CLOSED' | 'REPOSTED';
export type MasiListingEvent = 'NEW' | 'CLOSED';
export type MasiPackageEvent = 'REQUESTED' | 'APPLIED';
export type MasiSalaryFigure = 'COUNTED' | 'EXCLUDED';

export interface MasiCompany {
  id: number;
  name: string;
  registryCode: string | null;
  website: string | null;
  careersUrl: string | null;
  atsVendor: string | null;
  emtakCode: string | null;
  sizeBand: string | null;
  hqCity: string | null;
  /** The towns of its registered address and its offices. Of a list only: null on the company's own page. */
  places?: MasiRowPlace[] | null;
  /** The registered address with its postal code, from the e-Business Register; never a sole trader's. */
  address: string | null;
  tags: string | null;
  status: string;
  origin: string;
  firstSeenAt: string;
  lastSeenAt: string;
  registerSeenAt: string | null;
  blacklisted: boolean;
  /** Whether it places people at others: the operator's mark if given, else the register's line of business (EMTAK 78). */
  agency: boolean;
  /** The operator's own word either way; null when they gave none and the register decides. */
  agencyMark: boolean | null;
  userNote: string | null;
}

/** What a person is to a company; each is claimed only by the evidence that can say it. */
export type MasiTieRole = 'POSTED_FOR' | 'REPRESENTS' | 'WORKS_AT' | 'RECRUITS_FOR' | 'TALKED_TO';
/** Who says so. */
export type MasiTieEvidence = 'LISTING' | 'REGISTER' | 'PARTNER' | 'OPERATOR';
/** Whether the address a person published is the company's: SOMEWHERE_ELSE is a recruiter writing from outside it. */
export type MasiEmailDomain = 'THE_COMPANYS' | 'SOMEWHERE_ELSE' | 'COMPANY_UNKNOWN' | 'NO_ADDRESS';

/** One tie of a person to a company, with what says so. */
export interface MasiPersonTie {
  companyId: number;
  companyName: string | null;
  agency: boolean;
  role: MasiTieRole;
  evidence: MasiTieEvidence;
  evidenceRef: string | null;
  since: string | null;
  until: string | null;
  where: MasiEmailDomain;
  /** The person's contact at that company, which a log written with them goes to; null for a tie made by word alone. */
  contactId: number | null;
}

/** A row the company page lists apart from its people: a desk, a company address, a contact nobody was made of. */
export interface MasiContact {
  id: number;
  companyId: number | null;
  companyName: string | null;
  kind: string;
  name: string | null;
  title: string | null;
  email: string | null;
  phone: string | null;
  origin: string;
  firstSeenAt: string;
  lastSeenAt: string;
  doNotContact: boolean;
  userNote: string | null;
  /** The person the contact is; null for a desk or a company address. */
  personId: number | null;
}

export interface MasiPerson {
  id: number;
  name: string | null;
  email: string | null;
  phone: string | null;
  title: string | null;
  doNotContact: boolean;
  userNote: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  /** The towns of their own address and of the companies they are tied to. Of a list only: null on their own page. */
  places?: MasiRowPlace[] | null;
  ties: MasiPersonTie[];
  /** Where masi found them, one record each: the person's own page carries it, a list of people does not. */
  found?: MasiPersonFound[];
  /** The people masi knows they are connected to through GitHub: the person's own page only. */
  connections?: MasiPersonConnection[];
}

/**
 * One record masi found a person by: its source and how (a posting, the register, the web), the page that shows them, what
 * it said of them, their address and company there, the posting that named them, when it was seen, how many pictures.
 */
export interface MasiPersonFound {
  contactId: number;
  origin: string | null;
  source: string | null;
  sourceName: string | null;
  profileUrl: string | null;
  linkedinUrl: string | null;
  title: string | null;
  email: string | null;
  companyId: number | null;
  companyName: string | null;
  listingId: number | null;
  listingUrl: string | null;
  listingTitle: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  pictures: number;
  /** The record's GitHub login, when it is a GitHub person's. */
  githubLogin?: string | null;
  /** Their public GitHub profile as GitHub's GraphQL gave it; null until the collector has read it. */
  profile?: GitHubProfile | null;
}

/** The parts of GitHub's answer the page reads: each one may be absent. */
export interface GitHubProfile {
  login?: string;
  location?: string | null;
  websiteUrl?: string | null;
  twitterUsername?: string | null;
  isHireable?: boolean;
  createdAt?: string;
  status?: { message?: string | null; indicatesLimitedAvailability?: boolean } | null;
  socialAccounts?: { nodes?: { provider?: string; url?: string }[] };
  followers?: { totalCount?: number };
  following?: { totalCount?: number };
  organizations?: { nodes?: { login?: string; name?: string | null }[] };
  repositories?: {
    totalCount?: number;
    nodes?: {
      name?: string;
      url?: string;
      description?: string | null;
      stargazerCount?: number;
      primaryLanguage?: { name?: string } | null;
    }[];
  };
  contributionsCollection?: { contributionCalendar?: { totalContributions?: number } };
  gists?: { totalCount?: number };
  starredRepositories?: { totalCount?: number };
  readme?: { object?: { text?: string | null } | null } | null;
}

/** Someone masi knows, connected through GitHub: whom the person follows, who follows them, who shares a commit address. */
export interface MasiPersonConnection {
  personId: number;
  name: string | null;
  follows: boolean;
  followedBy: boolean;
  sameAddress: boolean;
  /** How near a face is to this person's, when one possibly connects them; a possible connection only, nobody is merged. */
  faceDistance?: number | null;
  /** A picture that looks the same possibly connects them. */
  samePicture?: boolean;
}

/** A registered company an employer might be; `sure` is the one masi would attach without asking. */
export interface MasiRegisterCandidate {
  registryCode: string;
  name: string;
  legalForm: string | null;
  emtakCode: string | null;
  hqCity: string | null;
  sizeBand: string | null;
  website: string | null;
  /**
   * EXACT: the whole name; PREFIX: the registered name begins with it; DOMAIN: the company's people write from the
   * domain the register gives for it; CODE: the operator typed its code.
   */
  how: 'EXACT' | 'PREFIX' | 'DOMAIN' | 'CODE';
  sure: boolean;
  employerForm: boolean;
  heldById: number | null;
  heldByName: string | null;
}

/** The candidates, and why there are few or none: the register not read yet, or too many names beginning with it. */
export interface MasiRegisterCandidates {
  indexed: boolean;
  truncated: boolean;
  candidates: MasiRegisterCandidate[];
}

/** A placement the operator or the weekly pass made, and what it replaced — which taking it back restores. */
export interface MasiRegisterPlacement {
  registryCode: string;
  placedAt: string;
  priorWebsite: string | null;
  priorHqCity: string | null;
  priorEmtakCode: string | null;
  priorSizeBand: string | null;
}

export interface MasiSource {
  id: number;
  key: string;
  name: string;
  kind: string;
  scope: string;
  baseUrl: string | null;
  cron: string;
  /**
   * When the cron next fires (masi's scheduler zone); null when it cannot be read, or when the source will not fire
   * (switched off, or failing).
   */
  nextRunAt: string | null;
  enabled: boolean;
  configJson: string | null;
  /**
   * The pause between two of its requests in milliseconds, as a run reads it from its config: 0 for none, null when what
   * the config holds cannot be read. Absent from a masi before it.
   */
  minIntervalMs?: number | null;
  termsNote: string | null;
  health: string;
  consecutiveFailures: number;
  lastRunAt: string | null;
  lastSuccessAt: string | null;
  lastError: string | null;
  running: boolean;
  /**
   * What the source's alerts said, now its detail on this page (masi SourceFacts, as of the answer). A source with any
   * of them is degraded (masi answers its health so): since when it has had no success for too long; since when it has
   * counted no misses while still succeeding (none of its listings can close); how many hosts its last run was refused,
   * and which - sorted, ", " between them (null for a run that kept no names). Empty for a source that does not fire.
   */
  staleSince: string | null;
  notClosingSince: string | null;
  refusedHosts: number;
  refusedHostNames: string | null;
}

export interface MasiSourceRun {
  id: number;
  sourceId: number;
  startedAt: string;
  finishedAt: string | null;
  status: string;
  complete: boolean;
  fetched: number;
  parsed: number;
  newJobs: number;
  updatedListings: number;
  closedListings: number;
  newCompanies: number;
  newContacts: number;
  error: string | null;
}

export interface MasiArtifact {
  kind: 'CV_PDF' | 'LETTER_TXT';
  contentType: string;
  size: number;
  sha256: string;
  available: boolean;
}

export interface MasiTunedBullet {
  achievementIndex: number;
  text: string;
}

export interface MasiTunedRole {
  company: string;
  title: string;
  /** The master's dates for this role, as the PDF prints them; absent when its master no longer passes the schema. */
  period?: string;
  collapsed: boolean;
  bullets: MasiTunedBullet[];
}

export interface MasiTunedCv {
  summary: string;
  title: string;
  roles: MasiTunedRole[];
  skills: string[];
  /** How many of {@link skills} the PDF prints (its first ones); absent from a masi that does not say. */
  skillsPrinted?: number;
  coverLetter: string;
}

export interface MasiFinding {
  rule: string;
  detail: string;
}

export interface MasiPackage {
  id: number;
  jobId: number;
  jobTitle: string | null;
  companyName: string | null;
  cvVersionId: number;
  cvVersion: number | null;
  /** The language the operator asked for; null follows the posting. */
  language: string | null;
  /** The version the last tune was made from (the master or its translation), and the language it is written in. */
  tunedFromVersion: number | null;
  writtenIn: string | null;
  status: string;
  attempts: number;
  tunedCv: MasiTunedCv | null;
  coverLetter: string | null;
  lint: MasiFinding[] | null;
  model: string | null;
  costUsd: number | null;
  error: string | null;
  userNotes: string | null;
  appliedAt: string | null;
  /** When the operator last edited the CV or the letter by hand; null while they are the model's. */
  editedAt: string | null;
  response: string;
  createdAt: string;
  updatedAt: string;
  artifacts: MasiArtifact[];
}

/** A package as a row of the review queue ({@code /packages/page}): what the list shows and sorts by - no CV, no letter. */
export type MasiPackageRow = Pick<
  MasiPackage,
  | 'id'
  | 'jobId'
  | 'jobTitle'
  | 'companyName'
  | 'status'
  | 'costUsd'
  | 'response'
  | 'appliedAt'
  | 'createdAt'
  | 'updatedAt'
>;

/** A package's place in the review queue (masi PackageStatus). */
export type MasiPackageStatus =
  'NEW' | 'PREPARING' | 'PREPARED' | 'REVIEWED' | 'APPLIED' | 'SKIPPED' | 'FAILED';

export interface MasiDashboard {
  openJobs: number;
  newJobs7d: number;
  closedJobs7d: number;
  companiesHiring: number;
  /** The caller's packages by status: masi sends every status, at 0 when none. */
  packages: Record<MasiPackageStatus, number>;
  llm: {
    today: number;
    dailyBudget: number;
    month: number;
    monthlyBudget: number;
    /** The AI's switch (the web UI's): off, no call to Anthropic at all. */
    enabled: boolean;
    monthByPurpose: Record<string, number>;
    averagePackageCostMonth: number | null;
    /** An API key is configured: without one nothing calls, whatever the switch (absent from a masi before the switch). */
    keyed?: boolean;
    /** The account's last refusal, kept until the API answers a call: null (or absent) when none is kept. */
    account?: MasiAccountRefusal | null;
    /** Each lane's switch as its tick reads it (absent from a masi before them). */
    analysisOn?: boolean;
    matchingOn?: boolean;
  };
  cv: {
    activeVersion: number | null;
    completeness: number | null;
    gaps: string[];
    /** Every active CV, one per language, the primary first (absent from a masi before per-language views). */
    actives?: MasiActiveCv[];
  };
  /** How many sources each "Show" of the Sources page lists, and ALL. */
  sourceCounts: MasiSourceCounts;
  /**
   * The sources wanting a look, worst first, at most 10: the first rows of the Sources page's "needs a look" sorted by
   * health, descending.
   */
  sourcesAttention: MasiSource[];
  tuningPausedUntil: string | null;
}

function query(params: Record<string, string | number | boolean | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') q.set(k, String(v));
  }
  const s = q.toString();
  return s ? `?${s}` : '';
}

/** A read masi refused: its words, and the status that says why. */
export class MasiReadError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'MasiReadError';
    this.status = status;
  }
}

async function masiGet<T>(path: string, signal?: AbortSignal, what = 'load'): Promise<T> {
  const response = await apiFetch(`${API_BASE}/masi${path}`, { signal });
  if (!response.ok) {
    const data = await readErrorBody(response);
    throw new MasiReadError(response.status, data.error || `Failed to ${what}`);
  }
  return readJson<T>(response);
}

async function masiSend<T>(
  path: string,
  method: string,
  body?: unknown,
  what = 'save',
  signal?: AbortSignal,
): Promise<T> {
  const response = await apiFetch(`${API_BASE}/masi${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });
  if (!response.ok) {
    const data = await readErrorBody(response);
    throw new Error(data.error || `Failed to ${what}`);
  }
  if (response.status === 204) {
    // a delete answers no content: parsing it as JSON would throw and the caller would read a success as a failure
    return undefined as T;
  }
  return readJson<T>(response);
}

export function fetchMasiDashboard(signal?: AbortSignal): Promise<MasiDashboard> {
  return masiGet('/dashboard', signal, 'load the dashboard');
}

export function fetchMasiJobs(
  filter: MasiJobFilter,
  signal?: AbortSignal,
): Promise<Paged<MasiJob>> {
  return masiGet(`/jobs${query({ ...filter })}`, signal, 'load jobs');
}

/**
 * What a typed text may mean over every country at once, the likeliest first, a page at a time: a place by its name, a
 * postcode, a street - once a country, or a town's named after a comma - and a house ("Luise tn 1, Tallinn").
 */
export function fetchMasiAddresses(
  q: string,
  page: number,
  size: number,
  signal?: AbortSignal,
): Promise<Paged<MasiAddressSuggestion>> {
  return masiGet(`/addresses/suggest${query({ q, page, size })}`, signal, 'find the address');
}

/** One board's card for a job, as the listings page shows it: its own title and URL, from when, and until when if it closed. */
export interface MasiListingRow {
  id: number;
  url: string;
  title: string;
  sourceKey: string | null;
  sourceName: string | null;
  jobId: number;
  jobTitle: string | null;
  companyId: number | null;
  companyName: string | null;
  firstSeenAt: string;
  closedAt: string | null;
}

export interface MasiListingFilter {
  source?: string;
  /** A report figure's listings in [from, to): first seen there, or closed there. */
  event?: MasiListingEvent;
  from?: string;
  to?: string;
  /** `column,asc|desc` (ops plan 112); the list's own order when absent. */
  sort?: string;
  page?: number;
  size?: number;
}

/** The listings, newest first. */
export function fetchMasiListings(
  filter: MasiListingFilter,
  signal?: AbortSignal,
): Promise<Paged<MasiListingRow>> {
  return masiGet(`/listings${query({ ...filter })}`, signal, 'load listings');
}

export function fetchMasiJob(id: number, signal?: AbortSignal): Promise<MasiJob> {
  return masiGet(`/jobs/${id}`, signal, 'load the job');
}

/** The operator's own verdict on a requirement of the job's match (null: the model's again); the answer is the job as it is now. */
export function judgeMasiRequirement(
  jobId: number,
  requirementId: string,
  verdict: MasiMatchVerdict | null,
  note: string | null,
): Promise<MasiJob> {
  const path = `/jobs/${jobId}/match/requirements/${encodeURIComponent(requirementId)}`;
  return verdict === null
    ? masiSend(path, 'DELETE', undefined, 'take the verdict back')
    : masiSend(path, 'PUT', { verdict, note }, 'save the verdict');
}

/** A posting pasted in from a board masi never contacts; the answer is the job it became (maybe one a board already shows). */
export function addMasiJobManually(posting: MasiManualJob): Promise<MasiJob> {
  return masiSend('/jobs/manual', 'POST', posting, 'add the job');
}

/**
 * One entry of a position's timeline. LISTED: a board first showed it (detail: the board's own title where it
 * differs); GONE: that listing closed; CLOSED; REPOSTED (sourceKey: the board that brought it back); MERGED_IN
 * (jobId: the duplicate absorbed, detail: its title); MERGED_INTO (jobId: the survivor).
 */
export interface MasiJobHistoryEntry {
  at: string;
  kind: 'LISTED' | 'GONE' | 'CLOSED' | 'REPOSTED' | 'MERGED_IN' | 'MERGED_INTO';
  sourceKey: string | null;
  jobId: number | null;
  detail: string | null;
}

/** The position's timeline, oldest first. */
export function fetchMasiJobHistory(
  id: number,
  signal?: AbortSignal,
): Promise<MasiJobHistoryEntry[]> {
  return masiGet(`/jobs/${id}/history`, signal, 'load the job history');
}

/** One row of the search's log. `mine`: the caller's own row (a system row is everyone's). */
export interface MasiActivity {
  id: number;
  at: string;
  kind:
    | 'COLLECTED'
    | 'PREPARED'
    | 'APPLIED'
    | 'SENT_MESSAGE'
    | 'RECEIVED_MESSAGE'
    | 'CALL'
    | 'INTERVIEW'
    | 'OFFER'
    | 'REJECTED'
    | 'NOTE'
    | 'SCHEDULED'
    | 'REGISTER_MATCHED'
    | 'WEBSITE_SET';
  origin: 'SYSTEM' | 'OPERATOR' | 'MAIL';
  jobId: number | null;
  jobTitle: string | null;
  companyId: number | null;
  companyName: string | null;
  contactId: number | null;
  contactName: string | null;
  /** The person the contact is: their page is where the row links. */
  personId: number | null;
  packageId: number | null;
  summary: string;
  detail: string | null;
  mine: boolean;
}

/** The kinds the operator logs by hand. */
export const MASI_ACTIVITY_KINDS = [
  'CALL',
  'SENT_MESSAGE',
  'RECEIVED_MESSAGE',
  'INTERVIEW',
  'OFFER',
  'REJECTED',
  'NOTE',
] as const;

export interface MasiActivityFilter {
  from?: string;
  to?: string;
  kind?: string;
  job?: number;
  company?: number;
  contact?: number;
  /** Everything with this person, at whichever company: their contacts' rows. */
  person?: number;
  /** The caller's own rows of one employer response, as a report's outcomes count them. */
  response?: MasiResponse;
  page?: number;
  size?: number;
}

/** The log, newest first: the caller's rows and masi's own. */
export function fetchMasiActivity(
  filter: MasiActivityFilter,
  signal?: AbortSignal,
): Promise<Paged<MasiActivity>> {
  return masiGet(`/activity${query({ ...filter })}`, signal, 'load the activity log');
}

/** The operator logs a call, a message, a note: one of their kinds, tied to a job, a company or a contact. */
export function logMasiActivity(entry: {
  at?: string;
  kind: string;
  jobId?: number;
  companyId?: number;
  contactId?: number;
  /** With a company: the person's contact there is the one the row is with. */
  personId?: number;
  summary: string;
  detail?: string;
}): Promise<MasiActivity> {
  return masiSend('/activity', 'POST', entry, 'log the activity');
}

/** One day of the calendar: what was collected, sent and communicated. */
export interface MasiDayCounts {
  day: string;
  collected: number;
  sent: number;
  communicated: number;
}

/** One booking of the operator's calendar: a call, an interview, a deadline they set themselves, a follow-up. */
export interface MasiCalendarEvent {
  id: number;
  kind: 'CALL' | 'INTERVIEW' | 'DEADLINE' | 'FOLLOW_UP' | 'OTHER';
  startsAt: string;
  endsAt: string;
  allDay: boolean;
  title: string;
  jobId: number | null;
  jobTitle: string | null;
  companyId: number | null;
  companyName: string | null;
  contactId: number | null;
  contactName: string | null;
  location: string | null;
  notes: string | null;
  outcome: 'NONE' | 'DONE' | 'CANCELLED' | 'NO_SHOW';
}

export interface MasiBookingFilter {
  /** A report's interviews: the ones held (marked done) that started in [from, to). */
  event?: 'INTERVIEW_HELD';
  from?: string;
  to?: string;
  /** The language applied in; 'none' for the interviews whose language is not known. */
  language?: string;
  /** `column,asc|desc` (ops plan 112); the list's own order when absent. */
  sort?: string;
  page?: number;
  size?: number;
}

/** The caller's bookings, newest first. */
export function fetchMasiBookings(
  filter: MasiBookingFilter,
  signal?: AbortSignal,
): Promise<Paged<MasiCalendarEvent>> {
  return masiGet(`/calendar/events${query({ ...filter })}`, signal, 'load the bookings');
}

/**
 * What each of a day's three numbers counted, so a link opens exactly those rows — as the calendar's answer states it.
 * masi owns these groupings; nothing here keeps a second copy of them.
 */
export interface MasiDayKinds {
  sent: string[];
  collected: string[];
  communicated: string[];
}

export const MASI_EVENT_KINDS = ['CALL', 'INTERVIEW', 'FOLLOW_UP', 'DEADLINE', 'OTHER'] as const;
export const MASI_EVENT_OUTCOMES = ['NONE', 'DONE', 'CANCELLED', 'NO_SHOW'] as const;

/** A posting's own deadline, shown on the calendar without an event row: nobody books it, the board set it. */
export interface MasiDeadline {
  jobId: number;
  title: string;
  companyName: string | null;
  expiresAt: string;
}

/** What a range of days holds: the operator's events, the postings closing, and the numbers of each day. */
export interface MasiCalendar {
  days: MasiDayCounts[];
  events: MasiCalendarEvent[];
  deadlines: MasiDeadline[];
  dayKinds: MasiDayKinds;
}

/** `from`..`to` are calendar days (YYYY-MM-DD) in masi's zone, both ends inclusive. */
export function fetchMasiCalendar(
  from: string,
  to: string,
  signal?: AbortSignal,
): Promise<MasiCalendar> {
  return masiGet(`/calendar${query({ from, to })}`, signal, 'load the calendar');
}

/** What a caller may set on an event; the backend fills the rest. */
export interface MasiCalendarEventInput {
  kind: string;
  startsAt: string;
  endsAt?: string;
  allDay?: boolean;
  title: string;
  jobId?: number;
  companyId?: number;
  contactId?: number;
  location?: string;
  notes?: string;
  outcome?: string;
}

export function createMasiCalendarEvent(event: MasiCalendarEventInput): Promise<MasiCalendarEvent> {
  return masiSend('/calendar', 'POST', event, 'save the event');
}

export function updateMasiCalendarEvent(
  id: number,
  patch: Partial<MasiCalendarEventInput>,
): Promise<MasiCalendarEvent> {
  return masiSend(`/calendar/${id}`, 'PATCH', patch, 'save the event');
}

/** A job's own bookings, oldest first: what is arranged about this position. */
export function fetchMasiJobBookings(
  jobId: number,
  signal?: AbortSignal,
): Promise<MasiCalendarEvent[]> {
  return masiGet(`/calendar/job/${jobId}`, signal, 'load the bookings');
}

export function deleteMasiCalendarEvent(id: number): Promise<void> {
  return masiSend(`/calendar/${id}`, 'DELETE', undefined, 'delete the event');
}

export function fetchMasiActivityDays(
  from: string,
  to: string,
  signal?: AbortSignal,
): Promise<MasiDayCounts[]> {
  return masiGet(`/activity/days${query({ from, to })}`, signal, 'load the day counts');
}

/** Open jobs of the same company that read like this one: a hint, never a merge. */
export function fetchMasiSimilarJobs(id: number, signal?: AbortSignal): Promise<MasiSimilarJob[]> {
  return masiGet(`/jobs/${id}/similar`, signal, 'load similar jobs');
}

export function saveMasiJobNote(id: number, userNote: string): Promise<MasiJob> {
  return masiSend(`/jobs/${id}`, 'PATCH', { userNote }, 'save the note');
}

export function fetchMasiCompanies(
  filter: {
    q?: string;
    status?: string;
    hiring?: boolean;
    page?: number;
    size?: number;
    sort?: string;
  } & MasiAddressQuery,
  signal?: AbortSignal,
): Promise<Paged<MasiCompany>> {
  return masiGet(`/companies${query({ ...filter })}`, signal, 'load companies');
}

export function fetchMasiCompany(id: number, signal?: AbortSignal): Promise<MasiCompany> {
  return masiGet(`/companies/${id}`, signal, 'load the company');
}

export function patchMasiCompany(
  id: number,
  patch: {
    userNote?: string;
    blacklisted?: boolean;
    userRating?: number;
    careersUrl?: string;
    agency?: boolean;
    agencyFromRegister?: boolean;
    /** The operator's word on the company's own site; empty takes it away for good. Refused 400/409 with why. */
    website?: string;
  },
): Promise<MasiCompany> {
  return masiSend(`/companies/${id}`, 'PATCH', patch, 'save the company');
}

/** What a visit to a company's own site came to. */
export type MasiVisitOutcome =
  | 'PROVED'
  | 'MATCHED'
  | 'KNOWN_SITE'
  | 'CODE_HELD'
  | 'INDEX_NOT_READY'
  | 'REGISTER_BUSY'
  | 'UNCONFIRMED'
  | 'NO_CANDIDATE'
  | 'FETCH_FAILED'
  | 'VISIT_FAILED';

/** Where a visit found the site it judged: the website it had, the register's, its people's, a posting's, a guess. */
export type MasiSiteFoundBy = 'OWN' | 'REGISTER' | 'CONTACT' | 'POSTING' | 'GUESS';

/** One visit to a company's own site. The last three are absent from a masi that predates them, and null on older visits. */
export interface MasiCompanyVisit {
  runAt: string;
  outcome: MasiVisitOutcome;
  /** The site judged: where the address tried answered from; null when that was no company's own site (a platform's page). */
  candidateUrl: string | null;
  evidence: string | null;
  /** The registry code the visit placed the company on. */
  adoptedCode: string | null;
  careersUrl: string | null;
  atsVendor: string | null;
  requests: number;
  /** A shutdown cut it short: the company is visited again at the next tick. */
  cut: boolean;
  foundBy?: MasiSiteFoundBy | null;
  /** The address tried, when it answered from another domain or from no company's own site. */
  triedUrl?: string | null;
  /**
   * A registry code the site names that fits the company but that the visit did not place it on — held by another
   * company, nothing tying the site to it, the register busy: the operator's to place. Never one they rejected.
   */
  namedCode?: string | null;
}

/**
 * A company's visits to its own site: the newest that judged it (what the operator acts on), a newer one that did not
 * (failed, the register busy, under way), and whether a visit is under way now.
 */
export interface MasiCompanyVisits {
  latest: MasiCompanyVisit | null;
  attempt: MasiCompanyVisit | null;
  visiting: boolean;
}

/** The company's visits to its own site, or null (404) when masi has not visited it yet. */
export async function fetchMasiCompanyVisits(
  id: number,
  signal?: AbortSignal,
): Promise<MasiCompanyVisits | null> {
  const response = await apiFetch(`${API_BASE}/masi/companies/${id}/enrichment`, { signal });
  if (response.status === 404) return null;
  if (!response.ok) {
    const data = await readErrorBody(response);
    throw new Error(data.error || 'Failed to load the visits');
  }
  return readJson<MasiCompanyVisits>(response);
}

/**
 * One quarter of a company's figures from the Tax and Customs Board, in euros and heads. A figure the board did not
 * publish is absent, never zero: a bank reports no turnover. `published` is the date of the board's file.
 */
export interface MasiQuarterFigures {
  year: number;
  quarter: number;
  turnover?: number;
  employees?: number;
  stateTaxes?: number;
  labourTaxes?: number;
  published: string;
}

/**
 * One financial year from the company's annual report to the e-Business Register: its own figures, never its group's,
 * in euros; `avgEmployees` in full-time equivalents. `year` is the register's label for the report (a financial year
 * that is not the calendar's may carry either calendar year's): a chart places it at `periodEnd`.
 */
export interface MasiYearFigures {
  year: number;
  /** When the financial year began; absent from a masi that does not send it yet. */
  periodStart?: string;
  periodEnd?: string;
  revenue?: number;
  operatingProfit?: number;
  profit?: number;
  labourExpense?: number;
  avgEmployees?: number;
  assets?: number;
  equity?: number;
  submitted: string;
}

/**
 * A company's figures, oldest first; none for a company without a registry code, or one the sources never had.
 * `years` is absent from a masi that predates the annual reports.
 */
export interface MasiCompanyFigures {
  quarters: MasiQuarterFigures[];
  years?: MasiYearFigures[];
}

export function fetchMasiCompanyFigures(
  id: number,
  signal?: AbortSignal,
): Promise<MasiCompanyFigures> {
  return masiGet(`/companies/${id}/figures`, signal, 'load the figures');
}

/** The registered companies this employer might be; with a code, the one company the register has under it, or none. */
export function fetchMasiRegisterCandidates(
  id: number,
  signal?: AbortSignal,
  code?: string,
): Promise<MasiRegisterCandidates> {
  return masiGet(
    `/companies/${id}/register-candidates${query({ code })}`,
    signal,
    'look in the register',
  );
}

/** The company's own rows — its desks and addresses among them, which are nobody's person. */
export function fetchMasiCompanyContacts(
  id: number,
  signal?: AbortSignal,
): Promise<Paged<MasiContact>> {
  return masiGet(`/companies/${id}/contacts?size=200`, signal, 'load the addresses');
}

export function patchMasiContact(
  id: number,
  patch: { doNotContact?: boolean; userNote?: string },
): Promise<MasiContact> {
  return masiSend(`/contacts/${id}`, 'PATCH', patch, 'save the address');
}

/** The company's placement on the register, or null (204) when none was made: a code from the register import itself. */
export async function fetchMasiRegisterPlacement(
  id: number,
  signal?: AbortSignal,
): Promise<MasiRegisterPlacement | null> {
  const response = await apiFetch(`${API_BASE}/masi/companies/${id}/register-match`, { signal });
  if (response.status === 204) return null;
  if (!response.ok) {
    const data = await readErrorBody(response);
    throw new Error(data.error || 'Failed to load the placement');
  }
  return readJson<MasiRegisterPlacement>(response);
}

/** The operator's word: this employer is the registered company with that code. */
export function placeMasiCompany(id: number, registryCode: string): Promise<MasiCompany> {
  return masiSend(`/companies/${id}/register-match`, 'POST', { registryCode }, 'place the company');
}

export function takeBackMasiPlacement(id: number): Promise<MasiCompany> {
  return masiSend(
    `/companies/${id}/register-match`,
    'DELETE',
    undefined,
    'take the placement back',
  );
}

export function fetchMasiPersons(
  filter: {
    q?: string;
    company?: number;
    agency?: boolean;
    page?: number;
    size?: number;
    sort?: string;
  } & MasiAddressQuery,
  signal?: AbortSignal,
): Promise<Paged<MasiPerson>> {
  return masiGet(`/persons${query({ ...filter })}`, signal, 'load people');
}

export function fetchMasiPerson(id: number, signal?: AbortSignal): Promise<MasiPerson> {
  return masiGet(`/persons/${id}`, signal, 'load the person');
}

/** One picture collected for a contact: its metadata, never its bytes. */
export interface MasiContactPicture {
  id: number;
  source: string;
  sourceUrl: string | null;
  contentType: string | null;
  size: number;
  /** When a source last gave this image. */
  capturedAt: string;
  /** When masi first added it. */
  createdAt: string;
}

/** One source for one contact: how often it came back empty, its limit, and when it is asked next (null: not again). */
export interface MasiPictureSourceTries {
  source: string;
  tries: number;
  max: number;
  left: number;
  lastTriedAt: string | null;
  lastOutcome: string | null;
  nextAskAt: string | null;
}

/** What a person has left, across the sources masi asks today. */
export interface MasiPictureTries {
  triesLeft: number;
  contacts: { contactId: number; sources: MasiPictureSourceTries[] }[];
}

/** What each source has come to for this person's pictures. */
export function fetchMasiPictureTries(
  personId: number,
  signal?: AbortSignal,
): Promise<MasiPictureTries> {
  return masiGet(`/persons/${personId}/picture-tries`, signal, 'load the picture tries');
}

/**
 * Which of these contacts have a picture: contact id to the newest picture's id, in one request.
 *
 * A list of people showing faces asks once for all of them; asking per person made fifty names cost fifty round trips.
 */
export function fetchMasiContactPicturesFor(
  contactIds: number[],
  signal?: AbortSignal,
): Promise<Record<number, number>> {
  if (contactIds.length === 0) return Promise.resolve({});
  const q = contactIds.map((id) => `contactIds=${id}`).join('&');
  return masiGet(`/contacts/pictures/for?${q}`, signal, 'load the pictures');
}

/** The pictures collected for a contact, newest first. */
export function fetchMasiContactPictures(
  contactId: number,
  signal?: AbortSignal,
): Promise<MasiContactPicture[]> {
  return masiGet(`/contacts/${contactId}/pictures`, signal, 'load the pictures');
}

/** A picture's bytes as a blob: an <img> cannot send the token itself, so the fetch does. */
export async function fetchMasiContactPictureBlob(
  contactId: number,
  pictureId: number,
  signal?: AbortSignal,
): Promise<Blob> {
  const response = await apiFetch(`${API_BASE}/masi/contacts/${contactId}/pictures/${pictureId}`, {
    signal,
  });
  if (!response.ok) {
    const data = await readErrorBody(response);
    throw new Error(data.error || 'Failed to load the picture');
  }
  return response.blob();
}

/** What the contact-picture lane has come to: switched on, what it stored, and how many contacts wait. */
export interface MasiPictureStatus {
  enabled: boolean;
  face: boolean;
  perTick: number;
  tick: string;
  revisit: string;
  contactsWithAPicture: number;
  lookupsByOutcome: Record<string, number>;
  askedToday: number;
  dueNow: number;
}

/**
 * Whether the picture lane is working, in one answer: "off", "nothing found" and "everything failing" all looked the
 * same in the UI until this existed.
 */
export function fetchMasiPictureStatus(signal?: AbortSignal): Promise<MasiPictureStatus> {
  return masiGet('/contacts/pictures/status', signal, 'load the picture status');
}

/** The operator's force pass: visits every contact due right now, up to limit, on the server's own thread. */
export function collectMasiPictures(limit = 200): Promise<{ started: number }> {
  return masiSend(
    `/contacts/pictures/collect?limit=${limit}`,
    'POST',
    undefined,
    'start the picture pass',
  );
}

/**
 * The people tied to one company - who posted for it, who represents it, who was spoken to - by name, the first
 * {@code size} of them, with how many there are: the people list's own query, narrowed to the company.
 */
export function fetchMasiCompanyPersons(
  id: number,
  size: number,
  signal?: AbortSignal,
): Promise<Paged<MasiPerson>> {
  return fetchMasiPersons({ company: id, sort: COMPANY_PEOPLE_SORT, size }, signal);
}

/** The order a company's people are shown in, on its card and in the people list it links to. */
export const COMPANY_PEOPLE_SORT = 'nameNorm,asc';

export function patchMasiPerson(
  id: number,
  patch: {
    name?: string;
    title?: string;
    email?: string;
    phone?: string;
    doNotContact?: boolean;
    userNote?: string;
  },
): Promise<MasiPerson> {
  return masiSend(`/persons/${id}`, 'PATCH', patch, 'save the person');
}

/**
 * A "Show" of the Sources page (masi SourceFilter): every enabled source, the ones running now, the ones wanting a look
 * (degraded, failing or switched off by their failures), or one state - OK, DEGRADED and FAILING are enabled ones,
 * DISABLED_AUTO is switched off by its failures, OFF by hand.
 */
export type MasiSourceState =
  'ENABLED' | 'RUNNING' | 'ATTENTION' | 'OK' | 'DEGRADED' | 'FAILING' | 'DISABLED_AUTO' | 'OFF';

/**
 * How many sources each "Show" lists, and ALL of them: each its filter's rows counted, so a count is the total of that
 * filter's pages. Masi counts every key, every time (SourceCounts.now): a key missing is no answer of masi's, never 0.
 */
export type MasiSourceCounts = Record<MasiSourceState | 'ALL', number>;

/**
 * How many sources each "Show" listed when a report was written. A report stored before masi counted its sources has
 * no RUNNING and no DISABLED_AUTO: masi reads it from the health the report kept, which saw neither. Every other key
 * is there.
 */
export type MasiReportSourceCounts = Omit<MasiSourceCounts, 'RUNNING' | 'DISABLED_AUTO'> &
  Partial<Pick<MasiSourceCounts, 'RUNNING' | 'DISABLED_AUTO'>>;

/** The Sources page's request: the search, the "Show", the sort (`column,asc|desc`) and the page. */
export interface MasiSourceFilter {
  q?: string;
  state?: MasiSourceState;
  sort?: string;
  page: number;
  size: number;
}

/** A page of the sources (masi GET /sources): the search, the "Show", the sort and the page. */
export function fetchMasiSourcePage(
  filter: MasiSourceFilter,
  signal?: AbortSignal,
): Promise<Paged<MasiSource>> {
  return masiGet(`/sources${query({ ...filter })}`, signal, 'load sources');
}

/**
 * A page of the sources and every "Show"'s count (masi GET /sources and /sources/counts, asked at once, neither
 * waiting on the other): either failing is the page's failure - a page is not shown without its counts.
 */
export async function fetchMasiSourceList(
  filter: MasiSourceFilter,
  signal?: AbortSignal,
): Promise<{ page: Paged<MasiSource>; counts: MasiSourceCounts }> {
  const [page, counts] = await Promise.all([
    fetchMasiSourcePage(filter, signal),
    masiGet<MasiSourceCounts>('/sources/counts', signal, 'load the source counts'),
  ]);
  return { page, counts };
}

/** One source, as a row of the Sources page shows it. */
export function fetchMasiSource(id: number, signal?: AbortSignal): Promise<MasiSource> {
  return masiGet(`/sources/${id}`, signal, 'load the source');
}

export interface MasiAssistant {
  enabled: boolean;
  gmailReady: boolean;
  linkedinReady: boolean;
}

export function fetchMasiAssistant(signal?: AbortSignal): Promise<MasiAssistant> {
  return masiSend('/assistant', 'GET', undefined, 'load the assistant', signal);
}

export function patchMasiAssistant(enabled: boolean): Promise<MasiAssistant> {
  return masiSend('/assistant', 'PATCH', { enabled }, 'switch the assistant');
}

/**
 * An AI lane's switch: whether it is switched on, the deployment's value, the web UI's switch over it (null: none set),
 * and its pause in force - until when and why (both null: not paused): a switched-on lane paused runs after.
 */
export interface MasiLane {
  on: boolean;
  deployed: boolean;
  set: boolean | null;
  pausedUntil: string | null;
  pause: MasiPauseKind | null;
}

/** Why a lane is paused: a limit reached (the day's, the month's, its share of the day), or the account refused. */
export type MasiPauseKind =
  | 'DAY_LIMIT'
  | 'MONTH_LIMIT'
  | 'SHARE_LIMIT'
  | 'NO_CREDIT'
  | 'KEY_REFUSED'
  | 'NOT_PERMITTED'
  | 'OTHER';

export type MasiLaneName = 'analysis' | 'matching';

/**
 * The lanes, whether masi can call the AI at all (no key, or the AI switched off: no lane runs), and the AI's own switch
 * - every call to Anthropic (absent from a masi before the switch).
 */
export interface MasiLanes {
  analysis: MasiLane;
  matching: MasiLane;
  aiReady: boolean;
  ai?: { on: boolean };
  /** The account's last refusal, kept until the API answers a call (absent from a masi before it). */
  account?: MasiAccountRefusal | null;
}

/** Why the Anthropic account refused masi, since when (the first refusal of this reason in a row) and when last. */
export interface MasiAccountRefusal {
  reason: 'NO_CREDIT' | 'KEY_REFUSED' | 'NOT_PERMITTED';
  since: string;
  last: string;
}

export function fetchMasiLanes(signal?: AbortSignal): Promise<MasiLanes> {
  return masiSend('/lanes', 'GET', undefined, 'load the AI lanes', signal);
}

/** A lane on (true) or off (false), or back to the deployment's value (null); the AI's own switch on or off. */
export function patchMasiLanes(
  lanes: Partial<Record<MasiLaneName, boolean | null>> & { ai?: boolean },
): Promise<MasiLanes> {
  return masiSend('/lanes', 'PATCH', lanes, 'switch the AI lanes');
}

/**
 * One AI budget: the value in force, the deployment's, whether the web UI's setting is the one in force, and what was
 * spent against it (today, or this month for the month's).
 */
export interface MasiBudget {
  value: number;
  configured: number;
  set: boolean;
  spent: number;
}

/** The AI budgets: the day's and the month's USD, and each capped purpose's share of the day. */
export interface MasiAiBudget {
  daily: MasiBudget;
  monthly: MasiBudget;
  shares: Record<string, MasiBudget>;
}

/** A change to the budgets: a value sets one, null clears it (the deployment's stands again); one left out is left. */
export interface MasiAiBudgetChange {
  daily?: number | null;
  monthly?: number | null;
  shares?: Record<string, number | null>;
}

export function fetchMasiAiBudget(signal?: AbortSignal): Promise<MasiAiBudget> {
  return masiSend('/ai-budget', 'GET', undefined, 'load the AI budget', signal);
}

export function patchMasiAiBudget(change: MasiAiBudgetChange): Promise<MasiAiBudget> {
  return masiSend('/ai-budget', 'PATCH', change, 'save the AI budget');
}

/**
 * `minIntervalMs`: the pause between its requests, 0 for none, its other settings untouched; masi answers 400 to what is no
 * whole number of milliseconds, a text among them.
 */
export function patchMasiSource(
  id: number,
  patch: {
    cron?: string;
    enabled?: boolean;
    configJson?: string;
    minIntervalMs?: number | string;
  },
): Promise<MasiSource> {
  return masiSend(`/sources/${id}`, 'PATCH', patch, 'save the source');
}

export function runMasiSource(id: number): Promise<void> {
  return masiSend(`/sources/${id}/run`, 'POST', undefined, 'start the run');
}

/** One change of a source's config, switch or schedule: what, from what to what, by whom, when (ops plan 110 PR 4). */
export interface MasiSourceChange {
  field: string;
  oldValue: string | null;
  newValue: string | null;
  changedBy: string;
  changedAt: string;
}

/** A source's changes, newest first. */
export function fetchMasiSourceHistory(
  id: number,
  signal?: AbortSignal,
): Promise<MasiSourceChange[]> {
  return masiGet(`/sources/${id}/history`, signal, 'load the changes');
}

/** The deployment's own switches, as the running masi has them. */
export function fetchMasiSwitches(signal?: AbortSignal): Promise<Record<string, unknown>> {
  return masiGet('/sources/switches', signal, 'load the switches');
}

export function fetchMasiSourceRuns(
  id: number,
  signal?: AbortSignal,
  sort?: string,
): Promise<Paged<MasiSourceRun>> {
  return masiGet(`/sources/${id}/runs${query({ size: 20, sort })}`, signal, 'load runs');
}

/** The caller's packages; with an event and the period's from/to, exactly the ones a report's funnel figure counts. */
export function fetchMasiPackages(
  filter: { status?: string; job?: number; event?: MasiPackageEvent; from?: string; to?: string },
  signal?: AbortSignal,
): Promise<MasiPackage[]> {
  return masiGet(`/packages${query({ ...filter })}`, signal, 'load packages');
}

/**
 * A page of the caller's packages, sorted by the server (`sort` as `column,asc|desc`): the queue grows with every
 * matched job, so it is never read whole. The page size is clamped by masi (200 at most).
 */
export function fetchMasiPackagePage(
  filter: {
    status?: string;
    event?: MasiPackageEvent;
    from?: string;
    to?: string;
    page: number;
    size: number;
    sort?: string;
  },
  signal?: AbortSignal,
): Promise<Paged<MasiPackageRow>> {
  return masiGet(`/packages/page${query({ ...filter })}`, signal, 'load packages');
}

export function fetchMasiPackage(id: number, signal?: AbortSignal): Promise<MasiPackage> {
  return masiGet(`/packages/${id}`, signal, 'load the package');
}

/** A package language: a language masi writes, or 'auto' to follow the posting. */
export type MasiPackageLanguage = 'auto' | 'en' | 'et';

export function requestMasiPackage(
  jobId: number,
  language?: MasiPackageLanguage,
): Promise<MasiPackage> {
  const asked = language === undefined || language === 'auto' ? undefined : language;
  return masiSend(
    `/jobs/${jobId}/packages${query({ language: asked })}`,
    'POST',
    undefined,
    'prepare the package',
  );
}

export function reviewMasiPackage(
  id: number,
  action: 'REVIEWED' | 'APPLIED' | 'SKIPPED',
  notes?: string,
  response?: string,
): Promise<MasiPackage> {
  return masiSend(
    `/packages/${id}/review`,
    'POST',
    { action, notes, response },
    'review the package',
  );
}

/** Regenerates; a language changes the package's (and 'auto' hands it back to the posting), none keeps it. */
/** The operator's own CV and letter for a PREPARED or REVIEWED package: masi makes its PDF and letter again from them. */
export function saveMasiPackageContent(id: number, content: MasiTunedCv): Promise<MasiPackage> {
  return masiSend(`/packages/${id}/content`, 'PUT', content, 'save the edit');
}

export function regenerateMasiPackage(
  id: number,
  language?: MasiPackageLanguage,
): Promise<MasiPackage> {
  return masiSend(
    `/packages/${id}/regenerate${query({ language })}`,
    'POST',
    undefined,
    'regenerate the package',
  );
}

export function fetchMasiRetuneEstimate(
  signal?: AbortSignal,
): Promise<{ count: number; estimatedUsd: number }> {
  return masiGet('/packages/retune', signal, 'estimate the re-tune');
}

export function retuneMasi(): Promise<{ count: number; estimatedUsd: number }> {
  return masiSend('/packages/retune', 'POST', undefined, 're-tune');
}

/** The artifact is a file the browser opens itself; the token rides in a header, so fetch it as a blob. */
/** A package's file and the name masi gives it (the operator's, e.g. `Mari-Maasikas-CV.pdf`); null when it gives none. */
export interface MasiArtifactFile {
  blob: Blob;
  filename: string | null;
}

export async function fetchMasiArtifact(
  id: number,
  kind: 'CV_PDF' | 'LETTER_TXT',
): Promise<MasiArtifactFile> {
  const response = await apiFetch(
    `${API_BASE}/masi/packages/${id}/artifacts/${kind.toLowerCase()}`,
  );
  if (!response.ok) throw new Error('Failed to fetch the artifact');
  const disposition = response.headers?.get('Content-Disposition') ?? '';
  const named = /filename="([^"]+)"/.exec(disposition);
  return { blob: await response.blob(), filename: named ? named[1] : null };
}

/**
 * Where a package's mail is: claimed by the press that sends it, then SENT; FAILED (it did not leave), which a new press
 * claims again; or UNKNOWN (it may have left), which only the operator's explicit confirmation sends again.
 */
export type MasiSendStatus = 'CLAIMED' | 'SENT' | 'FAILED' | 'UNKNOWN';

/**
 * A package's send: who it was for (`toName`, `toAddress`: the person and their own address, as the press saw them; null
 * on a send made before masi kept them), where it went (`deliveredTo`: their address, or outside production the sink),
 * and what came of it. For an UNKNOWN send only: `token`, what a press that sends it again carries as the
 * confirmation, and `note`, what to check first.
 */
export interface MasiPackageSend {
  contactId: number | null;
  toName: string | null;
  toAddress: string | null;
  deliveredTo: string;
  status: MasiSendStatus;
  error: string | null;
  messageId: string | null;
  claimedAt: string | null;
  sentAt: string | null;
  attempt: number;
  token: string | null;
  note: string | null;
}

/** One person a posting of the job named, with the address it published; `postedAt`: the newest such posting. */
export interface MasiSendRecipient {
  contactId: number;
  name: string | null;
  title: string | null;
  email: string;
  postedAt: string | null;
}

/** The attached CV: the file the operator reviewed. `size` in bytes. */
export interface MasiSendAttachment {
  name: string;
  contentType: string;
  size: number;
  sha256: string;
}

/**
 * Exactly the mail a press would send. `to`: who may receive it, newest posting first (`defaultContactId` the first; empty
 * when the postings named nobody with an address). `bcc`: null outside production, where `deliveredTo` is the sink that
 * takes the mail instead and `note` says so. `applyAt`: where the postings say to apply. `hash`: what the press carries.
 */
export interface MasiSendPreview {
  packageId: number;
  from: string;
  replyTo: string;
  bcc: string | null;
  to: MasiSendRecipient[];
  defaultContactId: number | null;
  subject: string;
  body: string;
  attachment: MasiSendAttachment;
  deliveredTo: string | null;
  note: string | null;
  applyAt: string[];
  lastSend: MasiPackageSend | null;
  hash: string;
}

/**
 * What one press did, when its mail left: `outcome` SENT (200: the send recorded, the package APPLIED), or LEFT_UNRECORDED
 * (202: the mail left with `messageId` and masi has not recorded it yet - it keeps trying; never send it again).
 */
export interface MasiSent {
  outcome: 'SENT' | 'LEFT_UNRECORDED';
  messageId: string | null;
  send: MasiPackageSend;
  packageStatus: string;
}

/**
 * The mail a press on Send would send now, or null when sending is switched off (404 — the page then offers no Send).
 * A package that cannot be sent (not REVIEWED, its job closed, a file gone) is a 409, and sending switched on but not
 * configured a 503: both throw with masi's reason.
 */
export async function fetchMasiSendPreview(
  id: number,
  signal?: AbortSignal,
): Promise<MasiSendPreview | null> {
  const response = await apiFetch(`${API_BASE}/masi/packages/${id}/send-preview`, { signal });
  if (response.status === 404) return null;
  if (!response.ok) {
    const data = await readErrorBody(response);
    throw new Error(data.error || 'Failed to load the mail');
  }
  return readJson<MasiSendPreview>(response);
}

/** A press masi refused, with its status: a 502 may be a mail that left (UNKNOWN), which the press's caller looks up. */
export class MasiSendRefused extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'MasiSendRefused';
    this.status = status;
  }
}

/** The press as masi reads it; `resendUnknown` with `unknownToken` only to send again a send of UNKNOWN outcome. */
interface MasiSendRequest {
  contactId: number;
  previewHash: string;
  resendUnknown?: true;
  unknownToken?: string;
}

/**
 * One press: the previewed mail, to the contact chosen among the preview's. `unknownToken` (the UNKNOWN last send's
 * token) is the operator's explicit confirmation to send again a package whose last send may have left. Every refusal
 * (409: stale preview, not sendable, another press holds it, an UNKNOWN send not confirmed; 502: it did not leave, or may
 * have; 503: not configured) throws MasiSendRefused with masi's reason and the status. A mail that left is an answer,
 * never a refusal: SENT, or LEFT_UNRECORDED. Nothing retries.
 */
export async function sendMasiPackage(
  id: number,
  contactId: number,
  previewHash: string,
  unknownToken?: string,
): Promise<MasiSent> {
  const body: MasiSendRequest =
    unknownToken === undefined
      ? { contactId, previewHash }
      : { contactId, previewHash, resendUnknown: true, unknownToken };
  const response = await apiFetch(`${API_BASE}/masi/packages/${id}/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const data = await readErrorBody(response);
    throw new MasiSendRefused(response.status, data.error || 'Failed to send the application');
  }
  return readJson<MasiSent>(response);
}

/** The package's send so far, or null when there is none (or sending is switched off: 404 either way). */
export async function fetchMasiPackageSend(
  id: number,
  signal?: AbortSignal,
): Promise<MasiPackageSend | null> {
  const response = await apiFetch(`${API_BASE}/masi/packages/${id}/send`, { signal });
  if (response.status === 404) return null;
  if (!response.ok) {
    const data = await readErrorBody(response);
    throw new Error(data.error || 'Failed to load the send');
  }
  return readJson<MasiPackageSend>(response);
}

/** A period's figures, every one from a timestamp later ticks never rewrite; the funnel is the caller's own. */
export interface MasiStats {
  from: string;
  to: string;
  registry: {
    newJobs: number;
    closedJobs: number;
    /** Closed jobs that came back in the period: neither new nor closed in it. */
    repostedJobs: number;
    newListings: number;
    closedListings: number;
    medianListingLifetimeHours: number | null;
    /**
     * True when the counts are of rows, as the lists they link to count them. A report stored before has none: its
     * closed and reposted jobs and closed listings were log entries (a job closed twice was two).
     */
    rowsExact?: boolean | null;
  };
  /** The sources with the most new listings in the period, at most 25. */
  sources: MasiSourceStats[];
  /**
   * The sources not listed above, summed, so the rows and this add up to the registry's totals. Masi sends it every
   * time - a period it stored listing every source is read with one, empty (no source) when it listed no more than 25.
   */
  sourcesRest: MasiSourcesRest;
  topCompanies: Array<{ id: number; name: string | null; newJobs: number }>;
  titles: Array<{ value: string; count: number }>;
  seniority: Record<string, number>;
  remote: Record<string, number>;
  techTags: Record<string, number>;
  /**
   * Over the new jobs that posted a figure in euros of a stated period, as euros a full-time month. A masi from before
   * it read the unit sends no `excluded`, and a report stored before then has `excluded: null`: in both the figures are
   * the sources' own numbers in whatever unit they had.
   */
  salary: {
    posted: number;
    lowest: number | null;
    medianMin: number | null;
    medianMax: number | null;
    highest: number | null;
    /** New jobs whose figure is in another currency or of no stated period: counted and left out. */
    excluded?: number | null;
  };
  funnel: { requested: number; applied: number; averagePackageCostUsd: number | null };
  /**
   * The caller's outcomes in the period: interviews held by the language applied in ('none': not known), and the
   * responses their log holds by kind. Absent (or null) on a report stored before masi counted them.
   */
  outcomes?: MasiOutcomes | null;
  llm: {
    totalUsd: number;
    byPurpose: Record<string, number>;
    byModel: Record<string, number>;
    calls: Record<string, number>;
    tokens: { input: number; cacheRead: number; cacheWrite: number; output: number };
  };
}

/** One source's figures in a period. */
export interface MasiSourceStats {
  key: string;
  name: string;
  newListings: number;
  closedListings: number;
  runs: Record<string, number>;
}

/** The sources of a period not listed by name: how many, and their figures summed. */
export interface MasiSourcesRest {
  sources: number;
  newListings: number;
  closedListings: number;
  runs: Record<string, number>;
}

export type MasiResponse = 'REPLIED' | 'INTERVIEW' | 'OFFER' | 'REJECTED';

export interface MasiOutcomes {
  interviews: number;
  interviewsByLanguage: Record<string, number>;
  responses: Record<MasiResponse, number>;
}

export type MasiReportKind = 'WEEKLY' | 'MONTHLY' | 'PERIOD';

export interface MasiReportSummary {
  id: number;
  kind: MasiReportKind;
  periodStart: string;
  periodEnd: string;
  generatedAt: string;
}

/** A stored report: the period's stats plus what the registry looked like when it was written. */
export interface MasiReport extends MasiReportSummary {
  stats: MasiStats;
  snapshot: {
    asOf: string;
    openJobs: number;
    companiesHiring: number;
    /**
     * The sources that wanted a look at generation, worst first, at most 50, each its state (DEGRADED, FAILING,
     * DISABLED_AUTO); how many there were is in the counts.
     */
    sourceHealth: Record<string, string>;
    packagesNow: Record<string, number>;
    /** How many sources each "Show" listed at generation. */
    sourceCounts: MasiReportSourceCounts;
  };
  /** The assistant's report, with the caller's own part alone (masi AssistantReport.View); absent in one stored before it. */
  assistant?: MasiAssistantReport | null;
}

/** One month or week of the registry, everyone's (masi AssistantReport.Bucket). Days are calendar days, both inclusive. */
export interface MasiReportBucket {
  from: string;
  to: string;
  /** cut by the period's ends: fewer days than a whole month or week */
  partial: boolean;
  newJobs: number;
  newListings: number;
  closedJobs: number;
  repostedJobs: number;
  aiUsd: number;
}

/** The caller's month or week, keyed by its first day (masi AssistantReport.Steps). */
export interface MasiReportSteps {
  from: string;
  scored: number;
  goodMatches: number;
  prepared: number;
  applied: number;
  sentByMail: number;
  replies: number;
  interviewInvitations: number;
  offers: number;
  rejections: number;
  callsHeld: number;
}

export type MasiApplicationStage =
  | 'SENT'
  | 'REPLIED'
  | 'INVITED'
  | 'CALL_BOOKED'
  | 'INTERVIEW_BOOKED'
  | 'CALL_HELD'
  | 'INTERVIEW_HELD'
  | 'OFFER'
  | 'REJECTED';

export type MasiTimelineKind =
  | 'POSTING_APPEARED'
  | 'APPLIED'
  | 'MESSAGE_RECEIVED'
  | 'MESSAGE_SENT'
  | 'INVITED'
  | 'CALL_LOGGED'
  | 'BOOKED'
  | 'HELD'
  | 'CANCELLED'
  | 'NO_SHOW'
  | 'NOT_MARKED'
  | 'PLANNED'
  | 'OFFER'
  | 'REJECTED'
  | 'NOTE'
  | 'POSTING_CLOSED'
  | 'POSTING_REOPENED';

/** A booking of the calendar an event is of: never its location, only the medium read from it. */
export interface MasiTimelineBooking {
  kind: MasiCalendarEvent['kind'];
  startsAt: string;
  minutes: number | null;
  medium: 'GOOGLE_MEET' | 'MICROSOFT_TEAMS' | 'ZOOM' | 'PHONE' | 'OTHER' | null;
  title: string | null;
}

/** One dated event of an application; `planned`: still to come at the report's end; `note`: the operator's own words. */
export interface MasiTimelineEvent {
  at: string;
  kind: MasiTimelineKind;
  planned: boolean;
  booking: MasiTimelineBooking | null;
  note: string | null;
}

/** An application's month: `month` indexes the report's months; its status as of that month's end. */
export interface MasiTimelineGroup {
  month: number;
  from: string;
  status: { stage: MasiApplicationStage; at: string | null; postingClosedAt: string | null };
  continuedFromPrevious: boolean;
  continuesNext: boolean;
  events: MasiTimelineEvent[];
}

export interface MasiTimelineApplication {
  number: number;
  packageId: number;
  jobId: number;
  company: string | null;
  role: string | null;
  matchScore: number | null;
  sentAt: string;
  how: {
    kind: 'EMAIL' | 'BY_HAND';
    address: string | null;
    applyUrl: string | null;
    postingUrl: string | null;
  };
  contact: { named: boolean; name: string | null; email: string | null };
  groups: MasiTimelineGroup[];
  eventsLeftOut: number;
}

/** One window's market (masi AssistantReport.Side); closed and reposted are null like for like. */
export interface MasiMarketSide {
  from: string;
  to: string;
  boards: number;
  newJobs: number;
  newListings: number;
  closedJobs: number | null;
  repostedJobs: number | null;
  remote: Record<string, number>;
  seniorityStated: number;
  seniorAndAbove: number;
  salaryPosted: number;
  salaryMedianLow: number | null;
  salaryMedianHigh: number | null;
  topSkills: string[];
  medianListingLifetimeHours: number | null;
  busiest: { key: string; name: string; newListings: number }[];
}

/** The caller's own part of an assistant report (masi AssistantReport.Mine). */
export interface MasiReportMine {
  cv: { id: number; version: number; language: string; activatedAt: string } | null;
  months: MasiReportSteps[];
  weeks: MasiReportSteps[];
  glance: {
    applied: number;
    sentByMail: number;
    replies: number;
    interviewInvitations: number;
    callsHeld: number;
    callsComingUp: number;
    rejections: number;
    offers: number;
    postingToApplicationMedianHours: number | null;
  };
  funnel: {
    newJobs: number;
    scored: number;
    goodMatches: number;
    applied: number;
    replies: number;
    interviewInvitations: number;
    offers: number;
  };
  /** each figure with nothing in the period, and why (masi AssistantReport.Empty) */
  empty: Record<string, string>;
  /** absent in a report stored before the timelines */
  timeline: {
    most: number;
    leftOut: number;
    applications: MasiTimelineApplication[];
  } | null;
}

/** The assistant's report of a period (masi AssistantReport.View): everyone's figures and the caller's own part. */
export interface MasiAssistantReport {
  shape: number;
  from: string;
  to: string;
  days: number;
  zone: string;
  generatedAt: string;
  goodMatchFrom: number;
  sending: boolean;
  months: MasiReportBucket[];
  weeks: MasiReportBucket[];
  /** why a period has no weeks (LONGER_THAN_13_WEEKS), else null */
  weeksLeftOut: string | null;
  market: {
    current: MasiMarketSide;
    previous: MasiMarketSide;
    likeBoards: number;
    likeCurrent: MasiMarketSide;
    likePrevious: MasiMarketSide;
    runHistoryFrom: string | null;
    runsLeftOut: string | null;
  };
  aiCost: { totalUsd: number; byPurpose: Record<string, number> };
  mine: MasiReportMine;
}

/** Calendar days in the registry's zone, both ends inclusive. */
/** One day of the live stats, counted as the window's totals are (masi GET /stats/daily). */
export interface MasiStatsDay {
  day: string;
  newJobs: number;
  closedJobs: number;
  repostedJobs: number;
  newListings: number;
  closedListings: number;
  /** The caller's own applications that day. */
  applied: number;
  llmUsd: number;
  llmCalls: Record<string, number>;
}

/** The live stats' window day by day, for its charts. */
export function fetchMasiStatsDaily(
  from: string,
  to: string,
  signal?: AbortSignal,
): Promise<MasiStatsDay[]> {
  return masiGet(`/stats/daily${query({ from, to })}`, signal, 'load the days');
}

export function fetchMasiStats(from: string, to: string, signal?: AbortSignal): Promise<MasiStats> {
  return masiGet(`/stats${query({ from, to })}`, signal, 'load stats');
}

export function fetchMasiReports(
  kind?: MasiReportKind,
  signal?: AbortSignal,
): Promise<MasiReportSummary[]> {
  return masiGet(`/reports${query({ kind })}`, signal, 'load reports');
}

export function fetchMasiReport(id: number, signal?: AbortSignal): Promise<MasiReport> {
  return masiGet(`/reports/${id}`, signal, 'load the report');
}

/** "Mail me this report": the weekly digest of a stored report, now, to the caller. The answer has no body. */
export async function mailMasiReportDigest(id: number): Promise<void> {
  const response = await apiFetch(`${API_BASE}/masi/reports/${id}/digest`, { method: 'POST' });
  if (!response.ok) {
    const data = await readErrorBody(response);
    throw new Error(data.error || 'Failed to mail the digest');
  }
}

/** Writes (or returns) the report for the period containing `day`; without a day, the last complete one. */
export function generateMasiReport(kind: 'WEEKLY' | 'MONTHLY', day?: string): Promise<MasiReport> {
  return masiSend('/reports/generate', 'POST', { kind, day }, 'generate the report');
}

/**
 * Writes (or returns) the PERIOD report of the days `from` to `to`, both inclusive: masi refuses one shorter than a week,
 * longer than half a year, or not ended 6 hours before, and says which.
 */
export function generateMasiPeriodReport(from: string, to: string): Promise<MasiReport> {
  return masiSend('/reports/generate', 'POST', { from, to }, 'generate the report');
}

/** How a user's scope counts jobs that can be done remotely: beside those on site, alone, or not at all. */
export type MasiRemoteChoice = 'ALSO' | 'ONLY' | 'OFF';

/**
 * The caller's own scope as it applies now. `jobsFollowList`: no countries chosen, so every country on applies, one turned
 * on later included. A companies or people list "same as jobs" follows the jobs' one. `available`: the countries on.
 */
export interface MasiScope {
  jobCountries: string[];
  jobsFollowList: boolean;
  remote: MasiRemoteChoice;
  companyCountries: string[];
  companiesSameAsJobs: boolean;
  personCountries: string[];
  peopleSameAsJobs: boolean;
  saved: boolean;
  available: Array<{ code: string; name: string }>;
}

/** The caller's new scope, whole: null countries follow the list (jobs) or the jobs' countries (companies, people). */
export interface MasiScopeChange {
  jobCountries: string[] | null;
  remote: MasiRemoteChoice;
  companyCountries: string[] | null;
  personCountries: string[] | null;
}

export function fetchMasiScope(signal?: AbortSignal): Promise<MasiScope> {
  return masiGet('/me/scope', signal, 'load your countries');
}

export function saveMasiScope(change: MasiScopeChange): Promise<MasiScope> {
  return masiSend('/me/scope', 'PUT', change, 'save your countries');
}

/**
 * An EU country as an admin sees it: whether masi collects for it now, ever did, and may be asked to (`ready`: one never
 * on needs its places in masi first). `changedAt` is null for one never on.
 */
export interface MasiMarketCountry {
  code: string;
  name: string;
  on: boolean;
  everOn: boolean;
  changedAt: string | null;
  changedBy: string | null;
  ready: boolean;
  places: number;
}

export function fetchMasiMarketCountries(signal?: AbortSignal): Promise<MasiMarketCountry[]> {
  return masiGet('/admin/countries', signal, 'load the countries');
}

export function switchMasiMarketCountry(code: string, on: boolean): Promise<MasiMarketCountry> {
  return masiSend(`/admin/countries/${code}`, 'PUT', { on }, 'switch the country');
}
