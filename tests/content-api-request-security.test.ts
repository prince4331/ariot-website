/** CMS03-D1-R request-security regressions — real Request + ReadableStream; mocked gates. */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { AuthenticationError, AuthorizationError } from '@/server/auth/errors';
import { createSaveContentDraftApi } from '@/server/admin/content/content-api-handlers';
import { MAX_DRAFT_BODY_BYTES } from '@/server/admin/content/content-api-request';
import type { DraftSaveResult } from '@/server/admin/content/content-draft-types';
import { validDocument } from './robotics-content-fixtures.ts';

const URL_PATH = 'https://admin.ariottech.com/api/admin/content/robotics/draft';
const ORIGIN = 'https://admin.ariottech.com';
const TOKEN = '2026-01-01T00:00:00.000Z';
const NEXT = '2026-02-01T00:00:00.000Z';
interface Tracker {
  reads: number;
  closed: boolean;
  readerReads: number;
  readerCancels: number;
}

function tracker(): Tracker {
  return { reads: 0, closed: false, readerReads: 0, readerCancels: 0 };
}

function allow(): Promise<void> {
  return Promise.resolve();
}

function denyAuthentication(): Promise<void> {
  return Promise.reject(new AuthenticationError());
}

function denyAuthorization(): Promise<void> {
  return Promise.reject(new AuthorizationError());
}

function result(): DraftSaveResult {
  return { key: 'robotics', outcome: 'updated', schemaVersion: 1, updatedAt: NEXT };
}

function makeHandler(authorize: () => Promise<void>, serviceFailure?: unknown) {
  const calls: unknown[] = [];
  const handler = createSaveContentDraftApi({
    authorize,
    save: async (input) => {
      calls.push(input);
      if (serviceFailure) throw serviceFailure;
      return result();
    },
  });
  return { handler, calls };
}

function validBody(): Record<string, unknown> {
  return { document: validDocument(), expectedUpdatedAt: TOKEN };
}

function jsonBytes(body: unknown, trailingSpaces = 0): Uint8Array {
  const encoder = new TextEncoder();
  const base = encoder.encode(JSON.stringify(body));
  if (trailingSpaces === 0) return base;
  const bytes = new Uint8Array(base.byteLength + trailingSpaces);
  bytes.set(base);
  bytes.fill(0x20, base.byteLength);
  return bytes;
}

const BASE_LENGTH = jsonBytes(validBody()).byteLength;

function streamFrom(bytes: Uint8Array, chunks: number, state: Tracker): ReadableStream<Uint8Array> {
  let offset = 0;
  const size = Math.max(1, Math.ceil(bytes.byteLength / chunks));
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (state.closed) return;
      if (offset >= bytes.byteLength) {
        state.closed = true;
        controller.close();
        return;
      }
      state.reads += 1;
      const end = Math.min(offset + size, bytes.byteLength);
      controller.enqueue(bytes.subarray(offset, end));
      offset = end;
    },
  });
}

/** Counts reads/cancels made through the reader the handler itself obtains. */
function instrument(request: Request, state: Tracker): void {
  const body = request.body;
  if (!body) return;
  const getReader = body.getReader.bind(body);
  Object.defineProperty(body, 'getReader', {
    configurable: true,
    value: () => {
      const reader = getReader();
      const read = reader.read.bind(reader);
      const cancel = reader.cancel.bind(reader);
      Object.defineProperty(reader, 'read', {
        configurable: true,
        value: () => {
          state.readerReads += 1;
          return read();
        },
      });
      Object.defineProperty(reader, 'cancel', {
        configurable: true,
        value: (reason?: unknown) => {
          state.readerCancels += 1;
          return cancel(reason);
        },
      });
      return reader;
    },
  });
}

function streamRequest(
  bytes: Uint8Array,
  state: Tracker,
  chunks = 1,
  headers: Record<string, string> = {},
): Request {
  const request = new Request(URL_PATH, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', origin: ORIGIN, ...headers },
    body: streamFrom(bytes, chunks, state),
    duplex: 'half',
  } as RequestInit);
  instrument(request, state);
  return request;
}

function instrumentedRequest(): { request: Request; bodyAccesses: () => number } {
  const request = new Request(URL_PATH, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify(validBody()),
  });
  const body = request.body;
  let accesses = 0;
  Object.defineProperty(request, 'body', {
    configurable: true,
    get() {
      accesses += 1;
      return body;
    },
  });
  return { request, bodyAccesses: () => accesses };
}

function assertNoStore(response: Response): void {
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
}

async function json(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>;
}

