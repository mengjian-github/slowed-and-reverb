// The pricing contract's numbers in one place. The pricing page, the checkout
// links and the upgrade cards read them here, so a price or a limit is written
// once and every control on the site states the same thing.

export type TierId = "free" | "pro" | "pro-annual" | "studio" | "studio-annual";

/**
 * A paid plan's entry offer: Pro's first month. The site launches free first (owner-accounts.md), so nothing is
 * for sale: `href` is null, no control links to a checkout, and the card shows the offer's "Coming soon" status
 * instead. Turning that on is the later change that opens sign-in and payments; it sets `href` to
 * `/api/pay/checkout?plan=pro` and the Worker starts serving that route.
 */
export const ENTRY_OFFER = {
  id: "pro-first-month",
  tierId: "pro" as TierId,
  button: "$1 for your first month",
  terms: "then $6 a month — new customers only, cancel anytime",
  /** Pro's checkout while the plan is for sale; null while the site launches free first. */
  href: null as string | null,
  /** Where the buy button would be while nothing is for sale. */
  soon: "Coming soon",
  /** The one line under it, in place of the terms. */
  soonNote: "Pro and Studio open later — everything the tool does today stays free.",
};

export type PlanLimits = {
  exportsPerDay: number;
  versionsPerExport: number;
  trackMinutes: number;
  presets: number;
  formats: string;
  /** The WAV's depth: the free plan writes 16-bit, the paid plans 24-bit. */
  bitDepth: 16 | 24;
  waitSeconds: number;
  commercial: boolean;
};

export type Plan = {
  id: TierId;
  name: string;
  price: { month: string; year: string };
  /** The regular price struck beside an intro price, when there is one. */
  strike: { month: string | null; year: string | null };
  per: { month: string; year: string };
  /** What the small line under the big number says. */
  terms: { month: string; year: string };
  featured: boolean;
  limits: PlanLimits;
  entitlements: string[];
};

export const PLANS: Plan[] = [
  {
    id: "free",
    name: "Free",
    price: { month: "$0", year: "$0" },
    strike: { month: null, year: null },
    per: { month: "forever", year: "forever" },
    terms: {
      month: "No sign-in, no card, nothing uploaded",
      year: "No sign-in, no card, nothing uploaded",
    },
    featured: false,
    limits: {
      exportsPerDay: 10,
      versionsPerExport: 1,
      trackMinutes: 10,
      presets: 0,
      formats: "16-bit WAV",
      bitDepth: 16,
      waitSeconds: 3,
      commercial: false,
    },
    entitlements: [
      "The whole song, not a 30-second trial",
      "Four directions: slowed, sped up, nightcore, daycore",
      "Every export is a full-length file with no watermark",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    price: { month: "$1", year: "$5" },
    strike: { month: null, year: "$6" },
    per: { month: "first month", year: "a month" },
    terms: {
      month: "then $6 a month — new customers only",
      year: "billed $60 a year — save 17%",
    },
    featured: true,
    limits: {
      exportsPerDay: 200,
      versionsPerExport: 4,
      trackMinutes: 30,
      presets: 20,
      formats: "24-bit WAV",
      bitDepth: 24,
      waitSeconds: 0,
      commercial: true,
    },
    entitlements: [
      "Four versions out of one song in a single pass",
      "24-bit WAV, handed over with no wait",
      "20 saved presets, tracks up to 30 minutes, 200 exports a day",
      "Commercial licence for the videos you post",
    ],
  },
  {
    id: "studio",
    name: "Studio",
    price: { month: "$12", year: "$10" },
    strike: { month: null, year: "$12" },
    per: { month: "a month", year: "a month" },
    terms: {
      month: "cancel anytime",
      year: "billed $120 a year — save 17%",
    },
    featured: false,
    limits: {
      exportsPerDay: 600,
      versionsPerExport: 4,
      trackMinutes: 60,
      presets: 100,
      formats: "24-bit WAV",
      bitDepth: 24,
      waitSeconds: 0,
      commercial: true,
    },
    entitlements: [
      "600 exports a day for a weekly slate of client work",
      "Tracks up to 60 minutes",
      "100 saved presets",
      "24-bit WAV on every export",
    ],
  },
];

/** "$1" and "$6" side by side, for the price anchor. */
export function stub(plan: Plan) {
  return plan.id === "pro" ? null : null;
}