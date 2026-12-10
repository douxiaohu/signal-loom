import { useEffect, useRef } from "react";

import "./CountUp.css";

const prefersReducedMotion = () =>
  typeof window === "undefined" ||
  typeof window.matchMedia !== "function" ||
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

type CountUpProps = {
  to: number;
  from?: number;
  duration?: number;
  className?: string;
};

const countFormatter = new Intl.NumberFormat("zh-CN");

function RollingDigits({
  formatted,
  direction,
}: {
  formatted: string;
  direction: 1 | -1;
}) {
  const chars = formatted.split("");
  const dirClass = direction >= 0 ? "is-up" : "is-down";

  return (
    <span aria-hidden="true" className="count-up-track">
      {chars.map((char, idx) => {
        const rightIndex = chars.length - 1 - idx;
        if (!/^\d$/.test(char)) {
          return (
            <span key={`sep-${rightIndex}-${char}`} className="count-up-sep">
              {char}
            </span>
          );
        }
        return (
          <span key={`slot-${rightIndex}`} className="count-up-slot">
            <span key={char} className={`count-up-digit ${dirClass}`}>
              {char}
            </span>
          </span>
        );
      })}
    </span>
  );
}

export default function CountUp({ to, from, className = "" }: CountUpProps) {
  const prevRef = useRef<number>(from ?? to);
  const direction: 1 | -1 = to >= prevRef.current ? 1 : -1;
  const reduced = prefersReducedMotion();
  const formatted = countFormatter.format(Math.round(to));

  useEffect(() => {
    prevRef.current = to;
  }, [to]);

  if (reduced) {
    return (
      <span className={className ? `count-up ${className}` : "count-up"}>
        {formatted}
      </span>
    );
  }

  return (
    <span
      className={className ? `count-up ${className}` : "count-up"}
      aria-label={formatted}
    >
      <RollingDigits formatted={formatted} direction={direction} />
    </span>
  );
}

export function CountUpPair({
  left,
  right,
}: {
  left: number;
  right: number;
  duration?: number;
}) {
  const prevLeft = useRef(left);
  const prevRight = useRef(right);
  const leftDir: 1 | -1 = left >= prevLeft.current ? 1 : -1;
  const rightDir: 1 | -1 = right >= prevRight.current ? 1 : -1;
  const reduced = prefersReducedMotion();
  const leftStr = countFormatter.format(Math.round(left));
  const rightStr = countFormatter.format(Math.round(right));
  const label = `${leftStr} / ${rightStr}`;

  useEffect(() => {
    prevLeft.current = left;
    prevRight.current = right;
  }, [left, right]);

  if (reduced) {
    return <span className="count-up">{label}</span>;
  }

  return (
    <span className="count-up" aria-label={label}>
      <RollingDigits formatted={leftStr} direction={leftDir} />
      <span className="count-up-sep" aria-hidden="true">
        {" / "}
      </span>
      <RollingDigits formatted={rightStr} direction={rightDir} />
    </span>
  );
}
