import { types } from "./api";
import ChoiceField from "./AdminSelect";
export default function PropertyType({ optional = false, defaultValue }) {
  return (
    <ChoiceField
      inline={optional}
      name="propertyType"
      title="Property type"
      options={types}
      empty={optional ? "All types" : undefined}
      defaultValue={defaultValue}
    />
  );
}
