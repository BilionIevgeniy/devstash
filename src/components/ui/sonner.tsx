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
          toast: "cn-toast",
          // 20px on screen, 44px to touch on phones.
          closeButton: "max-md:after:absolute max-md:after:-inset-3",
          ...toastOptions?.classNames,
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
