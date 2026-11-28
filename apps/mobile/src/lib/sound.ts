// The sound of a successful QR scan: a short two-note bell "ding" (assets/sounds/scan.wav, synthesised for this app)
// and a light tap. To change the sound, replace scan.wav; nothing else changes. It follows the phone's silent switch
// (expo-audio's default) and never throws: where there is no sound or no haptics it simply does less.
// Owner: screens; the scan screen calls it.
import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";

const SCAN_SOUND = require("../../assets/sounds/scan.wav");

let player: AudioPlayer | null | undefined;

export function playScanSound(): void {
  if (player === undefined) {
    try {
      player = createAudioPlayer(SCAN_SOUND);
    } catch {
      player = null;
    }
  }
  const p = player;
  if (p) {
    const start = () => {
      try {
        p.play();
      } catch {
        // no sound here: the tap below still says it worked
      }
    };
    // Back to the start, so two scans in a row both ding.
    p.seekTo(0).then(start, start);
  }
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}
