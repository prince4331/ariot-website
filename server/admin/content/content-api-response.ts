/**
 * Focused response/error mapping for the CMS content API (CMS03-D1).
 *
 * Route cores translate typed domain/auth failures into stable, machine-readable
 * responses here. Every response — success or failure — carries no-store so an
 * admin draft can never be cached by a proxy or the browser.
 */

import { NextResponse } from 'next/server';
import { AuthenticationError, AuthorizationError } from '@/server/auth/errors';
import {
  ContentWriteError,
  DatabaseFailureError,
  VersionConflictError,
} from './content-draft-errors';
import { ArchivedPageError, InvalidMediaReferenceError } from './content-publish-errors';
import {
  ContentPageNotFoundError,
  ContentReadError,
  ContentStoreUnavailableError,
  InvalidContentError,
  UnsupportedPageKeyError,
} from './content-read-errors';
import { NotPublishedError, RevisionNotFoundError } from './content-state-errors';

export const NO_STORE = 'private, no-store';

/** Request-boundary failures that are not domain errors. */
export class ContentApiRequestError extends Error {
  readonly code: string;
  readonly httpStatus: number;
  readonly type: string;

  constructor(code: string, httpStatus: number, type: string, message: string) {
    super(message);
    this.name = 'ContentApiRequestError';
    this.code = code;
    this.httpStatus = httpStatus;
    this.type = type;
  }
}

export function invalidQueryError(): ContentApiRequestError {
  return new ContentApiRequestError(
    'CONTENT_INVALID_QUERY',
    400,
    'validation',
    'Invalid query parameters.',
  );
}

export function invalidJsonError(): ContentApiRequestError {
  return new ContentApiRequestError(
    'CONTENT_INVALID_JSON',
    400,
    'validation',
    'Malformed JSON request body.',
  );
}

export function invalidContentLengthError(): ContentApiRequestError {
  return new ContentApiRequestError(
    'CONTENT_INVALID_CONTENT_LENGTH',
    400,
    'validation',
    'Invalid Content-Length header.',
  );
}

export function unsupportedContentTypeError(): ContentApiRequestError {
  return new ContentApiRequestError(
    'CONTENT_UNSUPPORTED_MEDIA_TYPE',
    415,
    'validation',
    'Content-Type must be application/json.',
  );
}

export function bodyTooLargeError(): ContentApiRequestError {
  return new ContentApiRequestError(
    'CONTENT_BODY_TOO_LARGE',
    413,
    'validation',
    'Request body exceeds the allowed size.',
  );
}

export function invalidOriginError(): ContentApiRequestError {
  return new ContentApiRequestError(
    'CONTENT_ORIGIN_FORBIDDEN',
    403,
    'forbidden',
    'Cross-origin mutations are not allowed.',
  );
}

interface MappedError {
  code: string;
  httpStatus: number;
  type: string;
  message: string;
}

const INTERNAL: MappedError = {
  code: 'CONTENT_INTERNAL_ERROR',
  httpStatus: 500,
  type: 'error',
  message: 'Internal server error.',
};

function mapError(error: unknown): MappedError {
  if (error instanceof ContentApiRequestError) {
    return {
      code: error.code,
      httpStatus: error.httpStatus,
      type: error.type,
      message: error.message,
    };
  }
  if (error instanceof AuthenticationError) {
    return {
      code: error.code,
      httpStatus: error.httpStatus,
      type: 'unauthorized',
      message: error.message,
    };
  }
  if (error instanceof AuthorizationError) {
    return {
      code: error.code,
      httpStatus: error.httpStatus,
      type: 'forbidden',
      message: error.message,
    };
  }
  if (error instanceof UnsupportedPageKeyError || error instanceof ContentPageNotFoundError) {
    return {
      code: error.code,
      httpStatus: 404,
      type: 'not_found',
      message: error.message,
    };
  }
  if (error instanceof InvalidContentError) {
    return { code: error.code, httpStatus: 422, type: 'validation', message: error.message };
  }
  if (error instanceof VersionConflictError) {
    return { code: error.code, httpStatus: 409, type: 'conflict', message: error.message };
  }
  if (error instanceof ContentStoreUnavailableError) {
    return { code: error.code, httpStatus: 503, type: 'unavailable', message: error.message };
  }
  if (error instanceof InvalidMediaReferenceError) {
    return { code: error.code, httpStatus: 422, type: 'validation', message: error.message };
  }
  if (error instanceof ArchivedPageError || error instanceof NotPublishedError) {
    return { code: error.code, httpStatus: 409, type: 'conflict', message: error.message };
  }
  if (error instanceof RevisionNotFoundError) {
    return { code: error.code, httpStatus: 404, type: 'not_found', message: error.message };
  }
  // DatabaseFailureError and any other domain/internal error is deliberately
  // sanitized: no SQL, Prisma detail, stack, or filesystem path is returned.
  if (error instanceof ContentReadError || error instanceof ContentWriteError) {
    return error instanceof DatabaseFailureError
      ? { code: error.code, httpStatus: 500, type: 'error', message: error.message }
      : INTERNAL;
  }
  return INTERNAL;
}

export function contentJson(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': NO_STORE } });
}

export function contentErrorResponse(error: unknown): NextResponse {
  const mapped = mapError(error);
  return contentJson(
    {
      ok: false,
      type: mapped.type,
      code: mapped.code,
      message: mapped.message,
    },
    mapped.httpStatus,
  );
}
