import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { renderHook } from "../../../../test/intl";

import { useListDate } from "./use-list-date";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
});

afterEach(() => {
  vi.useRealTimers();
});

function listDate(now: string, date: string, locale: "en" | "de" = "en") {
  vi.setSystemTime(new Date(now));
  const { result } = renderHook(() => useListDate(), { locale });
  return result.current(new Date(date));
}

describe("useListDate", () => {
  it("leaves the year out for this year only", () => {
    expect(listDate("2026-11-10T11:00Z", "2026-03-05T11:00Z")).toBe("Mar 5");
    expect(listDate("2026-11-10T11:00Z", "2025-12-31T11:00Z")).toBe(
      "Dec 31, 2025",
    );
    expect(listDate("2026-11-10T11:00Z", "2025-12-31T11:00Z", "de")).toBe(
      "31. Dez. 2025",
    );
  });

  // 23:30 in UTC is already the new year in Berlin.
  it("takes the year of Berlin, not of UTC", () => {
    expect(listDate("2027-01-01T11:00Z", "2026-12-31T23:30Z")).toBe("Jan 1");
    expect(listDate("2026-12-31T23:30Z", "2026-12-31T11:00Z")).toBe(
      "Dec 31, 2026",
    );
  });
});
