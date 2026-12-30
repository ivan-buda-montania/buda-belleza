import type { ReactNode } from 'react';

/**
 * Strip at the bottom of phones and tablets, within reach of the thumb. `sticky` rather than
 * `fixed`: at the end of the page it settles below the footer instead of covering it.
 */
export function BottomBar({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section
      aria-label={label}
      className="border-line bg-surface sticky bottom-0 z-40 border-t px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] shadow-[var(--shadow-e4)] lg:hidden"
    >
      <div className="mx-auto flex max-w-xl items-center gap-2">{children}</div>
    </section>
  );
}
