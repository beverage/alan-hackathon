// Hold-to-talk recorder: press and hold to record, release to upload to POST /api/audio.
import { useState } from "react";
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from "expo-audio";
import { Pressable, Text } from "react-native";
import { api } from "../lib/api.ts";
import { NOTICE } from "../lib/move-together.ts";
import { Muted, Notice, Screen, colors, theme } from "../lib/ui.tsx";

export default function Record() {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [state, setState] = useState<"idle" | "recording" | "uploading">("idle");
  const [result, setResult] = useState<string | null>(null);

  async function start() {
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) return setResult("Microphone permission was refused.");
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    setState("recording");
  }

  async function stop() {
    if (state !== "recording") return;
    await recorder.stop();
    setState("uploading");
    try {
      const form = new FormData();
      // React Native's FormData takes a file descriptor object
      form.append("audio", { uri: recorder.uri, name: "voice.m4a", type: "audio/m4a" } as unknown as Blob);
      const res = await api().uploadAudio(form);
      setResult(`Uploaded ${res.bytes} bytes`);
    } catch (e) {
      setResult(`Upload failed: ${(e as Error).message}`);
    } finally {
      setState("idle");
    }
  }

  return (
    <Screen>
      <Pressable
        onPressIn={start}
        onPressOut={stop}
        style={{ height: 220, borderRadius: 110, alignSelf: "center", width: 220, justifyContent: "center", alignItems: "center", backgroundColor: state === "recording" ? theme.color.recording : colors.accent }}
      >
        <Text style={{ color: "white", fontSize: 20, fontWeight: "700" }}>
          {state === "recording" ? "Recording…" : state === "uploading" ? "Uploading…" : "Hold to talk"}
        </Text>
      </Pressable>
      {result && <Muted>{result}</Muted>}
      <Notice>{NOTICE}</Notice>
    </Screen>
  );
}
