import React, { useCallback, useEffect, useState } from "react";
import Cropper from "react-easy-crop";
import toast from "react-hot-toast";
import api from "../../Utils/api";
import styles from "./ScreenAds.module.css";

const SIZES = {
  BIG: { label: "Big banner", aspect: 3, width: 1080, height: 360, hint: "1080 × 360" },
  SMALL: { label: "Smaller banner", aspect: 6, width: 1080, height: 180, hint: "1080 × 180" },
};

const SCREENS = [
  { value: "HOME", label: "Home" },
  { value: "SOCIAL_MEDIA", label: "Social media" },
  { value: "PROTECTED_CALLS", label: "Protected calls" },
  { value: "COURSES", label: "Courses" },
  { value: "WHO_WE_ARE", label: "Who We Are" },
  { value: "DISTRICT_SAFETY", label: "District Safety" },
  { value: "LIVE_TESTS", label: "Live Tests" },
  { value: "SAFE_SEARCH", label: "Safe Search" },
];

const emptyForm = {
  size: "BIG",
  screens: ["HOME"],
  title: "",
  image: null,
  image_url: "",
  preview: "",
  link: "",
  is_active: true,
  display_order: 1,
};

const screenLabel = (value) => SCREENS.find((item) => item.value === value)?.label || value;

const adScreens = (ad) => (Array.isArray(ad?.screens) ? ad.screens : []);

const imageUrlFromUpload = (data) =>
  data?.files?.[0]?.url ||
  data?.file?.url ||
  data?.url ||
  data?.data?.url ||
  (Array.isArray(data) ? data[0]?.url : null);

const cropToBlob = (imageSrc, pixelCrop, output) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = output.width;
      canvas.height = output.height;
      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error("Could not crop the image"));
        return;
      }
      context.drawImage(
        image,
        pixelCrop.x,
        pixelCrop.y,
        pixelCrop.width,
        pixelCrop.height,
        0,
        0,
        output.width,
        output.height,
      );
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("Could not crop the image"))),
        "image/jpeg",
        0.92,
      );
    };
    image.onerror = () => reject(new Error("Could not read the image"));
    image.src = imageSrc;
  });

