import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { CSSProperties, ReactNode } from "react";
import { ArrowLeft, ArrowRight, Sparkles, X } from "lucide-react";

export interface TourStep {
  title: string;
  description: string;
  icon?: ReactNode;
  /** Matches elements with `[data-tour="<target>"]`. Optional. */
  target?: string;
}

type Box = {
  top: number;
  left: number;
  width: number;
  height: number;
};

function findVisibleTarget(target: string): HTMLElement | null {
  const nodes = Array.from(
    document.querySelectorAll<HTMLElement>(`[data-tour="${target}"]`),
  );
  return (
    nodes.find((node) => {
      const rect = node.getBoundingClientRect();
      return (
        rect.width > 0 &&
        rect.height > 0 &&
        rect.right > 0 &&
        rect.bottom > 0 &&
        rect.left < window.innerWidth &&
        rect.top < window.innerHeight
      );
    }) || null
  );
}

export function AppTour({
  steps,
  onClose,
  onStepChange,
}: {
  steps: TourStep[];
  onClose: () => void;
  onStepChange?: (index: number) => void;
}) {
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const step = steps[index];

  const updateBox = useCallback(() => {
    if (!step?.target) {
      setBox(null);
      return;
    }
    const element = findVisibleTarget(step.target);
    if (!element) {
      setBox(null);
      return;
    }
    const rect = element.getBoundingClientRect();
    setBox({
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
    });
  }, [step?.target]);

  useLayoutEffect(() => {
    updateBox();
    const timer = window.setTimeout(updateBox, 180);
    return () => window.clearTimeout(timer);
  }, [updateBox, index]);

  useEffect(() => {
    window.addEventListener("resize", updateBox);
    window.addEventListener("scroll", updateBox, true);
    return () => {
      window.removeEventListener("resize", updateBox);
      window.removeEventListener("scroll", updateBox, true);
    };
  }, [updateBox]);

  useEffect(() => {
    onStepChange?.(index);
  }, [index, onStepChange]);

  const goNext = useCallback(() => {
    if (index >= steps.length - 1) {
      onClose();
      return;
    }
    setIndex((current) => Math.min(steps.length - 1, current + 1));
  }, [index, steps.length, onClose]);

  const goBack = useCallback(() => {
    setIndex((current) => Math.max(0, current - 1));
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        goNext();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        goBack();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [goBack, goNext, onClose]);

  useEffect(() => {
    cardRef.current?.focus();
  }, [index]);

  const cardStyle = useMemo<CSSProperties>(() => {
    const width = Math.min(370, window.innerWidth - 32);
    if (!box) {
      return {
        top: "50%",
        left: "50%",
        transform: "translate(-50%, -50%)",
        width: `${width}px`,
      };
    }
    if (window.innerWidth < 640) {
      const targetNearBottom = box.top > window.innerHeight - 180;
      if (targetNearBottom) {
        return {
          top: "76px",
          left: "16px",
          right: "16px",
          width: "auto",
        };
      }
      return {
        left: "16px",
        right: "16px",
        bottom: "24px",
        width: "auto",
      };
    }

    const padding = 14;
    let left = box.left + box.width / 2 - width / 2;
    let top: number;

    // Sidebar / collapsed nav target: place the card beside it.
    if (box.left < 280 && box.right < 320) {
      left = box.left + box.width + padding;
      top = Math.min(
        Math.max(16, box.top - 24),
        Math.max(16, window.innerHeight - 260),
      );
    } else {
      const spaceBelow = window.innerHeight - (box.top + box.height);
      top =
        spaceBelow >= 250
          ? box.top + box.height + padding
          : Math.max(16, box.top - 230);
    }

    left = Math.max(16, Math.min(window.innerWidth - width - 16, left));
    return {
      top: `${top}px`,
      left: `${left}px`,
      width: `${width}px`,
    };
  }, [box]);

  if (!step) return null;

  const isLast = index === steps.length - 1;

  return (
    <div
      className="fixed inset-0 z-[90]"
      style={{ fontFamily: "'DM Sans', sans-serif" }}
    >
      {box ? (
        <div
          className="pointer-events-none fixed rounded-xl border-2 border-[#b7cf9f] transition-all duration-200"
          style={{
            top: box.top - 6,
            left: box.left - 6,
            width: box.width + 12,
            height: box.height + 12,
            boxShadow: "0 0 0 9999px rgba(18, 35, 28, 0.58)",
            zIndex: 1,
          }}
        />
      ) : (
        <div
          className="fixed inset-0 bg-[#12231c]/60"
          style={{ zIndex: 1 }}
          onClick={onClose}
        />
      )}

      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="app-tour-title"
        tabIndex={-1}
        className="fixed z-[2] bg-card text-foreground rounded-2xl border border-border shadow-2xl p-5 sm:p-6 outline-none"
        style={cardStyle}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-secondary text-primary">
            {step.icon || <Sparkles className="h-5 w-5" />}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Skip tour"
            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground mb-1.5">
          Step {index + 1} of {steps.length}
        </p>
        <h2
          id="app-tour-title"
          className="font-display text-[1.65rem] font-normal leading-tight text-foreground"
        >
          {step.title}
        </h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          {step.description}
        </p>

        <div className="mt-5 flex items-center gap-1.5">
          {steps.map((_, dotIndex) => (
            <button
              key={dotIndex}
              type="button"
              aria-label={`Go to tour step ${dotIndex + 1}`}
              aria-current={dotIndex === index ? "step" : undefined}
              onClick={() => setIndex(dotIndex)}
              className={`h-1.5 rounded-full transition-all ${
                dotIndex === index
                  ? "w-5 bg-primary"
                  : "w-1.5 bg-border hover:bg-muted-foreground/50"
              }`}
            />
          ))}
        </div>

        <div className="mt-5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
          >
            Skip tour
          </button>
          <div className="flex items-center gap-2">
            {index > 0 && (
              <button
                type="button"
                onClick={goBack}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-secondary"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>
            )}
            <button
              type="button"
              onClick={goNext}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              {isLast ? "Get started" : "Next"}
              {!isLast && <ArrowRight className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
