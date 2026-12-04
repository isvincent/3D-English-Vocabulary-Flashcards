/** @type {import('tailwindcss').Config} */
// v2.1：放大整體字級以利閱讀（所有尺寸皆為 rem，會跟著「字級」按鈕一起縮放）
module.exports = {
  content: ["./index.html", "./js/**/*.js"],
  theme: {
    extend: {
      fontSize: {
        "2xs": ["0.8125rem", { lineHeight: "1.25rem" }], // 13px（原 10–11px）
        xs: ["0.875rem", { lineHeight: "1.375rem" }],     // 14px（原 12px）
        sm: ["1rem", { lineHeight: "1.6rem" }],           // 16px（原 14px）
        base: ["1.125rem", { lineHeight: "1.75rem" }],    // 18px（原 16px）
        lg: ["1.25rem", { lineHeight: "1.85rem" }],       // 20px（原 18px）
        xl: ["1.375rem", { lineHeight: "1.95rem" }],      // 22px（原 20px）
        "2xl": ["1.625rem", { lineHeight: "2.1rem" }],    // 26px（原 24px）
        "3xl": ["2.125rem", { lineHeight: "2.5rem" }]     // 34px（原 30px）
      }
    }
  },
  plugins: []
};
