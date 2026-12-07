// Font sizes that follow the iPhone's text size setting (see native.js).
// fs(14) is 14px at the default size and grows with --ts; big display numbers (24px+) grow with
// the gentler --ts-lg so they still fit.
const fs = (px) => `calc(${px}px * var(${px >= 24 ? "--ts-lg" : "--ts"}, 1))`;
export { fs };
