import type { EncodedBytes, HeaderLine } from "@hookferry/api-client";
import {
  Button,
  CodeBlock,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@hookferry/ui";
import { useMemo, useState, type ReactNode } from "react";
import { downloadBytes } from "./download";
import { formatByteCount } from "./format";
import { formatJson } from "./formatJson";

/** A raw value the API returns as is, such as a run kind or a reason code: monospace, small, never translated. */
export function Chip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-5 items-center rounded-sm bg-muted px-1.5 font-mono text-[11px] font-medium tracking-wide text-muted-foreground">
      {children}
    </span>
  );
}

/** "None" for screen readers where the screen shows only a dash. */
export function Dash({ label }: { label: string }) {
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="sr-only">{label}</span>
    </>
  );
}

/**
 * Header lines exactly as the API returns them: in the order received, one row per line, so duplicates stay visible.
 * Sensitive values arrive already masked (`***`, `Bearer ***`); once the operator reveals them (M1-7), the unmasked
 * lines are passed in instead. Either way every value is rendered as text.
 */
export function HeaderTable({ lines, caption }: { lines: readonly HeaderLine[]; caption: string }) {
  if (lines.length === 0) {
    return <p className="px-3 py-2 text-sm text-muted-foreground">No headers.</p>;
  }
  return (
    <Table className="text-[13px]">
      <TableCaption className="sr-only">{caption}</TableCaption>
      <TableHeader className="max-sm:hidden">
        <TableRow className="hover:bg-transparent">
          <TableHead
            scope="col"
            className="h-9 w-[28%] bg-subtle px-3 text-xs text-muted-foreground"
          >
            Name
          </TableHead>
          <TableHead scope="col" className="h-9 bg-subtle px-3 text-xs text-muted-foreground">
            Value
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {lines.map((line, index) => (
          // Lines have no identity of their own and never change order, so their position is their key.
          <TableRow
            key={index}
            className="hover:bg-transparent max-sm:block max-sm:px-3 max-sm:py-1.5"
          >
            <TableCell className="px-3 py-1.5 align-top font-mono whitespace-normal text-muted-foreground [overflow-wrap:anywhere] max-sm:block max-sm:p-0">
              {line.name}
            </TableCell>
            <TableCell className="px-3 py-1.5 align-top font-mono whitespace-normal [overflow-wrap:anywhere] max-sm:block max-sm:p-0">
              {line.value}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

type BytesViewProps = {
  bytes: EncodedBytes;
  /** What the bytes are, for the viewer's name and Copy: "request body". */
  label: string;
  /** Facts before the encoding, such as "first 16 KiB" for a response excerpt. */
  prefix?: ReactNode;
  contentType?: string | null;
  /** For a whole body: the name to download it as, without its extension. */
  fileName?: string;
};

/**
 * Stored bytes as the API encodes them, always as text: UTF-8 text exactly as received, or the Base64 text itself,
 * labelled with the number of bytes it stands for. Nothing is decoded, rendered or masked. With `fileName`, JSON can
 * also be shown indented, and the stored bytes downloaded.
 */
export function BytesView({ bytes, label, prefix, contentType, fileName }: BytesViewProps) {
  const [formatted, setFormatted] = useState(false);
  const isText = bytes.encoding === "utf-8";
  const json = useMemo(
    () => (fileName !== undefined && isText ? formatJson(bytes.data) : null),
    [fileName, isText, bytes.data],
  );
  if (bytes.size === 0) {
    return (
      <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        {prefix}
        Empty: 0 bytes.
      </p>
    );
  }
  const showFormatted = formatted && json !== null;
  return (
    <CodeBlock
      text={showFormatted ? json : bytes.data}
      label={label}
      meta={
        <>
          {prefix}
          <Chip>{isText ? "UTF-8 text" : "Base64"}</Chip>
          <span className="tabular-nums">
            {formatByteCount(bytes.size)}
            {isText ? "" : " stored"}
          </span>
          {contentType && <span className="font-mono">{contentType}</span>}
          <span>
            {showFormatted
              ? "indented for reading · not masked"
              : isText
                ? "shown exactly as stored · not masked"
                : "not decoded or rendered"}
          </span>
        </>
      }
      actions={
        fileName !== undefined && (
          <>
            {json !== null && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                aria-pressed={formatted}
                onClick={() => {
                  setFormatted(!formatted);
                }}
                className="text-muted-foreground aria-pressed:bg-muted aria-pressed:text-foreground"
              >
                Formatted
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => {
                downloadBytes(
                  bytes,
                  `${fileName}.${json !== null ? "json" : isText ? "txt" : "bin"}`,
                );
              }}
              className="text-muted-foreground"
            >
              Download
            </Button>
          </>
        )
      }
    />
  );
}
