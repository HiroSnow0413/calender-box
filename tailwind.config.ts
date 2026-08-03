import type { Config } from 'tailwindcss'

export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        scope: {
          // 🌐 公開欄 — 一般公開されうる情報
          public: '#ea580c',
          publicBg: '#fff7ed',
          // 👥 グループ欄 — 共有グループのメンバーまで
          group: '#2563eb',
          groupBg: '#eff6ff',
          // 🔒 非公開欄 — 本人のみ
          private: '#57534e',
          privateBg: '#f5f5f4',
        },
      },
    },
  },
  plugins: [],
} satisfies Config
