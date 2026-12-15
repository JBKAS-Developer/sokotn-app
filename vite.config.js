import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Les bibliothèques changent rarement : elles sont isolées pour rester en cache
// entre deux mises à jour de l'application.
function vendorChunk(id) {
  if (!id.includes('node_modules')) return undefined;
  if (/node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'vendor-react';
  if (id.includes('@supabase')) return 'vendor-supabase';
  if (id.includes('@fortawesome')) return 'vendor-icons';
  return undefined;
}

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: { manualChunks: vendorChunk }
    }
  }
});
