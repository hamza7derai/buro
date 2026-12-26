// Any picture can be sent as it is (phone photo, large PNG made by an AI...): it
// becomes a JPEG of 1200 px at most, on white, which is plenty for the site.
// `clear` keeps a transparent background (pictures of the categories).
export async function shrinkImage(file, max = 1200, clear = false) {
  try {
    const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const ratio = Math.min(1, max / Math.max(image.width, image.height));
    if (ratio === 1 && file.size < 400_000) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * ratio);
    canvas.height = Math.round(image.height * ratio);
    const ctx = canvas.getContext('2d');
    if (!clear) {
      ctx.fillStyle = '#fff'; // a transparent picture would turn black
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(r => canvas.toBlob(r, clear ? 'image/webp' : 'image/jpeg', 0.85));
    return blob ? new File([blob], `${file.name.replace(/\.\w+$/, '')}.${blob.type.split('/')[1].replace('jpeg', 'jpg')}`, { type: blob.type }) : file;
  } catch (err) {
    // Shown by every browser as it is; anything else (HEIC...) would stay blank.
    if (/jpe?g|png|webp|gif/.test(file.type)) return file;
    throw err;
  }
}
