import { useEffect, useRef, useState } from "react";
import { AppState, Linking, Platform, View } from "react-native";
import { requireOptionalNativeModule } from "expo";
import { setAudioModeAsync, useAudioPlayer, useAudioStream } from "expo-audio";
import { File, Paths } from "expo-file-system";
import { ExpoSpeechRecognitionModule as mic, useSpeechRecognitionEvent } from "expo-speech-recognition";
import type { SayResult } from "@base/shared";
import { api, apiUrl } from "./api.ts";
import { recordVoiceTurn } from "./record-voice-turn.ts";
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
  const { stream } = useAudioStream({ sampleRate: 24000, channels: 1, encoding: "int16" });
  const useServerRecognition = useRef(false);
  const recording = useRef<AbortController | null>(null);
  const finishRecording = useRef(false);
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

  const [offerGradium, setOfferGradium] = useState(false);

  function fail(message: string) {
    if (!active.current) return;
    listening.current = false;
    mic.abort();
    clearAudio();
    setPhase("Voice paused");
    setCaption(message);
  }

  async function listenWithRecorder() {
    if (!active.current || recording.current) return;
    setOfferGradium(false);
    useServerRecognition.current = true;
    listening.current = false;
    mic.abort();
    finishRecording.current = false;
    const controller = new AbortController();
    recording.current = controller;
    setPhase("Starting microphone");
    try {
      const text = await recordVoiceTurn(stream, controller.signal, () => finishRecording.current,
        () => setPhase("Listening · Gradium"), () => setPhase("Transcribing"));
      if (!active.current || controller.signal.aborted) return;
      if (text.length > 500) throw new Error("Try a shorter request.");
      recording.current = null;
      await turn(text);
    } catch (error) {
      if (active.current && !controller.signal.aborted)
        fail(error instanceof Error ? error.message : "The microphone could not start.");
    } finally {
      if (recording.current === controller) recording.current = null;
    }
  }

  function listen() {
    if (!active.current || listening.current) return;
    try {
      clearAudio();
      pending.current = "";
      if (Platform.OS === "android" && (useServerRecognition.current || !mic.isRecognitionAvailable())) {
        setCaption("");
        void listenWithRecorder();
        return;
      }
      listening.current = true;
      setCaption("");
      setPhase("Listening");
      mic.start({ lang: "en-US", continuous: false, interimResults: true });
    } catch {
      if (Platform.OS === "android") void listenWithRecorder();
      else fail("The microphone could not start.");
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
    else {
      setOfferGradium(Platform.OS === "android" && !text);
      fail(text ? "Try a shorter request." : "I didn’t catch that.");
    }
  });
  useSpeechRecognitionEvent("error", event => {
    if (!listening.current) return;
    if (Platform.OS === "android" && ["service-not-allowed", "language-not-supported", "client", "unknown", "network", "too-many-requests"].includes(event.error)) {
      void listenWithRecorder();
    } else {
      setOfferGradium(Platform.OS === "android" && ["no-speech", "no-match"].includes(event.error));
      fail(event.message);
    }
  });

  useEffect(() => {
    active.current = true;
    let closed = false;
    const status = player.addListener("playbackStatusUpdate", event => {
      if (!file.current) return;
      if (event.error) fail("Playback stopped.");
      else if (event.didJustFinish && !listening.current) listen();
    });
    let askingPermission = false;
    let granted = false;
    let waitingForForeground = false;
    let resumeTimer: ReturnType<typeof setTimeout> | undefined;
    function finishPermission() {
      if (closed || !waitingForForeground || AppState.currentState !== "active") return;
      waitingForForeground = false;
      clearTimeout(resumeTimer);
      if (granted) listen();
      else {
        setPhase("Microphone permission needed");
        setCaption("Allow microphone access in Settings, then open Live voice again.");
      }
    }
    const app = AppState.addEventListener("change", state => {
      if (state === "active") finishPermission();
      if (state === "background" && !askingPermission && !waitingForForeground) onClose();
    });
    async function startVoice() {
      let permission = await mic.getPermissionsAsync();
      if (closed) return;
      if (!permission.granted && permission.canAskAgain) {
        askingPermission = true;
        try {
          permission = await mic.requestPermissionsAsync();
        } finally {
          askingPermission = false;
        }
      }
      if (closed) return;
      granted = permission.granted;
      waitingForForeground = true;
      finishPermission();
      // Android can deliver the permission result before it resumes our activity.
      // If the user instead left the app, close without opening the microphone.
      if (waitingForForeground) resumeTimer = setTimeout(onClose, 2000);
    }
    void startVoice().catch(() => { if (!closed) fail("Speech recognition is unavailable."); });
    return () => {
      closed = true;
      clearTimeout(resumeTimer);
      active.current = false;
      listening.current = false;
      recording.current?.abort();
      status.remove();
      app.remove();
      mic.abort();
      clearAudio();
    };
  }, []);

  return <View style={{ gap: 6 }}>
    <Row style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
      <Muted>{phase}</Muted>
      {phase === "Listening · Gradium" && <Button title="Finish speaking" variant="secondary" onPress={() => { finishRecording.current = true; }} />}
      {phase === "Microphone permission needed" && <Button title="Open settings" onPress={() => void Linking.openSettings()} />}
      {phase === "Speaking" && <Button title="Interrupt" variant="secondary" onPress={listen} />}
      {phase === "Voice paused" && <Button title={offerGradium ? "Try Gradium" : "Retry"} variant="secondary" onPress={offerGradium ? () => void listenWithRecorder() : listen} />}
      <Button title="End voice" onPress={onClose} />
    </Row>
    {!!caption && (phase === "Listening" || phase === "Voice paused" || phase === "Microphone permission needed") && <Muted>{caption}</Muted>}
  </View>;
}
