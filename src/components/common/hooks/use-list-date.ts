import { useFormatter, useNow } from "next-intl";

// The date of a list row or a card: "Dec 31", and "Dec 31, 2025" for another
// year than this one, or two rows a year apart would say the same. The years
// are those of the provider's time zone. For server and client components
// alike: nothing here subscribes to anything.
export function useListDate(): (date: Date) => string {
  const format = useFormatter();
  const now = useNow();
  const yearOf = (date: Date) => format.dateTime(date, { year: "numeric" });

  return (date) =>
    format.dateTime(date, yearOf(date) === yearOf(now) ? "short" : "medium");
}
