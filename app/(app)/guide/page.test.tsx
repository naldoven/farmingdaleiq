import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

import { DISCORD_LINK_STEP_ON } from "@/app/(app)/onboarding/discord-link/logic";
import GuidePage from "./page";

afterEach(cleanup);

describe("GuidePage", () => {
  it("shows the numbered steps under the page title", () => {
    render(<GuidePage />);

    const count = DISCORD_LINK_STEP_ON ? 5 : 4;
    expect(screen.getByRole("heading", { level: 1, name: "Your first shift" })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(count);
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(count);
  });

  it("keeps the body text short enough to scan on a phone", () => {
    const { container } = render(<GuidePage />);
    const words = Array.from(container.querySelectorAll("li p"))
      .map((p) => p.textContent ?? "")
      .join(" ")
      .split(/\s+/)
      .filter(Boolean);

    expect(words.length).toBeLessThan(120);
  });

  it.runIf(DISCORD_LINK_STEP_ON)(
    "matches how the Discord step really behaves: asked at sign-in, asked again after 12 hours",
    () => {
      render(<GuidePage />);

      const step = screen.getByRole("heading", { level: 2, name: "Link your Discord" }).parentElement;
      expect(step).toHaveTextContent("asks for your Discord ID when you sign in");
      expect(step).toHaveTextContent("asks again after 12 hours if you skip it");
    },
  );

  it.runIf(!DISCORD_LINK_STEP_ON)("does not promise a sign-in Discord step while it is switched off", () => {
    render(<GuidePage />);

    expect(screen.queryByRole("heading", { level: 2, name: "Link your Discord" })).not.toBeInTheDocument();
    expect(screen.queryByText(/asks for your Discord ID/)).not.toBeInTheDocument();
  });

  it("names the permission behind Recognition and does not promise a Discord post that needs routing", () => {
    render(<GuidePage />);

    const step = screen.getByRole("heading", { level: 2, name: "Give a shout-out" }).parentElement;
    expect(step).toHaveTextContent("Menu, then Recognition");
    expect(step).toHaveTextContent("tokens.award permission");
    expect(step).toHaveTextContent("once a manager routes it in Settings > Discord");
    // Recognition posts only after a manager maps that event to a channel.
    expect(step).not.toHaveTextContent("posts to the team Discord channel");
  });

  it("links into screens that exist and offers the dismiss button", () => {
    render(<GuidePage />);

    expect(screen.getByRole("link", { name: "Open Checklists" })).toHaveAttribute("href", "/checklists");
    expect(screen.getByRole("link", { name: "Open Menu" })).toHaveAttribute("href", "/menu");
    expect(screen.getByRole("button", { name: "Hide this from Home" })).toBeInTheDocument();
  });
});
