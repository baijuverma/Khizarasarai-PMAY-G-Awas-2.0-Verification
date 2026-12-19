/** Vector emblem matching the official PMAY-G logo icon (bilingual caption rendered natively in Typst). */
export const PMAYG_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="84" height="58" viewBox="0 0 84 58">
  <circle cx="42" cy="10" r="6" fill="#c86d31"/>
  <path d="M36 33 L36 53 L50 53 C47.5 44 43 37 36 33 Z" fill="#eae2da"/>
  <path d="M16 14 C27 17 34 25 36 33 L36 53 L50 53 C47 41 42 32 36 27" fill="none" stroke="#1e2c35" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M36 33 L58 11 L74 25" fill="none" stroke="#1e2c35" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

/** Hollow double-line right arrow matching the signature pointer (⇒) on Page 1. */
export const ARROW_DOUBLE_RIGHT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="12" viewBox="0 0 16 12">
  <path d="M1 4.2 H10.5 M1 7.8 H10.5 M8.5 1.8 L14.2 6 L8.5 10.2" fill="none" stroke="black" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

export const ARROW_UP_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="14" viewBox="0 0 12 16">
  <path d="M6 14.5 V2 M6 2 L2.5 5.8 M6 2 L9.5 5.8" fill="none" stroke="black" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

export const ARROW_DOWN_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="14" viewBox="0 0 12 16">
  <path d="M6 1.5 V14 M6 14 L2.5 10.2 M6 14 L9.5 10.2" fill="none" stroke="black" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

export const ARROW_LEFT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="10" viewBox="0 0 16 12">
  <path d="M14.5 6 H2 M2 6 L5.8 2.5 M2 6 L5.8 9.5" fill="none" stroke="black" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

export const ARROW_RIGHT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="10" viewBox="0 0 16 12">
  <path d="M1.5 6 H14 M14 6 L10.2 2.5 M14 6 L10.2 9.5" fill="none" stroke="black" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

export const REGISTRATION_SVG_ASSETS: Record<string, string> = {
  "/pmayg_icon.svg": PMAYG_ICON_SVG,
  "/arrow_double_right.svg": ARROW_DOUBLE_RIGHT_SVG,
  "/arrow_up.svg": ARROW_UP_SVG,
  "/arrow_down.svg": ARROW_DOWN_SVG,
  "/arrow_left.svg": ARROW_LEFT_SVG,
  "/arrow_right.svg": ARROW_RIGHT_SVG,
};
