/**
 * Client-safe mirror of the approved static image list (CMS04-B).
 *
 * The server allowlist + filesystem check in
 * `server/admin/content/content-static-assets.ts` remain AUTHORITATIVE at
 * publish time; this copy exists only so the bundled-image picker can offer
 * the same choices in the browser without importing node:fs code. A static
 * contract test keeps the two lists identical.
 */

export const APPROVED_STATIC_IMAGE_SRCS: readonly string[] = [
  '/media/home/ariot-cleanbot-home.webp',
  '/media/products/autonomous-floor-cleaning-robot/products-autonomous-floor-cleaning-robot-hero-01-4x5.svg',
];

export function isApprovedStaticImageSrc(src: string): boolean {
  return APPROVED_STATIC_IMAGE_SRCS.includes(src);
}
