/**
 * Limits for untrusted HWPX input (docs/SECURITY.md: ZIP bomb, path traversal, XML entity attacks).
 * Values are deliberately generous for real documents and far below what would exhaust memory.
 */
export const MAX_INPUT_BYTES = 100 * 1024 * 1024;
export const MAX_ENTRIES = 5000;
export const MAX_ENTRY_BYTES = 200 * 1024 * 1024;
export const MAX_TOTAL_BYTES = 500 * 1024 * 1024;
/** An entry that expands more than this many times its compressed size is treated as a ZIP bomb… */
export const MAX_COMPRESSION_RATIO = 200;
/** …once it is larger than this (small, highly repetitive XML legitimately compresses very well). */
export const RATIO_CHECK_MIN_BYTES = 10 * 1024 * 1024;
/** XML parts above this size are refused before parsing. */
export const MAX_XML_BYTES = 64 * 1024 * 1024;
