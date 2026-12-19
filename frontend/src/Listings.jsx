import { useEffect, useRef, useState } from "react";
import {
  Plus,
  MapPin,
  Users,
  Armchair,
  Pencil,
  Trash2,
  Pause,
  Play,
  ArrowRight,
  ArrowLeft,
  ImagePlus,
  X,
  Check,
  Building2,
  IndianRupee,
  Camera,
  House,
} from "lucide-react";
import { api, query, label, money, furnishing, tenants } from "./api";
import { Field, Form, Pages } from "./UI";
import PropertyType from "./PropertyType";
import "./Listings.css";

const steps = [
  ["Property details", House],
  ["Rent and occupancy", IndianRupee],
  ["Address", MapPin],
  ["Property photos", Camera],
];
function Preview({ file, url, remove, index }) {
  const img = useRef(null);
  useEffect(() => {
    if (!file) return;
    const source = URL.createObjectURL(file);
    img.current.src = source;
    return () => URL.revokeObjectURL(source);
  }, [file]);
  return (
    <div>
      <img ref={img} src={url} alt={"Photo " + (index + 1)} />
      <button
        type="button"
        onClick={remove}
        aria-label={"Remove photo " + (index + 1)}
      >
        <X />
      </button>
    </div>
  );
}

function Editor({ p = {}, done }) {
  const [step, change] = useState(0),
    [busy, wait] = useState(false),
    [error, warn] = useState("");
  const [files, attach] = useState([]),
    [removed, remove] = useState([]);
  const coords = p.location?.coordinates;
  const existing = (p.images || []).filter((img) => !removed.includes(img.url));
  const count = existing.length + files.length;
  const [title, Icon] = steps[step];
  const last = step === steps.length - 1;
  const body = useRef();
  function move(to) {
    warn("");
    change(to);
    body.current.scrollTop = 0;
    body.current.focus();
  }
  function addFiles(e) {
    const selected = Array.from(e.target.files);
    e.target.value = "";
    if (selected.length + count > 8)
      return warn("Choose up to 8 photos in total.");
    if (
      selected.some(
        (file) =>
          !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
          file.size > 5242880 ||
          !file.size,
      )
    )
      return warn("Choose JPG, PNG or WebP images up to 5 MB each.");
    warn("");
    attach([...files, ...selected]);
  }
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    for (const field of form.querySelectorAll(
      "fieldset:not([hidden]) input,fieldset:not([hidden]) select,fieldset:not([hidden]) textarea",
    )) {
      if (!field.reportValidity()) return;
    }
    const data = new FormData(form);
    const f = Object.fromEntries(data);
    if (step === 2 && Boolean(f.latitude) !== Boolean(f.longitude))
      return warn("Enter both coordinates or leave both blank.");
    if (!last) return move(step + 1);
    if (!count) return warn("Add at least one property photo.");
    wait(true);
    warn("");
    try {
      for (const file of files) data.append("images", file);
      if (removed.length) data.set("removeImages", JSON.stringify(removed));
      const address = {};
      for (const k of ["street", "city", "state", "landmark", "pincode"]) {
        address[k] = f[k].trim();
        data.delete(k);
      }
      data.set("address", JSON.stringify(address));
      data.set(
        "amenities",
        JSON.stringify(
          f.amenities
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean),
        ),
      );
      if (f.latitude && f.longitude)
        data.set(
          "location",
          JSON.stringify({
            type: "Point",
            coordinates: [+f.longitude, +f.latitude],
          }),
        );
      data.delete("latitude");
      data.delete("longitude");
      await api(
        "properties/" + (p._id || "add"),
        p._id ? "PATCH" : "POST",
        data,
      );
      done(p._id ? "Listing updated" : "Submitted for approval");
    } catch (err) {
      warn(err.message);
    } finally {
      wait(false);
    }
  }
  return (
    <form className="listing-editor" noValidate onSubmit={submit}>
      <div className="step-heading" aria-live="polite">
        <div>
          <Icon />
          {title}
          <small>Step {step + 1} of 4</small>
        </div>
        <div className="step-track">
          {steps.map(([name], i) => (
            <span className={i <= step ? "reached" : ""} key={name} />
          ))}
        </div>
      </div>
      <div className="editor-scroll" ref={body} tabIndex={-1}>
        <fieldset hidden={step !== 0}>
          <Field
            name="title"
            title="Listing title"
            defaultValue={p.title}
            placeholder="e.g. Furnished room near campus"
            minLength={5}
            maxLength={100}
          />
          <PropertyType defaultValue={p.propertyType} />
          <Field
            name="furnishing"
            title="Furnishing"
            options={furnishing}
            defaultValue={p.furnishing}
          />
          <Field
            type="textarea"
            name="description"
            title="Description"
            placeholder="Describe the space and nearby facilities in at least 20 characters"
            defaultValue={p.description}
            minLength={20}
            maxLength={2000}
          />
        </fieldset>
        <fieldset hidden={step !== 1}>
          <div className="editor-pair">
            <Field
              type="number"
              name="rent"
              title="Monthly rent (₹)"
              min="1"
              inputMode="numeric"
              placeholder="6500"
              defaultValue={p.rent}
            />
            <Field
              type="number"
              name="securityDeposit"
              title="Deposit (₹)"
              min="0"
              inputMode="numeric"
              defaultValue={p.securityDeposit ?? 0}
            />
          </div>
          <Field
            name="capacity"
            title="Maximum occupants"
            type="number"
            min="1"
            inputMode="numeric"
            defaultValue={p.capacity ?? 1}
          />
          <Field
            name="preferredTenant"
            title="Preferred tenant"
            options={tenants}
            defaultValue={p.preferredTenant || "any"}
          />
          <Field
            optional
            title="Amenities (comma separated)"
            placeholder="Wi-Fi, AC, parking"
            name="amenities"
            defaultValue={p.amenities?.join(", ")}
          />
        </fieldset>
        <fieldset hidden={step !== 2}>
          <Field
            name="street"
            title="Street address"
            autoComplete="street-address"
            defaultValue={p.address?.street}
          />
          <Field
            name="landmark"
            title="Landmark (optional)"
            optional
            defaultValue={p.address?.landmark}
          />
          <div className="editor-pair">
            <Field
              name="city"
              title="City"
              autoComplete="address-level2"
              defaultValue={p.address?.city}
            />
            <Field
              name="state"
              title="State"
              autoComplete="address-level1"
              defaultValue={p.address?.state}
            />
          </div>
          <Field
            name="pincode"
            title="PIN code"
            autoComplete="postal-code"
            inputMode="numeric"
            pattern="[1-9][0-9]{5}"
            placeholder="6 digits"
            maxLength={6}
            defaultValue={p.address?.pincode}
          />
          <details open={!!coords}>
            <summary>Map coordinates (optional)</summary>
            <div className="editor-pair">
              {["latitude", "longitude"].map((x, i) => (
                <Field
                  optional
                  key={x}
                  name={x}
                  title={label(x)}
                  type="number"
                  step="any"
                  min={i ? -180 : -90}
                  max={i ? 180 : 90}
                  defaultValue={coords?.[1 - i]}
                />
              ))}
            </div>
          </details>
        </fieldset>
        <fieldset hidden={!last} disabled={busy}>
          <label className="photo-drop">
            <ImagePlus />
            Add photos · {count}/8
            <small>JPG, PNG or WebP, up to 5 MB each</small>
            <input
              type="file"
              accept="image/jpeg,image/webp,image/png"
              multiple
              onChange={addFiles}
            />
          </label>
          <div className="upload-grid">
            {existing.map((img, i) => (
              <Preview
                key={img.url}
                url={img.url}
                index={i}
                remove={() => remove([...removed, img.url])}
              />
            ))}
            {files.map((file, i) => (
              <Preview
                key={i}
                file={file}
                index={existing.length + i}
                remove={() => attach(files.filter((_, j) => j !== i))}
              />
            ))}
          </div>
          {removed.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (p.images.length + files.length > 8)
                  return warn("Remove new photos to restore the originals.");
                remove([]);
                warn("");
              }}
            >
              Restore original photos
            </button>
          )}
          <small>
            The first photo appears on your listing.{" "}
            {p._id
              ? "Changes may require approval."
              : "Your property will be visible after approval."}
          </small>
        </fieldset>
      </div>
      {error && (
        <div role="alert" className="error">
          {error}
        </div>
      )}
      <div className="editor-buttons">
        {step > 0 && (
          <button type="button" disabled={busy} onClick={() => move(step - 1)}>
            <ArrowLeft />
            Back
          </button>
        )}
        <button className="primary" type="submit" disabled={busy}>
          {busy ? (
            "Saving…"
          ) : last ? (
            p._id ? (
              "Save changes"
            ) : (
              "Submit for approval"
            )
          ) : (
            <>
              Continue <ArrowRight />
            </>
          )}
        </button>
      </div>
    </form>
  );
}

