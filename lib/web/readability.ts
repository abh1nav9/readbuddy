import { Readability } from "@mozilla/readability";
import { JSDOM } from "jsdom";
import sanitizeHtml from "sanitize-html";

import { env } from "@/lib/env";

interface ParsedArticle {
  title: string;
  contentHtml: string;
}

const decodeResponseBody = async (response: Response, maxBytes: number): Promise<string> => {
  const contentLength = Number(response.headers.get("content-length") ?? "0");
  if (contentLength > maxBytes) {
    throw new Error("Fetched webpage is too large");
  }

  if (!response.body) {
    return response.text();
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }

    total += value.byteLength;
    if (total > maxBytes) {
      throw new Error("Fetched webpage exceeds the size limit");
    }

    chunks.push(value);
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new TextDecoder().decode(merged);
};

const sanitizeArticleHtml = (html: string): string => {
  return sanitizeHtml(html, {
    allowedTags: [
      "article",
      "section",
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "p",
      "blockquote",
      "pre",
      "code",
      "ul",
      "ol",
      "li",
      "a",
      "strong",
      "em",
      "b",
      "i",
      "hr",
      "br",
      "table",
      "thead",
      "tbody",
      "tr",
      "th",
      "td",
      "img",
    ],
    allowedAttributes: {
      a: ["href", "target", "rel"],
      img: ["src", "alt", "title"],
      code: ["class"],
      '*': ["id"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    transformTags: {
      a: sanitizeHtml.simpleTransform("a", {
        target: "_blank",
        rel: "noopener noreferrer",
      }),
    },
    disallowedTagsMode: "discard",
  });
};

export const fetchAndCleanArticle = async (url: string): Promise<ParsedArticle> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), env.urlFetchTimeoutMs);

  try {
    const response = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "user-agent":
          process.env.URL_READER_USER_AGENT ??
          "ReadBuddy/1.0 (+https://localhost) Minimal Reader",
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch webpage (${response.status})`);
    }

    const html = await decodeResponseBody(response, env.maxUrlFetchBytes);
    const dom = new JSDOM(html, { url });
    const reader = new Readability(dom.window.document);
    const article = reader.parse();

    const articleTitle = typeof article?.title === "string" ? article.title.trim() : "";
    const pageTitle = typeof dom.window.document.title === "string" ? dom.window.document.title.trim() : "";
    const rawContent = typeof article?.content === "string" ? article.content.trim() : "";

    if (!rawContent) {
      throw new Error("Could not extract readable content from this URL");
    }

    return {
      title: articleTitle || pageTitle || "Untitled Webpage",
      contentHtml: sanitizeArticleHtml(rawContent),
    };
  } finally {
    clearTimeout(timeout);
  }
};
