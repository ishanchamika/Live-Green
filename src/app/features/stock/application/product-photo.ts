// Re-encode a bounded image so the catalog never stores the original file or EXIF metadata.
export async function productPhoto(file: File): Promise<string> {
  if (file.size > 25 * 1024 * 1024) throw new Error('Choose a photo smaller than 25 MB.');
  if (!/^image\/(jpeg|png|webp|avif|heic|heif|gif)$/i.test(file.type))
    throw new Error('Choose a photo such as JPG, PNG or WebP.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 480 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error();
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/jpeg', 0.78);
    if (!data.startsWith('data:image/jpeg;base64,')) throw new Error();
    return data;
  } catch {
    throw new Error('Unable to read this photo. Try another image or a JPG.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
