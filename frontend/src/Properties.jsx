import { useState } from "react";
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
  MessageCircle,
  Plus,
} from "lucide-react";
import {
  api,
  query,
  label,
  money,
  types,
  furnishing,
  tenants,
  today,
} from "./api";
import { Load, Form, Pages, Field } from "./UI";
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
    [advanced, expand] = useState(false),
    [sort, order] = useState("latest"),
    [key, reset] = useState(0);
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
          onSubmit={(e) => {
            e.preventDefault();
            search(Object.fromEntries(new FormData(e.currentTarget)));
          }}
        >
          <div className="bar">
            <div>
              <MapPin />
              <Field
                name="city"
                title="Location"
                placeholder="Enter a city"
                optional
              />
            </div>
            <div>
              <Building2 />
              <Field
                name="propertyType"
                title="Property type"
                options={types}
                empty="All types"
                optional
              />
            </div>
            <div>
              <IndianRupee />
              <Field
                name="maxRent"
                title="Monthly budget"
                type="number"
                min="1"
                placeholder="Any budget"
                optional
              />
            </div>
            <button className="primary">
              <Search />
              Search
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
                    "Location unavailable. Search by city instead."
                  );
                navigator.geolocation.getCurrentPosition(
                  ({ coords }) => {
                    form.elements.city.value = "";
                    search(Object.fromEntries(new FormData(form)), {
                      latitude: coords.latitude,
                      longitude: coords.longitude,
                    });
                  },
                  () =>
                    notify(
                      "Location unavailable. Allow location access or enter a city."
                    )
                );
              }}
            >
              <LocateFixed />
              Near me
            </button>
            <button
              type="button"
              aria-expanded={advanced}
              onClick={() => expand(!advanced)}
            >
              <SlidersHorizontal />
              Filters
            </button>
            {(advanced || Object.keys(filters).length > 0) && (
              <button
                type="button"
                onClick={() => {
                  set({});
                  reset(key + 1);
                  expand(false);
                  order("latest");
                }}
              >
                Clear all
              </button>
            )}
          </div>
          <div className="fields" hidden={!advanced}>
            <Field
              optional
              title="Keyword"
              name="search"
              placeholder="Title or description"
            />
            <Field optional title="State" name="state" />
            <Field
              optional
              title="Minimum rent"
              name="minRent"
              type="number"
              min="1"
            />
            <Field
              optional
              title="Occupants"
              name="capacity"
              type="number"
              min="1"
            />
            <Field
              optional
              title="Furnishing"
              name="furnishing"
              options={furnishing}
              empty="All"
            />
            <Field
              optional
              title="Preferred tenant"
              name="preferredTenant"
              options={tenants}
              empty="All"
            />
            <Field
              optional
              name="amenities"
              title="Amenities"
              placeholder="wifi, parking"
            />
            <button className="primary">Apply filters</button>
          </div>
        </form>
      </section>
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
export function Details({ id, user, go, notify }) {
  return (
    <Load path={"properties/" + id}>
      {(p) => (
        <>
          <a href="#explore">← Explore properties</a>
          <div className="columns detail">
            <section>
              <Photo p={p} />
              <Summary p={p} />
              <p>{p.description}</p>
              <div className="tags">
                {p.amenities.map((x) => (
                  <b key={x}>{x}</b>
                ))}
              </div>
              <p>Preferred tenant · {label(p.preferredTenant)}</p>
              <p>
                {p.address.landmark} {p.address.pincode}
              </p>
              <h2>Reviews</h2>
              <Pages
                path={"reviews/property/" + id}
                items="reviews"
                empty="No reviews yet."
              >
                {(reviews) =>
                  reviews.map((r) => (
                    <div className="panel" key={r._id}>
                      <strong>
                        {r.tenant?.fullname} · {r.rating}/5
                      </strong>
                      <p>{r.comment}</p>
                    </div>
                  ))
                }
              </Pages>
            </section>
            <aside className="panel">
              <h2>
                {money(p.rent)} <small>/ month</small>
              </h2>
              <p>Security deposit · {money(p.securityDeposit)}</p>
              <p>Listed by {p.owner.fullname}</p>
              {!user ? (
                <button
                  className="primary"
                  onClick={() => {
                    sessionStorage.returnTo = "property/" + id;
                    go("login");
                  }}
                >
                  Sign in to book
                </button>
              ) : (
                user.role === "tenant" && (
                  <>
                    <Form
                      submit="Request booking"
                      action={async (f) => {
                        await api("bookings/create", "POST", {
                          ...f,
                          propertyId: id,
                          occupants: Number(f.occupants),
                        });
                        notify("Request sent to the owner");
                        go("bookings");
                      }}
                    >
                      <Field
                        type="date"
                        title="Move in"
                        name="startDate"
                        min={today()}
                      />
                      <Field
                        type="date"
                        title="Move out"
                        name="endDate"
                        min={today()}
                      />
                      <Field
                        name="occupants"
                        title="Occupants"
                        type="number"
                        defaultValue={1}
                        min="1"
                        max={p.capacity}
                      />
                      <Field
                        optional
                        name="message"
                        title="Message (optional)"
                        type="textarea"
                        maxLength={500}
                      />
                    </Form>
                    <button
                      onClick={async () => {
                        try {
                          const c = await api("conversations/create", "POST", {
                            propertyId: id,
                          });
                          go("messages/" + c._id);
                        } catch (e) {
                          notify(e.message);
                        }
                      }}
                    >
                      <MessageCircle />
                      Message owner
                    </button>
                  </>
                )
              )}
            </aside>
          </div>
        </>
      )}
    </Load>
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
              .filter(Boolean)
          )
        );
        if (f.latitude || f.longitude) {
          if (!f.latitude || !f.longitude)
            throw Error("Enter both coordinates.");
          d.set(
            "location",
            JSON.stringify({
              type: "Point",
              coordinates: [+f.longitude, +f.latitude],
            })
          );
        }
        d.delete("latitude");
        d.delete("longitude");
        await api(
          "properties/" + (p._id || "add"),
          p._id ? "PATCH" : "POST",
          d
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
        {Object.entries({
          propertyType: types,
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
                    </Form>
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
                    </Form>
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
