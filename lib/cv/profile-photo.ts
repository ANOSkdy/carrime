/** プロフィール写真をアップロード前に縮小・圧縮する（/cv/3 から移動） */
const PROFILE_PHOTO_MAX_LONG_EDGE = 1400;
const PROFILE_PHOTO_TARGET_MAX_BYTES = 900 * 1024;
const PROFILE_PHOTO_ABSOLUTE_MAX_BYTES = 4.5 * 1024 * 1024;

function loadImageElement(file: File) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('IMAGE_DECODE_FAILED'));
    };
    image.src = objectUrl;
  });
}

async function drawToCanvas(file: File) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('CANVAS_CONTEXT_UNAVAILABLE');

  let sourceWidth = 0;
  let sourceHeight = 0;

  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    sourceWidth = bitmap.width;
    sourceHeight = bitmap.height;

    const longEdge = Math.max(sourceWidth, sourceHeight);
    const scale = longEdge > PROFILE_PHOTO_MAX_LONG_EDGE ? PROFILE_PHOTO_MAX_LONG_EDGE / longEdge : 1;
    canvas.width = Math.max(1, Math.round(sourceWidth * scale));
    canvas.height = Math.max(1, Math.round(sourceHeight * scale));
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return canvas;
  } catch {
    const image = await loadImageElement(file);
    sourceWidth = image.naturalWidth || image.width;
    sourceHeight = image.naturalHeight || image.height;
    const longEdge = Math.max(sourceWidth, sourceHeight);
    const scale = longEdge > PROFILE_PHOTO_MAX_LONG_EDGE ? PROFILE_PHOTO_MAX_LONG_EDGE / longEdge : 1;
    canvas.width = Math.max(1, Math.round(sourceWidth * scale));
    canvas.height = Math.max(1, Math.round(sourceHeight * scale));
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  }
}

function canvasToJpegFile(canvas: HTMLCanvasElement, fileName: string, quality: number) {
  return new Promise<File>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('IMAGE_COMPRESS_FAILED'));
          return;
        }
        const baseName = fileName.replace(/\.[^.]+$/, '') || 'profile-photo';
        resolve(new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' }));
      },
      'image/jpeg',
      quality,
    );
  });
}

export async function compressProfilePhoto(file: File) {
  if (!file.type.startsWith('image/')) {
    throw new Error('INVALID_IMAGE_TYPE');
  }

  const canvas = await drawToCanvas(file);
  const qualitySteps = [0.88, 0.8, 0.72, 0.64, 0.56, 0.48, 0.4];

  let best = await canvasToJpegFile(canvas, file.name, qualitySteps[0]);
  for (const quality of qualitySteps) {
    const compressed = await canvasToJpegFile(canvas, file.name, quality);
    best = compressed;
    if (compressed.size <= PROFILE_PHOTO_TARGET_MAX_BYTES) {
      break;
    }
  }

  if (best.size > PROFILE_PHOTO_ABSOLUTE_MAX_BYTES) {
    throw new Error('IMAGE_STILL_TOO_LARGE');
  }

  return best;
}
