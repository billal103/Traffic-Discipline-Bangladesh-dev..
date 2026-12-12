import { HeaderSkeleton, ListSkeleton } from "@/components/site/page-skeletons";

export default function Loading() {
  return (
    <>
      <HeaderSkeleton />
      <ListSkeleton rows={5} />
    </>
  );
}
