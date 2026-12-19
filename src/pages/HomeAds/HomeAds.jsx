import React, { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import api from "../../Utils/api";
import styles from "./HomeAds.module.css";

const HOME_PAGE = "HOME";
const SUBSCRIPTION_ROUTE = "/subscription-plan";
const HOME_LEGACY_PAGES = new Set([
  "HOME_COMMUNITY_HELP",
  "HOME_CONTENT_TAKEDOWN",
  "HOME_MISSING_SEARCH",
  "HOME_BOTTOM",
]);

const PLACEMENTS = [
  { value: HOME_PAGE, label: "Home" },
  { value: "PROTECTED_CALLS", label: "Protected Calls" },
  { value: "LIBRARY", label: "Library" },
  { value: "GALLERY", label: "Gallery" },
  { value: "COURSES", label: "Courses" },
  { value: "CONTACTS", label: "Contacts" },
  { value: "WHO_WE_ARE", label: "Who We Are" },
  { value: "SAFE_SEARCH", label: "Safe Search" },
  { value: "DISTRICT_SAFETY", label: "District Safety" },
  { value: "LIVE_TESTS", label: "Live Tests" },
];
const ALL_PLACEMENT_VALUES = PLACEMENTS.map((item) => item.value);

const emptyForm = {
  source: "IMAGE",
  pages: [HOME_PAGE],
  title: "",
  body: "",
  image: null,
  image_url: "",
  imagePreview: "",
  icon: null,
  icon_url: "",
  iconPreview: "",
  link: "",
  button_label: "Visit",
  ad_unit_name: "",
  ad_unit_id: "",
  ad_format: "NATIVE_ADVANCED",
  is_active: true,
  display_order: 1,
};

const normalizePage = (value) => (HOME_LEGACY_PAGES.has(value) ? HOME_PAGE : value);

const placementLabel = (value) => {
  const normalized = normalizePage(value);
  return PLACEMENTS.find((item) => item.value === normalized)?.label || value;
};

const adPages = (ad) => {
  const raw =
    Array.isArray(ad?.pages) && ad.pages.length
      ? ad.pages
      : ad?.placement
        ? [ad.placement]
        : [];
  return [...new Set(raw.map(normalizePage))];
};

const imageUrlFromUpload = (data) =>
  data?.files?.[0]?.url ||
  data?.file?.url ||
  data?.url ||
  data?.data?.url ||
  (Array.isArray(data) ? data[0]?.url : null);

const HomeAds = () => {
  const [ads, setAds] = useState([]);
  const [pageFilter, setPageFilter] = useState("ALL");
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const loadAds = useCallback(async () => {
    try {
      const response = await api.get("/home-ads/manage");
      setAds(response.data?.data || []);
    } catch {
      toast.error("Could not load home ads.");
    }
  }, []);

  useEffect(() => {
    loadAds();
  }, [loadAds]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyForm, display_order: ads.length + 1 });
    setOpen(true);
  };

  const openEdit = (ad) => {
    const source = ad.source || "IMAGE";
    const normalizedPages = adPages(ad);
    setEditing(ad);
    setForm({
      source,
      pages:
        source === "SUBSCRIPTION"
          ? [...ALL_PLACEMENT_VALUES]
          : normalizedPages.length
            ? normalizedPages
            : [HOME_PAGE],
      title: ad.title || "",
      body: ad.body || "",
      image: null,
      image_url: ad.image_url || "",
      imagePreview: "",
      icon: null,
      icon_url: ad.icon_url || "",
      iconPreview: "",
      link: source === "SUBSCRIPTION" ? SUBSCRIPTION_ROUTE : ad.link || "",
      button_label: ad.button_label || (source === "SUBSCRIPTION" ? "Subscribe" : "Visit"),
      ad_unit_name: ad.ad_unit_name || "",
      ad_unit_id: ad.ad_unit_id || "",
      ad_format: "NATIVE_ADVANCED",
      is_active: ad.is_active !== false,
      display_order: ad.display_order || 1,
    });
    setOpen(true);
  };

  const uploadImage = async (file) => {
    const formData = new FormData();
    formData.append("file", file);
    const response = await api.post("/home-ads/upload", formData, {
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
      let icon_url = form.icon_url;
      const isPromo = form.source === "APP" || form.source === "SUBSCRIPTION";
      if ((form.source === "IMAGE" || isPromo) && form.image) {
        image_url = await uploadImage(form.image);
      }
      if (isPromo && form.icon) {
        icon_url = await uploadImage(form.icon);
      }
      if (form.source === "IMAGE" && !image_url) {
        toast.error("Select an ad image");
        return;
      }
      if (form.source === "APP" && !form.title.trim()) {
        toast.error("Enter the app name");
        return;
      }
      if (form.source === "APP" && !/^https?:\/\//i.test(form.link.trim())) {
        toast.error("Visit link must start with http:// or https://");
        return;
      }
      if (form.source === "SUBSCRIPTION" && !form.title.trim()) {
        toast.error("Enter the subscription title");
        return;
      }
      if (isPromo && !icon_url && !image_url) {
        toast.error(
          form.source === "SUBSCRIPTION"
            ? "Upload an icon or a banner"
            : "Upload an app icon or a banner",
        );
        return;
      }
      if (!form.pages.length) {
        toast.error("Choose at least one page");
        return;
      }
      const payload = {
        source: form.source,
        pages: form.pages,
        placement: form.pages[0],
        title: form.title,
        body: form.body,
        image_url,
        icon_url,
        link: form.source === "SUBSCRIPTION" ? SUBSCRIPTION_ROUTE : form.link,
        button_label:
          form.button_label || (form.source === "SUBSCRIPTION" ? "Subscribe" : "Visit"),
        ad_unit_name: form.ad_unit_name,
        ad_unit_id: form.ad_unit_id,
        ad_format: "NATIVE_ADVANCED",
        is_active: form.is_active,
        display_order: Number(form.display_order) || 1,
      };
      if (editing) {
        await api.put(`/home-ads/${editing.id}`, payload);
        toast.success("Home ad updated");
      } else {
        await api.post("/home-ads", payload);
        toast.success("Home ad created");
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
    if (!window.confirm("Delete this home ad?")) return;
    try {
      await api.delete(`/home-ads/${ad.id}`);
      toast.success("Home ad deleted");
      await loadAds();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Delete failed");
    }
  };

  const togglePage = (value) => {
    setForm((current) => {
      const selected = current.pages.includes(value)
        ? current.pages.filter((page) => page !== value)
        : [...current.pages, value];
      return { ...current, pages: selected };
    });
  };

  const changeSource = (source) => {
    setForm((current) => {
      if (source === "SUBSCRIPTION") {
        return {
          ...current,
          source,
          pages: [...ALL_PLACEMENT_VALUES],
          link: SUBSCRIPTION_ROUTE,
          button_label:
            !current.button_label || current.button_label === "Visit"
              ? "Subscribe"
              : current.button_label,
        };
      }
      if (current.source === "SUBSCRIPTION") {
        return {
          ...current,
          source,
          pages: [HOME_PAGE],
          link: current.link === SUBSCRIPTION_ROUTE ? "" : current.link,
          button_label:
            !current.button_label || current.button_label === "Subscribe"
              ? "Visit"
              : current.button_label,
        };
      }
      return { ...current, source };
    });
  };

  const pickFile = (fileKey, previewKey) => (event) => {
    const file = event.target.files?.[0] || null;
    setForm((current) => {
      const previous = current[previewKey];
      if (typeof previous === "string" && previous.startsWith("blob:")) {
        URL.revokeObjectURL(previous);
      }
      return {
        ...current,
        [fileKey]: file,
        [previewKey]: file ? URL.createObjectURL(file) : "",
      };
    });
  };

  const visibleAds =
    pageFilter === "ALL" ? ads : ads.filter((ad) => adPages(ad).includes(pageFilter));

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div>
          <h2 className={styles.title}>Home screen ads</h2>
          <p className={styles.subtitle}>
            Home is selected automatically for new ads. Each Home section shows either a
            custom ad (image, app promo, or in-app subscription promo) or a Google native
            ad—never both together. Page order is the swipe order. Every role sees the active ads.
          </p>
        </div>
        <button className={styles.addButton} type="button" onClick={openCreate}>
          Add ad
        </button>
      </div>

      <label className={styles.field}>
        Show
        <select value={pageFilter} onChange={(event) => setPageFilter(event.target.value)}>
          <option value="ALL">All pages</option>
          {PLACEMENTS.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </label>

      {visibleAds.length === 0 ? (
        <div className={styles.empty}>No home ads yet.</div>
      ) : (
        <div className={styles.grid}>
          {visibleAds.map((ad) => (
            <article key={ad.id} className={styles.card}>
              <div className={styles.preview}>
                {ad.source === "APP" || ad.source === "SUBSCRIPTION" ? (
                  <div className={styles.promoPreview}>
                    {ad.icon_url ? (
                      <img className={styles.promoIcon} src={ad.icon_url} alt="" />
                    ) : (
                      <div className={styles.promoIcon} />
                    )}
                    <div className={styles.promoCopy}>
                      <div className={styles.promoTitle}>
                        {ad.title || (ad.source === "SUBSCRIPTION" ? "Subscription" : "App")}
                      </div>
                      <div className={styles.muted}>
                        {ad.body ||
                          (ad.source === "SUBSCRIPTION" ? "In-app subscription promo" : "App promo")}
                      </div>
                    </div>
                    <span className={styles.promoVisit}>
                      {ad.button_label || (ad.source === "SUBSCRIPTION" ? "Subscribe" : "Visit")}
                    </span>
                  </div>
                ) : ad.source === "IMAGE" && ad.image_url ? (
                  <img src={ad.image_url} alt={ad.title || "Home ad"} />
                ) : (
                  <div className={styles.googleMark}>
                    Google native advanced
                    <div>{ad.ad_unit_name || "Ad unit"}</div>
                  </div>
                )}
              </div>
              <div className={styles.body}>
                <span className={styles.badge}>
                  {adPages(ad).map(placementLabel).join(" · ")}
                </span>
                <div className={styles.muted}>
                  {ad.source === "GOOGLE"
                    ? ad.ad_unit_id
                    : ad.source === "SUBSCRIPTION"
                      ? `${ad.button_label || "Subscribe"} · In-app → ${SUBSCRIPTION_ROUTE}`
                      : ad.source === "APP"
                        ? `${ad.button_label || "Visit"} · ${ad.link || "No visit link"}`
                        : ad.link || "No click link"}
                </div>
                <div className={styles.muted}>
                  {ad.is_active === false ? "Hidden from the app" : "Showing in the app"} · page {ad.display_order}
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
            <h3>{editing ? "Edit home ad" : "Add home ad"}</h3>
            <fieldset className={styles.pages}>
              <legend>Pages</legend>
              <div className={styles.pageGrid}>
                {PLACEMENTS.map((item) => (
                  <label key={item.value} className={styles.pageOption}>
                    <input
                      type="checkbox"
                      checked={
                        form.source === "SUBSCRIPTION" ||
                        form.pages.includes(item.value)
                      }
                      disabled={form.source === "SUBSCRIPTION"}
                      onChange={() => togglePage(item.value)}
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
              {form.source === "SUBSCRIPTION" ? (
                <p className={styles.note}>
                  In-app subscription promos automatically show across all pages above, mixed
                  randomly with custom and Google ads without repeating.
                </p>
              ) : null}
            </fieldset>
            <div className={styles.formGrid}>
              <label className={styles.field}>
                Ad type
                <select
                  value={form.source}
                  onChange={(event) => changeSource(event.target.value)}
                >
                  <option value="IMAGE">Your image and link</option>
                  <option value="APP">Promote an app</option>
                  <option value="SUBSCRIPTION">Promote in-app subscription</option>
                  <option value="GOOGLE">Google native ad</option>
                </select>
              </label>
              <label className={styles.field}>
                {form.source === "APP"
                  ? "App name"
                  : form.source === "SUBSCRIPTION"
                    ? "Headline"
                    : "Label"}
                <input
                  value={form.title}
                  maxLength={160}
                  onChange={(event) => setForm({ ...form, title: event.target.value })}
                  placeholder={
                    form.source === "APP"
                      ? "App name"
                      : form.source === "SUBSCRIPTION"
                        ? "Upgrade to Premium"
                        : "Optional name"
                  }
                />
              </label>
              <label className={styles.field}>
                Page order
                <input
                  type="number"
                  min="0"
                  value={form.display_order}
                  onChange={(event) =>
                    setForm({ ...form, display_order: event.target.value })
                  }
                />
              </label>
              {form.source === "IMAGE" ? (
                <>
                  <label className={styles.field}>
                    Image
                    <input
                      type="file"
                      accept="image/*"
                      onChange={pickFile("image", "imagePreview")}
                    />
                    {form.image_url ? (
                      <span className={styles.muted}>Current image stays unless you choose a new file.</span>
                    ) : null}
                  </label>
                  <label className={`${styles.field} ${styles.span2}`}>
                    Click link
                    <input
                      value={form.link}
                      onChange={(event) => setForm({ ...form, link: event.target.value })}
                      placeholder="https://"
                    />
                  </label>
                </>
              ) : form.source === "APP" || form.source === "SUBSCRIPTION" ? (
                <>
                  <label className={`${styles.field} ${styles.span3}`}>
                    Short description
                    <textarea
                      value={form.body}
                      maxLength={280}
                      rows={2}
                      onChange={(event) => setForm({ ...form, body: event.target.value })}
                      placeholder={
                        form.source === "SUBSCRIPTION"
                          ? "One or two lines about the subscription plan"
                          : "One or two lines about the app"
                      }
                    />
                  </label>
                  <label className={styles.field}>
                    {form.source === "SUBSCRIPTION" ? "Icon" : "App icon"}
                    <input type="file" accept="image/*" onChange={pickFile("icon", "iconPreview")} />
                    {form.icon_url ? (
                      <span className={styles.muted}>Current icon stays unless you choose a new file.</span>
                    ) : null}
                  </label>
                  <label className={styles.field}>
                    Banner image
                    <input type="file" accept="image/*" onChange={pickFile("image", "imagePreview")} />
                    <span className={styles.muted}>Optional. Use an icon, a banner, or both.</span>
                  </label>
                  <label className={styles.field}>
                    {form.source === "SUBSCRIPTION" ? "Button label" : "Visit button"}
                    <input
                      value={form.button_label}
                      maxLength={24}
                      onChange={(event) =>
                        setForm({ ...form, button_label: event.target.value })
                      }
                      placeholder={form.source === "SUBSCRIPTION" ? "Subscribe" : "Visit"}
                    />
                  </label>
                  {form.source === "SUBSCRIPTION" ? (
                    <label className={`${styles.field} ${styles.span3}`}>
                      In-app redirect
                      <input value={SUBSCRIPTION_ROUTE} readOnly disabled />
                      <span className={styles.muted}>
                        Automatically opens subscription-plan.tsx inside the app.
                      </span>
                    </label>
                  ) : (
                    <label className={`${styles.field} ${styles.span3}`}>
                      Visit link
                      <input
                        value={form.link}
                        onChange={(event) => setForm({ ...form, link: event.target.value })}
                        placeholder="https://"
                      />
                    </label>
                  )}
                  <div className={`${styles.liveCard} ${styles.span3}`}>
                    {form.imagePreview || form.image_url ? (
                      <img
                        className={styles.liveBanner}
                        src={form.imagePreview || form.image_url}
                        alt=""
                      />
                    ) : null}
                    <div className={styles.promoPreview}>
                      {form.iconPreview || form.icon_url ? (
                        <img
                          className={styles.promoIcon}
                          src={form.iconPreview || form.icon_url}
                          alt=""
                        />
                      ) : (
                        <div className={styles.promoIcon} />
                      )}
                      <div className={styles.promoCopy}>
                        <div className={styles.promoTitle}>
                          {form.title ||
                            (form.source === "SUBSCRIPTION" ? "Upgrade to Premium" : "App name")}
                        </div>
                        {form.body ? <div className={styles.muted}>{form.body}</div> : null}
                        <span className={styles.adPill}>Ad</span>
                      </div>
                      <span className={styles.promoVisit}>
                        {form.button_label ||
                          (form.source === "SUBSCRIPTION" ? "Subscribe" : "Visit")}
                      </span>
                    </div>
                  </div>
                  <p className={`${styles.note} ${styles.span3}`}>
                    {form.source === "SUBSCRIPTION"
                      ? `Tapping the button opens ${SUBSCRIPTION_ROUTE} directly inside the app.`
                      : "The Visit button opens the link. Each Home section shows either a custom ad or a Google native ad, never both together."}
                  </p>
                </>
              ) : (
                <>
                  <label className={styles.field}>
                    Ad unit name
                    <input
                      value={form.ad_unit_name}
                      onChange={(event) =>
                        setForm({ ...form, ad_unit_name: event.target.value })
                      }
                      placeholder="Home native ad"
                    />
                  </label>
                  <label className={styles.field}>
                    Ad unit ID
                    <input
                      value={form.ad_unit_id}
                      onChange={(event) => setForm({ ...form, ad_unit_id: event.target.value })}
                      placeholder="ca-app-pub-0000000000000000/0000000000"
                    />
                  </label>
                  <label className={styles.field}>
                    Ad format
                    <select value="NATIVE_ADVANCED" disabled>
                      <option value="NATIVE_ADVANCED">Native advanced</option>
                    </select>
                  </label>
                  <p className={`${styles.note} ${styles.span3}`}>
                    Use a Native advanced unit from AdMob. The app draws the icon, image, headline,
                    text, and button. A Banner unit will not fill. On Home, a section shows either
                    a Google ad or a custom ad—never both together.
                  </p>
                </>
              )}
            </div>
            <div className={styles.modalFooter}>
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
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default HomeAds;
