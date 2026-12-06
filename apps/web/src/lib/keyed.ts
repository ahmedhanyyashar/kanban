/**
 * Pairs each item with a React key made of its text and how many equal texts come before it.
 * For lists that have no id (drafts, summary lines): the key follows the content, not the position.
 */
export function keyed<T>(
  items: readonly T[],
  text: (item: T) => string,
): { key: string; item: T }[] {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const t = text(item);
    const n = seen.get(t) ?? 0;
    seen.set(t, n + 1);
    return { key: `${t}#${n}`, item };
  });
}
