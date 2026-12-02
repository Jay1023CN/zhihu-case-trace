import React from 'react';
import type { ClaimSpan } from '../types';

interface HighlightedTextProps {
  text: string;
  spans?: ClaimSpan[];
  className?: string;
}

export const HighlightedText: React.FC<HighlightedTextProps> = ({ text, spans, className }) => {
  if (!spans || spans.length === 0) {
    return <span className={className}>{text}</span>;
  }

  const sorted = [...spans]
    .filter((s) => s.start >= 0 && s.end > s.start && s.end <= text.length)
    .sort((a, b) => a.start - b.start);

  const nodes: React.ReactNode[] = [];
  let cursor = 0;

  sorted.forEach((span, idx) => {
    if (span.start < cursor) return;
    if (span.start > cursor) {
      nodes.push(<React.Fragment key={`t-${idx}`}>{text.slice(cursor, span.start)}</React.Fragment>);
    }
    const piece = text.slice(span.start, span.end);
    let markClass = 'bg-[var(--yellow)] text-[#121215] px-1 font-semibold';
    if (span.kind === 'scope') {
      markClass = 'bg-[#e3e0ff] text-[#121215] px-1 font-medium';
    } else if (span.kind === 'qualifier') {
      markClass = 'bg-[#ffc2e3] text-[#121215] px-1 font-semibold';
    }
    nodes.push(
      <mark key={`m-${idx}`} className={markClass}>
        {piece}
      </mark>
    );
    cursor = span.end;
  });

  if (cursor < text.length) {
    nodes.push(<React.Fragment key="tail">{text.slice(cursor)}</React.Fragment>);
  }

  return <span className={className}>{nodes}</span>;
};
