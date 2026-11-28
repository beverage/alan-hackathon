// Two variants of one app, so both install side by side on a phone (see docs/cards/phone-install.md):
//   APP_VARIANT=development  a development build that loads code from a laptop
//   APP_VARIANT=demo         a release build that carries its own code and takes over-the-air updates
// Exactly two bundle identifiers: a free Apple account is limited in identifiers. Do not add others.
// Every permission text lives here. Adding a permission or a native module later means a rebuild and a re-cable.
import type { ExpoConfig } from "expo/config";
import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

// One .env for the whole repo: Expo only looks in apps/mobile, so load the root one too (values already set win).
const rootEnv = join(__dirname, "..", "..", ".env");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const NAME = "Move Together"; // the name under the icon; the bundle identifier, slug and scheme keep the old one
const BUNDLE_ID = "com.4kthisrepo";
const variant = process.env.APP_VARIANT === "development" ? "development" : "demo";
const dev = variant === "development";

function commit(): string {
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "unknown";
  }
}

const projectId = process.env.EAS_PROJECT_ID; // set after `eas init` (Alex, before the first demo build)

const config: ExpoConfig = {
  name: dev ? `${NAME} Dev` : NAME,
  slug: "4kthisrepo",
  version: "1.0.1",
  orientation: "portrait",
  icon: "./assets/images/icon.png",
  scheme: dev ? "team4kthisrepo-dev" : "team4kthisrepo",
  userInterfaceStyle: "light",
  runtimeVersion: { policy: "appVersion" }, // bump `version` if the native module list ever changes
  android: { package: "com.alan.movetogethervoice", versionCode: 2 },
  ios: {
    bundleIdentifier: dev ? `${BUNDLE_ID}.dev` : BUNDLE_ID,
    supportsTablet: false,
    appleTeamId: process.env.APPLE_TEAM_ID,
    infoPlist: { ITSAppUsesNonExemptEncryption: false },
  },
  updates: projectId
    ? {
        enabled: !dev,
        url: `https://u.expo.dev/${projectId}`,
        requestHeaders: { "expo-channel-name": "demo" },
        checkAutomatically: "ON_LOAD",
        fallbackToCacheTimeout: 0,
      }
    : { enabled: false },
  extra: {
    variant,
    commit: commit(),
    apiUrl: process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000",
    ...(projectId ? { eas: { projectId } } : {}),
  },
  plugins: [
    "expo-router",
    "expo-dev-client",
    "expo-updates",
    // Native capability list: proposed in docs/handoff/base-spec.md, confirmed by Alex before the first native build.
    ["expo-camera", { cameraPermission: "The camera scans QR codes, for example to check in or to add a friend.", microphonePermission: "The microphone records voice notes.", recordAudioAndroid: false }],
    ["expo-audio", { microphonePermission: "The microphone records voice notes when you hold the talk button." }],
    ["expo-speech-recognition", { microphonePermission: "The microphone turns your speech into text.", speechRecognitionPermission: "Speech recognition turns what you say into text on your phone." }],
    ["expo-location", { locationWhenInUsePermission: "Your location finds things near you while you use the app." }],
    ["expo-sensors", { motionPermission: "Motion data counts your steps." }],
    ["expo-calendar", { calendarPermission: "The calendar holds the sessions you book.", remindersPermission: false }],
    ["expo-image-picker", { photosPermission: "Photos you pick can be read by the app.", cameraPermission: "The camera takes a photo for the app to read.", microphonePermission: "The microphone lets you talk to Mo." }],
    ["expo-secure-store", { faceIDPermission: false }],
  ],
  experiments: { typedRoutes: false },
};

export default config;
