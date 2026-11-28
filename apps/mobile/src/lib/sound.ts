// The sound of a successful QR scan: a short, soft two-note chime (assets/sounds/scan.wav, generated for this app)
// and a light tap. It follows the phone's silent switch (expo-audio's default) and never throws: where there is no
// sound or no haptics it simply does less. Owner: screens; the scan screen calls it.
import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";

const SCAN_SOUND = require("../../assets/sounds/scan.wav");

let player: AudioPlayer | null = null;

function scanPlayer(): AudioPlayer | null {
  if (player) return player;
  try {
    player = createAudioPlayer(SCAN_SOUND);
  } catch {
    player = null;
  }
  return player;
}

export function playScanSound(): void {
  const p = scanPlayer();
  if (p) {
    const play = () => {
      try {
        p.play();
      } catch {
        // no sound here: the tap below still says it worked
      }
    };
    // Back to the start, so two scans in a row both chime.
    p.seekTo(0).then(play, play);
  }
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}
