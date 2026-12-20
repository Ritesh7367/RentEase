import { useState, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Armchair,
  Sofa,
  PackageOpen,
  GraduationCap,
  BriefcaseBusiness,
  Users,
  CalendarPlus,
  CalendarClock,
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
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
  furnished: Sofa,
  "semi-furnished": Armchair,
  unfurnished: PackageOpen,
  any: Users,
  family: House,
  students: GraduationCap,
  "working-professionals": BriefcaseBusiness,
  latest: CalendarPlus,
  oldest: CalendarClock,
  "rent-low": ArrowUpNarrowWide,
  "rent-high": ArrowDownWideNarrow,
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
    dialog.querySelector("[aria-pressed=true]")?.focus();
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

export default function ChoiceField({
  name,
  title,
  empty,
  options,
  defaultValue,
  value: controlled,
  onValueChange,
  compact = false,
  inline = false,
}) {
  const items = options.map((o) =>
    Array.isArray(o)
      ? o
      : [
          o,
          o === "any" && name === "preferredTenant"
            ? "No preference"
            : label(o),
        ],
  );
  if (empty)
    items.unshift(["", name === "preferredTenant" ? "All listings" : empty]);
  const [local, setLocal] = useState(defaultValue ?? items[0][0]);
  const value = controlled ?? local;
  const current = items.find(([key]) => key === value)?.[1] ?? items[0][1];
  const anchor = useRef(null);
  const panel = usePanel("select-" + name);
  function choose(next) {
    setLocal(next);
    onValueChange?.(next);
  }
  const trigger = (
    <button
      type="button"
      ref={anchor}
      aria-label={title + ", " + current}
      aria-expanded={panel.visible}
      aria-haspopup="dialog"
      className={inline ? "type-select" : value && empty ? "chosen" : ""}
      onClick={panel.open}
      onKeyDown={(e) => {
        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
          e.preventDefault();
          panel.open();
        }
      }}
    >
      {inline && <span>{title}</span>}
      <span>{current}</span>
      {!inline && <ChevronDown />}
    </button>
  );
  return (
    <>
      {inline ? (
        <>
          <input type="hidden" name={name} value={value} />
          {trigger}
        </>
      ) : (
        <span className={"admin-select" + (compact ? " compact-choice" : "")}>
          <input type="hidden" name={name} value={value} />
          {!compact && <span>{title}</span>}
          {trigger}
        </span>
      )}
      {panel.visible &&
        createPortal(
          <FilterOptions
            {...{ name, title, items, value, anchor, choose }}
            close={panel.close}
          />,
          document.body,
        )}
    </>
  );
}
