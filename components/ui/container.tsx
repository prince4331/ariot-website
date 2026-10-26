import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils/cn';

interface ContainerProps extends HTMLAttributes<HTMLDivElement> {
  /** Use the wide container (100rem / 1600px). Retained for API
   *  compatibility; both default and wide now share the same 1600px
   *  maximum width for consistent marketing layouts. */
  wide?: boolean;
}

/**
 * Container — horizontal layout boundary with token-driven gutters.
 * Max-width: 100rem (1600px) for both default and wide variants.
 * See DESIGN_SYSTEM §4.1.
 */
export function Container({ className, wide = false, ...props }: ContainerProps) {
  return (
    <div
      className={cn(
        'mx-auto w-full px-6 sm:px-8 lg:px-10',
        wide ? 'max-w-[100rem]' : 'max-w-[100rem]',
        className,
      )}
      {...props}
    />
  );
}
