import Link from "next/link";

import { SIDE_LABEL, cleaningPath, otherSide, type Side } from "@/app/(app)/cleaning/sides";

/**
 * The line above every cleaning screen's heading: which side of the house
 * this is, and one tap to the same screen on the other side. A leader who
 * works both sides must always be able to tell which list she is on.
 *
 * `sub` is the screen under the side ("week", "items", "" for Today). The
 * switch link carries no query string: a week or month picked on one side is
 * not a promise about the other.
 */
export function SideHeader({ side, sub = "" }: { side: Side; sub?: string }) {
  const other = otherSide(side);
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 print:hidden">
      <span className="inline-flex items-center rounded-full bg-secondary px-3 py-1 text-[13px] font-semibold text-ink">
        {SIDE_LABEL[side]}
      </span>
      <Link
        href={cleaningPath(other, sub)}
        className="inline-flex min-h-11 items-center text-[14px] font-semibold text-muted-ink underline-offset-2 hover:underline"
      >
        Switch to {SIDE_LABEL[other]}
      </Link>
    </div>
  );
}
