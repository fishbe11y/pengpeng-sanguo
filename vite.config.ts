import { defineConfig } from 'vitest/config';

// base './' 使构建产物可用 file:// 直接打开,为将来 Electron/Steam 壳铺路
export default defineConfig({
  base: './',
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
