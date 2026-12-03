import type { NextConfig } from "next";

// Applied to every response. These are standard defense-in-depth headers and
// what Lighthouse "best-practices" looks for. A strict CSP is intentionally
// NOT set here: the app relies on Next's inline bootstrap scripts, so a
// nonce-less CSP would break hydration. Adding a nonce-based CSP is a separate,
// higher-risk task tracked outside this perf pass.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-DNS-Prefetch-Control", value: "on" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  },
  // Vercel serves the app over HTTPS only; enforce it for two years.
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

/**
 * Cleaning pages moved under a side: /cleaning/boh/... and /cleaning/foh/...
 * (docs/CLEANING-PLAN.md "Front and back of house"). Bookmarks, old Discord and
 * notification links and the installed PWA still hold the old paths, so those
 * send people to back of house, where everything lived before. Not permanent:
 * a 308 is cached by browsers for good, and these may change again.
 *
 * The page names are listed on purpose instead of a catch-all. A bare
 * `/cleaning/:path*` would also match /cleaning/boh and /cleaning/foh and
 * loop forever. Query strings (?week=, ?month=, ?item=) pass through
 * untouched. Tested in next.config.test.ts.
 */
export const cleaningRedirects = [
  { source: "/cleaning", destination: "/cleaning/boh", permanent: false },
  // The old print sheet chose its side with ?side=foh. The new page reads the
  // side from the path, so without this rule an old front of house print
  // bookmark would quietly print the back of house sheet.
  {
    source: "/cleaning/week/print",
    has: [{ type: "query" as const, key: "side", value: "foh" }],
    destination: "/cleaning/foh/week/print",
    permanent: false,
  },
  {
    source: "/cleaning/:section(week|items|finds|stats|settings|walkthrough)/:rest*",
    destination: "/cleaning/boh/:section/:rest*",
    permanent: false,
  },
];

const nextConfig: NextConfig = {
  // Drop the "X-Powered-By: Next.js" fingerprint.
  poweredByHeader: false,
  async redirects() {
    return cleaningRedirects;
  },
  async headers() {
    return [
      // Security headers on every route.
      { source: "/:path*", headers: securityHeaders },
      // The service worker must revalidate every load, or a client can get
      // wedged on a stale SW after a deploy. Allow it to control the full scope.
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      // App icons are stable; let the browser hold them for a week.
      {
        source: "/icons/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=604800, immutable" },
        ],
      },
    ];
  },
};

export default nextConfig;
