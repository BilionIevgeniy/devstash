"use client";

import type { ReactNode } from "react";

import { usePaginationFocus } from "@/components/common/hooks/use-pagination-focus";

interface FocusKeepingNavProps {
  label: string;
  /** The page shown: its change is when the focus is checked. */
  page: number;
  className?: string;
  children: ReactNode;
}

// The <nav> of PaginationNav, which most pages render on the server with a
// function for its links (a type page renders it in the browser): the focus
// after a page change is all that needs the browser (usePaginationFocus).
export function FocusKeepingNav({
  label,
  page,
  className,
  children,
}: FocusKeepingNavProps) {
  const { navRef, onActivate } = usePaginationFocus(page);
  return (
    <nav
      ref={navRef}
      onClick={onActivate}
      aria-label={label}
      className={className}
    >
      {children}
    </nav>
  );
}
