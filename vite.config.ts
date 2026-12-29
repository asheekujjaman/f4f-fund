import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' lets the site work on any GitHub Pages URL (user.github.io/any-repo-name/)
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          firebase: ['firebase/app', 'firebase/auth', 'firebase/firestore'],
          xlsx: ['xlsx'],
        },
      },
    },
  },
});
