// Phone photos weigh several megabytes: 1200 px is plenty for the site.
export async function shrinkImage(file, max = 1200) {
  try {
    const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const ratio = Math.min(1, max / Math.max(image.width, image.height));
    if (ratio === 1 && file.size < 400_000) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * ratio);
    canvas.height = Math.round(image.height * ratio);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; // a transparent picture would turn black
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.85));
    return blob ? new File([blob], `${file.name.replace(/\.\w+$/, '')}.jpg`, { type: 'image/jpeg' }) : file;
  } catch { return file; }
}
