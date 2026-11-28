// Short sounds, generated for this app (assets/sounds/): a two-note bell "ding" for a QR scan, a little brass fanfare
// for "you showed up together". To change a sound, replace its file (scan.wav, fanfare.wav); nothing else changes. Each comes with a haptic. They follow the phone's silent switch (expo-audio's default)
// and never throw: where there is no sound or no haptics they simply do less. Owner: screens; screens call them.
import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";

const SOURCES = {
  scan: require("../../assets/sounds/scan.wav"),
  fanfare: require("../../assets/sounds/fanfare.wav"),
};
const players: Partial<Record<keyof typeof SOURCES, AudioPlayer | null>> = {};

function play(name: keyof typeof SOURCES): void {
  if (!(name in players)) {
    try {
      players[name] = createAudioPlayer(SOURCES[name]);
    } catch {
      players[name] = null;
    }
  }
  const p = players[name];
  if (!p) return;
  const start = () => {
    try {
      p.play();
    } catch {
      // no sound here: the haptic still says it worked
    }
  };
  // Back to the start, so the sound plays again on the next call.
  p.seekTo(0).then(start, start);
}

/** A QR code was read: a soft pop and a light tap. */
export function playScanSound(): void {
  play("scan");
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/** "Hooray, well done": a short brass fanfare and a success buzz. */
export function playCelebrationSound(): void {
  play("fanfare");
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

/** How long after the scan's "ding" the fanfare starts: the ding has faded to a whisper by then, so they do not overlap. */
export const SCAN_TO_FANFARE_MS = 900;

/** A scan that opens "You showed up together": the ding, then the fanfare once the ding has faded. */
export function playScanThenCelebration(): void {
  playScanSound();
  setTimeout(playCelebrationSound, SCAN_TO_FANFARE_MS);
}
