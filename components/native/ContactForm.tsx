"use client";

import { useState } from "react";
import type { UiStrings } from "@/lib/ui-strings";

type State = "idle" | "sending" | "sent" | "failed" | "invalid";

export function ContactForm({ strings, page }: { strings: UiStrings; page: string }) {
  const [state, setState] = useState<State>("idle");
  const [detail, setDetail] = useState("");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    const message = String(data.get("message") ?? "").trim();
    if (!email || !email.includes("@") || !message) {
      setState("invalid");
      setDetail(strings.contactRequired);
      return;
    }
    setState("sending");
    setDetail(strings.contactSending);
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, message, page }),
      });
      if (!response.ok) throw new Error(String(response.status));
      form.reset();
      setState("sent");
      setDetail(strings.contactSent);
    } catch {
      setState("failed");
      setDetail(strings.contactFailed);
    }
  }

  return (
    <form className="contact-form" data-shipsite-contact onSubmit={onSubmit} noValidate>
      <div className="field">
        <label htmlFor="contact-email">{strings.contactEmailLabel}</label>
        <input
          id="contact-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="you@example.com"
          aria-describedby="contact-email-hint"
        />
        <p className="field-hint" id="contact-email-hint">
          {strings.contactEmailHint}
        </p>
      </div>
      <div className="field">
        <label htmlFor="contact-message">{strings.contactMessageLabel}</label>
        <textarea
          id="contact-message"
          name="message"
          rows={7}
          required
          aria-describedby="contact-message-hint"
        />
        <p className="field-hint" id="contact-message-hint">
          {strings.contactMessageHint}
        </p>
      </div>
      <button type="submit" className="btn btn-primary" aria-busy={state === "sending"}>
        {state === "sending" ? strings.contactSending : strings.contactSubmit}
      </button>
      <p className="form-status" data-shipsite-status role="status" aria-live="polite">
        {detail}
      </p>
    </form>
  );
}