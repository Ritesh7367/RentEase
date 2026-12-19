import { useEffect, useRef } from "react";
import { ArrowLeft, X } from "lucide-react";
import "./Panels.css";

export default function Panel({ title, mode, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={"overlay " + mode}
      id={mode}
      aria-labelledby={mode + "-title"}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="panel-body">
        <div className="panel-top">
          {mode === "filter-panel" && (
            <button type="button" onClick={close} aria-label="Back">
              <ArrowLeft />
            </button>
          )}
          <h2 id={mode + "-title"}>{title}</h2>
          <button
            type="button"
            aria-label={
              mode === "drawer" ? "Close menu" : "Close " + title.toLowerCase()
            }
            onClick={close}
          >
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
