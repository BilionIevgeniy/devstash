"use client";
import { useTranslations } from "next-intl";

import { useParams, useRouter } from "next/navigation";
import { startTransition } from "react";
import { toast } from "sonner";

import { useErrorText } from "@/components/common/hooks/use-error-text";
import { useRemountOnReveal } from "@/components/common/hooks/use-remount-on-reveal";
import { useToastAfterCommit } from "@/components/common/hooks/use-toast-after-commit";
import { systemTypeNameForSlug } from "@/features/item-types/domain/item-type";
import { ItemDetailSkeleton } from "@/features/items/_internal/components/drawer/ItemDetailSkeleton";
import { ItemDetailView } from "@/features/items/_internal/components/drawer/ItemDetailView";
import { deleteItem } from "@/features/items/actions/item";
import { useSyncItemQueries } from "@/features/items/components/hooks/use-item-queries";
import type {
  DashboardItem,
  ItemDetailJson,
  ItemEditMode,
} from "@/features/items/types";
import { isNavigationError } from "@/lib/errors/navigation-error";
import { thrownCode } from "@/lib/errors/thrown-code";

interface ItemDetailPageProps {
  item: DashboardItem;
  detail: ItemDetailJson;
  canUseAi: boolean;
  editMode: ItemEditMode;
  listHref: string;
}

// The full item page, shown on a reload or a shared link. There is no card to
// hide here, so the delete is not optimistic: the dialog waits for the result
// and stays open until the list replaces the page. The action skips its
// refresh, which would render this page's 404, and the history entry is
// replaced, so Back does not lead to the deleted item.
export function ItemDetailPage({
  item,
  detail,
  canUseAi,
  editMode,
  listHref,
}: ItemDetailPageProps) {
  const t = useTranslations("items.toasts");
  const router = useRouter();
  const errorText = useErrorText();
  const syncItems = useSyncItemQueries();
  const queueToast = useToastAfterCommit();
  // Monaco's cleanup disposes the editor while the route is hidden, and it
  // does not come back on its own: the view mounts anew on return (ADR 0037).
  const revealKey = useRemountOnReveal();

  async function handleDelete(id: string): Promise<boolean> {
    try {
      const result = await deleteItem(id, { refresh: false });
      if (!result.success) {
        toast.error(errorText(result));
        return false;
      }
    } catch (error) {
      // The router is taking the user to sign-in: the dialog stays locked on
      // "Deleting…" until that page replaces this one.
      if (isNavigationError(error)) return true;
      toast.error(errorText(thrownCode(error, "itemDeleteFailed")));
      return false;
    }

    await syncItems({ kind: "removed", id });
    // The toast waits for the list: it joins the navigation's transition and
    // shows once this page has left the screen (useToastAfterCommit).
    startTransition(() => {
      router.replace(listHref);
      queueToast(() => toast.success(t("deleted")));
    });
    // The shared layout (the sidebar's counts) is not fetched again on a
    // navigation; the router runs this refresh after the replace, on the list.
    router.refresh();
    return true;
  }

  return (
    <div className="flex flex-col rounded-lg border bg-card">
      <ItemDetailView
        key={revealKey}
        item={item}
        detail={detail}
        canUseAi={canUseAi}
        editMode={editMode}
        variant="page"
        onDelete={handleDelete}
      />
    </div>
  );
}

// The page's loading.tsx gets no params, so the type is read from the URL
// here, for a file or image skeleton of the right size.
export function ItemDetailPageSkeleton() {
  const { type } = useParams<{ type: string }>();

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex flex-col rounded-lg border bg-card">
        <ItemDetailSkeleton
          typeName={systemTypeNameForSlug(type) ?? undefined}
          variant="page"
        />
      </div>
    </div>
  );
}
