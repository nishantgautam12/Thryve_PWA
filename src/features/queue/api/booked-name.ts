/**
 * The backend deliberately leaves the customer's name out of queue responses, so the name typed
 * when booking is kept on this device and shown only for that exact visit.
 */
const STORAGE_KEY = "thryve:booked-names";
const MAX_ENTRIES = 5;

type BookedName = { visit: string; name: string };

function visitKey(tokenNumber: number, joinedAt: string) {
  return `${tokenNumber}@${joinedAt}`;
}

function readAll(): BookedName[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed)
      ? parsed.filter(
          (item): item is BookedName =>
            typeof item?.visit === "string" && typeof item?.name === "string",
        )
      : [];
  } catch {
    return [];
  }
}

export function rememberBookedName(tokenNumber: number, joinedAt: string, name: string): void {
  const visit = visitKey(tokenNumber, joinedAt);
  const entries = [{ visit, name }, ...readAll().filter((item) => item.visit !== visit)];
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)));
  } catch {
    // The pass simply omits the name when storage is unavailable.
  }
}

export function getBookedName(tokenNumber: number, joinedAt: string): string {
  const visit = visitKey(tokenNumber, joinedAt);
  return readAll().find((item) => item.visit === visit)?.name ?? "";
}
