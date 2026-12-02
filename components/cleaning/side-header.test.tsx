import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { SideHeader } from "@/components/cleaning/side-header";

afterEach(cleanup);

describe("SideHeader", () => {
  it("says which side the screen is, in full", () => {
    render(<SideHeader side="foh" />);
    expect(screen.getByText("Front of house")).toBeInTheDocument();
  });

  it("links to the same screen on the other side, with no query string carried over", () => {
    render(<SideHeader side="boh" sub="week" />);
    expect(screen.getByRole("link", { name: "Switch to Front of house" })).toHaveAttribute("href", "/cleaning/foh/week");
  });

  it("links the Today screen of the other side when no sub-page is given", () => {
    render(<SideHeader side="foh" />);
    expect(screen.getByRole("link", { name: "Switch to Back of house" })).toHaveAttribute("href", "/cleaning/boh");
  });
});
