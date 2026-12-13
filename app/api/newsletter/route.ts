import { collectNewsletter } from '@/server/newsletter/collect';
import { createNewsletterHandler } from '@/server/newsletter/handler';

export const runtime = 'nodejs';
export const POST = createNewsletterHandler(collectNewsletter);
