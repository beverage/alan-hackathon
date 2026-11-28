import { useEffect, useRef, useState } from "react";
import { AppState, Linking, Platform, View } from "react-native";
import { requireOptionalNativeModule } from "expo";
import { createAudioPlayer, getRecordingPermissionsAsync, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioStream, type AudioPlayer } from "expo-audio";
import { File, Paths } from "expo-file-system";
import { ExpoSpeechRecognitionModule as mic, useSpeechRecognitionEvent } from "expo-speech-recognition";
import type { SayResult } from "@base/shared";
import { api, apiUrl } from "./api.ts";
import { streamVoiceTurn } from "./stream-voice-turn.ts";
import { VoiceStatus } from "./voice-waveform.tsx";
import { playVoiceReply } from "./voice-turn.ts";
import { Button, Muted, Row } from "./ui.tsx";

type Props = {
  memberId: string;
  onWords: (text: string) => void;
  onReply: (reply: SayResult) => void;
  onClose: () => void;
  /** Takes what she said before it goes to Mo. True means the screen kept the words (as her answer to an open card),
   *  so nothing is sent and voice closes. */
  capture?: (text: string) => boolean | Promise<boolean>;
  /** Voice closed with words heard but not yet sent (she ended voice, or tapped away, before the turn finished). The
   *  screen keeps them, so nothing she said is dropped. */
  onUnsent?: (text: string) => void;
};

/** Room noise can keep on-device recognition open after she stops: this long with no new words ends her turn. */
const QUIET_MS = 1500;

