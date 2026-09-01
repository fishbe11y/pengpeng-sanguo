import { defineConfig } from 'vitest/config';

// base './' 使构建产物可用 file:// 直接打开,为将来 Electron/Steam 壳铺路
export default defineConfig({
  base: './',
  server: {
    watch: {
      // public 下的压缩包不是资产,被 Windows 占用时 watcher 会直接崩掉 dev server
      ignored: ['**/public/fonts/*.zip'],
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
