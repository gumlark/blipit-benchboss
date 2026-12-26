import react from "@vitejs/plugin-react"
import {defineConfig} from "vitest/config"
import {VitePWA} from "vite-plugin-pwa"
export default defineConfig({
plugins:[react(),VitePWA({strategies:"injectManifest",srcDir:"src",filename:"sw.ts",injectRegister:false,manifest:false,injectManifest:{globPatterns:["**/*.{js,css,html,svg,webmanifest,woff2,png,jpg,webp}","voices/**/*.{mp3,json}","big-chew.mp3","arena-files.json"],globIgnores:["people/**","assets/arena-*","assets/three-*"],maximumFileSizeToCacheInBytes:6000000}})],
build:{rollupOptions:{output:{onlyExplicitManualChunks:true,manualChunks(id){if(id.includes('/node_modules/three/'))return 'three';if(id.includes('/packages/scene3d/src/')&&!id.endsWith('cameras.ts')&&!id.endsWith('coverage.ts')||id.includes('/sports-core/src/stage'))return 'arena'}}}},
test:{coverage:{provider:"v8",include:["packages/*/src/**/*.{ts,tsx}","src/**/*.{ts,tsx}"],exclude:["**/*.test.ts","**/dist/**"],reporter:["text-summary","html","json-summary"]},include:["packages/*/src/**/*.test.ts","src/**/*.test.ts","fixtures/**/*.test.ts"]}
})

