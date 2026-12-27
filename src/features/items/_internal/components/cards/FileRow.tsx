"use client";
import { useFormatter, useTranslations } from "next-intl";

import { Download } from "lucide-react";

import { Button } from "@/components/ui/button";
import { FileTypeIcon } from "@/features/files/components/FileTypeIcon";
import { useFileSize } from "@/features/files/components/hooks/use-file-size";
import { TypeIcon } from "@/features/item-types/components/TypeIcon";
import { DeleteLockedItemButton } from "@/features/items/_internal/components/delete/DeleteLockedItemButton";
import { ItemFavoriteButton } from "@/features/items/_internal/components/toggles/ItemFavoriteButton";
import { PinMark } from "@/features/items/_internal/components/toggles/PinMark";
import {
  FILE_ROW_ACTIONS,
  FILE_ROW_HEIGHT,
} from "@/features/items/components/lists/FileListSkeleton";
import { useItemDrawer } from "@/features/items/components/hooks/use-item-drawer";
import { ItemDrawerTrigger } from "@/features/items/components/drawer/ItemDrawerTrigger";
import type { FileListItem } from "@/features/items/types";
import { cn } from "@/lib/utils";

interface FileRowProps {
  item: FileListItem;
}

function FileRowActions({ item }: FileRowProps) {
  const t = useTranslations("items.actions");
  const { isLocked, focusListTop } = useItemDrawer();
  const { file } = item;

  if (isLocked(item)) {
    return (
      <DeleteLockedItemButton
        itemId={item.id}
        title={item.title}
        returnFocus={focusListTop}
        className="size-8"
      />
    );
  }

  return (
    <>
      <ItemFavoriteButton
        itemId={item.id}
        title={item.title}
        isFavorite={item.isFavorite}
        className="size-8"
      />
      {file && (
        <Button asChild variant="ghost" size="icon">
          <a
            href={file.downloadUrl}
            aria-label={t("downloadNamed", { name: file.name })}
          >
            <Download />
          </a>
        </Button>
      )}
    </>
  );
}

// The trigger fills the row except the star and the Download link, which are
// its siblings: a control inside a role="button" is not allowed, and a click on
// it must not open the drawer. The download URL is signed for at least an hour after the
// render (see "Known risks" in docs/architecture.md).
export function FileRow({ item }: FileRowProps) {
  const fileSize = useFileSize();
  const format = useFormatter();
  const { hiddenIds } = useItemDrawer();
  const { file } = item;

  // The trigger hides itself too, but the row holds more than the trigger
  // (the Download link, the divider): the whole row has to go.
  if (hiddenIds.has(item.id)) return null;

  const date = format.dateTime(item.createdAt, "numeric");
  const size = file ? fileSize(file.size) : null;

  return (
    <div
      className={cn(
        "flex items-stretch transition-colors hover:bg-muted/50",
        FILE_ROW_HEIGHT,
      )}
    >
      <ItemDrawerTrigger
        item={item}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-none px-4 focus-visible:ring-inset forced-colors:focus-visible:-outline-offset-2"
      >
        {file ? (
          <FileTypeIcon
            fileName={file.name}
            className="size-5 shrink-0 text-muted-foreground"
          />
        ) : (
          <TypeIcon
            name={item.type.icon}
            className="size-5 shrink-0 text-muted-foreground"
          />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate text-sm font-medium">{item.title}</p>
            {item.isPinned && <PinMark color={item.type.color} />}
          </div>
          {file && (
            <p className="hidden truncate text-xs text-muted-foreground sm:block">
              {file.name}
            </p>
          )}
          <p className="truncate text-xs text-muted-foreground sm:hidden">
            {size ? `${size} · ${date}` : date}
          </p>
        </div>
        <span className="hidden w-20 shrink-0 text-right text-sm text-muted-foreground tabular-nums sm:block">
          {size}
        </span>
        <span className="hidden w-40 shrink-0 text-sm text-muted-foreground sm:block">
          {date}
        </span>
      </ItemDrawerTrigger>
      <div className={FILE_ROW_ACTIONS}>
        <FileRowActions item={item} />
      </div>
    </div>
  );
}
