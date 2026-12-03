import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// base 使用相对路径，dist/ 可部署在 GitHub Pages 的任意子路径下
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { outDir: 'dist', sourcemap: false },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
