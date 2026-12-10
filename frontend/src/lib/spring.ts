import { useEffect, useRef } from "react";

export function useSpringIndicator<T extends HTMLElement>(
  key: string,
  selector: string,
  vertical = false,
) {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const c = ref.current;
    const ind = c?.querySelector<HTMLElement>(".de-pill");
    if (!c || !ind) return;
    const s = ind.style;

    const sync = (snap: boolean) => {
      const el = c.querySelector<HTMLElement>(selector);
      const sz = el ? (vertical ? el.offsetHeight : el.offsetWidth) : 0;
      if (!el || !sz) {
        s.opacity = "0";
        return;
      }
      const noAnim = snap || !s.opacity;
      s.transition = noAnim ? "none" : "";
      s.opacity = "1";
      s.transform = vertical
        ? `translate3d(0,${el.offsetTop}px,0)`
        : `translate3d(${el.offsetLeft}px,0,0)`;
      s[vertical ? "height" : "width"] = `${sz}px`;
      if (noAnim) {
        void ind.offsetWidth;
        s.transition = "";
      }
    };

    const raf = requestAnimationFrame(() => sync(false));
    const onResize = () => sync(true);
    addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", onResize);
    };
  }, [key, selector, vertical]);

  return ref;
}