describe('bounded streaming body', () => {
  it('accepts a body exactly at the configured limit', async () => {
    const bytes = jsonBytes(validBody(), MAX_DRAFT_BODY_BYTES - BASE_LENGTH);
    assert.equal(bytes.byteLength, MAX_DRAFT_BODY_BYTES);
    const state = tracker();
    const { handler, calls } = makeHandler(allow);
    const response = await handler('robotics', streamRequest(bytes, state, 8));
    assert.equal(response.status, 200);
    assert.equal((await json(response)).updatedAt, NEXT);
    assert.equal(calls.length, 1);
    assert.equal(state.readerCancels, 0);
    assertNoStore(response);
  });

  it('rejects an oversized declared Content-Length before consuming the body', async () => {
    const state = tracker();
    const { handler, calls } = makeHandler(allow);
    const response = await handler(
      'robotics',
      streamRequest(jsonBytes(validBody()), state, 1, {
        'content-length': String(MAX_DRAFT_BODY_BYTES + 1),
      }),
    );
    assert.equal(response.status, 413);
    assert.equal((await json(response)).code, 'CONTENT_BODY_TOO_LARGE');
    assert.equal(state.readerReads, 0);
    assert.deepEqual(calls, []);
    assertNoStore(response);
  });

  it('rejects an oversized stream without Content-Length and cancels early', async () => {
    const bytes = jsonBytes(validBody(), MAX_DRAFT_BODY_BYTES * 2 - BASE_LENGTH);
    const state = tracker();
    const { handler, calls } = makeHandler(allow);
    const response = await handler('robotics', streamRequest(bytes, state, 32));
    assert.equal(response.status, 413);
    assert.equal(state.readerCancels, 1, 'reader must be cancelled on overflow');
    assert.ok(state.readerReads < 32, 'must stop reading before the final chunk');
    assert.deepEqual(calls, []);
    assertNoStore(response);
  });

  it('rejects an understated Content-Length using the streamed byte count', async () => {
    const bytes = jsonBytes(validBody(), MAX_DRAFT_BODY_BYTES + 1 - BASE_LENGTH);
    const state = tracker();
    const { handler } = makeHandler(allow);
    const response = await handler(
      'robotics',
      streamRequest(bytes, state, 16, { 'content-length': '2' }),
    );
    assert.equal(response.status, 413);
    assert.equal(state.readerCancels, 1);
  });

  it('rejects a malformed Content-Length without reading the body', async () => {
    const state = tracker();
    const { handler } = makeHandler(allow);
    const response = await handler(
      'robotics',
      streamRequest(jsonBytes(validBody()), state, 1, { 'content-length': '12abc' }),
    );
    assert.equal(response.status, 400);
    assert.equal((await json(response)).code, 'CONTENT_INVALID_CONTENT_LENGTH');
    assert.equal(state.readerReads, 0);
  });

  it('rejects empty, malformed, and invalid-UTF-8 bodies', async () => {
    const malformed = new TextEncoder().encode('{');
    for (const bytes of [new Uint8Array(0), malformed, new Uint8Array([0x7b, 0xff, 0x7d])]) {
      const state = tracker();
      const { handler, calls } = makeHandler(allow);
      const response = await handler('robotics', streamRequest(bytes, state));
      assert.equal(response.status, 400);
      assert.equal((await json(response)).code, 'CONTENT_INVALID_JSON');
      assert.deepEqual(calls, []);
      assertNoStore(response);
    }
  });
});

describe('authorization preflight', () => {
  for (const [name, gate, status, code] of [
    ['unauthenticated', denyAuthentication, 401, 'AUTHENTICATION_REQUIRED'],
    ['forbidden', denyAuthorization, 403, 'AUTHORIZATION_DENIED'],
  ] as const) {
    it(`rejects ${name} before consuming the body`, async () => {
      const { request, bodyAccesses } = instrumentedRequest();
      const { handler, calls } = makeHandler(gate);
      const response = await handler('robotics', request);
      assert.equal(response.status, status);
      assert.equal((await json(response)).code, code);
      assert.equal(bodyAccesses(), 0);
      assert.deepEqual(calls, []);
      assertNoStore(response);
    });
  }

  it('authorizes an allowed caller and reaches the draft service', async () => {
    const state = tracker();
    const { handler, calls } = makeHandler(allow);
    const response = await handler('robotics', streamRequest(jsonBytes(validBody()), state));
    assert.equal(response.status, 200);
    assert.equal(calls.length, 1);
  });

  it('keeps service-level authorization as defense in depth', async () => {
    const { handler, calls } = makeHandler(allow, new AuthorizationError());
    const response = await handler('robotics', streamRequest(jsonBytes(validBody()), tracker()));
    assert.equal(response.status, 403);
    assert.equal(calls.length, 1);
    assertNoStore(response);
  });
});

describe('origin policy', () => {
  const base = { origin: ORIGIN, cookie: 'session=1' };
  const bytes = jsonBytes(validBody());
  const cases: Array<[string, Record<string, string>, number]> = [
    ['same origin', base, 200],
    ['forwarded host', { ...base, 'x-forwarded-host': 'evil.example.com' }, 200],
    ['cross origin', { ...base, origin: 'https://evil.example.com' }, 403],
    ['null origin', { ...base, origin: 'null' }, 403],
    ['missing origin', { ...base, origin: '' }, 403],
    ['malformed origin', { ...base, origin: 'not-a-url' }, 403],
  ];

  for (const [name, headers, status] of cases) {
    it(`${name} -> ${status}`, async () => {
      const state = tracker();
      const { handler, calls } = makeHandler(allow);
      const response = await handler('robotics', streamRequest(bytes, state, 1, headers));
      assert.equal(response.status, status);
      assert.equal(calls.length, status === 200 ? 1 : 0);
      if (status !== 200) assertNoStore(response);
    });
  }
});
