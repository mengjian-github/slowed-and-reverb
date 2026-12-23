import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import { HomePage } from "./HomePage";
import { AccountPage } from "./AccountPage";
import { ContactPage } from "./ContactPage";
import { CookiesPage } from "./CookiesPage";
import { DaycoreMakerPage } from "./DaycoreMakerPage";
import { GuidePage } from "./GuidePage";
import { NightcoreMakerPage } from "./NightcoreMakerPage";
import { PricingPage } from "./PricingPage";
import { ReverbAdderPage } from "./ReverbAdderPage";
import { ChoppedAndScrewedPresetPage } from "./ChoppedAndScrewedPresetPage";
import { SpedUpSongMakerPage } from "./SpedUpSongMakerPage";
import { StudioPage } from "./StudioPage";
import { PrivacyPage } from "./PrivacyPage";
import { RefundsPage } from "./RefundsPage";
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
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/daycore-maker/": DaycoreMakerPage,
  "/how-to-make-slowed-and-reverb/": GuidePage,
  "/nightcore-maker/": NightcoreMakerPage,
  "/account/": AccountPage,
  "/pricing/": PricingPage,
  "/reverb-adder/": ReverbAdderPage,
  "/chopped-and-screwed-preset/": ChoppedAndScrewedPresetPage,
  "/sped-up-song-maker/": SpedUpSongMakerPage,
  "/slowed-and-reverb-studio/": StudioPage,
  "/privacy/": PrivacyPage,
  "/refunds/": RefundsPage,
  "/terms/": TermsPage,
};

