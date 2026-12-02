"use client";

import { useState } from "react";

import { imageLabel, type CardImage, type ItemImage } from "@/app/(app)/cleaning/logic";
import { PhotoWithMarkup } from "@/components/cleaning/photo-with-markup";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/**
 * What the picture is, in words. A "last clean" photo is somebody's earlier
 * after-photo, not the official reference, so it says so wherever it shows.
 */
export function imageNote(kind: CardImage["kind"]): string {
  return kind === "reference"
    ? "This is what the finished clean should look like."
    : "No reference photo yet. This is the last clean that was accepted, so it is a guide, not the standard.";
}

/**
 * The full-size picture with its drawn markup. A Radix dialog (z-50) sits over
 * the bottom tab bar (z-40), so its close button is never covered.
 */
export function ReferenceDialog({
  image,
  itemName,
  open,
  onOpenChange,
  children,
}: {
  image: CardImage;
  itemName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Extra controls under the photo, such as the completion screen's camera button. */
  children?: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92svh] w-[calc(100%-24px)] max-w-md gap-3 overflow-y-auto p-4">
        <DialogHeader>
          <DialogTitle className="pr-6 text-[18px] leading-snug">{itemName}</DialogTitle>
          <DialogDescription className="text-[14px]">
            <span className="font-semibold text-ink">{imageLabel(image.kind)}.</span> {imageNote(image.kind)}
          </DialogDescription>
        </DialogHeader>
        <PhotoWithMarkup src={image.url} markup={image.markup} alt={`${imageLabel(image.kind)} photo of ${itemName}`} />
        {children}
      </DialogContent>
    </Dialog>
  );
}

/** A box of the same size as a thumbnail, for a photo that exists but would not load. */
export function UnavailableThumb({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "flex aspect-[4/3] items-center justify-center rounded-lg border border-dashed border-line px-1 text-center text-[11px] leading-tight text-muted-ink",
        className,
      )}
    >
      Photo unavailable
    </span>
  );
}

/**
 * A small picture of the item with a caption ("Reference" or "Last clean").
 * With `interactive` a tap opens it full size; without, it is plain, for
 * places where the whole card is already a button.
 */
export function ReferenceThumb({
  item,
  itemName,
  interactive = true,
  className,
}: {
  item: ItemImage;
  itemName: string;
  interactive?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const { image } = item;
  if (!image) return item.unavailable ? <UnavailableThumb className={cn("w-[72px] shrink-0", className)} /> : null;

  const thumb = (
    <>
      <PhotoWithMarkup src={image.url} markup={image.markup} alt="" className="w-full" />
      <span className="mt-1 block text-center text-[11px] font-semibold leading-tight text-muted-ink">
        {imageLabel(image.kind)}
      </span>
    </>
  );

  if (!interactive) return <span className={cn("block w-[72px] shrink-0", className)}>{thumb}</span>;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Open the ${imageLabel(image.kind).toLowerCase()} photo of ${itemName}`}
        className={cn("block min-h-11 w-[72px] shrink-0 text-left", className)}
      >
        {thumb}
      </button>
      <ReferenceDialog image={image} itemName={itemName} open={open} onOpenChange={setOpen} />
    </>
  );
}
