export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: 'image/png' | 'image/jpeg' = 'image/png',
  quality = 0.94
): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode canvas image'));
      },
      mimeType,
      quality
    );
  });
}

export async function rasterizeSvgStringToBlob(
  svgString: string,
  width = 1280,
  height = 720,
  mimeType: 'image/png' | 'image/jpeg' = 'image/png'
): Promise<Blob> {
  const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`;
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to rasterize SVG'));
    el.src = svgUrl;
  });
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');
  ctx.fillStyle = '#020617';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  return canvasToBlob(canvas, mimeType, 0.95);
}

/**
 * Saves a Photo (.png/.jpg/.svg) or Video (.webm) directly to the device Gallery/Photos
 * via the native Web Share Level 2 Files sheet on mobile browsers when available, or falls back
 * immediately to saving the file cleanly to Downloads/Files on desktop & all browsers.
 */
export async function saveMediaToGalleryOrFile(
  blob: Blob,
  filename: string,
  title: string,
  preferGalleryShare = true
): Promise<'shared-gallery' | 'downloaded-file'> {
  if (
    preferGalleryShare &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof File !== 'undefined'
  ) {
    try {
      const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
      const canShare =
        typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : false;
      if (canShare) {
        await navigator.share({
          files: [file],
          title,
        });
        return 'shared-gallery';
      }
    } catch (err: unknown) {
      // If user dismissed native share sheet, fall through cleanly only if AbortError wasn't intentional
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'shared-gallery';
      }
    }
  }

  triggerBlobDownload(blob, filename);
  return 'downloaded-file';
}
