import { AuthzError } from '@/server/auth/errors';
import {
  subscriberQuerySchema,
  subscribersCsv,
  type SubscriberQuery,
  type SubscriberRow,
} from './query';

interface Dependencies {
  authorize: (headers: Headers) => Promise<void>;
  read: (query: SubscriberQuery, headers: Headers) => Promise<SubscriberRow[] | null>;
}

export function createSubscriberExportHandler(deps: Dependencies) {
  return async (request: Request): Promise<Response> => {
    const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
    try {
      await deps.authorize(request.headers);
      const parsed = subscriberQuerySchema.safeParse(
        Object.fromEntries(new URL(request.url).searchParams),
      );
      if (!parsed.success)
        return Response.json({ error: 'Invalid filters.' }, { status: 400, headers });
      const rows = await deps.read(parsed.data, request.headers);
      if (!rows)
        return Response.json(
          { error: 'Too many rows. Narrow your filters before exporting.' },
          { status: 422, headers },
        );
      return new Response(subscribersCsv(rows), {
        headers: {
          ...headers,
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="ariot-subscribers.csv"',
        },
      });
    } catch (error) {
      const status = error instanceof AuthzError ? error.httpStatus : 503;
      return Response.json(
        { error: status === 503 ? 'Subscriber export unavailable.' : 'Access denied.' },
        { status, headers },
      );
    }
  };
}
