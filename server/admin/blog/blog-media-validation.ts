import type { PrismaClient } from '@/lib/generated/prisma/client';

type MediaDbClient = Pick<PrismaClient, 'mediaAsset'>;

export interface CoverImageValidationFailure {
  ok: false;
  type: 'validation';
  message: string;
  fieldErrors: Record<string, string[]>;
}

/**
 * Validates that a blog post's `coverImageId` references an eligible,
 * non-deleted, public IMAGE MediaAsset.
 */
export async function validateBlogCoverImage(
  db: MediaDbClient,
  coverImageId: string | null | undefined,
): Promise<{ ok: true } | CoverImageValidationFailure> {
  if (!coverImageId) return { ok: true };

  const asset = await db.mediaAsset.findFirst({
    where: {
      id: coverImageId,
      deletedAt: null,
      kind: 'IMAGE',
      isPublic: true,
    },
    select: { id: true },
  });

  if (!asset) {
    return {
      ok: false,
      type: 'validation',
      message: 'Cover image is invalid.',
      fieldErrors: {
        coverImageId: ['Cover image must be a public, non-deleted image asset.'],
      },
    };
  }

  return { ok: true };
}
