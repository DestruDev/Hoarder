// Turns Explore's per-type sections back into one list for grids that mix types.
//
// orderedKeys is every saved title's key in the active sort order (whatever the
// sort is: global rating, date added, alphabetical…), as computed before the
// titles were split into sections. Saved titles take that order; online results
// (no saved row yet, so nothing to sort by) follow in the order the APIs ranked
// them. Duplicates are dropped.
export function mergeSectionEntries<T extends { key: string; catalogId?: number }>(
  sections: { items: T[] }[],
  orderedKeys: string[],
): T[] {
  const rank = new Map(orderedKeys.map((key, index) => [key, index]));
  const all = sections.flatMap((section) => section.items);
  const local = all
    .filter((entry) => entry.catalogId != null)
    .sort((a, b) => (rank.get(a.key) ?? Infinity) - (rank.get(b.key) ?? Infinity));
  const online = all.filter((entry) => entry.catalogId == null);

  const seen = new Set<string>();
  const merged: T[] = [];
  for (const entry of [...local, ...online]) {
    if (!seen.has(entry.key)) {
      seen.add(entry.key);
      merged.push(entry);
    }
  }
  return merged;
}
