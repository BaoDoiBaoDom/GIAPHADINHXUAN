import React from 'react';
import { splitHighlightSegments } from '../utils/smartSearch';

interface HighlightedTextProps {
  text: string;
  query: string | string[];
  className?: string;
}

/**
 * Renders accented Vietnamese text with subtle amber highlights matching accent-insensitive tokens.
 */
export const HighlightedText: React.FC<HighlightedTextProps> = ({
  text,
  query,
  className,
}) => {
  const segments = splitHighlightSegments(text, query);
  if (segments.length === 1 && !segments[0].highlight) {
    return <span className={className}>{text}</span>;
  }
  return (
    <span className={className}>
      {segments.map((seg, i) =>
        seg.highlight ? (
          <mark
            key={i}
            className="bg-amber-200/70 text-stone-950 rounded-[3px] px-0.5 font-semibold"
          >
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={i}>{seg.text}</React.Fragment>
        )
      )}
    </span>
  );
};
