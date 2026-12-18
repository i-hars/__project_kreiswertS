export function recommendations<T extends { id: number; distanceKm: number | null }>(
  candidates: T[],
  matchedIds: ReadonlySet<number>,
  limit: number,
  options: { include?: (candidate: T) => boolean; compare?: (left: T, right: T) => number } = {},
): T[] {
  const seen = new Set(matchedIds);
  return candidates
    .filter((candidate) => {
      if (seen.has(candidate.id) || (options.include && !options.include(candidate))) return false;
      seen.add(candidate.id);
      return true;
    })
    .sort((left, right) => options.compare?.(left, right) || (left.distanceKm ?? Infinity) - (right.distanceKm ?? Infinity) || left.id - right.id)
    .slice(0, limit);
}