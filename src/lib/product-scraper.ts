export interface ScrapedProduct {
  title: string | null;
  price: number | null;
  image_url: string | null;
  store_name: string | null;
  blocked: boolean;
}

function isSafeHttpUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.endsWith('.local')
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function detectStoreName(hostname: string): string {
  const h = hostname.toLowerCase().replace(/^www\./, '');
  if (h.includes('mercadolivre') || h.includes('mercadolibre')) return 'Mercado Livre';
  if (h.includes('amazon.')) return 'Amazon';
  if (h.includes('magazineluiza') || h.includes('magalu')) return 'Magalu';
  if (h.includes('shopee')) return 'Shopee';
  if (h.includes('kabum')) return 'KaBuM!';
  if (h.includes('casasbahia')) return 'Casas Bahia';
  if (h.includes('americanas')) return 'Americanas';
  if (h.includes('aliexpress')) return 'AliExpress';
  if (h.includes('carrefour')) return 'Carrefour';
  if (h.includes('fastshop')) return 'Fast Shop';
  const main = h.split('.')[0];
  return main ? main.charAt(0).toUpperCase() + main.slice(1) : h;
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parsePriceValue(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? Math.round(raw * 100) / 100 : null;
  }
  if (typeof raw !== 'string') return null;
  let cleaned = raw.replace(/[^\d.,]/g, '').trim();
  if (!cleaned) return null;

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  if (hasComma && hasDot) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = cleaned.split(',');
    if (parts[parts.length - 1].length <= 2) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasDot) {
    const parts = cleaned.split('.');
    if (parts.length > 2 || parts[parts.length - 1].length === 3) {
      cleaned = cleaned.replace(/\./g, '');
    }
  }

  const num = parseFloat(cleaned);
  return Number.isFinite(num) && num > 0 ? Math.round(num * 100) / 100 : null;
}

function extractMeta(html: string, keys: string[]): string | null {
  const metaTags = html.match(/<meta\b[^>]*>/gi) || [];
  for (const tag of metaTags) {
    const propMatch = tag.match(/(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i);
    const contentMatch = tag.match(/content\s*=\s*["']([^"']+)["']/i);
    if (!propMatch || !contentMatch) continue;
    const key = propMatch[1].toLowerCase().trim();
    if (keys.includes(key)) {
      const val = decodeHtmlEntities(contentMatch[1]);
      if (val) return val;
    }
  }
  return null;
}

function findProductJsonLd(node: unknown): {
  name?: string;
  image?: string;
  price?: number;
} | null {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findProductJsonLd(item);
      if (found) return found;
    }
    return null;
  }

  const obj = node as Record<string, unknown>;
  const rawType = obj['@type'];
  const types = Array.isArray(rawType) ? rawType : [rawType];
  const isProduct = types.some(
    (t) => typeof t === 'string' && t.toLowerCase().includes('product')
  );

  if (isProduct) {
    const name = typeof obj.name === 'string' ? decodeHtmlEntities(obj.name) : undefined;
    let image: string | undefined;
    if (typeof obj.image === 'string') {
      image = obj.image;
    } else if (Array.isArray(obj.image) && typeof obj.image[0] === 'string') {
      image = obj.image[0];
    } else if (
      obj.image &&
      typeof obj.image === 'object' &&
      typeof (obj.image as Record<string, unknown>).url === 'string'
    ) {
      image = (obj.image as Record<string, unknown>).url as string;
    }

    let price: number | undefined;
    const offers = obj.offers;
    const offerList = Array.isArray(offers) ? offers : offers ? [offers] : [];
    for (const o of offerList) {
      if (!o || typeof o !== 'object') continue;
      const offer = o as Record<string, unknown>;
      const p =
        parsePriceValue(offer.price) ??
        parsePriceValue(offer.lowPrice) ??
        parsePriceValue(offer.highPrice);
      if (p !== null) {
        price = p;
        break;
      }
    }

    if (name || image || price !== undefined) {
      return { name, image, price };
    }
  }

  if (obj['@graph']) {
    const fromGraph = findProductJsonLd(obj['@graph']);
    if (fromGraph) return fromGraph;
  }

  return null;
}

function extractFromJsonLd(html: string) {
  const scripts =
    html.match(/<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi) ||
    [];
  for (const script of scripts) {
    const inner = script
      .replace(/^<script[^>]*>/i, '')
      .replace(/<\/script>$/i, '')
      .trim();
    if (!inner) continue;
    try {
      const parsed = JSON.parse(inner);
      const product = findProductJsonLd(parsed);
      if (product) return product;
    } catch {
      // ignore malformed JSON-LD blocks
    }
  }
  return null;
}

