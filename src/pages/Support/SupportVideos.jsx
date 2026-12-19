import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import api from "../../Utils/api";
import styles from "./SupportVideos.module.css";

const BUCKET_UPLOAD_URL = "https://bucket.cyberawareness.ngo/bucket/upload/cybercrime";
const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const KEY_PRESETS = [
  {
    value: "CHILD_MONITORING_SCREEN_ACTIVITY",
    label: "Child Monitoring — Screen Activity Setup",
    section: "CHILD_MONITORING",
  },
  {
    value: "FAMILY_SAFETY_SETUP",
    label: "Family Safety — General Setup",
    section: "FAMILY_SAFETY",
  },
  {
    value: "CUSTOM",
    label: "Custom Key…",
    section: "GENERAL",
  },
];

const SECTIONS = [
  { value: "CHILD_MONITORING", label: "Child Monitoring" },
  { value: "FAMILY_SAFETY", label: "Family Safety" },
  { value: "GENERAL", label: "General" },
];

const emptyForm = {
  keyPreset: "CHILD_MONITORING_SCREEN_ACTIVITY",
  key: "CHILD_MONITORING_SCREEN_ACTIVITY",
  section: "CHILD_MONITORING",
  title: "",
  description: "",
  video_url: "",
  thumbnail_url: "",
  display_order: 1,
  is_active: true,
};

function extractUploadedUrl(data) {
  if (!data) return null;
  if (Array.isArray(data?.files) && data.files[0]?.url) return data.files[0].url;
  if (data?.file?.url) return data.file.url;
  if (typeof data?.url === "string") return data.url;
  if (data?.data?.url) return data.data.url;
  if (Array.isArray(data) && data[0]?.url) return data[0].url;
  return null;
}

function isValidHttpUrl(value) {
  if (!value) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

async function uploadToBucket(file, onProgress) {
  const fd = new FormData();
  fd.append("file", file);

  const res = await axios.post(BUCKET_UPLOAD_URL, fd, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress: (event) => {
      if (onProgress && event.total) {
        onProgress(Math.round((event.loaded * 100) / event.total));
      }
    },
  });

  const url = extractUploadedUrl(res?.data);
  if (!url) {
    throw new Error("Upload succeeded but no file URL was returned.");
  }
  return url;
}

function sectionLabel(value) {
  return SECTIONS.find((item) => item.value === value)?.label || value;
}

