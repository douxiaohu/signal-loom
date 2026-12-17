import type { SiteSettings } from "./site";

function meta(key: string, content: string, property = false) {
  const attribute = property ? "property" : "name";
  let node = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  if (!node) {
    node = document.createElement("meta");
    node.setAttribute(attribute, key);
    document.head.appendChild(node);
  }
  node.content = content;
}

function canonical(href: string) {
  let node = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!node) {
    node = document.createElement("link");
    node.rel = "canonical";
    document.head.appendChild(node);
  }
  node.href = href;
}

export function updateArticleSEO(site: SiteSettings, message: {
  id: number;
  title: string;
  description: string;
  datePublished: string;
  source: string;
  image?: string;
}) {
  const base = site.base_url || window.location.origin;
  const url = new URL(`/message/${message.id}`, base).href;
  document.title = `${message.title} · ${message.source} · ${site.name}`;
  meta("description", message.description);
  meta("robots", "index,follow");
  meta("og:title", document.title, true);
  meta("og:description", message.description, true);
  meta("og:type", "article", true);
  meta("og:url", url, true);
  meta("og:site_name", site.name, true);
  if (message.image) meta("og:image", new URL(message.image, base).href, true);
  canonical(url);
  const node = document.createElement("script");
  node.id = "site-structured-data";
  node.type = "application/ld+json";
  node.textContent = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Article",
    headline: message.title,
    description: message.description,
    datePublished: message.datePublished,
    url,
    author: { "@type": "Organization", name: message.source },
  });
  document.getElementById(node.id)?.remove();
  document.head.appendChild(node);
}
