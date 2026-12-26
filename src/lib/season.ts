export type Effect = "snow" | "fireworks" | "hearts" | "petals" | "fireflies" | "embers" | "leaves" | "bats";
/** `auto` follows the calendar. */
export type EffectSetting = "auto" | "off" | Effect;

export const EFFECT_NAMES: Record<EffectSetting, string> = {
  auto: "Automatic",
  off: "Off",
  snow: "Snow",
  fireworks: "Fireworks",
  hearts: "Hearts",
  petals: "Petals",
  fireflies: "Fireflies",
  embers: "Bonfire embers",
  leaves: "Autumn leaves",
  bats: "Bats",
};

/** The effect for a moment in local time, or null when there is none. */
export function effectFor(date: Date): Effect | null {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hour = date.getHours();
  const isDay = (m: number, d: number) => month === m && day === d;

  // Special days come before the seasons.
  if ((isDay(12, 31) && hour >= 18) || isDay(1, 1)) return "fireworks";
  if (isDay(2, 14)) return "hearts";
  if (isDay(6, 23) || isDay(6, 24)) return "embers"; // midsummer bonfires
  if (isDay(10, 31)) return "bats";

  if (month === 12 || month <= 2) return "snow";
  if (month === 4 || month === 5) return "petals";
  if (month >= 6 && month <= 8) return hour >= 21 || hour < 5 ? "fireflies" : null;
  if (month >= 9 && month <= 11) return "leaves";
  return null;
}

/** The first minutes of the year get a lot more fireworks. */
export function isNewYearParty(date: Date): boolean {
  return date.getMonth() === 0 && date.getDate() === 1 && date.getHours() === 0 && date.getMinutes() < 5;
}
