// All code reads the time from `now()`. Times are wall clock in one city, "YYYY-MM-DDTHH:mm:ss", no time zone.
// DEMO_NOW pins the clock for the demo; setNow() moves it in tests or from a demo route.

const TZ = process.env.APP_TZ || "Europe/Paris";
// On globalThis, not in a module variable: Next.js can load this module more than once in one server
// (instrumentation, routes, dev reloads), and they must all see the same clock.
const store = globalThis as { __demoNow?: string | null };

const WALL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;

export function toWall(date: Date, timeZone: string = TZ): string {
  // sv-SE formats as "YYYY-MM-DD HH:mm:ss"
  return date.toLocaleString("sv-SE", { timeZone, hour12: false }).replace(" ", "T");
}

export function now(): string {
  const pinned = store.__demoNow ?? (process.env.DEMO_NOW || null);
  if (pinned) {
    if (!WALL.test(pinned)) throw new Error(`DEMO_NOW must look like 2026-12-02T12:25:00, got "${pinned}"`);
    return pinned.length === 16 ? `${pinned}:00` : pinned;
  }
  return toWall(new Date());
}

export function setNow(wall: string | null): void {
  if (wall !== null && !WALL.test(wall)) throw new Error(`Not a wall-clock time: "${wall}"`);
  store.__demoNow = wall;
}

export function today(): string {
  return now().slice(0, 10);
}
