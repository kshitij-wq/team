/**
 * A colour for each person, used for their avatar fill and their name.
 * Every colour passes 4.5:1 for white text on it and for itself as text on white.
 */
const PERSON_COLORS = [
  "#4F46E5", // indigo
  "#0F766E", // teal
  "#C2410C", // orange
  "#BE185D", // pink
  "#15803D", // green
  "#7E22CE", // purple
  "#0369A1", // sky
  "#B45309", // amber
  "#BE123C", // rose
  "#4D7C0F", // lime
  "#A21CAF", // fuchsia
  "#1D4ED8", // blue
  "#0E7490", // cyan
  "#6D28D9", // violet
] as const;

/**
 * Give each person their own colour, in the order they joined the team: the first five get
 * indigo, teal, orange, pink and green, and someone new takes the next colour without changing anyone else's.
 */
export function personColors(people: { name: string; created_at?: string }[]): Map<string, string> {
  const ordered = [...people].sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? "") || a.name.localeCompare(b.name));
  return new Map(ordered.map((p, i) => [p.name, PERSON_COLORS[i % PERSON_COLORS.length]]));
}
