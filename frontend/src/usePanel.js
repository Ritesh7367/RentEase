import { useState, useEffect } from "react";

export function usePanel(name) {
  const [visible, set] = useState(false);
  useEffect(() => {
    // Back from a nested picker returns to the still-open parent sheet.
    const dismiss = (event) => {
      if (event.type === "popstate" && event.state?.rentPanel === name) return;
      set(false);
    };
    window.addEventListener("popstate", dismiss);
    window.addEventListener("hashchange", dismiss);
    return () => {
      window.removeEventListener("popstate", dismiss);
      window.removeEventListener("hashchange", dismiss);
    };
  }, [name]);
  function open() {
    if (visible) return;
    history.pushState({ rentPanel: name }, "");
    set(true);
  }
  function close() {
    set(false);
    if (history.state?.rentPanel === name) history.back();
  }
  function navigate(e) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const href = e.currentTarget.href;
    if (href === location.href) return close();
    set(false);
    location.replace(href);
  }
  return { visible, open, close, navigate };
}
