// The phone's typed client. The API address comes from the build (EXPO_PUBLIC_API_URL) and can be overridden on the
// settings screen, for a development build that reaches a laptop through a tunnel or a hotspot.
import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
import { createClient, type Client } from "@base/shared";

const KEY = "apiUrl";
const builtIn: string = process.env.EXPO_PUBLIC_API_URL ?? (Constants.expoConfig?.extra?.apiUrl as string | undefined) ?? "";

let current = builtIn;
let client: Client = createClient(current);

export async function loadApiUrl(): Promise<string> {
  const saved = await SecureStore.getItemAsync(KEY);
  if (saved) setApiUrl(saved, false);
  return current;
}

export function setApiUrl(url: string, persist = true): void {
  current = url.trim() || builtIn;
  client = createClient(current);
  if (persist) void SecureStore.setItemAsync(KEY, current);
}

export const apiUrl = () => current;
export const api = (): Client => client;
