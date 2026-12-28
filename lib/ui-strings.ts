/**
 * Every word the site's own code writes for a visitor: tool labels, states,
 * errors, aria labels and the chrome. Pages read it with uiStringsFor(language)
 * and hand it to client components as a prop.
 */

const en = {
  skipToContent: "Skip to content",
  menu: "Menu",
  closeMenu: "Close menu",
  navHome: "Slowed and reverb tool",
  navPricing: "Pricing",
  navContact: "Contact",
  footerHeading: "Slowed and Reverb",
  footerSmallprint:
    "A browser tool for slowing songs down. No account, no upload, no queue.",

  toolTitle: "Song to slow",
  chooseFile: "Choose file",
  chooseAnother: "Choose another song",
  fileHint: "MP3, WAV, M4A or OGG · up to 40 MB",
  noFile: "No song picked yet.",
  dropHere: "Drop a song here",
  fileDuration: "length",
  filePrivacy: "Runs in this tab. Nothing is uploaded.",
  presets: "Sound",
  presetSlowed: "Slowed and reverb",
  presetSpace: "Reverb only",
  presetDaycore: "Daycore",
  presetChopped: "Chopped and screwed",
  presetNightcore: "Nightcore",
  presetDeep: "Deep room",
  speedLabel: "Speed",
  pitchLabel: "Pitch",
  reverbLabel: "Reverb",
  settings: "Settings",
  startNotReady: "Choose a song",
  startReady: "Slow it down",
  startWorking: "Slowing it down",
  startAgain: "Slow again",

  statusArrive: "Pick a song from your device. It plays here and is never sent anywhere.",
  statusLoaded: "Ready. Press Slow it down to render this song in this tab.",
  statusDecode: "Reading the song…",
  statusSpeed: "Changing the speed…",
  statusPitch: "Shifting the pitch…",
  statusReverb: "Adding the reverb…",
  statusWave: "Drawing the waveform…",
  statusDone: "Done. Press Play to hear it, or export the WAV.",
  statusPlaying: "Playing. Press Pause to stop where you are.",
  statusPaused: "Paused.",
  statusExporting: "Writing the WAV in this tab…",
  statusExported: "Saved to your downloads.",
  statusAgain: "Settings changed. Press Slow again to render the new version.",

  resultRuntime: "New run time",
  resultSettingsLabel: "Settings used",
  play: "Play",
  pause: "Pause",
  seek: "Seek through the rendered song",
  exportWav: "Export WAV",
  waveformLabel: "Waveform of the rendered song",
  resultFile: "16-bit WAV · whole track",
  progressLabel: "Rendering progress",

  errorNotAudio: "That file is not audio this browser can read. Try an MP3, WAV, M4A or OGG file.",
  errorTooLarge: "That file is over 40 MB. Use a shorter file or a smaller bitrate.",
  errorRange: "Speed must be between 0.5× and 1.5×.",
  errorDecode: "This browser could not decode that file. Try another copy of the song.",
  errorNoSong: "Pick a song first — the Slow it down button needs one.",
  errorRender: "The render stopped before the result. Try the song again, or a shorter file.",
  errorExport:
    "The WAV export stopped before the file was saved. Your result is still here — press Export WAV to try again.",
  limitReached:
    "You have used this month's 3 free exports. The count resets on the 1st; your renders still play here. Pro raises it to 100 a month.",
  limitTooLong:
    "That track is longer than your plan allows — the free plan stops at 10 minutes, Pro at 30.",

  contactEmailLabel: "Your email",
  contactEmailHint: "The reply comes here. No newsletter, no account.",
  contactMessageLabel: "What do you need help with?",
  contactMessageHint:
    "For an export: the speed, reverb and pitch you set, and what you heard instead.", // detail guide lives once, in the field hint; the "What to write about" section below adds the rest
  contactSubmit: "Send message",
  contactSending: "Sending…",
  contactSent: "Sent. Your message is stored and a reply comes to your address.",
  contactFailed: "Not sent. Try again in a moment.",
  contactRequired: "Add your email and a message.",

  comparePlans: "Compare the plans",
  onThisPage: "On this page",
  backToTool: "Back to the tool",
  slowASong: "Slow it down",
  startFree: "Start free",
  salesPaused: "Plans are not on sale in this preview yet.",

  perMonth: "Monthly",
  perYear: "Yearly",
  plansSoon:
    "Paid plans are not on sale yet: every export is free for now, and the prices above are what the plans will carry when they open.",
  languageName: "English",
} as const;

export type UiStrings = typeof en;

const byLanguage: Record<string, UiStrings> = { en };

export function uiStringsFor(language?: string): UiStrings {
  if (language && byLanguage[language]) return byLanguage[language];
  return en;
}