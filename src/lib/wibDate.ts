// UID S2JB runs on WIB, which is UTC+7 all year (no daylight saving), so a fixed offset is exact.
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

/** The WIB calendar date of an instant, as "YYYY-MM-DD". */
export function wibDateOf(instant: Date): string {
  return new Date(instant.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

/** Today's WIB calendar date, as "YYYY-MM-DD". */
export function wibToday(now: Date = new Date()): string {
  return wibDateOf(now);
}

/**
 * The instant a WIB wall-clock time names, whatever timezone the server runs in.
 * Returns null for impossible dates such as 31 February.
 */
export function wibWallClock(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0
): Date | null {
  const asUtc = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  if (
    asUtc.getUTCFullYear() !== year ||
    asUtc.getUTCMonth() !== month - 1 ||
    asUtc.getUTCDate() !== day ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    return null;
  }
  return new Date(asUtc.getTime() - WIB_OFFSET_MS);
}

/** The UTC instant at which a WIB calendar date begins. */
export function wibDayStart(date: string): Date {
  return new Date(Date.parse(`${date}T00:00:00Z`) - WIB_OFFSET_MS);
}
