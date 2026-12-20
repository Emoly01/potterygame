/** The crow, with something to say. */
export function CrowSay({ line, className = '' }: { line: string; className?: string }) {
  return (
    <figure className={`crow-say ${className}`}>
      <svg className="crow" viewBox="0 0 64 48" aria-hidden="true">
        <path d="M4 34c9-1 15-6 19-13 3-6 9-11 17-11 5 0 8 2 9 5l9 1-8 3c1 8-3 15-12 18l4 9h-3l-4-8-4 1 3 7h-3l-3-6C19 40 10 39 4 34z" />
        <circle cx="45" cy="14" r="1.6" className="crow-eye" />
      </svg>
      <blockquote className="bubble" aria-live="polite">
        {line}
      </blockquote>
    </figure>
  );
}
