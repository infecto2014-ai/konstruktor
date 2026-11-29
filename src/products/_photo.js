/** Чистые WebP лежат рядом с приложением, включая размещение под /konstruktor/. */
export function photo(name, [x, y, w, h], color = '#ffffff', flip = false) {
  const href = new URL('../../assets/products/' + name + '.webp', import.meta.url).href;
  const rgb = /^#[0-9a-f]{6}$/i.test(color) ? color.slice(1).toLowerCase() : 'ffffff';
  // Отдельный фильтр для каждого цвета, в том числе если открыты несколько редакторов.
  const id = 'cloth-' + rgb;
  let defs = '';
  if (rgb !== 'ffffff') {
    const channels = ['R', 'G', 'B'].map((key, i) => {
      const target = parseInt(rgb.slice(i * 2, i * 2 + 2), 16) / 255;
      // Светлые складки остаются различимыми в том числе на чёрной ткани.
      const slope = 0.45 + target * 0.75;
      return '<feFunc' + key + ' type="linear" slope="' + slope + '" intercept="' + (target - slope * 0.87) + '"/>';
    }).join('');
    defs = '<defs><filter id="' + id + '" color-interpolation-filters="sRGB"><feComponentTransfer>' + channels + '</feComponentTransfer></filter></defs>';
  }
  const mirror = flip ? ' transform="translate(' + (2 * x + w) + ' 0) scale(-1 1)"' : '';
  const under = defs + '<image href="' + href + '" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" preserveAspectRatio="none"' + mirror + (defs ? ' filter="url(#' + id + ')"' : '') + '/>';
  return { under, over: '' };
}
