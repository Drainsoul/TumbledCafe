"use client";

import { useEffect, type RefObject } from "react";

/**
 * Keeps aria-invalid and aria-describedby in step with the CSS :user-invalid state, and announces
 * a new error through one polite live region (modern-web-guidance: validate-input-after-interaction,
 * accessible-error-announcement). Each field names its error element's id in `data-error`.
 * An aria-invalid="true" set by the server (React prop) is left alone until the field is edited.
 */
export function useFormA11y(formRef: RefObject<HTMLFormElement | null>) {
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const supportsUserInvalid = CSS.supports("selector(:user-invalid)");

    const announcer = document.createElement("div");
    announcer.setAttribute("aria-live", "polite");
    announcer.className = "visually-hidden";
    document.body.append(announcer);
    let timer: ReturnType<typeof setTimeout> | undefined;
    let announcedField: Element | null = null;
    const flagged = new WeakSet<Element>();
    const announced = new WeakSet<Element>();
    const dirty = new WeakSet<Element>();

    const isField = (el: EventTarget | null): el is HTMLInputElement =>
      el instanceof HTMLElement && el.matches("input, select, textarea");

    const isUserInvalid = (el: HTMLInputElement) =>
      supportsUserInvalid ? el.matches(":user-invalid") : dirty.has(el) && !el.validity.valid;

    const linkError = (el: HTMLElement, shown: boolean) => {
      const errorId = el.dataset.error;
      if (!errorId) return;
      const ids = (el.getAttribute("aria-describedby") ?? "").split(/\s+/).filter((id) => id && id !== errorId);
      if (shown) ids.push(errorId);
      if (ids.length) el.setAttribute("aria-describedby", ids.join(" "));
      else el.removeAttribute("aria-describedby");
    };

    const spokenText = (node: Element) => {
      const copy = node.cloneNode(true) as Element;
      copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
      copy.querySelectorAll("[role=img][aria-label]").forEach((n) => n.replaceWith(`${n.getAttribute("aria-label")}: `));
      return (copy.textContent ?? "").replace(/\s+/g, " ").trim();
    };

    const announce = (el: HTMLInputElement) => {
      const error = el.dataset.error ? document.getElementById(el.dataset.error) : null;
      if (!error) return;
      const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : "";
      clearTimeout(timer);
      announcer.textContent = "";
      announcedField = el;
      timer = setTimeout(() => {
        announcer.textContent = label + spokenText(error);
      }, 500);
    };

    const sync = (el: HTMLInputElement, withAnnouncement = false) => {
      el.classList.toggle("user-invalid-fallback", !supportsUserInvalid && isUserInvalid(el));
      if (isUserInvalid(el)) {
        if (withAnnouncement && !announced.has(el)) {
          announce(el);
          announced.add(el);
        }
        el.setAttribute("aria-invalid", "true");
        linkError(el, true);
        flagged.add(el);
      } else if (flagged.has(el) || el.getAttribute("aria-invalid") !== "true") {
        el.setAttribute("aria-invalid", "false");
        linkError(el, false);
        flagged.delete(el);
        announced.delete(el);
        if (announcedField === el) {
          clearTimeout(timer);
          announcer.textContent = "";
        }
      }
    };

    form.querySelectorAll<HTMLInputElement>("input, select, textarea").forEach((el) => sync(el));

    const onBlur = (e: Event) => {
      if (!isField(e.target)) return;
      if (e.target.value !== "") dirty.add(e.target);
      sync(e.target, true);
    };
    const onInput = (e: Event) => {
      if (!isField(e.target)) return;
      // Editing a field clears any server-side error flag on it.
      if (e.target.getAttribute("aria-invalid") === "true" && !flagged.has(e.target)) flagged.add(e.target);
      sync(e.target);
    };
    const onInvalid = (e: Event) => {
      if (!isField(e.target)) return;
      dirty.add(e.target);
      announced.add(e.target);
      sync(e.target);
    };

    form.addEventListener("blur", onBlur, true);
    form.addEventListener("input", onInput);
    form.addEventListener("change", onBlur, true);
    form.addEventListener("invalid", onInvalid, true);
    return () => {
      clearTimeout(timer);
      announcer.remove();
      form.removeEventListener("blur", onBlur, true);
      form.removeEventListener("input", onInput);
      form.removeEventListener("change", onBlur, true);
      form.removeEventListener("invalid", onInvalid, true);
    };
  }, [formRef]);
}
