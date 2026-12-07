// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.

/** Every string the site's code uses, in the primary language. */
const primary = {
  skipToContent: "Skip to content",
  navAria: "Main",
  menuOpen: "Menu",
  menuClose: "Close menu",
  backToTool: "Back to the tool",
  brandHome: "Slowed and Reverb — home",
  footerLegal: "Small print",

  toolTitle: "Song console",
  toolSourceLabel: "Your song",
  toolDropTitle: "Choose a song",
  toolDropHint: "MP3, WAV or M4A from this device — nothing is uploaded",
  toolDropReplace: "Choose another song",
  toolDropDrop: "Drop the file here",
  toolDropLoaded: "Song loaded",
  toolReading: "Reading the file…",
  toolDirection: "Direction",
  presetSlowed: "Slowed",
  presetDaycore: "Daycore",
  presetSpedup: "Sped up",
  presetNightcore: "Nightcore",
  presetCustom: "Custom",
  toolMoreOptions: "More options",
  toolFewerOptions: "Fewer options",
  toolSpeed: "Speed",
  toolPitch: "Pitch",
  toolReverb: "Reverb",
  toolSize: "Reverb size",
  toolSpeedUnit: "×",
  toolPitchUnit: "st",
  toolReverbUnit: "%",
  toolSizeUnit: "s",
  toolRender: "Render this version",
  toolNeedSong: "Add a song to start",
  toolRenderHint: "One file, one render: you hear it before you export it.",
  toolRenderAgain: "Render with new settings",
  toolRendering: "Rendering…",
  toolSourceLength: "Source",
  toolNewLength: "New length",
  toolSpeedShort: "Speed",
  toolPitchShort: "Pitch",
  toolReverbShort: "Reverb",
  toolExport: "Download WAV",
  toolPreparing: "Preparing the render",
  toolStretchStage: "Stretching time",
  toolReverbStage: "Adding reverb",
  toolEncodeStage: "Writing the WAV",
  toolProgressOf: "of the song rendered",
  toolReady: "Your file is ready to play and download.",
  toolStale: "Settings changed — the file below is the earlier render.",
  toolPlay: "Play the slowed song",
  toolPause: "Pause the slowed song",
  toolSeek: "Seek through the render",
  toolErrorNoFile: "Choose a song first",
  toolErrorDecode: "This file could not be opened. Try a plain MP3, WAV or M4A.",
  toolErrorTooLong: "This track is {length}. The free plan takes tracks up to 10 minutes.",
  toolErrorGeneric: "The render stopped before it finished. Try the file again.",
  toolWaveformAlt: "Waveform of the rendered song",
  toolSourceWaveAlt: "Waveform of the song you chose",
  toolFileSize: "{size} MB",
  toolFreeLine: "Free plan: whole-track WAV, 10 exports a day, no watermark.",
  toolWaitLine: "Free renders pause three seconds before they start.",

  // The header and the paywall moments inside the tool
  navContact: "Contact",
  navCta: "Slow a song",
  waitTitle: "The free lane pauses three seconds before it starts",
  waitFreeLabel: "Free, here",
  waitPaidLabel: "Pro, here",
  waitNoPause: "no pause",
  waitDismiss: "Not now",
  resultOfferTitle: "Keep the long versions, in 24-bit",
  resultWorkaround: "Free exports stay 16-bit WAV, ten a day. Nothing you rendered is locked.",
  limitTitle: "This song is longer than the free plan renders",
  limitWorkaround: "A song under ten minutes renders free.",
  limitExportTitle: "You have used today’s {count} free exports",
  limitExportUsed: "That was the last of today’s ten free exports.",
  limitExportWorkaround: "Free exports start again at midnight UTC, no account needed.",
  limitExportUnit: "exports a day",
  planNameFree: "Free",
  planNamePro: "Pro",

  // Pricing
  planBillingAria: "Billing period",
  planMonthly: "Monthly",
  planYearly: "Yearly",
  planFeatured: "Most popular",
  planCtaFree: "Slow a song free",
  planCtaCheckout: "Get {plan}",
  // Where a buy control would be, while the site launches free first and nothing is for sale yet.
  planComingSoon: "Coming soon",
  planComingSoonNote: "Pro and Studio open later. Everything the tool does today is free — no card, no account, nothing uploaded.",

  // Contact
  contactEmailLabel: "Your email",
  contactEmailHint: "So a reply can reach you.",
  contactEmailPlaceholder: "you@example.com",
  contactMessageLabel: "What happened",
  contactMessageHint: "The song, the settings you chose, and what came back wrong.",
  contactMessagePlaceholder: "I exported a 3:44 song at 0.85× and the WAV came back silent after 1:10…",
  contactSubmit: "Send the message",
  contactSending: "Sending…",
  contactOk: "Message received — a reply comes to the address you gave.",
  contactError: "The message did not reach the server. Try again in a minute.",
  contactEmailInvalid: "Add an email address a reply can reach.",
  contactMessageShort: "Write a sentence about what happened.",

  // Legal documents and the end of every inner page
  docIndex: "On this page",
  closingHeading: "Your song, slowed",
  ctaSlowSong: "Slow a song now",
  refundCta: "Ask for a refund",
  refundCtaLine: "Give the charge date, the amount and the email on the Stripe receipt.",
  privacyFlowTitle: "Where your file goes",
  privacyFlowCaption:
    "The song is read inside this browser and the WAV is written by it. No audio is sent to this site or to anyone else.",
  privacyFlowFile: "Your file",
  privacyFlowDevice: "This browser",
  privacyFlowExport: "WAV out",
  privacyFlowNever: "nothing uploaded",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). */
const translations: Record<string, Partial<UiStrings>> = {};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLong, { length: "12 minutes" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}