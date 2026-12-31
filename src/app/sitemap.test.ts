import { afterEach, describe, expect, it, vi } from "vitest";

import { NOINDEX_PATHS } from "@/lib/http/noindex-paths";

import robots from "./robots";
import sitemap from "./sitemap";

const ORIGIN = "https://devstash.example.com";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("sitemap", () => {
  it("lists the public pages only, absolute on the site's origin, with both homepages as alternates", () => {
    vi.stubEnv("APP_URL", `${ORIGIN}/ignored/path`);

    const entries = sitemap();

    expect(entries.map((entry) => entry.url)).toEqual([
      `${ORIGIN}/`,
      `${ORIGIN}/de`,
      `${ORIGIN}/impressum`,
      `${ORIGIN}/datenschutz`,
      `${ORIGIN}/agb`,
      `${ORIGIN}/vertraege-kuendigen`,
      `${ORIGIN}/vertrag-widerrufen`,
    ]);
    expect(entries[1].alternates?.languages).toEqual({
      en: `${ORIGIN}/`,
      de: `${ORIGIN}/de`,
    });
  });

  // The same match as the X-Robots-Tag rule of next.config.ts (`${path}/:path*`):
  // the prefix itself or a path below it, never `/upgrades` next to `/upgrade`.
  it("lists no page that next.config.ts marks noindex", () => {
    vi.stubEnv("APP_URL", ORIGIN);

    for (const { url } of sitemap()) {
      const { pathname } = new URL(url);
      for (const prefix of NOINDEX_PATHS) {
        expect(
          pathname === prefix || pathname.startsWith(`${prefix}/`),
          `${pathname} is under ${prefix}`,
        ).toBe(false);
      }
    }
  });
});

describe("robots", () => {
  it("closes only the API and points to the sitemap", () => {
    vi.stubEnv("APP_URL", ORIGIN);

    expect(robots()).toEqual({
      rules: { userAgent: "*", allow: "/", disallow: "/api/" },
      sitemap: `${ORIGIN}/sitemap.xml`,
    });
  });
});
