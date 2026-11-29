export function reorderList<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items;
  }

  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function sortBySavedOrder<T extends { id: string }>(
  items: T[],
  savedIds: readonly string[],
): T[] {
  if (savedIds.length === 0 || items.length <= 1) {
    return items;
  }

  const orderIndex = new Map<string, number>();
  savedIds.forEach((id, index) => {
    if (!orderIndex.has(id)) {
      orderIndex.set(id, index);
    }
  });

  return [...items].sort((a, b) => {
    const aIdx = orderIndex.get(a.id);
    const bIdx = orderIndex.get(b.id);
    if (aIdx !== undefined && bIdx !== undefined) return aIdx - bIdx;
    if (aIdx !== undefined) return -1;
    if (bIdx !== undefined) return 1;
    return 0;
  });
}
