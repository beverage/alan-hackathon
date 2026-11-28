// Foreground-only preview. Sensor samples live in this component and never enter the shared feed.
import { useCallback, useRef, useState } from "react";
import { AppState, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { Accelerometer, Pedometer } from "expo-sensors";
import { Body, Button, Card, Heading, Muted } from "./ui.tsx";

type Mode = "steps" | "motion";

export function LivePhoneActivity() {
  const [mode, setMode] = useState<Mode | null>(null);
  const [reading, setReading] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const subscription = useRef<{ remove(): void } | null>(null);
  const generation = useRef(0);

  const stop = useCallback(() => {
    generation.current++;
    subscription.current?.remove();
    subscription.current = null;
    setMode(null);
    setReading(null);
    setMessage("");
  }, []);

  useFocusEffect(useCallback(() => {
    const listener = AppState.addEventListener("change", state => {
      if (state === "background") stop();
    });
    return () => { listener.remove(); stop(); };
  }, [stop]));

  async function start(next: Mode) {
    stop();
    const run = generation.current;
    setMode(next);
    try {
      const sensor = next === "steps" ? Pedometer : Accelerometer;
      if (!await sensor.isAvailableAsync()) throw Error(next === "steps"
        ? "This device has no step counter. Try phone motion." : "This device has no accelerometer.");
      if (generation.current !== run) return;
      if (!(await sensor.requestPermissionsAsync()).granted) throw Error("Sensor permission is off. You can enable it in Settings.");
      if (generation.current !== run) return;
      if (next === "steps") {
        subscription.current = Pedometer.watchStepCount(({ steps }) => {
          if (generation.current === run) setReading(steps);
        });
      } else {
        Accelerometer.setUpdateInterval(250);
        subscription.current = Accelerometer.addListener(({ x, y, z }) => {
          if (generation.current === run) setReading(Math.hypot(x, y, z));
        });
      }
    } catch (error) {
      if (generation.current !== run) return;
      stop();
      setMessage(error instanceof Error ? error.message : "Could not start the sensor.");
    }
  }

  return <Card tone="tint">
    <Heading>Live phone activity</Heading>
    <Muted>Only you · Readings stay on this screen.</Muted>
    {mode ? <>
      <Body>{reading === null
        ? mode === "steps" ? "Walk a few steps to see your first count." : "Waiting for phone motion…"
        : mode === "steps" ? `${reading} steps this session` : `${reading.toFixed(2)} g · acceleration including gravity`}</Body>
      <Button title="Stop live activity" onPress={stop} />
    </> : <View style={{ gap: 8 }}>
      {message && <Muted>{message}</Muted>}
      <Button title="Count my steps" onPress={() => void start("steps")} />
      <Button title="View phone motion" onPress={() => void start("motion")} />
    </View>}
  </Card>;
}
