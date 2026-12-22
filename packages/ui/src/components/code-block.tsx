import { memo, useState, type ReactNode } from "react";
import { Button } from "./button";
import { CopyButton } from "./copy-button";
import { Icon } from "./icon";

/** How many characters a code block shows before the user asks for all of them: 64 Ki. */
const PREVIEW_LENGTH = 65_536;

type CodeBlockProps = {
  /** The text to show, exactly. It is rendered as a text node: never parsed, decoded or interpreted as HTML. */
  text: string;
  /** What the text is, for the scrollable region's name and the copy button: "request body". */
  label: string;
  /** Facts shown in the bar before the tools, such as the encoding and the size. */
  meta?: ReactNode;
  /** More tools, before "Wrap lines" and Copy. */
  actions?: ReactNode;
  /** Characters shown until "Show all"; longer text says so, and Copy always copies all of it. */
  previewLength?: number;
};

const count = new Intl.NumberFormat("en-US");

/**
 * A read-only, text-only viewer for untrusted content such as webhook bodies: a `<pre>` with line wrapping on by
 * default, a copy button, and an explicit "showing the first N of M characters" notice for very long text. Nothing is
 * ever cut silently. Memoised, so a parent that re-renders with the same text (polling) does not re-render it.
 */
export const CodeBlock = memo(function CodeBlock({
  text,
  label,
  meta,
  actions,
  previewLength = PREVIEW_LENGTH,
}: CodeBlockProps) {
  const [wrap, setWrap] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const partial = !showAll && text.length > previewLength;
  const shown = partial ? text.slice(0, previewLength) : text;

  return (
    <div data-slot="code-block" className="overflow-hidden rounded-lg border bg-card">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b bg-subtle py-1 pr-1 pl-3 text-xs text-muted-foreground">
        {meta}
        <span className="ml-auto flex items-center gap-1">
          {actions}
          <Button
            type="button"
            variant="ghost"
            size="xs"
            aria-pressed={wrap}
            onClick={() => {
              setWrap((previous) => !previous);
            }}
            className="text-muted-foreground aria-pressed:bg-muted aria-pressed:text-foreground"
          >
            Wrap lines
          </Button>
          <CopyButton value={text} label={label}>
            {partial ? "Copy all" : "Copy"}
          </CopyButton>
        </span>
      </div>
      {/* Focusable, so keyboard users can scroll it. */}
      <div role="region" aria-label={label} tabIndex={0} className="max-h-[420px] overflow-auto">
        <pre
          className={
            wrap
              ? "p-3 font-mono text-[13px] leading-[1.55] break-words whitespace-pre-wrap [overflow-wrap:anywhere]"
              : "w-max min-w-full p-3 font-mono text-[13px] leading-[1.55] whitespace-pre"
          }
        >
          {shown}
        </pre>
      </div>
      {partial && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t bg-subtle px-3 py-2 text-xs text-muted-foreground">
          <Icon name="warning" className="size-3.5 text-warning" />
          <span>
            Showing the first {count.format(previewLength)} of {count.format(text.length)}{" "}
            characters.
          </span>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => {
              setShowAll(true);
            }}
          >
            Show all {count.format(text.length)} characters
          </Button>
        </div>
      )}
    </div>
  );
});
