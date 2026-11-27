/**
 * Format `beforeData`/`afterData` as a pretty JSON diff string for display.
 * Pure utility — no Prisma import, safe for client components.
 */
export function formatJsonDiff(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
): string {
  const lines: string[] = [];
  const allKeys = new Set([
    ...(before ? Object.keys(before) : []),
    ...(after ? Object.keys(after) : []),
  ]);

  for (const key of allKeys) {
    const b = before?.[key];
    const a = after?.[key];
    const bStr = JSON.stringify(b);
    const aStr = JSON.stringify(a);
    if (bStr === aStr) continue;
    lines.push(`  "${key}": ${bStr} → ${aStr}`);
  }

  if (lines.length === 0) return "بدون تغییر";

  return `{\n${lines.join(",\n")}\n}`;
}
