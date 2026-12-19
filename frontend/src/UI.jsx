import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X, Inbox } from "lucide-react";
import { api, label } from "./api";

export function Field({
  title,
  name,
  options,
  empty,
  optional,
  type = "text",
  ...props
}) {
  const attrs = { name, required: !optional, ...props };
  return (
    <label>
      {title}
      {options ? (
        <select {...attrs}>
          {empty && <option value="">{empty}</option>}
          {options.map((x) => (
            <option key={x} value={x}>
              {label(x)}
            </option>
          ))}
        </select>
      ) : type === "textarea" ? (
        <textarea {...attrs} />
      ) : (
        <input type={type} {...attrs} />
      )}
    </label>
  );
}
export function Form({ submit, action, children, className = "", ...props }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <form
      {...props}
      className={className}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const form = e.currentTarget,
          data = new FormData(form);
        setBusy(true);
        setError("");
        try {
          await action(Object.fromEntries(data), data, form);
        } catch (err) {
          setError(err.message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {children}
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      <button disabled={busy} className="primary">
        {busy ? "Please wait…" : submit}
      </button>
    </form>
  );
}
export function Modal({ title, close, children }) {
  return (
    <dialog
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section>
        <div className="row">
          <h2>{title}</h2>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  );
}
export function Load({ path, children, version = 0 }) {
  const [state, set] = useState({}),
    [attempt, retry] = useState(0);
  useEffect(() => {
    let live = true;
    api(path).then(
      (data) => {
        if (live) set({ data, path });
      },
      (error) => {
        if (live) set({ error, path });
      },
    );
    return () => {
      live = false;
    };
  }, [path, version, attempt]);
  if (state.path !== path) return <p role="status">Loading…</p>;
  if (state.error)
    return (
      <p className="error">
        {state.error.message}{" "}
        <button onClick={() => retry(attempt + 1)}>Retry</button>
      </p>
    );
  return children(state.data);
}
export function Pages({
  path,
  items,
  children,
  version,
  empty = "Nothing here yet.",
  onData,
  resetPage = 0,
}) {
  const [cursor, set] = useState({});
  const page =
    cursor.path === path && cursor.resetPage === resetPage ? cursor.page : 1;
  return (
    <Load
      path={path + (path.includes("?") ? "&" : "?") + "page=" + page}
      version={version}
    >
      {(data) => {
        const list = data[items],
          p = data.pagination;
        return (
          <>
            {onData?.(data)}
            {list.length ? (
              children(list)
            ) : typeof empty !== "string" ? (
              empty
            ) : (
              <div className="blank">
                <Inbox />
                {empty}
              </div>
            )}
            {(p.totalPages > 1 || page > 1) && (
              <div className="pager">
                <button
                  aria-label="Previous page"
                  disabled={page === 1}
                  onClick={() => set({ path, resetPage, page: page - 1 })}
                >
                  <ChevronLeft />
                </button>
                {page} / {p.totalPages}
                <button
                  aria-label="Next page"
                  disabled={page >= p.totalPages}
                  onClick={() => set({ path, resetPage, page: page + 1 })}
                >
                  <ChevronRight />
                </button>
              </div>
            )}
          </>
        );
      }}
    </Load>
  );
}
