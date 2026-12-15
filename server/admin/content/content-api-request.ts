/**
 * Request-boundary policy for the CMS content API (CMS03-D1 / D1-R).
 *
 * Parsing only — no business logic and no database access. The route key always
 * comes from the route parameter; the JSON body schema is derived from the
 * existing strict CMS draft schema with `key` removed, so publication fields,
 * actor fields, and route-key overrides are rejected by construction.
 */

import {
  bodyTooLargeError,
  invalidContentLengthError,
  invalidJsonError,
  invalidOriginError,
  invalidQueryError,
  unsupportedContentTypeError,
} from './content-api-response';
import { saveContentDraftRequestSchema } from './content-draft-request';
import { trustedMutationOrigins } from './content-api-origin';

/** Bounded JSON body policy, mirroring the project's pre-parse size guard. */
export const MAX_DRAFT_BODY_BYTES = 512 * 1024;

/** Lifecycle requests carry only a token (and a revision number): 4 KiB max. */
export const MAX_LIFECYCLE_BODY_BYTES = 4 * 1024;

/** Same strict CMS01 schema, minus the route-owned key. */
export const draftApiBodySchema = saveContentDraftRequestSchema.omit({ key: true });

/** Only `?includeRevisions=true|false` is accepted, at most once. */
export function parseIncludeRevisions(request: Request): boolean {
  const params = new URL(request.url).searchParams;
  for (const name of params.keys()) {
    if (name !== 'includeRevisions') throw invalidQueryError();
  }
  const values = params.getAll('includeRevisions');
  if (values.length > 1) throw invalidQueryError();
  const value = values[0];
  if (value === undefined) return false;
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw invalidQueryError();
}

/**
 * CSRF/origin guard for cookie-authenticated mutations. Mirrors Better Auth:
 * a cookie-bearing (or origin-bearing) request must declare an explicit,
 * non-null Origin/Referer from the env-derived trust list. An absent length,
 * malformed value, or explicit `null` fails closed. Forwarded-host headers are
 * never consulted, so they cannot widen the trust list.
 */
export function assertSameOriginMutation(request: Request): void {
  const originHeader = request.headers.get('origin');
  const declared = originHeader ?? request.headers.get('referer');
  if (!request.headers.has('cookie') && !declared) return;
  if (!declared || declared === 'null') throw invalidOriginError();
  let parsed: URL;
  try {
    parsed = new URL(declared);
  } catch {
    throw invalidOriginError();
  }
  // Credentials are malformed in either header. An Origin header must be a
  // bare serialized origin (no path, query, or fragment); a Referer may carry
  // a legitimate page path/query but must resolve to an approved origin.
  if (parsed.username || parsed.password || parsed.origin === 'null') {
    throw invalidOriginError();
  }
  if (originHeader !== null) {
    if ((parsed.pathname !== '/' && parsed.pathname !== '') || parsed.search || parsed.hash) {
      throw invalidOriginError();
    }
  }
  const servingOrigin = new URL(request.url).origin;
  if (!trustedMutationOrigins(servingOrigin).includes(parsed.origin)) {
    throw invalidOriginError();
  }
}

export function assertJsonContentType(request: Request): void {
  const declared = request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
  if (declared !== 'application/json') throw unsupportedContentTypeError();
}

/** A declared length is a pre-check only; the stream below is authoritative. */
function declaredContentLength(request: Request): number | null {
  const raw = request.headers.get('content-length');
  if (raw === null) return null;
  if (!/^\d+$/.test(raw)) throw invalidContentLengthError();
  const value = Number(raw);
  if (!Number.isSafeInteger(value)) throw invalidContentLengthError();
  return value;
}

/**
 * Consume the request as a bounded stream: never buffer an unbounded body.
 * Cumulative bytes are checked per chunk; on overflow the reader is cancelled
 * immediately and no further chunk is read. Invalid UTF-8 is fatal rather than
 * replaced with U+FFFD.
 */
export async function readBoundedJson(
  request: Request,
  maxBytes: number = MAX_DRAFT_BODY_BYTES,
): Promise<unknown> {
  const declaredLength = declaredContentLength(request);
  if (declaredLength !== null && declaredLength > maxBytes) {
    throw bodyTooLargeError();
  }

  const body = request.body;
  if (!body) throw invalidJsonError();
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = value ?? new Uint8Array(0);
      received += chunk.byteLength;
      if (received > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // Overflow already decided; a cancel failure must not read more.
        }
        throw bodyTooLargeError();
      }
      chunks.push(chunk);
    }
  } finally {
    reader.releaseLock();
  }

  if (received === 0) throw invalidJsonError();
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return JSON.parse(text);
  } catch {
    throw invalidJsonError();
  }
}
