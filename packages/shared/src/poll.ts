// The one polling helper. Screens poll their route every 2 seconds; nothing else refreshes data.
import { useEffect, useRef, useState } from "react";

export const POLL_MS = 2000;

export function usePoll<T>(load: () => Promise<T>, ms: number = POLL_MS) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<Error | null>(null);
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const next = await loadRef.current();
        if (alive) {
          setData(next);
          setError(null);
        }
      } catch (e) {
        if (alive) setError(e instanceof Error ? e : new Error(String(e)));
      }
    };
    void tick();
    const timer = setInterval(tick, ms);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [ms]);

  return { data, error };
}
