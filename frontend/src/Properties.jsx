export { Details } from "./Details";
import PropertyType from "./PropertyType";
import Panel from "./Panel";
import { usePanel } from "./usePanel";
import { useState, useRef } from "react";
import {
  Search,
  MapPin,
  Building2,
  IndianRupee,
  LocateFixed,
  SlidersHorizontal,
  Users,
  Armchair,
  Star,
  ArrowUpRight,
  Plus,
} from "lucide-react";
import { api, query, label, money, furnishing, tenants } from "./api";
import { Form, Pages, Field } from "./UI";
function Photo({ p }) {
  const [i, set] = useState(0);
  return (
    <div className="gallery">
      <img src={p.images[i]?.url} alt={p.title} />
      {p.images.length > 1 && (
        <div>
          {p.images.map((x, j) => (
            <button
              key={x.url}
              className={i === j ? "selected" : ""}
              aria-label={"Photo " + (j + 1)}
              onClick={() => set(j)}
            >
              <img alt="" src={x.url} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
function Summary({ p }) {
  return (
    <>
      <div className="tags">
        <b>{label(p.propertyType)}</b>
        {p.status !== "approved" && <b>{label(p.status)}</b>}
        {!p.isAvailable && <b>Unavailable</b>}
        {p.totalReviews > 0 && (
          <span>
            <Star />
            {p.averageRating} ({p.totalReviews})
          </span>
        )}
      </div>
      <h2>{p.title}</h2>
      <p className="place">
        <MapPin />
        {[p.address?.street, p.address?.city, p.address?.state]
          .filter(Boolean)
          .join(", ")}
        {p.distanceKm != null && " · " + p.distanceKm + " km"}
      </p>
      <div className="features">
        <span>
          <Armchair />
          {label(p.furnishing)}
        </span>
        <span>
          <Users />
          {p.capacity} {p.capacity === 1 ? "person" : "people"}
        </span>
      </div>
      <strong className="price">
        {money(p.rent)} <small>/ month</small>
      </strong>
    </>
  );
}
export function PropertyCard({ p, children }) {
  return (
    <article className="listing panel">
      <Photo p={p} />
      <div className="info">
        <Summary p={p} />
        {children && (
          <>
            <p>{p.description}</p>
            <p>{p.amenities?.join(" · ")}</p>
            <p>
              {p.owner?.fullname} {p.rejectionReason}
            </p>
          </>
        )}
        <div className="actions">
          {children || (
            <a className="primary" href={"#property/" + p._id}>
              View details <ArrowUpRight />
            </a>
          )}
        </div>
      </div>
    </article>
  );
}
export function Explore({ notify }) {
  const [filters, set] = useState({}),
    [draft, setDraft] = useState({}),
    panel = usePanel("filter-panel"),
    finder = useRef(null),
    [sort, order] = useState("latest"),
    [key, reset] = useState(0);
  const advanced = Object.fromEntries(
    [
      "search",
      "state",
      "minRent",
      "capacity",
      "furnishing",
      "preferredTenant",
      "amenities",
    ]
      .filter((k) => filters[k])
      .map((k) => [k, filters[k]]),
  );
  const count = Object.keys(advanced).length;
  function readBar() {
    return Object.fromEntries(new FormData(finder.current));
  }
  function clear() {
    set({});
    reset(key + 1);
    order("latest");
  }
  const nearby = filters.latitude != null;
  const path =
    (nearby ? "properties/nearby?" : "properties?") +
    query({ ...filters, sort: nearby ? undefined : sort });
  function search(f, coordinates) {
    if (coordinates) {
      delete f.city;
      delete f.search;
      delete f.preferredTenant;
      delete f.state;
    }
    set({ ...f, ...coordinates });
  }
  return (
    <>
      <section className="hero">
        <h1>
          Find a place to
          <br />
          call home.
        </h1>
        <p>Discover rooms, PGs and flats near you.</p>
        <form
          key={key}
          className="finder"
          ref={finder}
          onSubmit={(e) => {
            e.preventDefault();
            search({ ...advanced, ...readBar() });
          }}
        >
          <div className="bar">
            <div>
              <MapPin />
              <Field
                name="city"
                title="Location"
                type="search"
                autoComplete="address-level2"
                placeholder="Enter a city"
                optional
              />
            </div>
            <div>
              <Building2 />
              <PropertyType optional />
            </div>
            <div>
              <IndianRupee />
              <Field
                name="maxRent"
                title="Max rent (₹)"
                inputMode="numeric"
                type="number"
                min="1"
                placeholder="Any budget"
                optional
              />
            </div>
            <button className="primary">
              <Search />
              Search<span className="mobile-search-text">properties</span>
            </button>
          </div>
          <div className="row tools">
            <button
              type="button"
              onClick={(e) => {
                const form = e.currentTarget.form;
                if (!form.reportValidity()) return;
                if (!navigator.geolocation)
                  return notify(
                    "Location unavailable. Search by city instead.",
                  );
                navigator.geolocation.getCurrentPosition(
                  ({ coords }) => {
                    form.elements.city.value = "";
                    search(
                      { ...advanced, ...readBar() },
                      {
                        latitude: coords.latitude,
                        longitude: coords.longitude,
                      },
                    );
                  },
                  () =>
                    notify(
                      "Location unavailable. Allow location access or enter a city.",
                    ),
                );
              }}
            >
              <LocateFixed />
              Near me
            </button>
            <button
              type="button"
              className="filter-trigger"
              aria-expanded={panel.visible}
              aria-haspopup="dialog"
              aria-controls="filter-panel"
              onClick={() => {
                setDraft(readBar());
                panel.open();
              }}
            >
              <SlidersHorizontal />
              Filters{count > 0 && " (" + count + ")"}
            </button>
            {Object.values(filters).some(Boolean) && (
              <button type="button" onClick={clear}>
                Clear all
              </button>
            )}
          </div>
        </form>
      </section>
      {panel.visible && (
        <Panel mode="filter-panel" title="Filters" close={panel.close}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const data = Object.fromEntries(new FormData(e.currentTarget));
              if (data.maxRent && Number(data.minRent) > Number(data.maxRent)) {
                const field = e.currentTarget.elements.minRent;
                field.setCustomValidity("Minimum rent exceeds maximum rent");
                field.reportValidity();
                field.setCustomValidity("");
                return;
              }
              const bar = readBar();
              bar.maxRent = data.maxRent;
              finder.current.elements.maxRent.value = data.maxRent;
              if (nearby && !bar.city)
                search(
                  { ...bar, ...data },
                  { latitude: filters.latitude, longitude: filters.longitude },
                );
              else search({ ...bar, ...data });
              panel.close();
            }}
          >
            <div className="filter-inputs">
              {(!nearby || draft.city) && (
                <Field
                  optional
                  title="Keyword"
                  name="search"
                  defaultValue={filters.search}
                  placeholder="Title or description"
                />
              )}
              <Field
                optional
                title="Min rent (₹)"
                name="minRent"
                min="1"
                type="number"
                placeholder="No minimum"
                defaultValue={filters.minRent}
              />
              <Field
                optional
                title="Max rent (₹)"
                name="maxRent"
                min="1"
                type="number"
                placeholder="No maximum"
                defaultValue={draft.maxRent}
              />
              <Field
                optional
                title="Occupants"
                name="capacity"
                type="number"
                min="1"
                placeholder="Any"
                defaultValue={filters.capacity}
              />
              <Field
                optional
                title="Furnishing"
                name="furnishing"
                options={furnishing}
                empty="All"
                defaultValue={filters.furnishing}
              />
              {(!nearby || draft.city) && (
                <>
                  <Field
                    optional
                    title="State"
                    name="state"
                    placeholder="Any state"
                    defaultValue={filters.state}
                  />
                  <Field
                    optional
                    title="Preferred tenant"
                    name="preferredTenant"
                    options={tenants}
                    empty="All"
                    defaultValue={filters.preferredTenant}
                  />
                </>
              )}
              <Field
                optional
                title="Amenities"
                name="amenities"
                placeholder="Wi-Fi, parking"
                defaultValue={filters.amenities}
              />
            </div>
            <div className="filter-actions">
              <button
                type="button"
                onClick={() => {
                  clear();
                  panel.close();
                }}
              >
                Reset
              </button>
              <button className="primary">Apply filters</button>
            </div>
          </form>
        </Panel>
      )}
      <div className="row heading">
        <h2>
          {nearby
            ? "Within 5 km"
            : filters.city
              ? "Homes in " + filters.city
              : "Available properties"}
        </h2>
        {!nearby && (
          <select
            aria-label="Sort results"
            value={sort}
            onChange={(e) => order(e.target.value)}
          >
            <option value="latest">Newest first</option>
            <option value="rent-low">Lowest rent</option>
            <option value="rent-high">Highest rent</option>
            <option value="oldest">Oldest first</option>
          </select>
        )}
      </div>
      <Pages
        path={path}
        items="properties"
        empty="No matches. Try another city or clear the filters."
      >
        {(rows) => rows.map((p) => <PropertyCard p={p} key={p._id} />)}
      </Pages>
    </>
  );
}
function Editor({ p = {}, done }) {
  const coords = p.location?.coordinates;
  return (
    <Form
      submit={p._id ? "Save changes" : "Submit for approval"}
      action={async (f, d) => {
        const files = d.getAll("images").filter((file) => file.size);
        if (!files.length) d.delete("images");
        const remove = d.getAll("removeImages");
        if (remove.length) d.set("removeImages", JSON.stringify(remove));
        const count = (p.images?.length || 0) - remove.length + files.length;
        if (count < 1 || count > 8 || files.some((x) => x.size > 5242880))
          throw Error("Use 1–8 images up to 5 MB each.");
        const address = {};
        for (const k of ["street", "city", "state", "landmark", "pincode"]) {
          address[k] = f[k];
          d.delete(k);
        }
        d.set("address", JSON.stringify(address));
        d.set(
          "amenities",
          JSON.stringify(
            f.amenities
              .split(",")
              .map((x) => x.trim())
              .filter(Boolean),
          ),
        );
        if (f.latitude || f.longitude) {
          if (!f.latitude || !f.longitude)
            throw Error("Enter both coordinates.");
          d.set(
            "location",
            JSON.stringify({
              type: "Point",
              coordinates: [+f.longitude, +f.latitude],
            }),
          );
        }
        d.delete("latitude");
        d.delete("longitude");
        await api(
          "properties/" + (p._id || "add"),
          p._id ? "PATCH" : "POST",
          d,
        );
        done("Listing saved");
      }}
    >
      <Field
        name="title"
        title="Listing title"
        defaultValue={p.title}
        minLength={5}
        maxLength={100}
      />
      <Field
        type="textarea"
        name="description"
        title="Description (20–2000 characters)"
        defaultValue={p.description}
        minLength={20}
        maxLength={2000}
      />
      <div className="fields">
        <PropertyType defaultValue={p.propertyType} />
        {Object.entries({
          furnishing,
          preferredTenant: tenants,
        }).map(([name, options]) => (
          <Field
            key={name}
            name={name}
            options={options}
            title={label(name.replace(/[A-Z]/g, (m) => " " + m.toLowerCase()))}
            defaultValue={
              p[name] || (name === "preferredTenant" ? "any" : undefined)
            }
          />
        ))}
        {["rent", "securityDeposit", "capacity"].map((name, i) => (
          <Field
            key={name}
            type="number"
            name={name}
            title={["Monthly rent (₹)", "Deposit (₹)", "Capacity"][i]}
            min={i === 1 ? 0 : 1}
            defaultValue={p[name] ?? (i === 1 ? 0 : undefined)}
          />
        ))}
        {["street", "city", "state", "pincode", "landmark"].map((k) => (
          <Field
            key={k}
            name={k}
            title={label(k)}
            optional={k === "landmark"}
            pattern={k === "pincode" ? "[1-9][0-9]{5}" : undefined}
            defaultValue={p.address?.[k]}
          />
        ))}
        <Field
          optional
          name="amenities"
          title="Amenities (comma separated)"
          defaultValue={p.amenities?.join(", ")}
        />
        {["latitude", "longitude"].map((x, i) => (
          <Field
            optional
            key={x}
            title={label(x) + " (optional)"}
            name={x}
            type="number"
            step="any"
            min={i ? -180 : -90}
            max={i ? 180 : 90}
            defaultValue={coords?.[1 - i]}
          />
        ))}
      </div>
      {p.images?.map((x, i) => (
        <label className="row" key={x.url}>
          <input type="checkbox" value={x.url} name="removeImages" />
          <img className="avatar" src={x.url} alt="" />
          Remove photo {i + 1}
        </label>
      ))}
      <Field
        title="Photos · up to 8, 5 MB each"
        name="images"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        multiple
        optional={!!p._id}
      />
      <small>Listing changes may require admin approval.</small>
    </Form>
  );
}
export function Properties({ show, done, version }) {
  return (
    <>
      <div className="row heading">
        <h1>My listings</h1>
        <button
          className="primary"
          onClick={() => show("List a property", <Editor done={done} />)}
        >
          <Plus />
          Add property
        </button>
      </div>
      <Pages
        version={version}
        path="properties/my-properties"
        items="properties"
        empty="Add your first property to get started."
      >
        {(rows) =>
          rows.map((p) => (
            <PropertyCard key={p._id} p={p}>
              <button
                onClick={() =>
                  show("Edit listing", <Editor p={p} done={done} />)
                }
              >
                Edit
              </button>
              <button
                onClick={() =>
                  show(
                    "Change availability",
                    <Form
                      action={async () => {
                        await api("properties/" + p._id, "PATCH", {
                          isAvailable: !p.isAvailable,
                        });
                        done("Availability updated");
                      }}
                      submit={
                        p.isAvailable ? "Pause listing" : "Make available"
                      }
                    >
                      {p.title}
                    </Form>,
                  )
                }
              >
                {p.isAvailable ? "Pause" : "Resume"}
              </button>
              <button
                onClick={() =>
                  show(
                    "Delete listing?",
                    <Form
                      action={async () => {
                        await api("properties/" + p._id, "DELETE");
                        done("Listing deleted");
                      }}
                      submit="Delete permanently"
                    >
                      {p.title}
                    </Form>,
                  )
                }
              >
                Delete
              </button>
            </PropertyCard>
          ))
        }
      </Pages>
    </>
  );
}
