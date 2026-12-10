import type { MouseEvent, ReactNode } from "react";

import "./ClickSpark.css";

type ClickSparkProps = {
  children?: ReactNode;
  sparkCount?: number;
  duration?: number;
};

export default function ClickSpark({
  children,
  sparkCount = 8,
  duration = 420,
}: ClickSparkProps) {
  function onClick(e: MouseEvent<HTMLDivElement>) {
    const burst = document.createElement("div");
    burst.className = "click-spark-burst";
    burst.style.left = `${e.clientX}px`;
    burst.style.top = `${e.clientY}px`;
    for (let i = 0; i < sparkCount; i += 1) {
      const ray = document.createElement("i");
      ray.style.setProperty("--a", `${(360 * i) / sparkCount}deg`);
      burst.append(ray);
    }
    document.body.append(burst);
    setTimeout(() => burst.remove(), duration + 40);
  }

  return (
    <div className="click-spark" onClick={onClick}>
      {children}
    </div>
  );
}
