/**
 * Input sanitization for all user-supplied data stored in KV/storage.
 *
 * Every value that enters storage passes through these functions.
 * Defense in depth — even if the caller forgets, the route handler sanitizes.
 */

const HTML_TAG_RE = /<[^>]*>/g;
const SCRIPT_RE = /<script[\s\S]*?<\/script>/gi;
const EVENT_HANDLER_RE = /\bon\w+\s*=/gi;
const JAVASCRIPT_URI_RE = /^javascript:/i;
const DATA_URI_RE = /^data:/i;
const PROTOCOL_RELATIVE_RE = /^\/\//;

export function sanitizeString(input: string, maxLength: number = 500): string {
	return input
		.replace(SCRIPT_RE, "")
		.replace(HTML_TAG_RE, "")
		.replace(EVENT_HANDLER_RE, "")
		.trim()
		.slice(0, maxLength);
}

export function sanitizeUrl(input: string, maxLength: number = 2048): string {
	const trimmed = input.trim().slice(0, maxLength);

	if (JAVASCRIPT_URI_RE.test(trimmed)) return "";
	if (DATA_URI_RE.test(trimmed)) return "";
	if (PROTOCOL_RELATIVE_RE.test(trimmed)) return "";

	if (
		!trimmed.startsWith("http://") &&
		!trimmed.startsWith("https://") &&
		!trimmed.startsWith("/")
	) {
		return "";
	}

	return trimmed;
}

export function sanitizeLocale(input: string): string {
	// BCP 47: letters, digits, hyphens only. Max 35 chars.
	const cleaned = input.replace(/[^a-zA-Z0-9-]/g, "").slice(0, 35);
	return cleaned.toLowerCase();
}

export function sanitizeSchemaType(input: string): string {
	const cleaned = input.replace(/[^a-zA-Z0-9]/g, "").slice(0, 50);
	return cleaned || "BlogPosting";
}
