import type { EncodedBytes } from "@hookferry/api-client";

/** The stored bytes: the API sends text as UTF-8 only when that is exactly what was stored, anything else in Base64. */
export function bytesOf({ encoding, data }: EncodedBytes): Uint8Array<ArrayBuffer> {
  return encoding === "utf-8"
    ? new TextEncoder().encode(data)
    : Uint8Array.from(atob(data), (character) => character.charCodeAt(0));
}

/** Saves the stored bytes as a file. The type is always binary, so the browser never opens untrusted content. */
export function downloadBytes(bytes: EncodedBytes, fileName: string) {
  const url = URL.createObjectURL(new Blob([bytesOf(bytes)], { type: "application/octet-stream" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // After the click has started the download.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 0);
}
