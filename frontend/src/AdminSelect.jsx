import { useState, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  ChevronDown,
  X,
  LayoutGrid,
  UserRound,
  Building2,
  ShieldCheck,
  DoorOpen,
  Hotel,
  House,
  BedDouble,
  Eye,
  EyeOff,
  Ban,
  CircleCheck,
  Clock3,
  CircleX,
  Star,
  ListFilter,
} from "lucide-react";
import { label } from "./api";
import { usePanel } from "./usePanel";
import "./AdminSelect.css";

const icons = {
  tenant: UserRound,
  owner: Building2,
  admin: ShieldCheck,
  room: DoorOpen,
  pg: BedDouble,
  flat: Building2,
  hostel: Hotel,
  house: House,
  approved: CircleCheck,
  rejected: CircleX,
  pending: Clock3,
  completed: CircleCheck,
  cancelled: Ban,
};
function OptionIcon({ name, value }) {
  if (!value) return <LayoutGrid />;
  if (name === "rating") return <Star className="rating-icon" />;
  if (name === "isHidden") return value === "true" ? <EyeOff /> : <Eye />;
  if (name === "isBlocked") return value === "true" ? <Ban /> : <CircleCheck />;
  const Icon = icons[value] || ListFilter;
  return <Icon />;
}

function FilterOptions({ name, title, items, value, anchor, close, choose }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    const trigger = anchor.current;
    function position() {
      const box = trigger.getBoundingClientRect();
      const width = Math.min(innerWidth - 24, Math.max(236, box.width));
      const left = Math.min(innerWidth - width - 12, Math.max(12, box.left));
      const below = innerHeight - box.bottom - 18;
      const above = box.top - 18;
      const up = below < items.length * 48 + 16 && above > below;
      dialog.style.setProperty("--popup-left", left + "px");
      dialog.style.setProperty("--popup-width", width + "px");
      dialog.style.setProperty(
        "--popup-height",
        Math.max(120, up ? above : below) + "px",
      );
      dialog.style.setProperty(
        "--popup-top",
        up ? "auto" : box.bottom + 6 + "px",
      );
      dialog.style.setProperty(
        "--popup-bottom",
        up ? innerHeight - box.top + 6 + "px" : "auto",
      );
    }
    dialog.showModal();
    position();
    dialog.querySelector("[aria-pressed=true]")?.focus({ preventScroll: true });
    window.addEventListener("resize", position);
    return () => {
      window.removeEventListener("resize", position);
      dialog.close();
      trigger?.focus({ preventScroll: true });
    };
  }, [anchor, items.length]);
  function navigate(e) {
    const buttons = Array.from(ref.current.querySelectorAll(".filter-choice"));
    const at = buttons.indexOf(e.target);
    const next = {
      ArrowDown: (at + 1) % buttons.length,
      ArrowUp: (at + buttons.length - 1) % buttons.length,
      Home: 0,
      End: buttons.length - 1,
    }[e.key];
    if (next !== undefined) {
      e.preventDefault();
      buttons[next].focus();
    }
  }
  return (
    <dialog
      className="filter-popup"
      ref={ref}
      aria-label={title}
      onKeyDown={navigate}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="filter-popup-content">
        <div className="filter-popup-heading">
          <h2>{title}</h2>
          <button type="button" aria-label="Close options" onClick={close}>
            <X />
          </button>
        </div>
        <div className="filter-options">
          {items.map(([key, text]) => (
            <button
              className="filter-choice"
              type="button"
              key={key}
              aria-pressed={key === value}
              onClick={() => {
                choose(key);
                close();
              }}
            >
              <OptionIcon name={name} value={key} />
              {text}
              {key === value && <Check />}
            </button>
          ))}
        </div>
      </div>
    </dialog>
  );
}

export default function AdminSelect({
  name,
  title,
  empty,
  options,
  defaultValue,
}) {
  const [value, choose] = useState(defaultValue ?? "");
  const anchor = useRef(null);
  const panel = usePanel("admin-" + name);
  const items = [
    ["", empty],
    ...options.map((option) =>
      Array.isArray(option) ? option : [option, label(option)],
    ),
  ];
  const current = items.find(([key]) => key === value)?.[1] || empty;
  return (
    <section className="admin-select">
      <span>{title}</span>
      <input type="hidden" name={name} value={value} />
      <button
        type="button"
        ref={anchor}
        aria-label={title + ", " + current}
        aria-expanded={panel.visible}
        aria-haspopup="dialog"
        className={value ? "chosen" : ""}
        onClick={panel.open}
        onKeyDown={(e) => {
          if (["ArrowUp", "ArrowDown"].includes(e.key)) {
            e.preventDefault();
            panel.open();
          }
        }}
      >
        <span>{current}</span>
        <ChevronDown />
      </button>
      {panel.visible &&
        createPortal(
          <FilterOptions
            {...{ name, title, items, value, anchor, choose }}
            close={panel.close}
          />,
          document.body,
        )}
    </section>
  );
}