const ScreenAds = () => {
  const [ads, setAds] = useState([]);
  const [screenFilter, setScreenFilter] = useState("ALL");
  const [sizeFilter, setSizeFilter] = useState("ALL");
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sourceUrl, setSourceUrl] = useState("");
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedPixels, setCroppedPixels] = useState(null);

  const loadAds = useCallback(async () => {
    try {
      const response = await api.get("/screen-ads/manage");
      setAds(response.data?.data || []);
    } catch {
      toast.error("Could not load screen ads.");
    }
  }, []);

  useEffect(() => {
    loadAds();
  }, [loadAds]);

  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    };
  }, [sourceUrl]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyForm, display_order: ads.length + 1 });
    setSourceUrl("");
    setZoom(1);
    setOpen(true);
  };

  const openEdit = (ad) => {
    setEditing(ad);
    setForm({
      size: ad.size || "BIG",
      screens: adScreens(ad),
      title: ad.title || "",
      image: null,
      image_url: ad.image_url || "",
      preview: ad.image_url || "",
      link: ad.link || "",
      is_active: ad.is_active !== false,
      display_order: ad.display_order || 1,
    });
    setSourceUrl("");
    setZoom(1);
    setOpen(true);
  };

  const chooseFile = (file) => {
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    if (!file) {
      setSourceUrl("");
      setForm((current) => ({ ...current, image: null }));
      return;
    }
    setSourceUrl(URL.createObjectURL(file));
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setForm((current) => ({ ...current, image: null, preview: "" }));
  };

  const applyCrop = async () => {
    if (!sourceUrl || !croppedPixels) {
      toast.error("Move the crop before applying it");
      return;
    }
    const output = SIZES[form.size] || SIZES.BIG;
    try {
      const blob = await cropToBlob(sourceUrl, croppedPixels, output);
      const file = new File([blob], `${form.size.toLowerCase()}-banner.jpg`, { type: "image/jpeg" });
      const preview = URL.createObjectURL(blob);
      setForm((current) => ({ ...current, image: file, preview }));
      toast.success(`${output.label} cropped to ${output.hint}`);
    } catch (error) {
      toast.error(error.message || "Crop failed");
    }
  };

  const uploadImage = async (file) => {
    const formData = new FormData();
    formData.append("file", file);
    const response = await api.post("/screen-ads/upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    const imageUrl = imageUrlFromUpload(response?.data);
    if (!imageUrl) throw new Error("Upload completed but the image URL was missing");
    return imageUrl;
  };

  const save = async (event) => {
    event.preventDefault();
    setLoading(true);
    try {
      let image_url = form.image_url;
      if (form.image) image_url = await uploadImage(form.image);
      if (!image_url) {
        toast.error("Crop and upload a banner image");
        return;
      }
      if (sourceUrl && !form.image) {
        toast.error("Apply the crop before saving");
        return;
      }
      if (!form.screens.length) {
        toast.error("Choose at least one screen");
        return;
      }
      const payload = {
        size: form.size,
        screens: form.screens,
        title: form.title,
        image_url,
        link: form.link,
        is_active: form.is_active,
        display_order: Number(form.display_order) || 1,
      };
      if (editing) {
        await api.put(`/screen-ads/${editing.id}`, payload);
        toast.success("Screen ad updated");
      } else {
        await api.post("/screen-ads", payload);
        toast.success("Screen ad created");
      }
      setOpen(false);
      await loadAds();
    } catch (error) {
      toast.error(error?.response?.data?.message || error.message || "Save failed");
    } finally {
      setLoading(false);
    }
  };

  const remove = async (ad) => {
    if (!window.confirm("Delete this screen ad?")) return;
    try {
      await api.delete(`/screen-ads/${ad.id}`);
      toast.success("Screen ad deleted");
      await loadAds();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Delete failed");
    }
  };

  const toggleScreen = (value) => {
    setForm((current) => ({
      ...current,
      screens: current.screens.includes(value)
        ? current.screens.filter((screen) => screen !== value)
        : [...current.screens, value],
    }));
  };

  const visibleAds = ads.filter((ad) => {
    const screenOk = screenFilter === "ALL" || adScreens(ad).includes(screenFilter);
    const sizeOk = sizeFilter === "ALL" || ad.size === sizeFilter;
    return screenOk && sizeOk;
  });
  const selectedSize = SIZES[form.size] || SIZES.BIG;

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div>
          <h2 className={styles.title}>Screen ads</h2>
          <p className={styles.subtitle}>
            Crop a big banner at 1080 × 360 or a smaller banner at 1080 × 180, add the
            link opened on tap, and choose Home, Social media, Protected calls, Courses,
            Who We Are, or Live Tests. Enabled ads show to every role on those screens.
          </p>
        </div>
        <button className={styles.addButton} type="button" onClick={openCreate}>
          Add banner
        </button>
      </div>

      <div className={styles.filters}>
        <label className={styles.field}>
          Screen
          <select value={screenFilter} onChange={(event) => setScreenFilter(event.target.value)}>
            <option value="ALL">All screens</option>
            {SCREENS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          Size
          <select value={sizeFilter} onChange={(event) => setSizeFilter(event.target.value)}>
            <option value="ALL">Big and small</option>
            {Object.entries(SIZES).map(([value, item]) => (
              <option key={value} value={value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {visibleAds.length === 0 ? (
        <div className={styles.empty}>No screen ads yet.</div>
      ) : (
        <div className={styles.grid}>
          {visibleAds.map((ad) => (
            <article key={ad.id} className={styles.card}>
              <div className={`${styles.preview} ${ad.size === "SMALL" ? styles.small : styles.big}`}>
                <img src={ad.image_url} alt={ad.title || "Screen ad"} />
              </div>
              <div className={styles.body}>
                <span className={styles.badge}>
                  {SIZES[ad.size]?.label || ad.size} · {adScreens(ad).map(screenLabel).join(" · ")}
                </span>
                <div className={styles.muted}>{ad.link || "No tap link"}</div>
                <div className={styles.muted}>
                  {ad.is_active === false ? "Hidden from the app" : "Showing in the app"} · order {ad.display_order}
                </div>
                <div className={styles.actions}>
                  <button className={styles.edit} type="button" onClick={() => openEdit(ad)}>
                    Edit
                  </button>
                  <button className={styles.delete} type="button" onClick={() => remove(ad)}>
                    Delete
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {open && (
        <div className={styles.overlay}>
          <form className={styles.modal} onSubmit={save}>
            <h3>{editing ? "Edit screen ad" : "Add screen ad"}</h3>
            <label className={styles.field}>
              Banner size
              <select
                value={form.size}
                onChange={(event) => {
                  setForm({ ...form, size: event.target.value, image: null, preview: editing?.image_url || "" });
                  setZoom(1);
                }}
              >
                {Object.entries(SIZES).map(([value, item]) => (
                  <option key={value} value={value}>
                    {item.label} · {item.hint}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              Image to crop
              <input
                type="file"
                accept="image/*"
                onChange={(event) => chooseFile(event.target.files?.[0] || null)}
              />
            </label>
            {sourceUrl ? (
              <>
                <div className={styles.cropBox}>
                  <Cropper
                    image={sourceUrl}
                    crop={crop}
                    zoom={zoom}
                    aspect={selectedSize.aspect}
                    onCropChange={setCrop}
                    onZoomChange={setZoom}
                    onCropComplete={(_, pixels) => setCroppedPixels(pixels)}
                  />
                </div>
                <input
                  className={styles.zoom}
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={zoom}
                  onChange={(event) => setZoom(Number(event.target.value))}
                  aria-label="Zoom crop"
                />
                <div className={styles.cropActions}>
                  <button className={styles.apply} type="button" onClick={applyCrop}>
                    Apply {selectedSize.label.toLowerCase()} crop
                  </button>
                </div>
              </>
            ) : null}
            {form.preview ? (
              <div className={`${styles.preview} ${form.size === "SMALL" ? styles.small : styles.big}`}>
                <img src={form.preview} alt="Cropped banner preview" />
              </div>
            ) : null}
            <label className={styles.field}>
              Label
              <input
                value={form.title}
                onChange={(event) => setForm({ ...form, title: event.target.value })}
                placeholder="Optional name"
              />
            </label>
            <label className={styles.field}>
              Tap link
              <input
                value={form.link}
                onChange={(event) => setForm({ ...form, link: event.target.value })}
                placeholder="https://"
              />
            </label>
            <fieldset className={styles.pages}>
              <legend>Show on</legend>
              {SCREENS.map((item) => (
                <label key={item.value}>
                  <input
                    type="checkbox"
                    checked={form.screens.includes(item.value)}
                    onChange={() => toggleScreen(item.value)}
                  />
                  {item.label}
                </label>
              ))}
            </fieldset>
            <label className={styles.field}>
              Order
              <input
                type="number"
                min="0"
                value={form.display_order}
                onChange={(event) => setForm({ ...form, display_order: event.target.value })}
              />
            </label>
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={form.is_active === false}
                onChange={(event) => setForm({ ...form, is_active: !event.target.checked })}
              />
              Hide from the mobile app
            </label>
            <div className={styles.modalActions}>
              <button className={styles.cancel} type="button" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button className={styles.save} type="submit" disabled={loading}>
                {loading ? "Saving..." : "Save"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default ScreenAds;
