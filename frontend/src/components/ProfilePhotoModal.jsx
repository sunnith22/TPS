import React, { useState } from 'react';
import { Camera, Trash2, Upload, X } from 'lucide-react';
import { api, extractErrorMessage } from '../api/client.js';
import { useAuth } from './AuthContext.jsx';

export default function ProfilePhotoModal({ open, onClose }) {
  const { user, updateAvatar } = useAuth();
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!open || !user) return null;

  function handleFileChange(e) {
    const f = e.target.files?.[0];
    setError('');
    if (!f) return;
    setFile(f);
    setPreviewUrl(URL.createObjectURL(f));
  }

  async function handleUpload() {
    if (!file) {
      setError('Please choose an image file first.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await api.uploadAvatar(user.emp_no, file);
      updateAvatar(res.avatar_url);
      setFile(null);
      setPreviewUrl(null);
      onClose();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to upload profile photo'));
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove() {
    setBusy(true);
    setError('');
    try {
      await api.deleteAvatar(user.emp_no);
      updateAvatar(null);
      setFile(null);
      setPreviewUrl(null);
      onClose();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to remove profile photo'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
            <Camera size={18} /> Manage Profile Photo
          </div>
          <button
            type="button"
            className="sidebar-icon-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'grid', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div
              style={{
                width: 72,
                height: 72,
                borderRadius: '50%',
                background: '#002D62',
                color: '#fff',
                fontWeight: 700,
                fontSize: 22,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
                flexShrink: 0,
              }}
            >
              {previewUrl || user.avatar ? (
                <img
                  src={previewUrl || user.avatar}
                  alt={user.name}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                String(user.name || 'U').slice(0, 2).toUpperCase()
              )}
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>{user.name}</div>
              <div style={{ fontSize: 12, color: '#64748b' }}>
                #{user.emp_no} &middot; {user.working_area}
              </div>
              <div style={{ fontSize: 11, color: '#0072CE', marginTop: 3 }}>
                PNG, JPG, WEBP or GIF (max 10 MB)
              </div>
            </div>
          </div>

          <div>
            <label className="form-label" htmlFor="avatar-file-input">
              Select New Photo
            </label>
            <input
              id="avatar-file-input"
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.gif"
              className="form-input"
              onChange={handleFileChange}
            />
          </div>

          {error && (
            <div
              style={{
                background: '#fff1f2',
                border: '1px solid #fecdd3',
                color: '#be123c',
                padding: '8px 12px',
                borderRadius: 8,
                fontSize: 12,
              }}
            >
              {error}
            </div>
          )}
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            disabled={busy || !user.avatar}
            onClick={handleRemove}
          >
            <Trash2 size={14} /> Remove Photo
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={busy || !file}
              onClick={handleUpload}
            >
              <Upload size={14} /> {busy ? 'Uploading...' : 'Save Photo'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
