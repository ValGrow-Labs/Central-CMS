import sanitizeHtml from "sanitize-html";

const ALLOWED_TAGS = ["p", "h2", "h3", "ul", "ol", "li", "a", "strong", "em", "blockquote"];

/**
 * Removes every link but keeps its text. Used for articles published with no human review, so a
 * link carried over from a press release can't go live; the source credit is added separately.
 */
export function unwrapLinks(html: string): string {
  return html.replace(/<a\b[^>]*>/gi, "").replace(/<\/a\s*>/gi, "");
}

/** Only the article tags we allow; links must be http(s) and open in a new tab without passing the opener. */
export function sanitizeArticleHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: { a: ["href", "rel", "target"] },
    allowedSchemes: ["http", "https"],
    allowedSchemesAppliedToAttributes: ["href"],
    allowProtocolRelative: false,
    disallowedTagsMode: "discard",
    transformTags: {
      a: sanitizeHtml.simpleTransform("a", { rel: "nofollow noopener", target: "_blank" }),
    },
  }).trim();
}
