/** Client-side green-screen cutout. Already-transparent images are left intact. */

function cornerGreen(data, w, h) {
  const spots = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1], [2, 2], [w - 3, 2]];
  let g = 0;
  let n = 0;
  for (const [x, y] of spots) {
    if (x < 0 || y < 0 || x >= w || y >= h) continue;
    const i = (y * w + x) * 4;
    g += data[i + 1];
    n += 1;
  }
  return n ? g / n : 0;
}

export function keyOut(data, w, h) {
  let clear = 0;
  const total = w * h;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 20) clear += 1;
  }
  if (clear > total * 0.04) return data;
  if (cornerGreen(data, w, h) < 90) return data;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const green = g > 70 && g > r + 28 && g > b + 28;
    if (!green) continue;
    const strength = Math.min(1, (g - Math.max(r, b) - 18) / 80);
    data[i + 3] = Math.round(data[i + 3] * (1 - strength));
    const cap = Math.max(r, b);
    data[i + 1] = Math.round(g * (1 - strength) + cap * strength);
  }
  return data;
}

export function cutoutFile(file, maxHeight = 1024) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = img.height > maxHeight ? maxHeight / img.height : 1;
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, w, h);
      const image = ctx.getImageData(0, 0, w, h);
      keyOut(image.data, w, h);
      ctx.putImageData(image, 0, 0);
      const webp = canvas.toDataURL("image/webp", 0.92);
      resolve(webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/png"));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("这张图片打不开"));
    };
    img.src = url;
  });
}
