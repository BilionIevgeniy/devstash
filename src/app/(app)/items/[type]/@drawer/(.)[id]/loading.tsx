import { LoadingTitle } from "@/app/(app)/_components/LoadingTitle";
import { ItemRouteDrawerSkeleton } from "@/features/items/components/drawer/ItemRouteDrawer";

export default function ItemDrawerLoading() {
  return (
    <>
      <LoadingTitle message="pages.loadingTitle.item" />
      <ItemRouteDrawerSkeleton />
    </>
  );
}