export function LiveVoice({ memberId, onWords, onReply, onClose, capture, onUnsent }: Props) {
  // Keep the shared iOS audio session alive as playback hands the microphone back to recognition.
  const player = useRef<AudioPlayer | null>(null);
  const playback = useRef<{ remove(): void } | null>(null);
  const { stream } = useAudioStream({ sampleRate: 24000, channels: 1, encoding: "int16" });
  const recording = useRef<AbortController | null>(null);
  const finishRecording = useRef(false);
  const [phase, setPhase] = useState("Starting voice");
  const [caption, setCaption] = useState("");
  const active = useRef(false);
  const listening = useRef(false);
  const pending = useRef("");
  const file = useRef<File | null>(null);
  const stopDeviceSpeech = useRef<(() => Promise<void>) | null>(null);
  const current = useRef<AbortController | null>(null);
  const started = useRef(false);

  const listenAttempt = useRef(0);
  const switching = useRef(false);
  // What recognition has heard in this turn and not yet handed on, and the timer that ends a turn gone quiet.
  const heard = useRef("");
  const quiet = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  async function clearAudio() {
    current.current?.abort();
    current.current = null;
    playback.current?.remove();
    playback.current = null;
    // Android remove() unregisters the player; pause the native output first.
    player.current?.pause();
    player.current?.remove();
    player.current = null;
    if (file.current?.exists) file.current.delete();
    file.current = null;
    const stop = stopDeviceSpeech.current;
    if (stop) {
      await stop();
      if (stopDeviceSpeech.current === stop) stopDeviceSpeech.current = null;
    }
  }

  function fail(message: string) {
    if (!active.current) return;
    const wasListening = listening.current;
    listening.current = false;
    started.current = false;
    if (wasListening) mic.abort();
    switching.current = false;
    listenAttempt.current++;
    void clearAudio().catch(() => {});
    setPhase("Voice paused");
    setCaption(message);
  }

  async function listenWithGradium() {
    if (!active.current || recording.current) return;
    listening.current = false;
    started.current = false;
    finishRecording.current = false;
    const controller = new AbortController();
    recording.current = controller;
    setPhase("Connecting live voice");
    const connecting = setTimeout(() => {
      if (!active.current || controller.signal.aborted) return;
      controller.abort();
      fail("Live voice did not connect. Check your connection and retry.");
    }, 15000);
    try {
      const response = await fetch(apiUrl().replace(/\/$/, "") + "/api/voice/session", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ memberId }), signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (!response.ok) {
        if ((response.status === 404 || response.status >= 500) && mic.supportsOnDeviceRecognition()) {
          clearTimeout(connecting);
          listening.current = true;
          setPhase("Listening");
          mic.start({ lang: "en-US", continuous: false, interimResults: true, requiresOnDeviceRecognition: true });
          return;
        }
        throw new Error(response.status === 429 ? "Voice is busy. Try again shortly." : "This server could not start live transcription. Check the API address in Settings and retry.");
      }
      const { token } = await response.json();
      clearTimeout(connecting);
      if (typeof token !== "string" || !token) throw new Error("Couldn’t start live transcription.");
      if (controller.signal.aborted) return;
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      const text = await streamVoiceTurn(stream, token, controller.signal, {
        finishRequested: () => finishRecording.current,
        onListening: () => setPhase("Listening · Gradium"),
        onCaption: text => { heard.current = text; setCaption(text); },
        onFinishing: () => setPhase("Finishing transcript"),
      });
      if (!active.current || controller.signal.aborted) return;
      if (text.length > 500) throw new Error("Try a shorter request.");
      recording.current = null;
      await turn(text);
    } catch (error) {
      if (active.current && !controller.signal.aborted)
        fail(error instanceof Error ? error.message : "The microphone could not start.");
    } finally {
      clearTimeout(connecting);
      if (recording.current === controller) recording.current = null;
    }
  }

  async function listen() {
    if (!active.current || listening.current || recording.current || switching.current) return;
    switching.current = true;
    const attempt = ++listenAttempt.current;
    const afterReply = current.current !== null;
    try {
      if (afterReply) {
        setPhase("Switching to microphone");
        setCaption("");
      }
      await clearAudio();
      // Allow already-buffered speaker samples to drain before capturing the next turn.
      if (afterReply) await new Promise(resolve => setTimeout(resolve, 300));
      if (!active.current || attempt !== listenAttempt.current) return;
      switching.current = false;
      pending.current = "";
      heard.current = "";
      started.current = false;
      if (Platform.OS === "android") {
        setCaption("");
        void listenWithGradium();
        return;
      }
      listening.current = true;
      setCaption("");
      setPhase("Listening");
      mic.start({ lang: "en-US", continuous: false, interimResults: true });
    } catch {
      if (attempt === listenAttempt.current) fail("The microphone could not start.");
    }
  }

  async function turn(text: string) {
    heard.current = "";
    clearTimeout(quiet.current);
    setPhase("Thinking");
    if (await capture?.(text)) return close();
    if (!active.current) return;
    const owner = new AbortController();
    current.current = owner;
    setPhase("Thinking");
    onWords(text);
    try {
      const reply = await api().say(memberId, { text });
      if (owner.signal.aborted) return;
      if (!reply.voiceTicket && Platform.OS === "android" && requireOptionalNativeModule("ExpoSpeech")) {
        const words = [reply.message, ...reply.help].join(" ");
        onReply(reply);
        setCaption(words);
        const deviceSpeech = await import("expo-speech");
        if (owner.signal.aborted) return;
        stopDeviceSpeech.current = deviceSpeech.stop;
        const finish = (interrupted: boolean) => {
          if (owner.signal.aborted) return;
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
      await playVoiceReply(owner.signal, {
        request: async () => reply,
        show: (reply, words) => { onReply(reply); setCaption(words); },
        synthesize: async (words, voiceTicket) => {
          const response = await fetch(apiUrl().replace(/\/$/, "") + "/api/voice", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: words, voiceTicket }), signal: owner.signal,
          });
          if (!response.ok) throw new Error("Voice unavailable");
          return new Uint8Array(await response.arrayBuffer());
        },
        prepareOutput: () => setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }),
        play: bytes => {
          const clip = new File(Paths.cache, "mo-" + Date.now() + ".wav");
          file.current = clip;
          clip.create();
          clip.write(bytes);
          const output = createAudioPlayer(clip.uri, { keepAudioSessionActive: true });
          player.current = output;
          playback.current = output.addListener("playbackStatusUpdate", event => {
            if (owner.signal.aborted) return;
            if (event.error) fail("Playback stopped.");
            else if (event.didJustFinish) listen();
          });
          setPhase("Speaking");
          output.play();
        },
        failed: () => fail("Voice paused. Check the chat for any reply before repeating a request."),
      });
    } catch {
      if (!owner.signal.aborted) fail("Voice paused. Check the chat for any reply before repeating a request.");
    }
  }

  // Recognition events come from one native emitter. Wait for this listen attempt to start before accepting transcripts.
  useSpeechRecognitionEvent("start", () => { if (active.current && listening.current) started.current = true; });
  useSpeechRecognitionEvent("result", event => {
    if (!listening.current || !started.current) return;
    const text = event.results[0]?.transcript.trim() ?? "";
    setCaption(text);
    heard.current = text;
    clearTimeout(quiet.current);
    if (event.isFinal) pending.current = text;
    else if (text) quiet.current = setTimeout(() => { if (listening.current) mic.stop(); }, QUIET_MS);
  });
  useSpeechRecognitionEvent("end", () => {
    if (!active.current || !listening.current || !started.current) return;
    listening.current = false;
    // No final transcript came (stopped by the quiet timer or by her): what was heard so far is her turn.
    const text = pending.current || heard.current;
    if (text && text.length <= 500) void turn(text);
    else fail(text ? "Try a shorter request." : "I didn’t catch that.");
  });
  useSpeechRecognitionEvent("error", event => {
    if (!listening.current || (event.error === "aborted" && !started.current)) return;
    listening.current = false;
    started.current = false;
    fail(event.message);
  });

  function stopVoice() {
    clearTimeout(quiet.current);
    const unsent = heard.current.trim();
    heard.current = "";
    if (unsent) onUnsent?.(unsent);
    recording.current?.abort();
    recording.current = null;
    active.current = false;
    switching.current = false;
    listenAttempt.current++;
    const wasListening = listening.current;
    listening.current = false;
    started.current = false;
    if (wasListening) mic.abort();
    void clearAudio().catch(() => {});
  }

  function close() {
    stopVoice();
    onClose();
  }

  useEffect(() => {
    active.current = true;
    let closed = false;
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
      if (state === "background" && !askingPermission && !waitingForForeground) close();
    });
    async function startVoice() {
      let permission = Platform.OS === "android" ? await getRecordingPermissionsAsync() : await mic.getPermissionsAsync();
      if (closed) return;
      if (!permission.granted && permission.canAskAgain) {
        askingPermission = true;
        try {
          permission = Platform.OS === "android" ? await requestRecordingPermissionsAsync() : await mic.requestPermissionsAsync();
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
      if (waitingForForeground) resumeTimer = setTimeout(close, 2000);
    }
    void startVoice().catch(() => { if (!closed) fail("Speech recognition is unavailable."); });
    return () => {
      closed = true;
      clearTimeout(resumeTimer);
      app.remove();
      stopVoice();
    };
  }, [memberId]);

  return <View style={{ gap: 6 }}>
    <Row style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 6 }}>
      <VoiceStatus phase={phase} />
      {phase === "Listening · Gradium" && <Button title="Finish speaking" variant="secondary" onPress={() => { finishRecording.current = true; }} />}
      {phase === "Microphone permission needed" && <Button title="Open settings" onPress={() => void Linking.openSettings()} />}
      {phase === "Speaking" && <Button title="Interrupt" variant="secondary" onPress={listen} />}
      {phase === "Voice paused" && <Button title="Retry" variant="secondary" onPress={listen} />}
      {phase === "Listening" && <Button title="Finish speaking" variant="secondary" onPress={() => mic.stop()} />}
      <Button title="End voice" onPress={close} />
    </Row>
    {!!caption && (phase === "Listening" || phase === "Listening · Gradium" || phase === "Finishing transcript" || phase === "Voice paused" || phase === "Microphone permission needed") && <Muted>{caption}</Muted>}
  </View>;
}
