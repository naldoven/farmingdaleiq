import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/(app)/cleaning/actions", () => ({
  approveItem: vi.fn(),
  deleteDraftItem: vi.fn(),
  retireItem: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));

import { ItemList, type ItemListRow, type ItemListZone } from "@/components/cleaning/item-list";

const ZONE: ItemListZone = { id: "zone-1", name: "Green", color: "#16a34a", side: "boh", sort: 1 };

function row(overrides: Partial<ItemListRow> & { id: string; name: string }): ItemListRow {
  return {
    zone_id: ZONE.id,
    status: "active",
    cadence: "Every 2 weeks, AM or PM",
    ifNeeded: false,
    photoUrl: null,
    photoMissing: false,
    markup: null,
    needsPhoto: false,
    dueState: null,
    dueStateText: null,
    dueLabel: null,
    lastCleanedLabel: null,
    ...overrides,
  };
}

afterEach(cleanup);

describe("ItemList due dots", () => {
  it("shows a red, yellow or green dot with its meaning in words and the next due date", () => {
    render(
      <ItemList
        side="boh"
        zones={[ZONE]}
        canPlan={false}
        rows={[
          row({
            id: "a",
            name: "Vent above boards",
            dueState: "overdue",
            dueStateText: "Overdue",
            dueLabel: "Next due Oct 12, 2026",
            lastCleanedLabel: "Last cleaned Sep 28, 2026",
          }),
          row({
            id: "b",
            name: "Lowboy gaskets",
            dueState: "due_this_week",
            dueStateText: "Due this week",
            dueLabel: "Next due Oct 30, 2026",
            lastCleanedLabel: "Last cleaned Oct 16, 2026",
          }),
          row({
            id: "c",
            name: "Freezer floor",
            dueState: "not_due",
            dueStateText: "Not due yet",
            dueLabel: "Next due Nov 23, 2026",
            lastCleanedLabel: "Last cleaned Oct 26, 2026",
          }),
        ]}
      />,
    );

    expect(screen.getByRole("img", { name: "Overdue" })).toHaveClass("bg-danger");
    expect(screen.getByRole("img", { name: "Due this week" })).toHaveClass("bg-warning");
    expect(screen.getByRole("img", { name: "Not due yet" })).toHaveClass("bg-success");
    expect(screen.getByText("Next due Oct 12, 2026")).toBeInTheDocument();
    expect(screen.getByText("Last cleaned Sep 28, 2026")).toBeInTheDocument();
  });

  it("reads 'Due now' for an item with no clean and no start date", () => {
    render(
      <ItemList
        side="boh"
        zones={[ZONE]}
        canPlan={false}
        rows={[
          row({
            id: "a",
            name: "Hood filters",
            dueState: "overdue",
            dueStateText: "Overdue",
            dueLabel: "Due now",
            lastCleanedLabel: "Never cleaned yet",
          }),
        ]}
      />,
    );
    expect(screen.getByText("Due now")).toBeInTheDocument();
    expect(screen.getByText("Never cleaned yet")).toBeInTheDocument();
  });

  it("gives a constant its last-cleaned date and no dot", () => {
    render(
      <ItemList
        side="boh"
        zones={[ZONE]}
        canPlan={false}
        rows={[row({ id: "a", name: "Boards deep clean", cadence: "Tue, Fri PM", lastCleanedLabel: "Last cleaned Oct 20, 2026" })]}
      />,
    );
    expect(screen.getByText("Last cleaned Oct 20, 2026")).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /overdue|due this week|not due/i })).not.toBeInTheDocument();
  });

  it("shows a draft with neither a dot nor a last-cleaned line", () => {
    render(<ItemList side="boh" zones={[ZONE]} canPlan={false} rows={[row({ id: "a", name: "New vent", status: "draft" })]} />);
    expect(screen.getByText("New vent")).toBeInTheDocument();
    expect(screen.queryByText(/last cleaned|never cleaned/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /overdue|due this week|not due/i })).not.toBeInTheDocument();
  });
});

describe("ItemList needs photo", () => {
  const rows = [
    row({ id: "a", name: "Hood filters", needsPhoto: true }),
    row({ id: "b", name: "Mop sink", needsPhoto: false, photoUrl: "https://signed.test/b.jpg" }),
    row({ id: "c", name: "Boards", needsPhoto: true }),
    row({ id: "d", name: "New vent", status: "draft" }),
  ];

  it("counts active items without a photo and shows no Add photo button until the filter is on", () => {
    render(<ItemList side="boh" zones={[ZONE]} canPlan={false} rows={rows} />);
    expect(screen.getByRole("button", { name: /Needs photo 2/ })).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByRole("link", { name: /Add photo/ })).toBeNull();
    expect(screen.getByText("Mop sink")).toBeInTheDocument();
  });

  it("narrows the list to those items and links each to the camera for that item", () => {
    render(<ItemList side="boh" zones={[ZONE]} canPlan={false} rows={rows} />);
    fireEvent.click(screen.getByRole("button", { name: /Needs photo 2/ }));
    expect(screen.getByText("Hood filters")).toBeInTheDocument();
    expect(screen.getByText("Boards")).toBeInTheDocument();
    expect(screen.queryByText("Mop sink")).toBeNull();
    expect(screen.queryByText("New vent")).toBeNull();
    expect(screen.getByRole("link", { name: "Add photo: Hood filters" })).toHaveAttribute(
      "href",
      "/cleaning/boh/walkthrough?item=a",
    );
    fireEvent.click(screen.getByRole("button", { name: /Needs photo 2/ }));
    expect(screen.getByText("Mop sink")).toBeInTheDocument();
  });

  it("hides the chip when every active item has a photo", () => {
    render(<ItemList side="boh" zones={[ZONE]} canPlan={false} rows={[row({ id: "b", name: "Mop sink" })]} />);
    expect(screen.queryByRole("button", { name: /Needs photo/ })).toBeNull();
  });
});
