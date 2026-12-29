import { Star } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { CollectionFavorite } from "@/features/collections/_internal/components/hooks/use-collection-favorite";
import { cn } from "@/lib/utils";

interface CollectionFavoriteButtonProps {
  favorite: CollectionFavorite;
  label: string;
  size: "icon" | "icon-sm";
}

export function CollectionFavoriteButton({
  favorite,
  label,
  size,
}: CollectionFavoriteButtonProps) {
  return (
    <Button
      type="button"
      variant="ghost"
      size={size}
      aria-label={label}
      aria-pressed={favorite.isFavorite}
      pending={favorite.isPending}
      onClick={favorite.toggle}
      className={cn(favorite.isFavorite && "text-favorite hover:text-favorite")}
    >
      <Star className={cn(favorite.isFavorite && "fill-favorite")} />
    </Button>
  );
}
