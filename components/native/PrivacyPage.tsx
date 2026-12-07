import type { NativeRouteProps } from "@/components/native/registry";
import { uiStringsFor } from "@/lib/ui-strings";
import { DocPage } from "./DocPage";

// Privacy: the page's one picture is the path a file takes — into this browser
// and back out as a WAV — because that is the claim the policy stands on.
function FileStaysHere({ title, caption, file, device, out, never }: {
  title: string;
  caption: string;
  file: string;
  device: string;
  out: string;
  never: string;
}) {
  return (
    <figure className="doc-figure">
      <figcaption className="doc-figure-title">{title}</figcaption>
      <svg viewBox="0 0 660 132" role="img" aria-labelledby="flow-title flow-desc" className="flow">
        <title id="flow-title">{title}</title>
        <desc id="flow-desc">{caption}</desc>
        <rect x="1" y="26" width="150" height="80" rx="14" className="flow-box" />
        <text x="76" y="62" className="flow-label" textAnchor="middle">{file}</text>
        <text x="76" y="86" className="flow-note" textAnchor="middle">MP3 · WAV · M4A</text>

        <line x1="158" y1="66" x2="196" y2="66" className="flow-arrow" />
        <path d="M196 66 l-9 -5 v10 z" className="flow-head" />

        <rect x="204" y="14" width="252" height="104" rx="16" className="flow-box flow-box-strong" />
        <text x="330" y="58" className="flow-label" textAnchor="middle">{device}</text>
        <text x="330" y="84" className="flow-note" textAnchor="middle">{never}</text>

        <line x1="464" y1="66" x2="502" y2="66" className="flow-arrow" />
        <path d="M502 66 l-9 -5 v10 z" className="flow-head" />

        <rect x="510" y="26" width="148" height="80" rx="14" className="flow-box" />
        <text x="584" y="62" className="flow-label" textAnchor="middle">{out}</text>
        <text x="584" y="86" className="flow-note" textAnchor="middle">on your disk</text>
      </svg>
      <p className="doc-figure-caption">{caption}</p>
    </figure>
  );
}

export function PrivacyPage(props: NativeRouteProps) {
  const strings = uiStringsFor(props.config.language);
  return (
    <DocPage
      {...props}
      figure={
        <FileStaysHere
          title={strings.privacyFlowTitle}
          caption={strings.privacyFlowCaption}
          file={strings.privacyFlowFile}
          device={strings.privacyFlowDevice}
          out={strings.privacyFlowExport}
          never={strings.privacyFlowNever}
        />
      }
    />
  );
}

export default PrivacyPage;