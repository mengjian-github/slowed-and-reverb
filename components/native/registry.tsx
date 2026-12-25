import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import { HomePage } from "./HomePage";
import { AccountPage } from "./AccountPage";
import { ChoppedAndScrewedPresetPage } from "./ChoppedAndScrewedPresetPage";
import { ContactPage } from "./ContactPage";
import { CookiesPage } from "./CookiesPage";
import { DaycoreMakerPage } from "./DaycoreMakerPage";
import { GuidePage } from "./GuidePage";
import { NightcoreMakerPage } from "./NightcoreMakerPage";
import { PricingPage } from "./PricingPage";
import { PrivacyPage } from "./PrivacyPage";
import { RequestRefundPage } from "./RequestRefundPage";
import { RefundsPage } from "./RefundsPage";
import { ReverbAdderPage } from "./ReverbAdderPage";
import { StudioPage } from "./StudioPage";
import { SpedUpSongMakerPage } from "./SpedUpSongMakerPage";
import { TermsPage } from "./TermsPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/account/": AccountPage,
  "/chopped-and-screwed-preset/": ChoppedAndScrewedPresetPage,
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/daycore-maker/": DaycoreMakerPage,
  "/how-to-make-slowed-and-reverb/": GuidePage,
  "/nightcore-maker/": NightcoreMakerPage,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/refund/": RequestRefundPage,
  "/refunds/": RefundsPage,
  "/reverb-adder/": ReverbAdderPage,
  "/slowed-and-reverb-studio/": StudioPage,
  "/sped-up-song-maker/": SpedUpSongMakerPage,
  "/terms/": TermsPage,
};

