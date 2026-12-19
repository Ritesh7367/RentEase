import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  X,
} from "lucide-react";
import { date, today } from "./api";
import { usePanel } from "./usePanel";
import "./DatePicker.css";

const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const weekdays = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (value, n) => iso(new Date(Date.parse(value) + n * 86400000));
const inMonth = (year, month, day) => iso(new Date(Date.UTC(year, month, day)));
function Calendar({ title, value, min, choose, close }) {
  const now = today();
  const earliest = min || "1000-01-01";
  const [cursor, focusDate] = useState(
    value || (now < earliest ? earliest : now),
  );
  const [mode, switchMode] = useState("days");
  const [yearBase, setYearBase] = useState(Number(cursor.slice(0, 4)) - 5);
  const [year, m, day] = cursor.split("-").map(Number);
  const month = m - 1;
  const first = new Date(Date.UTC(year, month, 1));
  const offset = (first.getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const dialog = useRef(null);
  const heading =
    mode === "days"
      ? months[month] + " " + year
      : mode === "months"
        ? String(year)
        : yearBase + " – " + (yearBase + 11);
  useLayoutEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  useLayoutEffect(() => {
    const el = dialog.current.querySelector("[data-current=true]");
    if (el) el.focus({ preventScroll: true });
  }, [cursor, mode, yearBase]);
  function selectMonth(y, n, next = "days") {
    const target = new Date(Date.UTC(y, n, 1));
    if (target.getUTCFullYear() < 1000 || target.getUTCFullYear() > 9999)
      return;
    const last = new Date(Date.UTC(y, n + 1, 0)).getUTCDate();
    const nextDate = inMonth(y, n, Math.min(day, last));
    focusDate(nextDate < earliest ? earliest : nextDate);
    switchMode(next);
  }
  function shift(n) {
    if (mode === "years")
      setYearBase((y) => Math.max(1000, Math.min(9988, y + n * 12)));
    else if (mode === "months") selectMonth(year + n, month, "months");
    else selectMonth(year, month + n);
  }
  function onKey(e) {
    const delta = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
      Home: -((offset + day - 1) % 7),
      End: 6 - ((offset + day - 1) % 7),
    }[e.key];
    if (delta !== undefined) {
      e.preventDefault();
      const next = addDays(cursor, delta);
      if (next >= earliest && next <= "9999-12-31") focusDate(next);
    } else if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      selectMonth(
        year,
        month + (e.key === "PageUp" ? -1 : 1) * (e.shiftKey ? 12 : 1),
      );
    }
  }
  const unit = mode === "days" ? "month" : mode === "months" ? "year" : "years";
  const prevDisabled =
    mode === "days"
      ? cursor.slice(0, 7) === earliest.slice(0, 7)
      : mode === "months"
        ? year <= Number(earliest.slice(0, 4))
        : yearBase <= Number(earliest.slice(0, 4));
  return (
    <dialog
      className="rent-calendar"
      ref={dialog}
      aria-label={title + " calendar"}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="calendar-content">
        <div className="calendar-heading">
          <CalendarDays />
          <h2>{title}</h2>
          <button aria-label="Close calendar" onClick={close}>
            <X />
          </button>
        </div>
        <div className="calendar-toolbar">
          <button
            disabled={prevDisabled}
            aria-label={"Previous " + unit}
            onClick={() => shift(-1)}
          >
            <ChevronLeft />
          </button>
          <button
            className="calendar-period"
            aria-live="polite"
            title={
              mode === "days"
                ? "Choose month"
                : mode === "months"
                  ? "Choose year"
                  : "View months"
            }
            onClick={() => {
              if (mode === "months")
                setYearBase(Math.min(9988, Math.max(1000, year - 5)));
              switchMode(
                mode === "days"
                  ? "months"
                  : mode === "months"
                    ? "years"
                    : "months",
              );
            }}
          >
            {heading}
            <ChevronDown />
          </button>
          <button
            disabled={
              mode === "days"
                ? cursor.startsWith("9999-12")
                : mode === "months"
                  ? year === 9999
                  : yearBase === 9988
            }
            aria-label={"Next " + unit}
            onClick={() => shift(1)}
          >
            <ChevronRight />
          </button>
        </div>
        {mode === "days" ? (
          <>
            <div className="calendar-week" aria-hidden="true">
              {weekdays.map((w) => (
                <span key={w}>{w}</span>
              ))}
            </div>
            <div className="calendar-days" onKeyDown={onKey}>
              {Array.from({ length }, (_, i) => {
                const key = inMonth(year, month, i + 1);
                return (
                  <button
                    key={key}
                    style={
                      i === 0 ? { gridColumnStart: offset + 1 } : undefined
                    }
                    data-current={cursor === key}
                    tabIndex={cursor === key ? 0 : -1}
                    disabled={key < earliest}
                    aria-label={date(key)}
                    aria-pressed={key === value}
                    aria-current={key === now ? "date" : undefined}
                    onClick={() => choose(key)}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <div className="calendar-choices">
            {months.map((name, i) => {
              const byYear = mode === "years";
              const n = yearBase + i;
              return (
                <button
                  key={name}
                  disabled={
                    byYear
                      ? n < Number(earliest.slice(0, 4))
                      : inMonth(year, i + 1, 0) < earliest
                  }
                  data-current={byYear ? year === n : i === month}
                  onClick={() =>
                    byYear
                      ? selectMonth(n, month, "months")
                      : selectMonth(year, i)
                  }
                >
                  {byYear ? n : name.slice(0, 3)}
                </button>
              );
            })}
          </div>
        )}
        <div className="calendar-footer">
          <button disabled={!value} onClick={() => choose("")}>
            Clear
          </button>
          <button onClick={() => choose(earliest > now ? earliest : now)}>
            {earliest > now ? "Earliest date" : "Today"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
function Picker({ title, name, value, min, change }) {
  const panel = usePanel(name);
  const button = useRef(null);
  const shown = value ? date(value) : "Select date";
  function close() {
    panel.close();
    button.current?.focus({ preventScroll: true });
  }
  return (
    <div className="date-control">
      <span>{title}</span>
      <input name={name} type="hidden" value={value} />
      <button
        type="button"
        className={value ? "has-date" : ""}
        ref={button}
        aria-label={title + ", " + shown}
        aria-haspopup="dialog"
        aria-expanded={panel.visible}
        onClick={panel.open}
      >
        {shown}
        <CalendarDays />
      </button>
      {panel.visible &&
        createPortal(
          <Calendar
            {...{ title, value, min, close }}
            choose={(v) => {
              change(v);
              close();
            }}
          />,
          document.body,
        )}
    </div>
  );
}
export default function DateRange({ filters }) {
  const admin = !!filters;
  const [start, setStart] = useState(filters?.fromDate || "");
  const [end, setEnd] = useState(filters?.toDate || "");
  const first = admin ? "" : today();
  return (
    <>
      <Picker
        title={admin ? "From" : "Move in"}
        name={admin ? "fromDate" : "startDate"}
        value={start}
        min={first}
        change={(v) => {
          setStart(v);
          if (v && v >= end) setEnd("");
        }}
      />
      <Picker
        title={admin ? "To" : "Move out"}
        name={admin ? "toDate" : "endDate"}
        value={end}
        min={start ? addDays(start, 1) : admin ? "" : addDays(first, 1)}
        change={setEnd}
      />
    </>
  );
}
