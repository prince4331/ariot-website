import { NextResponse, type NextRequest } from 'next/server';
import { newsletterSchema, type NewsletterInput } from '@/lib/validators/newsletter';
import { rateLimit, clientKeyFromRequest, type RateLimitResult } from '@/server/rate-limit';

const MAX_BYTES = 4096;

class RequestFailure extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function readBody(request: Request): Promise<unknown> {
  if (
    request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json'
  ) {
    throw new RequestFailure(415, 'Expected a JSON request.');
  }
  const length = request.headers.get('content-length');
  if (length !== null && !/^\d+$/.test(length)) {
    throw new RequestFailure(400, 'Invalid request body.');
  }
  if (length !== null && Number(length) > MAX_BYTES) {
    throw new RequestFailure(413, 'Request is too large.');
  }
  if (!request.body) throw new RequestFailure(400, 'Invalid request body.');
  const reader = request.body.getReader();
  const bytes = new Uint8Array(MAX_BYTES);
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.byteLength > MAX_BYTES) {
        void reader.cancel().catch(() => {});
        throw new RequestFailure(413, 'Request is too large.');
      }
      bytes.set(value, size);
      size += value.byteLength;
    }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size)));
  } catch (error) {
    if (error instanceof RequestFailure) throw error;
    throw new RequestFailure(400, 'Invalid request body.');
  } finally {
    reader.releaseLock();
  }
}

function respond(body: object, status: number, headers?: Record<string, string>): NextResponse {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

export function createNewsletterHandler(
  collect: (input: NewsletterInput) => Promise<void>,
  limit: (request: NextRequest) => RateLimitResult = (request) =>
    rateLimit(clientKeyFromRequest(request, 'newsletter')),
) {
  return async (request: NextRequest): Promise<NextResponse> => {
    const rl = limit(request);
    if (rl.limited) {
      return respond(
        { success: false, error: 'Too many requests. Please try again shortly.' },
        429,
        {
          'Retry-After': String(Math.max(0, Math.ceil((rl.resetAt - Date.now()) / 1000))),
        },
      );
    }
    let raw: unknown;
    try {
      raw = await readBody(request);
    } catch (error) {
      if (error instanceof RequestFailure) {
        return respond({ success: false, error: error.message }, error.status);
      }
      return respond({ success: false, error: 'Invalid request body.' }, 400);
    }
    const parsed = newsletterSchema.safeParse(raw);
    if (!parsed.success) {
      return respond(
        { success: false, error: 'That email looks off — please double-check and try again.' },
        422,
      );
    }
    try {
      await collect(parsed.data);
    } catch {
      return respond(
        { success: false, error: 'Subscription could not be saved. Please try again shortly.' },
        503,
      );
    }
    // Identical response for new and existing addresses prevents enumeration.
    return respond({ success: true }, 200);
  };
}
