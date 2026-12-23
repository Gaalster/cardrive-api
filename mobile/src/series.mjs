export function dailyReward(completions, today) {
  const prior = completions
    .filter((c) => c.challengeId === "firstScan")
    .reduce((a, c) => Math.max(a, c.periodStart), 0);
  if (prior >= today) return null;
  const days = new Set(
    completions
      .filter((c) => c.challengeId === "firstScan")
      .map((c) => c.periodStart),
  );
  const date = new Date(today);
  let count = 1;
  while (count <= days.size) {
    date.setDate(date.getDate() - 1);
    if (!days.has(date.getTime())) break;
    count++;
  }
  return { count, points: 25 + 5 * Math.min(count - 1, 6) };
}
