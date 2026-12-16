import React, { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import api from "../../Utils/api";
import styles from "./HomeAds.module.css";

const OWN_AD_PAGE = "HOME_COMMUNITY_HELP";

const PLACEMENTS = [
  { value: "HOME_COMMUNITY_HELP", label: "Home · below Community Help (your own ad)" },
  { value: "HOME_CONTENT_TAKEDOWN", label: "Home · below Content Takedown" },
  { value: "HOME_MISSING_SEARCH", label: "Home · below Missing Search" },
  { value: "HOME_BOTTOM", label: "Home · bottom of the page" },
  { value: "COURSES", label: "Courses" },
  { value: "LIBRARY", label: "Library" },
  { value: "GALLERY", label: "Gallery" },
  { value: "CONTACTS", label: "Contacts" },
  { value: "PROTECTED_CALLS", label: "Protected Calls" },
  { value: "WHO_WE_ARE", label: "Who We Are" },
  { value: "DISTRICT_SAFETY", label: "District Safety" },
  { value: "LIVE_TESTS", label: "Live Tests" },
  { value: "SAFE_SEARCH", label: "Safe Search" },
];

const emptyForm = {
  source: "IMAGE",
  pages: ["HOME_COMMUNITY_HELP"],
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

const placementLabel = (value) =>
  PLACEMENTS.find((item) => item.value === value)?.label || value;

const adPages = (ad) =>
  Array.isArray(ad?.pages) && ad.pages.length
    ? ad.pages
    : ad?.placement
      ? [ad.placement]
      : [];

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
    setEditing(ad);
    setForm({
      source: ad.source || "IMAGE",
      pages: adPages(ad),
      title: ad.title || "",
      body: ad.body || "",
      image: null,
      image_url: ad.image_url || "",
      imagePreview: "",
      icon: null,
      icon_url: ad.icon_url || "",
      iconPreview: "",
      link: ad.link || "",
      button_label: ad.button_label || "Visit",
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
      if ((form.source === "IMAGE" || form.source === "APP") && form.image) {
        image_url = await uploadImage(form.image);
      }
      if (form.source === "APP" && form.icon) {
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
      if (form.source === "APP" && !icon_url && !image_url) {
        toast.error("Upload an app icon or a banner");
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
        link: form.link,
        button_label: form.button_label || "Visit",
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
      if (value === OWN_AD_PAGE && !current.pages.includes(value) && current.source === "GOOGLE") {
        return { ...current, source: "IMAGE", pages: selected };
      }
      return { ...current, pages: selected };
    });
  };

  const changeSource = (source) => {
    setForm((current) => ({
      ...current,
      source,
      pages:
        source === "GOOGLE"
          ? current.pages.filter((page) => page !== OWN_AD_PAGE)
          : current.pages,
    }));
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
            Below Community Help shows your uploaded image or an app you promote.
            Google native ads go on the other pages, including below Content Takedown.
            An app promo uses the same card shape as a Google native ad, with your
            own Visit button. Page order is the swipe order. Every role sees the active ads.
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
                {ad.source === "APP" ? (
                  <div className={styles.promoPreview}>
                    {ad.icon_url ? (
                      <img className={styles.promoIcon} src={ad.icon_url} alt="" />
                    ) : (
                      <div className={styles.promoIcon} />
                    )}
                    <div className={styles.promoCopy}>
                      <div className={styles.promoTitle}>{ad.title || "App"}</div>
                      <div className={styles.muted}>{ad.body || "App promo"}</div>
                    </div>
                    <span className={styles.promoVisit}>{ad.button_label || "Visit"}</span>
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
                      checked={form.pages.includes(item.value)}
                      onChange={() => togglePage(item.value)}
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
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
                  <option value="GOOGLE">Google native ad</option>
                </select>
              </label>
              <label className={styles.field}>
                {form.source === "APP" ? "App name" : "Label"}
                <input
                  value={form.title}
                  maxLength={160}
                  onChange={(event) => setForm({ ...form, title: event.target.value })}
                  placeholder={form.source === "APP" ? "App name" : "Optional name"}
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
              ) : form.source === "APP" ? (
                <>
                  <label className={`${styles.field} ${styles.span3}`}>
                    Short description
                    <textarea
                      value={form.body}
                      maxLength={280}
                      rows={2}
                      onChange={(event) => setForm({ ...form, body: event.target.value })}
                      placeholder="One or two lines about the app"
                    />
                  </label>
                  <label className={styles.field}>
                    App icon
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
                    Visit button
                    <input
                      value={form.button_label}
                      maxLength={24}
                      onChange={(event) =>
                        setForm({ ...form, button_label: event.target.value })
                      }
                      placeholder="Visit"
                    />
                  </label>
                  <label className={`${styles.field} ${styles.span3}`}>
                    Visit link
                    <input
                      value={form.link}
                      onChange={(event) => setForm({ ...form, link: event.target.value })}
                      placeholder="https://"
                    />
                  </label>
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
                        <div className={styles.promoTitle}>{form.title || "App name"}</div>
                        {form.body ? <div className={styles.muted}>{form.body}</div> : null}
                        <span className={styles.adPill}>Ad</span>
                      </div>
                      <span className={styles.promoVisit}>{form.button_label || "Visit"}</span>
                    </div>
                  </div>
                  <p className={`${styles.note} ${styles.span3}`}>
                    The Visit button opens the link. This card rotates with Google native ads
                    and can also sit below Community Help.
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
                    Google ads are not shown below Community Help. Use a Native advanced unit from AdMob.
                    The app draws the icon, image, headline, text, and button. A Banner unit will not fill.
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
