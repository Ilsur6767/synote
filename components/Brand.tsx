import { useEffect, useState, type CSSProperties } from "react";
import s from "./Brand.module.css";

export default function Brand() {
  const [finished, setFinished] = useState(false);
  const finish = () => setFinished(true);

  // Первый ввод открывает редактор сразу. При переключении экранов шапка остаётся на месте.
  useEffect(() => {
    if (finished) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setFinished(true);
      return;
    }
    const skip = () => setFinished(true);
    window.addEventListener("keydown", skip);
    window.addEventListener("focusin", skip);
    window.addEventListener("dragenter", skip);
    return () => {
      window.removeEventListener("keydown", skip);
      window.removeEventListener("focusin", skip);
      window.removeEventListener("dragenter", skip);
    };
  }, [finished]);

  return (
    <>
      {!finished && (
        <button
          type="button"
          className={s.curtain}
          aria-label="Пропустить заставку"
          tabIndex={-1}
          onClick={finish}
          onAnimationEnd={finish}
        />
      )}
      <div
        className={s.brand}
        data-playing={!finished}
        role="img"
        aria-label="Synote"
      >
        <div className={s.ribbon}>
          <svg viewBox="0 0 42 56" aria-hidden="true">
            {/* Полотно выходит из нижнего сгиба, под буквами остаётся узкий росчерк. */}
            <path
              className={s.tail}
              fill="var(--accent)"
              d="M1 42 C19 57 47 63 84 62 C130 61 171 43 213 62 C159 51 134 72 77 72 Q29 73 1 56Z"
            />
            <path
              className={s.top}
              fill="currentColor"
              d="M40 1 4 16v14l36-15z"
            />
            <path
              className={s.bottom}
              fill="currentColor"
              d="M36 27 1 42v14l35-15z"
            />
            <path
              className={s.fold}
              fill="var(--fold)"
              d="M4 16 36 27v14L4 30z"
            />
          </svg>
        </div>
        <span className={s.word} aria-hidden="true">
          {Array.from("Synote", (letter, index) => (
            <span key={letter} style={{ "--i": index } as CSSProperties}>
              {letter}
            </span>
          ))}
        </span>
      </div>
    </>
  );
}
