/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        serif: [
          '"Noto Serif TC"',
          '"Source Han Serif TC"',
          '"PMingLiU"',
          '"MingLiU"',
          '"Songti TC"',
          'serif',
        ],
        sans: [
          '"Noto Sans TC"',
          '"Microsoft JhengHei"',
          '"PingFang TC"',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
};
