import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({base:'/bim/',plugins:[react()],worker:{format:'es'},build:{outDir:'../public/bim',emptyOutDir:true,rollupOptions:{input:'online.html'}}});
