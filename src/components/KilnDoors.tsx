import { useEffect, useState } from 'react';

/** The kiln doors swinging open over the stage: a small dramatic beat. */
export function KilnDoors({ onOpen }: { onOpen?(): void }) {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t = setTimeout(() => {
      setGone(true);
      onOpen?.();
    }, reduced ? 200 : 1700);
    return () => clearTimeout(t);
    // Plays once on mount.
  }, []);
  if (gone) return null;
  return (
    <div className="kiln-doors" aria-hidden="true">
      <div className="kiln-light" />
      <div className="door-half left" />
      <div className="door-half right" />
      <div className="embers">
        {Array.from({ length: 14 }, (_, i) => (
          <span key={i} style={{ '--i': i } as React.CSSProperties} />
        ))}
      </div>
    </div>
  );
}
