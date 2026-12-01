import path from 'path';

/**
 * Admin-uploaded images live on disk (outside /public, so files added while the
 * server is running are served immediately) and are streamed back through
 * /api/uploads/<name>. Set UPLOAD_DIR to point at a persistent volume in production.
 */
export const UPLOAD_DIR = process.env.UPLOAD_DIR ?? path.join(process.cwd(), 'uploads');
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const UPLOAD_URL_PREFIX = '/api/uploads/';

export const CONTENT_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
};

/** Identifies the image type from the file's own bytes (never trusts the client's filename or MIME type). */
export function detectImageExtension(buf: Buffer): keyof typeof CONTENT_TYPES | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.subarray(0, 4).toString('ascii') === 'GIF8') return 'gif';
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp';
  return null;
}

/** Verification documents are kept in a private sub-folder that is never served directly. */
export const PRIVATE_UPLOAD_DIR = path.join(UPLOAD_DIR, 'private');
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
export const DOCUMENT_CONTENT_TYPES: Record<string, string> = { ...CONTENT_TYPES, pdf: 'application/pdf' };

/** Like detectImageExtension, but also accepts PDFs (business registration papers are often PDFs). */
export function detectDocumentExtension(buf: Buffer): keyof typeof DOCUMENT_CONTENT_TYPES | null {
  if (buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-') return 'pdf';
  return detectImageExtension(buf);
}

/** Product videos: one short clip per product (MP4 or WebM). */
export const MAX_VIDEO_BYTES = 25 * 1024 * 1024;
export const VIDEO_CONTENT_TYPES: Record<string, string> = { mp4: 'video/mp4', webm: 'video/webm' };

/**
 * Identifies MP4 / WebM from the file's own bytes. HEVC (H.265) video, the iPhone camera's usual format,
 * is rejected because most browsers can't play it. A QuickTime (.mov) file holding ordinary H.264 video
 * (what the phone app sends from an iPhone) plays like an MP4, so it is stored as one.
 */
export function detectVideoExtension(buf: Buffer): keyof typeof VIDEO_CONTENT_TYPES | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return 'webm';
  if (buf.subarray(4, 8).toString('ascii') !== 'ftyp') return null;
  const quickTime = buf.subarray(8, 12).toString('ascii') === 'qt  ';
  if (!quickTime) return 'mp4';
  const hevc = buf.includes('hvc1') || buf.includes('hev1');
  return hevc || !buf.includes('avc1') ? null : 'mp4';
}
