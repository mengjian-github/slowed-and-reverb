"use client";

import { useState } from "react";
import type { UiStrings } from "@/lib/ui-strings";

// The site's own contact form: it posts to this site's Worker, which keeps the
// message in the database and answers with whether it was stored.
type Props = { strings: UiStrings };

type State = { kind: "idle" | "sending" | "ok" | "error"; message: string };

export function ContactForm({ strings }: Props) {
  const [state, setState] = useState<State>({ kind: "idle", message: "" });

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    const message = String(data.get("message") ?? "").trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setState({ kind: "error", message: strings.contactEmailInvalid });
      return;
    }
    if (message.length < 5) {
      setState({ kind: "error", message: strings.contactMessageShort });
      return;
    }

    setState({ kind: "sending", message: strings.contactSending });
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, message, page: "/contact/" }),
      });
      if (!response.ok) throw new Error(String(response.status));
      setState({ kind: "ok", message: strings.contactOk });
      form.reset();
    } catch {
      setState({ kind: "error", message: strings.contactError });
    }
  }

  return (
    <form className="contact-form" data-shipsite-contact onSubmit={onSubmit} noValidate>
      <div className="field">
        <label className="field-label" htmlFor="contact-email">
          {strings.contactEmailLabel}
        </label>
        <p className="field-hint" id="contact-email-hint">
          {strings.contactEmailHint}
        </p>
        <input
          className="input"
          id="contact-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          aria-describedby="contact-email-hint"
          placeholder={strings.contactEmailPlaceholder}
        />
      </div>

      <div className="field">
        <label className="field-label" htmlFor="contact-message">
          {strings.contactMessageLabel}
        </label>
        <p className="field-hint" id="contact-message-hint">
          {strings.contactMessageHint}
        </p>
        <textarea
          className="textarea"
          id="contact-message"
          name="message"
          required
          aria-describedby="contact-message-hint"
          placeholder={strings.contactMessagePlaceholder}
        />
      </div>

      <button className="contact-submit" type="submit" aria-busy={state.kind === "sending"}>
        {state.kind === "sending" ? strings.contactSending : strings.contactSubmit}
      </button>

      <p
        className="contact-status"
        data-shipsite-status
        role="status"
        aria-live="polite"
        data-state={state.kind}
      >
        {state.message}
      </p>
    </form>
  );
}

export default ContactForm;