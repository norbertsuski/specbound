// Adds a tip percentage to a bill in cents, rounded half up to a whole cent.
export function totalWithTip(billCents, tipPercent) {
  return billCents + Math.round((billCents * tipPercent) / 100);
}
