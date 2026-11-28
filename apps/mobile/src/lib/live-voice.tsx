import { useEffect, useRef, useState } from "react";
import { AppState, View } from "react-native";
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { File, Paths } from "expo-file-system";
import { ExpoSpeechRecognitionModule as mic, useSpeechRecognitionEvent } from "expo-speech-recognition";
import type { SayResult } from "@base/shared";
import { api, apiUrl } from "./api.ts";
import { VoiceStatus } from "./voice-waveform.tsx";
import { playVoiceReply } from "./voice-turn.ts";
import { Button, Muted, Row } from "./ui.tsx";

type Props = {
  memberId: string;
  onWords: (text: string) => void;
  onReply: (reply: SayResult) => void;
  onClose: () => void;
};

export function LiveVoice({ memberId, onWords, onReply, onClose }: Props) {
  // Keep the shared iOS audio session alive as playback hands the microphone back to recognition.
  const player = useRef<AudioPlayer | null>(null);
  const playback = useRef<{ remove(): void } | null>(null);
  const [phase, setPhase] = useState("Starting voice");
  const [caption, setCaption] = useState("");
  const active = useRef(false);
  const listening = useRef(false);
  const pending = useRef("");
  const file = useRef<File | null>(null);
  const current = useRef<AbortController | null>(null);
  const started = useRef(false);

  function clearAudio() {
    current.current?.abort();
    current.current = null;
    playback.current?.remove();
    playback.current = null;
    player.current?.remove();
    player.current = null;
    if (file.current?.exists) file.current.delete();
    file.current = null;
  }

  function fail(message: string) {
    if (!active.current) return;
    const wasListening = listening.current;
    listening.current = false;
    started.current = false;
    if (wasListening) mic.abort();
    clearAudio();
    setPhase("Voice paused");
    setCaption(message);
  }

  function listen() {
    if (!active.current || listening.current) return;
    try {
      clearAudio();
      pending.current = "";
      started.current = false;
      listening.current = true;
      setCaption("");
      setPhase("Listening");
      mic.start({ lang: "en-US", continuous: false, interimResults: true });
    } catch {
      fail("The microphone could not start.");
    }
  }

  function turn(text: string) {
    const owner = new AbortController();
    current.current = owner;
    setPhase("Thinking");
    onWords(text);
    void playVoiceReply(owner.signal, {
      request: () => api().say(memberId, { text }),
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
  }

  // Recognition events come from one native emitter. Wait for this listen attempt to start before accepting transcripts.
  useSpeechRecognitionEvent("start", () => { if (active.current && listening.current) started.current = true; });
  useSpeechRecognitionEvent("result", event => {
    if (!listening.current || !started.current) return;
    const text = event.results[0]?.transcript.trim() ?? "";
    setCaption(text);
    if (event.isFinal) pending.current = text;
  });
  useSpeechRecognitionEvent("end", () => {
    if (!active.current || !listening.current || !started.current) return;
    listening.current = false;
    const text = pending.current;
    if (text && text.length <= 500) turn(text);
    else fail(text ? "Try a shorter request." : "I didn’t catch that.");
  });
  useSpeechRecognitionEvent("error", event => {
    if (!listening.current || (event.error === "aborted" && !started.current)) return;
    // A native error already ends recognition. Aborting again can send an extra error into a retry.
    listening.current = false;
    fail(event.message);
  });

  function stopVoice() {
    active.current = false;
    const wasListening = listening.current;
    listening.current = false;
    started.current = false;
    if (wasListening) mic.abort();
    clearAudio();
  }

  function close() {
    stopVoice();
    onClose();
  }

  useEffect(() => {
    active.current = true;
    let closed = false;
    const app = AppState.addEventListener("change", state => {
      if (state === "background") close();
    });
    void mic.requestPermissionsAsync().then(permission => {
      if (closed) return;
      if (permission.granted) listen();
      else fail("Allow microphone and speech recognition in Settings to talk with Mo.");
    }).catch(() => { if (!closed) fail("Speech recognition is unavailable."); });
    return () => {
      closed = true;
      app.remove();
      stopVoice();
    };
  }, [memberId]);

  return <View style={{ gap: 6 }}>
    <Row style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 6 }}>
      <VoiceStatus phase={phase} />
      {phase === "Speaking" && <Button title="Interrupt" variant="secondary" onPress={listen} />}
      {phase === "Voice paused" && <Button title="Retry" variant="secondary" onPress={listen} />}
      <Button title="End voice" onPress={close} />
    </Row>
    {!!caption && (phase === "Listening" || phase === "Voice paused") && <Muted>{caption}</Muted>}
  </View>;
}
