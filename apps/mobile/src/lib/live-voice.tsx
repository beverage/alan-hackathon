import { useEffect, useRef, useState } from "react";
import { AppState, Platform, View } from "react-native";
import { requireOptionalNativeModule } from "expo";
import { setAudioModeAsync, useAudioPlayer } from "expo-audio";
import { File, Paths } from "expo-file-system";
import { ExpoSpeechRecognitionModule as mic, useSpeechRecognitionEvent } from "expo-speech-recognition";
import type { SayResult } from "@base/shared";
import { api, apiUrl } from "./api.ts";
import { Button, Muted, Row } from "./ui.tsx";

type Props = {
  memberId: string;
  onWords: (text: string) => void;
  onReply: (reply: SayResult) => void;
  onClose: () => void;
};

export function LiveVoice({ memberId, onWords, onReply, onClose }: Props) {
  // Keep the shared iOS audio session alive as playback hands the microphone back to recognition.
  const player = useAudioPlayer(null, { keepAudioSessionActive: true });
  const [phase, setPhase] = useState("Starting voice");
  const [caption, setCaption] = useState("");
  const active = useRef(false);
  const listening = useRef(false);
  const pending = useRef("");
  const file = useRef<File | null>(null);
  const stopDeviceSpeech = useRef<(() => Promise<void>) | null>(null);
  const synthesis = useRef<AbortController | null>(null);

  function clearAudio() {
    synthesis.current?.abort();
    if (stopDeviceSpeech.current) {
      void stopDeviceSpeech.current().catch(() => {});
      stopDeviceSpeech.current = null;
    }
    player.pause();
    player.replace(null);
    if (file.current?.exists) file.current.delete();
    file.current = null;
  }

  function fail(message: string) {
    if (!active.current) return;
    listening.current = false;
    mic.abort();
    clearAudio();
    setPhase("Voice paused");
    setCaption(message);
  }

  function listen() {
    if (!active.current || listening.current) return;
    try {
      clearAudio();
      pending.current = "";
      listening.current = true;
      setCaption("");
      setPhase("Listening");
      mic.start({ lang: "en-US", continuous: false, interimResults: true });
    } catch {
      fail("The microphone could not start.");
    }
  }

  async function turn(text: string) {
    setPhase("Thinking");
    onWords(text);
    try {
      const reply = await api().say(memberId, { text });
      onReply(reply);
      if (!active.current) return;
      const words = [reply.message, ...reply.help].join(" ");
      setCaption(words);
      const controller = new AbortController();
      synthesis.current = controller;
      if (!reply.voiceTicket && Platform.OS === "android" && requireOptionalNativeModule("ExpoSpeech")) {
        // Older installed clients can still use Gradium without loading this native module.
        const deviceSpeech = await import("expo-speech");
        if (controller.signal.aborted) return;
        stopDeviceSpeech.current = deviceSpeech.stop;
        const finish = (interrupted: boolean) => {
          if (controller.signal.aborted) return;
          stopDeviceSpeech.current = null;
          if (interrupted) fail("Device speech stopped. Your reply is in the chat.");
          else listen();
        };
        setPhase("Speaking");
        deviceSpeech.speak(words, {
          language: "en-US", onDone: () => finish(false),
          onStopped: () => finish(true), onError: () => finish(true),
        });
        return;
      }
      const response = await fetch(apiUrl().replace(/\/$/, "") + "/api/voice", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: words, voiceTicket: reply.voiceTicket }), signal: controller.signal,
      });
      if (!response.ok) throw new Error("Voice unavailable");
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (!active.current) return;
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (!active.current) return;
      const clip = new File(Paths.cache, "mo-" + Date.now() + ".wav");
      file.current = clip;
      clip.create();
      clip.write(bytes);
      player.replace(clip.uri);
      setPhase("Speaking");
      player.play();
    } catch {
      fail("Voice paused. Check the chat for any reply before repeating a request.");
    }
  }

  useSpeechRecognitionEvent("result", event => {
    if (!listening.current) return;
    const text = event.results[0]?.transcript.trim() ?? "";
    setCaption(text);
    if (event.isFinal) pending.current = text;
  });
  useSpeechRecognitionEvent("end", () => {
    if (!active.current || !listening.current) return;
    listening.current = false;
    const text = pending.current;
    if (text && text.length <= 500) void turn(text);
    else fail(text ? "Try a shorter request." : "I didn’t catch that.");
  });
  useSpeechRecognitionEvent("error", event => {
    if (listening.current) fail(event.message);
  });

  useEffect(() => {
    active.current = true;
    let closed = false;
    const status = player.addListener("playbackStatusUpdate", event => {
      if (!file.current) return;
      if (event.error) fail("Playback stopped.");
      else if (event.didJustFinish && !listening.current) listen();
    });
    const app = AppState.addEventListener("change", state => {
      if (state === "background") onClose();
    });
    void mic.requestPermissionsAsync().then(permission => {
      if (closed) return;
      if (permission.granted) listen();
      else fail("Allow microphone and speech recognition in Settings to talk with Mo.");
    }).catch(() => { if (!closed) fail("Speech recognition is unavailable."); });
    return () => {
      closed = true;
      active.current = false;
      listening.current = false;
      status.remove();
      app.remove();
      mic.abort();
      clearAudio();
    };
  }, []);

  return <View style={{ gap: 6 }}>
    <Row style={{ justifyContent: "space-between" }}>
      <Muted>{phase}</Muted>
      {phase === "Speaking" && <Button title="Interrupt" variant="secondary" onPress={listen} />}
      {phase === "Voice paused" && <Button title="Retry" variant="secondary" onPress={listen} />}
      <Button title="End voice" onPress={onClose} />
    </Row>
    {!!caption && (phase === "Listening" || phase === "Voice paused") && <Muted>{caption}</Muted>}
  </View>;
}
