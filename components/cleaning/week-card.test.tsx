import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { BoardCard } from "@/app/(app)/cleaning/board-view";
import { WeekCard } from "@/components/cleaning/week-card";

afterEach(cleanup);

function card(over: Partial<BoardCard> = {}): BoardCard {
  return {
    id: "a1111111-1111-4111-8111-111111111111",
    itemId: "i1",
    name: "Vent above boards",
    zoneId: "z1",
    zoneName: "Green",
    zoneColor: "#16A34A",
    zoneSide: "boh",
    zoneSort: 1,
    itemSort: 0,
    kind: "variable",
    date: "2026-10-29",
    half: "am",
    origin: "auto",
    status: "planned",
    skipReason: null,
    tags: [],
    image: { image: { url: "https://signed.test/r.jpg", markup: null, kind: "reference" }, unavailable: false },
    ...over,
  };
}

describe("WeekCard picture", () => {
  it("lets a read-only card enlarge the picture", () => {
    render(<WeekCard card={card()} />);
    expect(screen.getByRole("button", { name: "Open the reference photo of Vent above boards" })).toBeInTheDocument();
    expect(screen.getByText("Reference")).toBeInTheDocument();
  });

  it("keeps a tappable card as one button, with the picture inside it and no nested button", () => {
    render(<WeekCard card={card()} onOpen={vi.fn()} />);
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByText("Reference")).toBeInTheDocument();
  });

  it("shows only the name when the item has no picture", () => {
    render(<WeekCard card={card({ image: { image: null, unavailable: false } })} />);
    expect(screen.getByText("Vent above boards")).toBeInTheDocument();
    expect(screen.queryByText("Reference")).toBeNull();
    expect(screen.queryByText("Photo unavailable")).toBeNull();
  });
});
