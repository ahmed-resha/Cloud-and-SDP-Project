import { Fragment, type ReactNode } from "react";
import { isSafeHttpUrl, isSafeMediaUrl } from "../utils/formatters";

interface MarkdownRendererProps {
  markdown: string;
}

function isSafeLinkTarget(url: string): boolean {
  if (url.startsWith("/") && !url.startsWith("//")) return true;
  if (url.startsWith("mailto:")) return true;
  return isSafeHttpUrl(url);
}

function renderInline(text: string): ReactNode[] {
  const tokens = text.split(
    /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`|\[[^\]]+\]\((?:[^()\s]+|\([^()\s]*\))+\))/g
  );
  return tokens.map((token, idx) => {
    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[var(--fg)]">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith("*") && token.endsWith("*") && token.length > 2) {
      return (
        <em key={idx} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      return (
        <code
          key={idx}
          className="font-mono text-[0.875em] px-1.5 py-0.5 rounded bg-[var(--surface-muted)] border border-[var(--border)]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    const linkMatch = /^\[([^\]]+)\]\((.+)\)$/.exec(token);
    if (linkMatch && isSafeLinkTarget(linkMatch[2])) {
      const external = linkMatch[2].startsWith("http");
      return (
        <a
          key={idx}
          href={linkMatch[2]}
          target={external ? "_blank" : undefined}
          rel={external ? "noopener noreferrer" : undefined}
          className="text-[var(--accent)] font-medium underline underline-offset-2 hover:opacity-80"
        >
          {linkMatch[1]}
        </a>
      );
    }
    return <Fragment key={idx}>{token}</Fragment>;
  });
}

export function MarkdownRenderer({ markdown }: MarkdownRendererProps) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let listBuffer: { ordered: boolean; items: string[] } | null = null;
  let quoteBuffer: string[] | null = null;
  let codeBuffer: string[] | null = null;

  function flushList(keyBase: number) {
    if (!listBuffer) return;
    const Tag = listBuffer.ordered ? "ol" : "ul";
    blocks.push(
      <Tag
        key={`list-${keyBase}`}
        className={`my-4 pl-6 space-y-1.5 ${listBuffer.ordered ? "list-decimal" : "list-disc"}`}
      >
        {listBuffer.items.map((item, idx) => (
          <li key={idx} className="text-[var(--fg)] leading-relaxed">
            {renderInline(item)}
          </li>
        ))}
      </Tag>
    );
    listBuffer = null;
  }

  function flushQuote(keyBase: number) {
    if (!quoteBuffer) return;
    blocks.push(
      <blockquote
        key={`quote-${keyBase}`}
        className="my-5 border-l-4 border-[var(--primary)] bg-[var(--surface-muted)] px-4 py-3 rounded-r-xl italic text-[var(--fg-muted)] space-y-1"
      >
        {quoteBuffer.map((qLine, idx) => (
          <p key={idx}>{renderInline(qLine)}</p>
        ))}
      </blockquote>
    );
    quoteBuffer = null;
  }

  function flushCode(keyBase: number) {
    if (codeBuffer === null) return;
    blocks.push(
      <pre
        key={`code-${keyBase}`}
        className="my-4 p-4 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] overflow-x-auto font-mono text-xs sm:text-sm"
      >
        <code>{codeBuffer.join("\n")}</code>
      </pre>
    );
    codeBuffer = null;
  }

  lines.forEach((rawLine, index) => {
    const line = rawLine.trimEnd();

    if (line.startsWith("```")) {
      flushList(index);
      flushQuote(index);
      if (codeBuffer === null) {
        codeBuffer = [];
      } else {
        flushCode(index);
      }
      return;
    }

    if (codeBuffer !== null) {
      codeBuffer.push(rawLine);
      return;
    }

    if (!line.trim()) {
      flushList(index);
      flushQuote(index);
      return;
    }

    const imageMatch = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(line.trim());
    if (imageMatch && isSafeMediaUrl(imageMatch[2])) {
      flushList(index);
      flushQuote(index);
      blocks.push(
        <figure key={`img-${index}`} className="my-6 overflow-hidden rounded-xl border border-[var(--border)]">
          <img
            src={imageMatch[2]}
            alt={imageMatch[1] || "Article illustration"}
            loading="lazy"
            decoding="async"
            className="w-full h-auto object-cover"
          />
          {imageMatch[1] ? (
            <figcaption className="px-4 py-2 text-xs text-[var(--fg-muted)] bg-[var(--surface-muted)]">
              {imageMatch[1]}
            </figcaption>
          ) : null}
        </figure>
      );
      return;
    }

    if (line.startsWith("### ")) {
      flushList(index);
      flushQuote(index);
      blocks.push(
        <h4 key={index} className="font-display text-lg font-bold mt-6 mb-2 text-[var(--fg)]">
          {renderInline(line.slice(4))}
        </h4>
      );
      return;
    }

    if (line.startsWith("## ")) {
      flushList(index);
      flushQuote(index);
      blocks.push(
        <h3 key={index} className="font-display text-xl sm:text-2xl font-bold mt-7 mb-3 text-[var(--fg)]">
          {renderInline(line.slice(3))}
        </h3>
      );
      return;
    }

    if (line.startsWith("# ")) {
      flushList(index);
      flushQuote(index);
      blocks.push(
        <h2 key={index} className="font-display text-2xl sm:text-3xl font-bold mt-6 mb-3 text-[var(--fg)]">
          {renderInline(line.slice(2))}
        </h2>
      );
      return;
    }

    if (line.startsWith("> ")) {
      flushList(index);
      if (!quoteBuffer) quoteBuffer = [];
      quoteBuffer.push(line.slice(2));
      return;
    }

    const unorderedMatch = /^[-*]\s+(.+)$/.exec(line);
    if (unorderedMatch) {
      flushQuote(index);
      if (!listBuffer || listBuffer.ordered) {
        flushList(index);
        listBuffer = { ordered: false, items: [] };
      }
      listBuffer.items.push(unorderedMatch[1]);
      return;
    }

    const orderedMatch = /^\d+\.\s+(.+)$/.exec(line);
    if (orderedMatch) {
      flushQuote(index);
      if (!listBuffer || !listBuffer.ordered) {
        flushList(index);
        listBuffer = { ordered: true, items: [] };
      }
      listBuffer.items.push(orderedMatch[1]);
      return;
    }

    flushList(index);
    flushQuote(index);
    blocks.push(
      <p key={index} className="my-3 text-[var(--fg)] leading-relaxed">
        {renderInline(line)}
      </p>
    );
  });

  flushList(lines.length);
  flushQuote(lines.length);
  flushCode(lines.length);

  return <div className="text-base">{blocks}</div>;
}
