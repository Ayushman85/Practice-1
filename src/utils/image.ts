export interface PreparedImage {
  dataUrl: string;
  base64: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  fileName: string;
  originalSizeBytes: number;
  width: number;
  height: number;
}

const SUPPORTED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_RAW_FILE_BYTES = 20 * 1024 * 1024; // 20 MB raw file limit
const MAX_DIMENSION_PX = 1600;

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function normalizeFileMimeType(file: File): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  const type = file.type.trim().toLowerCase();
  if (type === 'image/jpg' || type === 'image/jpeg') return 'image/jpeg';
  if (type === 'image/png') return 'image/png';
  if (type === 'image/webp') return 'image/webp';

  // Fallback check by extension when browsers omit file.type
  const ext = file.name.split('.').pop()?.toLowerCase();
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';

  return null;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode the selected image file.'));
    img.src = src;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read the image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read the image file.'));
    reader.readAsDataURL(file);
  });
}

export async function prepareImageFile(file: File): Promise<PreparedImage> {
  const normalizedMime = normalizeFileMimeType(file);
  if (!normalizedMime || !SUPPORTED_MIME_TYPES.has(normalizedMime)) {
    throw new Error(
      'Unsupported file format. Please choose a JPG, JPEG, PNG, or WEBP photograph.',
    );
  }

  if (file.size === 0) {
    throw new Error('The selected file is empty. Please choose another image.');
  }

  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error(
      'This image is larger than 20 MB. Please choose a smaller photograph.',
    );
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(rawDataUrl);
  const naturalWidth = img.naturalWidth || img.width;
  const naturalHeight = img.naturalHeight || img.height;

  if (naturalWidth === 0 || naturalHeight === 0) {
    throw new Error('The selected image has invalid dimensions. Please choose another photo.');
  }

  const longestSide = Math.max(naturalWidth, naturalHeight);
  const needsResize = longestSide > MAX_DIMENSION_PX || file.size > 3 * 1024 * 1024;

  if (!needsResize) {
    const commaIndex = rawDataUrl.indexOf(',');
    const base64 = commaIndex >= 0 ? rawDataUrl.slice(commaIndex + 1) : rawDataUrl;
    return {
      dataUrl: rawDataUrl,
      base64,
      mimeType: normalizedMime,
      fileName: file.name,
      originalSizeBytes: file.size,
      width: naturalWidth,
      height: naturalHeight,
    };
  }

  const scale = Math.min(1, MAX_DIMENSION_PX / longestSide);
  const targetWidth = Math.max(1, Math.round(naturalWidth * scale));
  const targetHeight = Math.max(1, Math.round(naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to process image in this browser.');
  }

  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const outputMime: 'image/jpeg' | 'image/png' | 'image/webp' =
    normalizedMime === 'image/webp' ? 'image/webp' : 'image/jpeg';

  const outputDataUrl = canvas.toDataURL(outputMime, 0.88);
  const commaIndex = outputDataUrl.indexOf(',');
  const base64 = commaIndex >= 0 ? outputDataUrl.slice(commaIndex + 1) : outputDataUrl;

  return {
    dataUrl: outputDataUrl,
    base64,
    mimeType: outputMime,
    fileName: file.name,
    originalSizeBytes: file.size,
    width: targetWidth,
    height: targetHeight,
  };
}

export function captureVideoFrame(video: HTMLVideoElement): PreparedImage {
  const width = video.videoWidth;
  const height = video.videoHeight;

  if (!width || !height) {
    throw new Error('Camera feed is not ready yet. Please wait a moment and try again.');
  }

  const longestSide = Math.max(width, height);
  const scale = Math.min(1, MAX_DIMENSION_PX / longestSide);
  const targetWidth = Math.max(1, Math.round(width * scale));
  const targetHeight = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to capture frame from camera.');
  }

  ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const estimatedBytes = Math.round((base64.length * 3) / 4);

  return {
    dataUrl,
    base64,
    mimeType: 'image/jpeg',
    fileName: `camera-capture-${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.jpg`,
    originalSizeBytes: estimatedBytes,
    width: targetWidth,
    height: targetHeight,
  };
}
