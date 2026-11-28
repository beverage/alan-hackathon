import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { Pedometer } from "expo-sensors";
import * as SecureStore from "expo-secure-store";
import { useUser } from "./session.ts";
import { addSteps, type StepDays } from "./step-history.ts";

type History = { enabled: boolean; days: StepDays };
const empty: History = { enabled: false, days: {} };
const Context = createContext({ ...empty, ready: false, message: "", toggle: async () => {} });
export const usePrivateSteps = () => useContext(Context);

// Serialize saves so a slow write cannot replace a newer count or an opt-out.
let writes = Promise.resolve();
export function PrivateStepsProvider({ children }: { children: ReactNode }) {
  const member = useUser()?.id;
  const [view, setView] = useState({ ...empty, member: "", ready: false, message: "" });
  const toggle = useRef(async () => {});
  useEffect(() => {
    if (!member) return;
    const key = "steps.v1." + encodeURIComponent(member).replaceAll("%", "_");
    let history = empty, ready = false, alive = true, busy = false, run = 0;
    let sensor: ReturnType<typeof Pedometer.watchStepCount> | undefined;
    const show = (message = "") => { if (alive) setView({ ...history, member, ready, message }); };
    const save = () => {
      const json = JSON.stringify(history);
      writes = writes.then(() => SecureStore.setItemAsync(key, json)).catch(() => show("Could not save the latest count on this device."));
      show();
    };
    const stop = () => { run++; sensor?.remove(); sensor = undefined; };
    const start = async () => {
      stop();
      if (!alive || !history.enabled || AppState.currentState !== "active") return;
      const token = run;
      let previous = 0;
      try {
        const permission = await Pedometer.getPermissionsAsync();
        if (!alive || token !== run) return;
        if (!permission.granted) { history = { ...history, enabled: false }; save(); show("Step access is off in Settings."); return; }
        sensor = Pedometer.watchStepCount(({ steps }) => {
          if (!alive || token !== run || !Number.isSafeInteger(steps) || steps < 0) return;
          const delta = steps >= previous ? steps - previous : steps;
          previous = steps;
          if (delta > 0) { history = { ...history, days: addSteps(history.days, delta, new Date()) }; save(); }
        });
      } catch { if (alive && token === run) show("Step recording is unavailable."); }
    };
    toggle.current = async () => {
      if (!ready || busy || !alive) return;
      if (history.enabled) { stop(); history = { ...history, enabled: false }; save(); return; }
      busy = true;
      try {
        if (!await Pedometer.isAvailableAsync()) { show("This device has no step counter."); return; }
        if (!alive) return;
        const permission = await Pedometer.requestPermissionsAsync();
        if (!alive) return;
        if (!permission.granted) { show("Allow step access in Settings to record your walks."); return; }
        history = { ...history, enabled: true }; save(); await start();
      } catch { show("Step recording is unavailable."); } finally { busy = false; }
    };
    void (async () => {
      try {
        await writes;
        const raw = await SecureStore.getItemAsync(key);
        if (!alive) return;
        if (raw) history = JSON.parse(raw) as History;
        ready = true; show(); await start();
      } catch { show("Could not load your step history."); }
    })();
    const listener = AppState.addEventListener("change", state => { if (state === "active") void start(); else stop(); });
    return () => { alive = false; stop(); listener.remove(); toggle.current = async () => {}; };
  }, [member]);
  const visible = member && view.member === member ? view : { ...empty, ready: false, message: "" };
  return <Context.Provider value={{ ...visible, toggle: () => toggle.current() }}>{children}</Context.Provider>;
}
