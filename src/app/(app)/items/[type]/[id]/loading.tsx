import { LoadingTitle } from "@/app/(app)/_components/LoadingTitle";
import { ItemDetailPageSkeleton } from "@/features/items/components/drawer/ItemDetailPage";

export default function ItemLoading() {
  return (
    <>
      <LoadingTitle message="pages.loadingTitle.item" />
      <ItemDetailPageSkeleton />
    </>
  );
}
