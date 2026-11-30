/** Splits an ISO instant into the local `YYYY-MM-DD` and `HH:mm` the pickers hold. */
export function toLocalParts(iso: string | null | undefined): {
  date: string;
  time: string;
} {
  if (!iso) return { date: "", time: "" };
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}

/** The ISO instant for a local date and time; midnight when no time is set; `null` with no date. */
export function fromLocalParts(date: string, time: string): string | null {
  if (!date) return null;
  const instant = new Date(`${date}T${time || "00:00"}`);
  return Number.isNaN(instant.getTime()) ? null : instant.toISOString();
}

/** A button path the API will accept: a page on this site, not another address. */
export function looksInternal(path: string): boolean {
  return path.startsWith("/") && !path.startsWith("//") && !path.includes("\\");
}
