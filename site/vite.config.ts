import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // GitHub Pages serves the site from /<repo name>/, not from the top of the domain. Must match the repo's name.
  base: '/lol-stats/',
  plugins: [react()],
})
