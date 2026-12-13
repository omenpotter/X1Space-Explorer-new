import base44 from "@base44/vite-plugin"
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  logLevel: 'error', // Suppress warnings, only show errors
  plugins: [
    base44({
      // Support for legacy code that imports the base44 SDK with @/integrations, @/entities, etc.
      // can be removed if the code has been updated to use the new SDK imports from @base44/sdk
      legacySDKImports: process.env.BASE44_LEGACY_SDK_IMPORTS === 'true'
    }),
    react(),
  ],
  build: {
    // No source maps in production bundles.
    sourcemap: false,
    rollupOptions: {
      output: {
        // Stable vendor chunks: they change rarely, so browsers keep them cached across releases.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) return 'react';
          // The chart library (recharts, d3) is not named here. A named group also captures everything the library
          // depends on, including clsx, which the app shell uses, so the entry imported the chart chunk and every page
          // preloaded about 110 KB of chart code. Unnamed, it is loaded only by the pages that draw charts.
          if (/[\\/]node_modules[\\/](@radix-ui|cmdk|vaul|lucide-react)[\\/]/.test(id)) return 'ui';
          if (/[\\/]node_modules[\\/](framer-motion|motion-dom|motion-utils)[\\/]/.test(id)) return 'motion';
          // html2canvas / jspdf are only imported dynamically by the flow export. Forcing them into a named chunk made
          // the entry import that chunk (for the preload helper), so every page downloaded ~780 KB of PDF code.
          return undefined;
        },
      },
    },
  },
});
