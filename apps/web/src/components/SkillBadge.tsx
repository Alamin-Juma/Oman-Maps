import type { SkillStatus } from "@dunialab/mastery";

const STAR = "M32 16l4.7 10.2 11.1 1.3-8.2 7.6 2.2 11-9.8-5.5-9.8 5.5 2.2-11-8.2-7.6 11.1-1.3z";

/** Decoration beside the status in words: empty, started, or full. Never a percentage. */
export function SkillBadge({ status, earned = false }: { status: SkillStatus; earned?: boolean }) {
  return (
    <svg className={`badge ${status}${earned ? " earned" : ""}`} viewBox="0 0 64 64" aria-hidden="true">
      {earned && Array.from({ length: 10 }, (_, i) => (
        <g key={i} transform={`rotate(${i * 36} 32 32)`}><circle className="spark" cx="32" cy="-6" r={i % 2 ? 2.4 : 3.4} /></g>
      ))}
      <circle className="track" cx="32" cy="32" r="27" />
      {status !== "not-started" && <circle className="fill" pathLength={1} cx="32" cy="32" r="27" transform="rotate(-90 32 32)" />}
      <path className="star" d={STAR} />
    </svg>
  );
}
