// Which demo user this phone acts as. There is no login: the picker sets it, and it survives restarts.
import { useSyncExternalStore } from "react";
import * as SecureStore from "expo-secure-store";
import type { User } from "@base/shared";

import { isPlaceholderMember } from "./profiles.ts";

const KEY = "demoUser";
let user: User | null = null;
const listeners = new Set<() => void>();

export async function loadUser(): Promise<void> {
  const raw = await SecureStore.getItemAsync(KEY);
  if (!raw) return;
  const saved = JSON.parse(raw) as User;
  if (isPlaceholderMember(saved)) {
    setUser(null, false);
    await SecureStore.deleteItemAsync(KEY);
  } else {
    setUser(saved, false);
  }
}

export function setUser(next: User | null, persist = true): void {
  user = next;
  listeners.forEach((l) => l());
  if (persist) void (next ? SecureStore.setItemAsync(KEY, JSON.stringify(next)) : SecureStore.deleteItemAsync(KEY));
}

export function useUser(): User | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => user,
  );
}