function Listing({ p, show, done, edit }) {
  const [broken, fail] = useState(null);
  const image = p.images?.[0]?.url;
  function confirm(deleting) {
    const title = deleting
      ? "Delete listing?"
      : p.isAvailable
        ? "Pause listing?"
        : "Resume listing?";
    show(
      title,
      <Form
        submit={
          deleting
            ? "Delete permanently"
            : p.isAvailable
              ? "Pause listing"
              : "Make available"
        }
        action={async () => {
          if (deleting) await api("properties/" + p._id, "DELETE");
          else
            await api("properties/" + p._id, "PATCH", {
              isAvailable: !p.isAvailable,
            });
          done(deleting ? "Listing deleted" : "Availability updated");
        }}
      >
        <strong>{p.title}</strong>
        {deleting && <p>This action cannot be undone.</p>}
      </Form>,
    );
  }
  return (
    <article className="owner-card">
      <div className="owner-photo">
        {image && broken !== image ? (
          <img src={image} alt="" onError={() => fail(image)} />
        ) : (
          <Building2 />
        )}
        <span className={"owner-status " + p.status}>
          <i />
          {label(p.status)}
        </span>
        {p.images?.length > 0 && (
          <span className="photo-total">
            <Camera />
            {p.images.length}
          </span>
        )}
      </div>
      <div className="owner-info">
        <div className="owner-price">
          <strong>
            {money(p.rent)} <small>/ month</small>
          </strong>
          <b>{label(p.propertyType)}</b>
        </div>
        <h2>{p.title}</h2>
        <p>
          <MapPin />
          {[p.address?.street, p.address?.city, p.address?.state]
            .filter(Boolean)
            .join(", ")}
        </p>
        <div className="owner-facts">
          <span>
            <Armchair />
            {label(p.furnishing)}
          </span>
          <span>
            <Users />
            {p.capacity} {p.capacity === 1 ? "person" : "people"}
          </span>
        </div>
        {!p.isAvailable && <p className="paused">Listing paused</p>}
        {p.rejectionReason && <p className="reason">{p.rejectionReason}</p>}
        <details>
          <summary>Listing details</summary>
          <p>{p.description}</p>
          <p>{p.amenities?.join(" · ")}</p>
          <p>Deposit · {money(p.securityDeposit || 0)}</p>
        </details>
      </div>
      <div className="owner-controls">
        <button className="primary" onClick={() => edit(p)}>
          <Pencil />
          Edit
        </button>
        <button onClick={() => confirm(false)}>
          {p.isAvailable ? (
            <>
              <Pause />
              Pause
            </>
          ) : (
            <>
              <Play />
              Resume
            </>
          )}
        </button>
        <button
          aria-label={"Delete " + p.title}
          title="Delete listing"
          onClick={() => confirm(true)}
        >
          <Trash2 />
        </button>
      </div>
    </article>
  );
}
export function Properties({ show, done, version }) {
  const [status, set] = useState("");
  function edit(p) {
    show(
      p ? "Edit listing" : "Add property",
      <Editor
        p={p}
        done={(message) => {
          set("");
          done(message);
        }}
      />,
    );
  }
  return (
    <div className="owner-page">
      <div className="owner-heading">
        <h1>My listings</h1>
        <button className="primary" onClick={() => edit()}>
          <Plus />
          Add property
        </button>
      </div>
      <div className="owner-tabs" role="group" aria-label="Approval status">
        {["", "approved", "pending", "rejected"].map((x) => (
          <button key={x} aria-pressed={x === status} onClick={() => set(x)}>
            {x === status && <Check />}
            {label(x) || "All"}
          </button>
        ))}
      </div>
      <Pages
        version={version}
        path={
          "properties/my-properties" + (status ? "?" + query({ status }) : "")
        }
        items="properties"
        empty={
          <section className="owner-empty">
            <House />
            <h2>
              {status
                ? "No " + status + " listings"
                : "Your first listing starts here"}
            </h2>
            {status ? (
              <button onClick={() => set("")}>View all listings</button>
            ) : (
              <p>Tap Add property to share your space with tenants.</p>
            )}
          </section>
        }
      >
        {(rows) => (
          <div className="owner-grid">
            {rows.map((p) => (
              <Listing key={p._id} {...{ p, show, edit, done }} />
            ))}
          </div>
        )}
      </Pages>
    </div>
  );
}