export default function SupportVideos() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [sectionFilter, setSectionFilter] = useState("ALL");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [videoFile, setVideoFile] = useState(null);
  const [thumbFile, setThumbFile] = useState(null);
  const [thumbPreview, setThumbPreview] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadVideos = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.get("/support-videos/manage");
      setItems(response.data?.data || []);
    } catch {
      toast.error("Failed to load support videos.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadVideos();
  }, [loadVideos]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (sectionFilter !== "ALL" && item.section !== sectionFilter) return false;
      if (!q) return true;
      return `${item.title || ""} ${item.key || ""} ${item.description || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [items, search, sectionFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyForm, display_order: items.length + 1 });
    setVideoFile(null);
    setThumbFile(null);
    setThumbPreview("");
    setUploadPct(0);
    setModalOpen(true);
  };

  const openEdit = (item) => {
    const matchedPreset = KEY_PRESETS.find(
      (preset) => preset.value !== "CUSTOM" && preset.value === item.key,
    );
    setEditing(item);
    setForm({
      keyPreset: matchedPreset ? matchedPreset.value : "CUSTOM",
      key: item.key || "",
      section: item.section || "CHILD_MONITORING",
      title: item.title || "",
      description: item.description || "",
      video_url: item.video_url || "",
      thumbnail_url: item.thumbnail_url || "",
      display_order: item.display_order ?? 0,
      is_active: item.is_active !== false,
    });
    setVideoFile(null);
    setThumbFile(null);
    setThumbPreview(item.thumbnail_url || "");
    setUploadPct(0);
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setEditing(null);
    setVideoFile(null);
    setThumbFile(null);
    setUploadPct(0);
  };

  const handlePresetChange = (e) => {
    const nextPreset = e.target.value;
    const presetObj = KEY_PRESETS.find((item) => item.value === nextPreset);
    setForm((prev) => ({
      ...prev,
      keyPreset: nextPreset,
      key: nextPreset === "CUSTOM" ? prev.key : nextPreset,
      section: nextPreset === "CUSTOM" ? prev.section : presetObj?.section || prev.section,
    }));
  };

  const handleVideoFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed = ["video/mp4", "video/webm", "video/avi"];
    if (!allowed.includes(file.type)) {
      toast.error("Only MP4, WebM, or AVI videos are supported.");
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      toast.error("Video file is too large (max 200 MB).");
      return;
    }
    setVideoFile(file);
  };

  const handleThumbFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg)$/i.test(file.type)) {
      toast.error("Thumbnail must be a PNG or JPG image.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error("Thumbnail image is too large (max 10 MB).");
      return;
    }
    setThumbFile(file);
    setThumbPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const key = String(form.key || "").trim();
    const title = String(form.title || "").trim();

    if (!key) {
      toast.error("Please enter a placement key.");
      return;
    }
    if (!title) {
      toast.error("Please enter a video title.");
      return;
    }
    if (!videoFile && !isValidHttpUrl(form.video_url)) {
      toast.error("Upload a video file or enter a valid http/https video URL.");
      return;
    }
    if (form.thumbnail_url && !thumbFile && !isValidHttpUrl(form.thumbnail_url)) {
      toast.error("Thumbnail URL must be a valid http/https URL.");
      return;
    }

    setSaving(true);
    setUploadPct(0);
    try {
      let videoUrl = form.video_url.trim();
      let thumbnailUrl = form.thumbnail_url.trim() || null;

      if (videoFile) {
        videoUrl = await uploadToBucket(videoFile, setUploadPct);
      }
      if (thumbFile) {
        thumbnailUrl = await uploadToBucket(thumbFile);
      }

      const payload = {
        key,
        section: form.section,
        title,
        description: form.description.trim() || null,
        video_url: videoUrl,
        thumbnail_url: thumbnailUrl,
        display_order: Number(form.display_order) || 0,
        is_active: Boolean(form.is_active),
      };

      if (editing) {
        await api.put(`/support-videos/${editing.id}`, payload);
        toast.success("Support video updated.");
      } else {
        await api.post("/support-videos", payload);
        toast.success("Support video created.");
      }

      setModalOpen(false);
      setEditing(null);
      setVideoFile(null);
      setThumbFile(null);
      setUploadPct(0);
      await loadVideos();
    } catch (error) {
      const msg =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message ||
        "Could not save support video.";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/support-videos/${deleteTarget.id}`);
      toast.success("Support video deleted.");
      setDeleteTarget(null);
      await loadVideos();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Could not delete support video.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Support Videos</h1>
          <p className={styles.subtitle}>
            Upload and manage dynamic setup/help videos shown inside the mobile app. Use key{" "}
            <strong>CHILD_MONITORING_SCREEN_ACTIVITY</strong> for the Child Monitoring Screen
            Activity permission help popup.
          </p>
        </div>
        <button type="button" className={styles.addButton} onClick={openCreate}>
          + Upload Support Video
        </button>
      </div>

      <div className={styles.toolbar}>
        <input
          type="text"
          className={styles.searchInput}
          placeholder="Search by title, key, or description…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className={styles.filterSelect}
          value={sectionFilter}
          onChange={(e) => setSectionFilter(e.target.value)}
        >
          <option value="ALL">All Sections</option>
          {SECTIONS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className={styles.emptyState}>Loading support videos…</div>
      ) : filteredItems.length === 0 ? (
        <div className={styles.emptyState}>
          No support videos found. Click &ldquo;+ Upload Support Video&rdquo; to add one.
        </div>
      ) : (
        <div className={styles.grid}>
          {filteredItems.map((item) => (
            <article key={item.id} className={styles.card}>
              <div className={styles.videoWrap}>
                <video
                  src={item.video_url}
                  poster={item.thumbnail_url || undefined}
                  controls
                  preload="metadata"
                  className={styles.videoPlayer}
                />
              </div>
              <div className={styles.cardBody}>
                <div className={styles.badgeRow}>
                  <span className={`${styles.badge} ${styles.badgeKey}`}>{item.key}</span>
                  <span className={styles.badge}>{sectionLabel(item.section)}</span>
                  <span
                    className={`${styles.badge} ${
                      item.is_active ? styles.badgeActive : styles.badgeInactive
                    }`}
                  >
                    {item.is_active ? "Active" : "Inactive"}
                  </span>
                </div>
                <h3 className={styles.cardTitle}>{item.title}</h3>
                {item.description ? (
                  <p className={styles.cardDesc}>{item.description}</p>
                ) : null}
                <div className={styles.cardMeta}>Order: {item.display_order ?? 0}</div>
                <div className={styles.cardActions}>
                  <button
                    type="button"
                    className={styles.editBtn}
                    onClick={() => openEdit(item)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className={styles.deleteBtn}
                    onClick={() => setDeleteTarget(item)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className={styles.backdrop} onClick={closeModal}>
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>
                {editing ? "Edit Support Video" : "Upload Support Video"}
              </h2>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={closeModal}
                disabled={saving}
              >
                ×
              </button>
            </div>

            <form className={styles.form} onSubmit={handleSubmit}>
              <div className={styles.field}>
                <label className={styles.label}>Placement Preset</label>
                <select
                  className={styles.select}
                  value={form.keyPreset}
                  onChange={handlePresetChange}
                >
                  {KEY_PRESETS.map((preset) => (
                    <option key={preset.value} value={preset.value}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.row}>
                <div className={styles.field}>
                  <label className={styles.label}>Key *</label>
                  <input
                    className={styles.input}
                    type="text"
                    value={form.key}
                    onChange={(e) => setForm((p) => ({ ...p, key: e.target.value }))}
                    placeholder="CHILD_MONITORING_SCREEN_ACTIVITY"
                    required
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.label}>Section</label>
                  <select
                    className={styles.select}
                    value={form.section}
                    onChange={(e) => setForm((p) => ({ ...p, section: e.target.value }))}
                  >
                    {SECTIONS.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className={styles.field}>
                <label className={styles.label}>Title *</label>
                <input
                  className={styles.input}
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="How to Enable Screen Activity"
                  required
                />
              </div>

              <div className={styles.field}>
                <label className={styles.label}>Description (optional)</label>
                <textarea
                  className={styles.textarea}
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Short instructions shown below the Help title…"
                />
              </div>

              <div className={styles.field}>
                <label className={styles.label}>Upload Video File (MP4 / WebM / AVI, max 200 MB)</label>
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/avi"
                  onChange={handleVideoFileChange}
                  disabled={saving}
                />
                {videoFile ? (
                  <span className={styles.helper}>
                    Selected: {videoFile.name} ({(videoFile.size / (1024 * 1024)).toFixed(1)} MB)
                  </span>
                ) : null}
                {saving && videoFile ? (
                  <>
                    <div className={styles.progressTrack}>
                      <div
                        className={styles.progressFill}
                        style={{ width: `${uploadPct}%` }}
                      />
                    </div>
                    <span className={styles.helper}>Uploading video… {uploadPct}%</span>
                  </>
                ) : null}
              </div>

              <div className={styles.field}>
                <label className={styles.label}>Or Video URL</label>
                <input
                  className={styles.input}
                  type="url"
                  value={form.video_url}
                  onChange={(e) => setForm((p) => ({ ...p, video_url: e.target.value }))}
                  placeholder="https://bucket.cyberawareness.ngo/..."
                  disabled={Boolean(videoFile) || saving}
                />
                {!videoFile && isValidHttpUrl(form.video_url) ? (
                  <video
                    src={form.video_url}
                    controls
                    preload="metadata"
                    className={styles.videoPreviewBox}
                  />
                ) : null}
              </div>

              <div className={styles.field}>
                <label className={styles.label}>Thumbnail Image (optional, PNG/JPG, max 10 MB)</label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/jpg"
                  onChange={handleThumbFileChange}
                  disabled={saving}
                />
                <input
                  className={styles.input}
                  type="url"
                  value={form.thumbnail_url}
                  onChange={(e) => {
                    const url = e.target.value;
                    setForm((p) => ({ ...p, thumbnail_url: url }));
                    if (!thumbFile) setThumbPreview(url);
                  }}
                  placeholder="https://... (optional thumbnail URL)"
                  disabled={Boolean(thumbFile) || saving}
                />
                {thumbPreview ? (
                  <img src={thumbPreview} alt="Thumbnail preview" className={styles.thumbPreview} />
                ) : null}
              </div>

              <div className={styles.row}>
                <div className={styles.field}>
                  <label className={styles.label}>Display Order</label>
                  <input
                    className={styles.input}
                    type="number"
                    min="0"
                    value={form.display_order}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, display_order: e.target.value }))
                    }
                  />
                </div>
                <label className={styles.checkboxRow}>
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, is_active: e.target.checked }))
                    }
                  />
                  Active in app
                </label>
              </div>

              <div className={styles.modalFooter}>
                <button
                  type="button"
                  className={styles.cancelBtn}
                  onClick={closeModal}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button type="submit" className={styles.submitBtn} disabled={saving}>
                  {saving ? "Saving…" : editing ? "Update Video" : "Save Video"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className={styles.backdrop} onClick={() => !deleting && setDeleteTarget(null)}>
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>Delete Support Video?</h2>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                ×
              </button>
            </div>
            <p className={styles.cardDesc}>
              This will permanently delete <strong>{deleteTarget.title}</strong> (
              <code>{deleteTarget.key}</code>) and remove its uploaded file from storage.
            </p>
            <div className={styles.modalFooter} style={{ marginTop: 18 }}>
              <button
                type="button"
                className={styles.cancelBtn}
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                Cancel
              </button>
              <button
                type="button"
                className={styles.confirmDeleteBtn}
                onClick={confirmDelete}
                disabled={deleting}
              >
                {deleting ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
