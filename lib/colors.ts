/**
 * A colour for each person, used for their avatar fill and their name.
 * Every colour passes 4.5:1 for white text on it and for itself as text on white.
 * Ordered so each colour is as far as possible from the ones before it (OKLab):
 * the first eight are clearly different from each other; after that, hues start to repeat in other shades.
 */
const PERSON_COLORS = [
  "#1D4ED8", // blue
  "#C2410C", // orange
  "#15803D", // green
  "#A21CAF", // fuchsia
  "#0E7490", // cyan
  "#854D0E", // brown
  "#BE185D", // pink
  "#6D28D9", // violet
  "#0F766E", // teal
  "#4F46E5", // indigo
  "#0369A1", // sky
  "#BE123C", // rose
  "#4D7C0F", // lime
  "#B45309", // amber
  "#7E22CE", // purple
] as const;

/**
 * Give each person their own colour. Implementation owners and CSMs come first, so the people who sit
 * side by side in the client list get the most different colours; inside each group, the order they joined.
 */
export function personColors(
  people: { id?: string; name: string; created_at?: string }[],
  clients: { product_owner_id?: string | null; csm_id?: string | null }[] = [],
): Map<string, string> {
  const key = new Set(clients.flatMap((c) => [c.product_owner_id, c.csm_id]).filter(Boolean));
  const ordered = [...people].sort(
    (a, b) => Number(!key.has(a.id)) - Number(!key.has(b.id)) || (a.created_at ?? "").localeCompare(b.created_at ?? "") || a.name.localeCompare(b.name),
  );
  return new Map(ordered.map((p, i) => [p.name, PERSON_COLORS[i % PERSON_COLORS.length]]));
}