async function tryMercadoLivreApi(url: URL): Promise<Partial<ScrapedProduct> | null> {
  const itemMatch = url.pathname.match(/\/(MLB-?\d{6,})/i);
  if (!itemMatch) return null;
  const mlId = itemMatch[1].replace('-', '').toUpperCase();

  try {
    const res = await fetch(`https://api.mercadolibre.com/items/${mlId}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const data = await res.json();
      const title = typeof data?.title === 'string' ? data.title : null;
      const price = parsePriceValue(data?.price);
      const pic =
        data?.pictures?.[0]?.secure_url ||
        data?.pictures?.[0]?.url ||
        (typeof data?.thumbnail === 'string'
          ? data.thumbnail.replace(/^http:\/\//, 'https://').replace('-I.jpg', '-O.jpg')
          : null);
      if (title || price) {
        return {
          title,
          price,
          image_url: pic || null,
          store_name: 'Mercado Livre',
        };
      }
    }
  } catch {
    // fallback to HTML parsing
  }
  return null;
}

export async function scrapeProductFromUrl(rawUrl: string): Promise<ScrapedProduct> {
  const url = isSafeHttpUrl(rawUrl);
  if (!url) {
    return {
      title: null,
      price: null,
      image_url: null,
      store_name: null,
      blocked: false,
    };
  }

  const storeName = detectStoreName(url.hostname);

  if (
    url.hostname.includes('mercadolivre') ||
    url.hostname.includes('mercadolibre')
  ) {
    const fromMlApi = await tryMercadoLivreApi(url);
    if (fromMlApi && (fromMlApi.title || fromMlApi.price !== null)) {
      return {
        title: fromMlApi.title ?? null,
        price: fromMlApi.price ?? null,
        image_url: fromMlApi.image_url ?? null,
        store_name: 'Mercado Livre',
        blocked: false,
      };
    }
  }

  try {
    const res = await fetch(url.toString(), {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(8000),
    });

    if (res.status === 403 || res.status === 429) {
      return {
        title: null,
        price: null,
        image_url: null,
        store_name: storeName,
        blocked: true,
      };
    }

    if (!res.ok) {
      return {
        title: null,
        price: null,
        image_url: null,
        store_name: storeName,
        blocked: false,
      };
    }

    const html = await res.text();
    const lower = html.toLowerCase();
    const finalUrl = res.url ? new URL(res.url) : url;
    const finalHost = finalUrl.hostname.toLowerCase();
    const resolvedStoreName = detectStoreName(finalHost);

    if (
      finalUrl.pathname.includes('account-verification') ||
      lower.includes('suspicious-traffic-frontend') ||
      lower.includes('cf-chl-bypass') ||
      lower.includes('g-recaptcha') ||
      lower.includes('hcaptcha') ||
      (lower.includes('captcha') && html.length < 20000)
    ) {
      return {
        title: null,
        price: null,
        image_url: null,
        store_name: resolvedStoreName,
        blocked: true,
      };
    }

    if (finalHost.includes('mercadolivre') || finalHost.includes('mercadolibre')) {
      const fromFinalMlApi = await tryMercadoLivreApi(finalUrl);
      if (fromFinalMlApi && (fromFinalMlApi.title || fromFinalMlApi.price !== null)) {
        return {
          title: fromFinalMlApi.title ?? null,
          price: fromFinalMlApi.price ?? null,
          image_url: fromFinalMlApi.image_url ?? null,
          store_name: 'Mercado Livre',
          blocked: false,
        };
      }
    }

    const jsonLd = extractFromJsonLd(html);

    const titleTagMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const pageTitle = titleTagMatch ? decodeHtmlEntities(titleTagMatch[1]) : null;
    const ogTitle = extractMeta(html, ['og:title', 'twitter:title']);
    const rawTitle = jsonLd?.name || ogTitle || pageTitle || null;
    const title =
      rawTitle && rawTitle.trim().toLowerCase() === resolvedStoreName.toLowerCase()
        ? null
        : rawTitle;

    const ogImage = extractMeta(html, ['og:image', 'og:image:secure_url', 'twitter:image', 'image']);
    let imageUrl = jsonLd?.image || ogImage || null;
    if (!imageUrl) {
      const pdpImg = html.match(
        /<img[^>]+(?:ui-pdp-image|landingImage|a-dynamic-image)[^>]+(?:data-old-hires|src)=["']([^"']+)["']/i
      );
      if (pdpImg?.[1]) imageUrl = pdpImg[1];
    }
    if (imageUrl) {
      imageUrl = decodeHtmlEntities(imageUrl);
      if (imageUrl.startsWith('//')) {
        imageUrl = `https:${imageUrl}`;
      } else if (imageUrl.startsWith('/')) {
        imageUrl = `${finalUrl.origin}${imageUrl}`;
      } else if (imageUrl.startsWith('http://')) {
        imageUrl = imageUrl.replace(/^http:\/\//i, 'https://');
      }
    }

    let price: number | null = jsonLd?.price ?? null;
    if (price === null) {
      const metaPrice = extractMeta(html, [
        'product:price:amount',
        'og:price:amount',
        'price',
        'twitter:data1',
      ]);
      price = parsePriceValue(metaPrice);
    }

    // Store-specific DOM fallback (Mercado Livre & Amazon price markup)
    if (price === null) {
      const mlFrac = html.match(/class=["'][^"']*andes-money-amount__fraction[^"']*["'][^>]*>([\d.]+)</i);
      const mlCents = html.match(/class=["'][^"']*andes-money-amount__cents[^"']*["'][^>]*>(\d{1,2})</i);
      if (mlFrac) {
        const composed = mlCents ? `${mlFrac[1]},${mlCents[1]}` : mlFrac[1];
        price = parsePriceValue(composed);
      }
    }
    if (price === null) {
      const amzWhole = html.match(/class=["'][^"']*a-price-whole[^"']*["'][^>]*>([\d.]+)/i);
      const amzFrac = html.match(/class=["'][^"']*a-price-fraction[^"']*["'][^>]*>(\d{2})/i);
      if (amzWhole) {
        const composed = amzFrac ? `${amzWhole[1]},${amzFrac[1]}` : amzWhole[1];
        price = parsePriceValue(composed);
      }
    }

    return {
      title,
      price,
      image_url: imageUrl,
      store_name: resolvedStoreName,
      blocked: false,
    };
  } catch {
    return {
      title: null,
      price: null,
      image_url: null,
      store_name: storeName,
      blocked: false,
    };
  }
}
