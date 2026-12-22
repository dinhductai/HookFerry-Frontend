/*
 * Webhook bodies are untrusted: a small one can ask for a huge indentation. Past these limits only the raw text is
 * offered.
 */
const MAX_LENGTH = 1_048_576;
const MAX_DEPTH = 32;

/** A JSON string, a structural character, or a number or literal. */
const TOKEN = /"(?:[^"\\]+|\\.)*"|[{}[\],:]|[^\s{}[\],:"]+/g;

/**
 * A JSON object or array re-indented for reading, or null for anything else. Only the white space between tokens
 * changes: unlike `JSON.stringify(JSON.parse(text))`, large numbers, escapes and duplicate keys stay as received.
 */
export function formatJson(text: string): string | null {
  if (text.length > MAX_LENGTH || !/^\s*[{[]/.test(text)) {
    return null;
  }
  try {
    JSON.parse(text);
  } catch {
    return null;
  }
  const parts: string[] = [];
  let depth = 0;
  let previous = "";
  const newLine = () => {
    parts.push("\n", "  ".repeat(depth));
  };
  for (const [token] of text.matchAll(TOKEN)) {
    const opened = previous === "{" || previous === "[";
    if (token === "}" || token === "]") {
      depth -= 1;
      if (!opened) {
        newLine();
      }
    } else if (opened || previous === ",") {
      newLine();
    }
    parts.push(token === ":" ? ": " : token);
    if (token === "{" || token === "[") {
      depth += 1;
      if (depth > MAX_DEPTH) {
        return null;
      }
    }
    previous = token;
  }
  return parts.join("");
}
