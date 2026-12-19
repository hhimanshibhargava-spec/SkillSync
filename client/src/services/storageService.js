import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';

const MAX_CV_BYTES = 5 * 1024 * 1024; // 5 MB
const CV_BUCKET = 'resumes';

export function validateCvFile(file) {
  if (!file) return 'Please choose a PDF file to upload.';
  const isPdfType = file.type === 'application/pdf';
  const isPdfName = String(file.name || '').toLowerCase().endsWith('.pdf');
  if (!isPdfType && !isPdfName) {
    return 'Only PDF resumes/CVs are accepted.';
  }
  if (file.size > MAX_CV_BYTES) {
    return 'CV file must be 5 MB or smaller.';
  }
  return '';
}

function sanitizeFileName(name) {
  return String(name || 'resume.pdf')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 80);
}

/**
 * Uploads a user's CV PDF to Supabase private Storage bucket `resumes`.
 * Falls back to a local browser object URL in unconfigured preview mode
 * so users can test upload, view, replace, and delete flows cleanly.
 */
export async function uploadResumePdf(userId, file, { onProgress } = {}) {
  const validationError = validateCvFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  onProgress?.(10);

  // Verify PDF magic header when possible (prevents renamed non-PDF files)
  if (typeof file.slice === 'function') {
    try {
      const headerBuffer = await file.slice(0, 5).arrayBuffer();
      const headerText = new TextDecoder('ascii').decode(headerBuffer);
      if (headerText && !headerText.startsWith('%PDF')) {
        throw new Error('Selected file is not a valid PDF document.');
      }
    } catch (err) {
      if (err?.message === 'Selected file is not a valid PDF document.') {
        throw err;
      }
    }
  }

  const cleanName = sanitizeFileName(file.name);
  const nowIso = new Date().toISOString();

  onProgress?.(35);

  if (!isSupabaseConfigured || !supabase || !userId || String(userId).startsWith('local-')) {
    await new Promise((resolve) => setTimeout(resolve, 180));
    onProgress?.(75);
    await new Promise((resolve) => setTimeout(resolve, 140));
    const objectUrl = URL.createObjectURL(file);
    onProgress?.(100);
    return {
      storagePath: `local-preview/${userId || 'guest'}/${Date.now()}-${cleanName}`,
      fileName: file.name,
      fileSize: file.size,
      updatedAt: nowIso,
      previewUrl: objectUrl,
      storageMode: 'local-preview',
    };
  }

  onProgress?.(55);
  const storagePath = `${userId}/${Date.now()}-${cleanName}`;
  const { error } = await supabase.storage
    .from(CV_BUCKET)
    .upload(storagePath, file, {
      contentType: 'application/pdf',
      upsert: false,
    });

  if (error) {
    throw new Error(error.message || 'Failed to upload PDF resume to Supabase Storage.');
  }

  onProgress?.(100);
  return {
    storagePath,
    fileName: file.name,
    fileSize: file.size,
    updatedAt: nowIso,
    previewUrl: null,
    storageMode: 'supabase',
  };
}

/**
 * Deletes a previously uploaded CV from Supabase Storage (if remote).
 */
export async function deleteResumePdf(storagePath) {
  if (!storagePath || String(storagePath).startsWith('local-preview/')) {
    return { deleted: true, storageMode: 'local-preview' };
  }
  if (!isSupabaseConfigured || !supabase) {
    return { deleted: false, storageMode: 'unconfigured' };
  }
  const { error } = await supabase.storage.from(CV_BUCKET).remove([storagePath]);
  if (error) {
    throw new Error(error.message || 'Failed to delete CV from storage.');
  }
  return { deleted: true, storageMode: 'supabase' };
}

/**
 * Creates a short-lived signed URL for an authorized viewer to view/download a CV.
 */
export async function getResumeSignedUrl(storagePath, fallbackPreviewUrl = null, expiresIn = 300) {
  if (!storagePath) return fallbackPreviewUrl || null;
  if (String(storagePath).startsWith('local-preview/')) {
    return fallbackPreviewUrl || null;
  }
  if (!isSupabaseConfigured || !supabase) {
    return fallbackPreviewUrl || null;
  }
  const { data, error } = await supabase.storage
    .from(CV_BUCKET)
    .createSignedUrl(storagePath, expiresIn);

  if (error) {
    throw new Error(error.message || 'Unable to generate secure CV access link.');
  }
  return data?.signedUrl ?? null;
}

export function formatFileSize(bytes) {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return '';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${Math.round(num / 1024)} KB`;
  return `${(num / (1024 * 1024)).toFixed(1)} MB`;
}
