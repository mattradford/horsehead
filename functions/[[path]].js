// Cloudflare Pages Function: /<width>[/<height>][/<options>] → a random
// horse-head photo as an SVG of that size. Anything else falls through to the
// static files in dist/ (/, /error, /uncomfortable-humans, icons...).
import photos from "../src/photos.js";

const MAX_SIZE = 5000;

export async function onRequest(context) {
  const { pathname } = new URL(context.request.url);

  if (pathname === "/photos.json") {
    return Response.json(photos, {
      headers: { "Cache-Control": "public, max-age=86400" },
    });
  }

  // Same parsing as the original: split on "/" and "x", so /300/200 and
  // /300x200 both work.
  const params = pathname.split(/[\/x]+/).filter(Boolean);
  const width = parseInt(params[0], 10);
  if (Number.isNaN(width)) {
    // Not an image request: serve the static site (or its 404).
    return context.next();
  }

  let height = parseInt(params[1], 10);
  let options = params[2] ?? "";
  if (Number.isNaN(height)) {
    // Square image; anything in the second slot is the options.
    height = width;
    options = params[1] ?? "";
  }

  if (width < 1 || height < 1 || width > MAX_SIZE || height > MAX_SIZE) {
    return Response.redirect(new URL("/error", context.request.url), 302);
  }

  const grayscale = options.includes("g");
  const young = options.includes("y");
  const photo = pickPhoto(width / height, young);

  const filter = grayscale
    ? '<filter id="filter"><feColorMatrix type="saturate" values="0.10"/></filter>'
    : "";
  const filterAttribute = grayscale ? ' filter="url(#filter)"' : "";

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ` +
    `width="${width}" height="${height}" viewBox="0 0 ${photo.width} ${photo.height}" ` +
    `preserveAspectRatio="xMidYMid slice">${filter}` +
    `<image xlink:href="${photo.data}" width="${photo.width}" height="${photo.height}"${filterAttribute} />` +
    `</svg>`;

  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, max-age=86400",
    },
  });
}

// Pick a random photo that suits the requested shape. The original retried
// until it found one, which never ended for tall requests (no portrait photos)
// or the "young" option (no young photos). Narrow the list instead, and fall
// back to every photo if nothing matches.
function pickPhoto(ratio, young) {
  let candidates = photos.filter((p) => {
    const r = p.width / p.height;
    if (young && p.young !== true) return false;
    if (ratio < 0.75 && r > 1) return false;
    if (ratio > 1.25 && r < 1) return false;
    return true;
  });
  if (candidates.length === 0) candidates = photos;
  return candidates[Math.floor(Math.random() * candidates.length)];
}
