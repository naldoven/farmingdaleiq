import { notFound } from "next/navigation";

import { parseSide, type Side } from "@/app/(app)/cleaning/sides";

/**
 * Reads the [side] path segment of a cleaning page. A value that is not
 * exactly "boh" or "foh" renders Next's not-found page: the segment is only a
 * view filter, and guessing a side for a mistyped URL would show the wrong
 * side's work under a heading that looks right.
 */
export async function resolveSide(params: Promise<{ side: string }>): Promise<Side> {
  const { side } = await params;
  const parsed = parseSide(side);
  if (!parsed) notFound();
  return parsed;
}
