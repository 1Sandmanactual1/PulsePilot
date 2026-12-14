// Account storage must never try an old, unowned key as a fallback.
// Legacy data remains untouched, pending an explicit separate recovery flow.
export function ownerAppStateKey(owner: string, key: string): string {
  if (!owner) throw new Error("Missing account owner");
  return `pulsepilot.account.v1.${encodeURIComponent(owner)}.${encodeURIComponent(key)}`;
}

export function localDiaryDay(date: Date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part, i) => String(part).padStart(i ? 2 : 4, "0"))
    .join("-");
}
