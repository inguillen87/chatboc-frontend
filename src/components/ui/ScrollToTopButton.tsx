import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ||
    document.documentElement.classList.contains("a11y-reduced-motion"));

const ScrollToTopButton = ({ showLabel = false }: { showLabel?: boolean }) => {
  const [visible, setVisible] = useState(false);
  // On a phone the labelled button hides a third of a card: while reading down it shrinks to its arrow,
  // and it opens again as soon as the person scrolls back up. Its name for a screen reader never changes.
  const [readingDown, setReadingDown] = useState(false);

  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const now = window.scrollY;
      setVisible(now > 400);
      if (Math.abs(now - last) > 12) { setReadingDown(now > last); last = now; }
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
    // Scrolling alone leaves a screen reader where it was: move focus to the top too
    // (screen-reader review, TDF).
    const target =
      document.getElementById("main-content") ??
      document.querySelector<HTMLElement>("main") ??
      document.querySelector<HTMLElement>("h1");
    if (target) {
      if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
    }
  };

  return (
    <button
      type="button"
      onClick={scrollToTop}
      aria-label="Volver arriba"
      // While hidden it is not a control: keep it out of the Tab order and the accessibility tree.
      aria-hidden={visible ? undefined : true}
      tabIndex={visible ? undefined : -1}
      className={cn(
        buttonVariants({ variant: "secondary", size: showLabel ? "default" : "icon" }),
        "chatboc-scroll-top min-h-11 min-w-11 gap-2 transition-opacity motion-reduce:transition-none",
        showLabel ? (readingDown ? "px-4 max-sm:w-11 max-sm:rounded-full max-sm:px-0" : "px-4") : "h-11 w-11",
        visible ? "opacity-100" : "pointer-events-none opacity-0"
      )}
      title="Volver arriba"
    >
      <ArrowUp className="h-4 w-4" aria-hidden="true" />
      {showLabel ? <span className={cn(readingDown && "max-sm:hidden")}>Volver arriba</span> : null}
    </button>
  );
};

export default ScrollToTopButton;
