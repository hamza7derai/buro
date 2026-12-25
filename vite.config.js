import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [
    {
      // List of the built files, for the offline mode (public/sw.js).
      name: 'app-files',
      generateBundle(_, bundle) {
        const files = Object.keys(bundle).filter(f => /\.(js|css)$/.test(f)).map(f => '/' + f);
        this.emitFile({ type: 'asset', fileName: 'app-files.json', source: JSON.stringify(files) });
      },
    },react(), tailwindcss()],
  base: '/',
})