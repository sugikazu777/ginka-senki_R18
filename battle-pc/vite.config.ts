import {defineConfig} from 'vite';
export default defineConfig({base:'./',build:{rollupOptions:{input:{main:'index.html',stage01:'stage01.html',nightTest:'night-test.html',motionLab:'motion-lab.html',chapter01:'chapter01.html',chapter02:'chapter02.html'}}}});
