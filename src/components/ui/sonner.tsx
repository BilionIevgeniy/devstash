"use client";

import type { CSSProperties } from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import {
  CircleCheckIcon,
  InfoIcon,
  TriangleAlertIcon,
  OctagonXIcon,
  Loader2Icon,
} from "lucide-react";

const Toaster = ({ toastOptions, ...props }: ToasterProps) => {
  return (
    <Sonner
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
          "--success-bg":
            "color-mix(in oklab, var(--popover) 85%, oklch(0.72 0.19 150))",
          "--success-border":
            "color-mix(in oklab, var(--popover) 55%, oklch(0.72 0.19 150))",
          "--success-text": "var(--toast-success-text)",
          "--error-bg":
            "color-mix(in oklab, var(--popover) 85%, var(--destructive))",
          "--error-border":
            "color-mix(in oklab, var(--popover) 55%, var(--destructive))",
          "--error-text": "var(--toast-error-text)",
        } as CSSProperties
      }
      toastOptions={{
        ...toastOptions,
        classNames: {
          // The toast is a tab stop, and Sonner takes its outline away (its
          // styles are in no layer, hence the marks).
          toast:
            "cn-toast focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-ring!",
          // 20px on screen, 44px to touch on phones, towards the toast: the
          // button sits on its corner, close to the edge of the screen.
          closeButton:
            "max-md:after:absolute max-md:after:-top-3 max-md:after:-left-3 max-md:after:-right-5 max-md:after:-bottom-5",
          ...toastOptions?.classNames,
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
