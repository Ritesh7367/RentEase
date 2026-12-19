import { useState } from "react";
import { createPortal } from "react-dom";
import {
  LayoutGrid,
  BedDouble,
  House,
  Building2,
  Hotel,
  DoorOpen,
  Check,
} from "lucide-react";
import { types, label } from "./api";
import Panel from "./Panel";
import { usePanel } from "./usePanel";
const icons = {
  "": LayoutGrid,
  room: DoorOpen,
  pg: BedDouble,
  flat: Building2,
  house: House,
  hostel: Hotel,
};
export default function PropertyType({ optional = false, defaultValue }) {
  const panel = usePanel("property-picker");
  const [value, select] = useState(defaultValue ?? (optional ? "" : types[0]));
  const options = optional ? ["", ...types] : types;
  return (
    <>
      <input name="propertyType" type="hidden" value={value} />
      <button
        type="button"
        className="type-select"
        aria-haspopup="dialog"
        aria-expanded={panel.visible}
        onClick={panel.open}
      >
        <span>Property type</span>
        <span>{label(value) || "All types"}</span>
      </button>
      {panel.visible &&
        createPortal(
          <Panel
            mode="property-picker"
            title="Property type"
            close={panel.close}
          >
            <div className="type-options">
              {options.map((type) => {
                const Icon = icons[type];
                return (
                  <button
                    type="button"
                    aria-pressed={type === value}
                    key={type}
                    onClick={() => {
                      select(type);
                      panel.close();
                    }}
                  >
                    <Icon />
                    {label(type) || "All types"}
                    {type === value && <Check />}
                  </button>
                );
              })}
            </div>
          </Panel>,
          document.body,
        )}
    </>
  );
}
