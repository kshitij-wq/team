/**
 * A colour for each person, used for their avatar fill and their name.
 * Every colour passes 4.5:1 for white text on it and for itself as text on white.
 */
export const PERSON_COLORS = [
  "#2563EB", // blue
  "#047857", // green
  "#C2410C", // orange
  "#7C3AED", // violet
  "#BE185D", // pink
  "#0E7490", // teal
  "#B45309", // amber
  "#4D7C0F", // olive
  "#A21CAF", // magenta
  "#4338CA", // indigo
  "#0369A1", // sky
  "#9F1239", // crimson
  "#92400E", // brown
  "#475569", // slate
] as const;

/**
 * Give each person their own colour, in the order they joined the team: the first five get
 * blue, green, orange, violet and pink, and someone new takes the next colour without changing anyone else's.
 */
export function personColors(people: { name: string; created_at?: string }[]): Map<string, string> {
  const ordered = [...people].sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? "") || a.name.localeCompare(b.name));
  return new Map(ordered.map((p, i) => [p.name, PERSON_COLORS[i % PERSON_COLORS.length]]));
}
