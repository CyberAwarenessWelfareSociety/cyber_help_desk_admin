import React, { useState, useRef, useEffect } from 'react';
import styles from './BannerModal.module.css';
import toast from 'react-hot-toast';
import { BANNER_COUNTRIES } from './bannerCountries';

const DEVICE_OPTIONS = [
  { value: 'ANDROID', label: 'Android' },
  { value: 'IOS', label: 'iOS' },
  { value: 'WEB', label: 'Web' },
];

const getInitialPlatforms = (banner) => {
  if (Array.isArray(banner?.platforms)) {
    return banner.platforms.filter((platform) =>
      DEVICE_OPTIONS.some((option) => option.value === platform),
    );
  }

  const legacyPlatform = String(banner?.platform || 'ALL').toUpperCase();
  if (legacyPlatform === 'ALL') return DEVICE_OPTIONS.map((option) => option.value);

  return legacyPlatform
    .split(',')
    .map((platform) => platform.trim())
    .filter((platform) => DEVICE_OPTIONS.some((option) => option.value === platform));
};

const BannerModal = ({ isOpen, onClose, onSubmit, type = 'add', loading, existingImage }) => {
  const [image, setImage] = useState(null);
  const [displayOrder, setDisplayOrder] = useState('');
  const [placement, setPlacement] = useState('CYBER_HELP_DESK');
  const [platforms, setPlatforms] = useState(() => getInitialPlatforms());
  const [targetUrl, setTargetUrl] = useState('');
  const [countryCode, setCountryCode] = useState('GLOBAL');
  const [hideFromApp, setHideFromApp] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      // Set initial display order on open if updating
      if (type === 'update' && existingImage?.display_order) {
        setDisplayOrder(existingImage.display_order);
      } else {
        setDisplayOrder('');
      }
      setPlacement(existingImage?.placement || 'CYBER_HELP_DESK');
      setPlatforms(getInitialPlatforms(existingImage));
      setTargetUrl(existingImage?.target_url || '');
      setCountryCode(existingImage?.country_code || 'GLOBAL');
      setHideFromApp(existingImage?.is_active === false);
      setImage(null); // Reset uploaded image
    }
  }, [isOpen, type, existingImage]);

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) setImage(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) setImage(file);
  };

  const handleDragOver = (e) => e.preventDefault();

  const handleClick = () => {
    inputRef.current.click();
  };

  const togglePlatform = (platform) => {
    setPlatforms((current) =>
      current.includes(platform)
        ? current.filter((item) => item !== platform)
        : [...current, platform],
    );
  };

  const allPlatformsSelected = platforms.length === DEVICE_OPTIONS.length;

  const handleSubmit = () => {
    if (type === 'add' && !image) {
      toast.error("Please select an image");
      return;
    }
    if (targetUrl.trim() && !/^https?:\/\/\S+$/i.test(targetUrl.trim())) {
      toast.error("Redirect URL must start with http:// or https://");
      return;
    }
    if (platforms.length === 0) {
      toast.error("Please select at least one target device");
      return;
    }

    onSubmit({
      image,
      display_order: parseInt(displayOrder) || null,
      placement,
      platforms,
      target_url: targetUrl.trim() || null,
      country_code: countryCode === 'GLOBAL' ? null : countryCode,
      is_active: !hideFromApp,
    });
  };

  if (!isOpen) return null;

  return (
    <div className={styles.overlay}>
      <div className={styles.modal}>
        <h2>{type === 'add' ? 'Upload Advertisement' : 'Update Advertisement'}</h2>

        <label className={styles.fieldLabel} htmlFor="advertisement-placement">
          Show advertisement in
        </label>
        <select
          id="advertisement-placement"
          className={styles.selectInput}
          value={placement}
          onChange={(event) => setPlacement(event.target.value)}
        >
          <option value="CYBER_HELP_DESK">Cyber Help Desk Team</option>
          <option value="DISTRICT_SAFETY_FORCE">District Safety Force</option>
          {existingImage?.placement === 'GENERAL' && (
            <option value="GENERAL">General banner (legacy)</option>
          )}
        </select>

        <fieldset className={styles.platformFieldset}>
          <legend className={styles.fieldLabel}>Target devices</legend>
          <div className={styles.platformOptions}>
            <label className={styles.platformOption}>
              <input
                type="checkbox"
                checked={allPlatformsSelected}
                onChange={() =>
                  setPlatforms(
                    allPlatformsSelected
                      ? []
                      : DEVICE_OPTIONS.map((option) => option.value),
                  )
                }
              />
              All devices
            </label>
            {DEVICE_OPTIONS.map((option) => (
              <label key={option.value} className={styles.platformOption}>
                <input
                  type="checkbox"
                  checked={platforms.includes(option.value)}
                  onChange={() => togglePlatform(option.value)}
                />
                {option.label}
              </label>
            ))}
          </div>
          <span className={styles.platformHint}>Select one or more devices.</span>
        </fieldset>

        <label className={styles.fieldLabel} htmlFor="advertisement-country">
          Audience country
        </label>
        <select
          id="advertisement-country"
          className={styles.selectInput}
          value={countryCode}
          onChange={(event) => setCountryCode(event.target.value)}
        >
          <option value="GLOBAL">Global — all countries</option>
          {BANNER_COUNTRIES.map((country) => (
            <option key={country.code} value={country.code}>
              {country.name} ({country.code})
            </option>
          ))}
        </select>

        <label className={styles.fieldLabel} htmlFor="advertisement-target-url">
          Redirect URL <span className={styles.optionalText}>(optional)</span>
        </label>
        <input
          id="advertisement-target-url"
          type="url"
          className={styles.selectInput}
          value={targetUrl}
          placeholder="https://example.com"
          onChange={(event) => setTargetUrl(event.target.value)}
        />

        <div
          className={styles.dropZone}
          onClick={handleClick}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
        >
          {image ? (
            <p>{image.name}</p>
          ) : existingImage?.link ? (
            <img src={existingImage.link} alt="Existing" className={styles.previewImage} />
          ) : (
            <p>Click or drag and drop an image here</p>
          )}
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            onChange={handleImageChange}
            className={styles.hiddenInput}
          />
        </div>

        {type === 'update' && (
          <input
            type='number'
            placeholder='Display Order'
            className={styles.displayOrder}
            min='1'
            max='100'
            required
            value={displayOrder}
            onChange={e => setDisplayOrder(e.target.value)}
          />
        )}

        <label className={styles.hideOption}>
          <input
            type="checkbox"
            checked={hideFromApp}
            onChange={(event) => setHideFromApp(event.target.checked)}
          />
          <span>
            Hide from the mobile app
            <span className={styles.platformHint}>
              A hidden advertisement stays in this list and does not open in the app.
            </span>
          </span>
        </label>

        <div className={styles.buttonGroup}>
          <button className={styles.cancelButton} onClick={onClose} disabled={loading}>
            Cancel
          </button>
          <button className={styles.uploadButton} onClick={handleSubmit} disabled={loading}>
            {loading ? (
              <div className={styles.loader}></div>
            ) : (
              type === 'add' ? 'Upload Advertisement' : 'Update'
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default BannerModal;
