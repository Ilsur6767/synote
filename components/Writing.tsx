import s from "./Writing.module.css";

// Штрихи и кончик карандаша проходят одни и те же три строки.
export default function Writing() {
  return (
    <svg
      className={s.writing}
      aria-hidden="true"
      viewBox="0 0 240 120"
      fill="none"
      stroke="currentColor"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <g strokeWidth="1.25" transform="rotate(-7 120 60)">
        <path d="M37 24l125 4-5 80-125-4z" fill="var(--wash)" />
        <path d="M45 16h124v83H45z" fill="var(--sheet)" />
        <path
          d="M59 37h7m-7 19h7m-7 19h7"
          stroke="var(--accent)"
          strokeWidth="3"
        />
        <g strokeWidth="2.1">
          <path
            className={s.first}
            pathLength="1"
            d="M77 37q6-12 5-2t6 0q1-3 6-1t7-2q3 0 2 4t12-1q6-4 9-1t8 0l11-2"
          />
          <path
            className={s.second}
            pathLength="1"
            d="M77 56q8-11 6-2t8 0t11-1q6 4 12 0t8 1q8 4 14-1t16 0"
          />
          <path
            className={s.third}
            pathLength="1"
            d="M77 75q8-9 12-1t15-4q6-7 3 2t11 0l7 1"
          />
        </g>
        <g className={s.pencil}>
          <path d="M0 0l6-14 54-41q5-4 9 2t-1 8L14-4z" fill="var(--sheet)" />
          <path
            d="M6-14l47-36 8 10-47 36-2-6z"
            fill="#c97342"
            stroke="#432310"
          />
          <path d="M12-10l45-35m-1-7 8 10" stroke="#522c13" />
          <path d="M0 0l3-6 4 4z" fill="currentColor" />
        </g>
      </g>
    </svg>
  );
}
