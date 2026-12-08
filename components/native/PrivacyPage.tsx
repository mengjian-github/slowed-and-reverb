import type { NativeRouteProps } from "./registry";
import { DocPage } from "./DocPage";

export function PrivacyPage(props: NativeRouteProps) {
  return (
    <DocPage
      {...props}
      currentPath="/privacy/"
      callout={{
        title: "The song never leaves your device",
        body: "Decoding, slowing, reverb and the WAV write all run in your own tab. The only thing this site stores is a count of exports and, when you write to us, the message you send.",
        label: "Slow a song in your browser",
        href: "/#tool",
      }}
    />
  );
}