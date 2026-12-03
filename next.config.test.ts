// @vitest-environment node
import { describe, expect, it } from "vitest";
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import { prepareDestination } from "next/dist/shared/lib/router/utils/prepare-destination";

import nextConfig, { cleaningRedirects } from "./next.config";

/**
 * Runs a path through the same matcher and destination builder Next uses for
 * `redirects()`, so these cases test the real patterns, not a re-implementation.
 * Returns the redirect target with the request's query string, or null when no
 * rule matches (the request is served normally).
 */
function redirectFor(pathname: string, query: Record<string, string> = {}): string | null {
  for (const rule of cleaningRedirects) {
    const params = getPathMatch(rule.source, { removeUnnamedParams: true, strict: true })(pathname);
    if (!params) continue;
    // A rule with `has` applies only when the request carries that query value.
    const has = ("has" in rule ? rule.has : undefined) ?? [];
    if (!has.every((h) => query[h.key] === h.value)) continue;
    const result = prepareDestination({
      appendParamsToQuery: false,
      destination: rule.destination,
      params,
      query,
    });
    const search = new URLSearchParams(result.parsedDestination.query as Record<string, string>).toString();
    return `${result.parsedDestination.pathname}${search ? `?${search}` : ""}`;
  }
  return null;
}

describe("old cleaning URLs", () => {
  it("send the bare /cleaning to back of house", () => {
    expect(redirectFor("/cleaning")).toBe("/cleaning/boh");
  });

  it.each([
    ["/cleaning/week", "/cleaning/boh/week"],
    ["/cleaning/week/print", "/cleaning/boh/week/print"],
    ["/cleaning/items", "/cleaning/boh/items"],
    ["/cleaning/items/3f2c1d0e-aaaa-4bbb-8ccc-123456789abc", "/cleaning/boh/items/3f2c1d0e-aaaa-4bbb-8ccc-123456789abc"],
    ["/cleaning/finds", "/cleaning/boh/finds"],
    ["/cleaning/stats", "/cleaning/boh/stats"],
    ["/cleaning/settings", "/cleaning/boh/settings"],
    ["/cleaning/walkthrough", "/cleaning/boh/walkthrough"],
  ])("send %s to %s", (from, to) => {
    expect(redirectFor(from)).toBe(to);
  });

  it("keep the query string, the way old notification and walkthrough links need", () => {
    expect(redirectFor("/cleaning/week", { week: "2026-10-26" })).toBe("/cleaning/boh/week?week=2026-10-26");
    expect(redirectFor("/cleaning/stats", { month: "2026-10" })).toBe("/cleaning/boh/stats?month=2026-10");
    expect(redirectFor("/cleaning/walkthrough", { item: "abc" })).toBe("/cleaning/boh/walkthrough?item=abc");
    expect(redirectFor("/cleaning/week/print", { week: "2026-10-26" })).toBe(
      "/cleaning/boh/week/print?week=2026-10-26",
    );
  });
});

describe("an old front of house print link", () => {
  it("goes to the front of house sheet, not the back of house one", () => {
    expect(redirectFor("/cleaning/week/print", { week: "2026-10-26", side: "foh" })).toBe(
      "/cleaning/foh/week/print?week=2026-10-26&side=foh",
    );
  });

  it("stays on back of house when it asked for back of house", () => {
    expect(redirectFor("/cleaning/week/print", { week: "2026-10-26", side: "boh" })).toBe(
      "/cleaning/boh/week/print?week=2026-10-26&side=boh",
    );
  });
});

describe("the new URLs are never redirected, so there is no loop", () => {
  it.each([
    "/cleaning/boh",
    "/cleaning/foh",
    "/cleaning/boh/week",
    "/cleaning/foh/week",
    "/cleaning/foh/items/abc",
    "/cleaning/boh/walkthrough",
  ])("%s is served as is", (path) => {
    expect(redirectFor(path)).toBeNull();
  });

  it("leaves unknown paths to the not-found page instead of guessing a side", () => {
    expect(redirectFor("/cleaning/weekly")).toBeNull();
    expect(redirectFor("/cleaning/kitchen")).toBeNull();
    expect(redirectFor("/cleaning/BOH")).toBeNull();
  });

  it("never lands on a path another rule would redirect again", () => {
    for (const from of ["/cleaning", "/cleaning/week", "/cleaning/items/x", "/cleaning/settings"]) {
      const target = redirectFor(from)!.split("?")[0]!;
      expect(redirectFor(target), `${from} -> ${target}`).toBeNull();
    }
  });
});

describe("redirect configuration", () => {
  it("is exported through nextConfig.redirects and is not permanent", async () => {
    const rules = await nextConfig.redirects!();
    expect(rules).toEqual(cleaningRedirects);
    // A 308 is cached by browsers for good; these may change again.
    for (const rule of rules) expect(rule.permanent).toBe(false);
  });
});
