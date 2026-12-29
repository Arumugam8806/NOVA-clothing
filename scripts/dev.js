import { spawn } from 'node:child_process';
const children=['server/index.js','node_modules/vite/bin/vite.js'].map((file,i)=>spawn(process.execPath,[file,...(i?['--host','127.0.0.1']:[])],{stdio:'inherit',env:process.env}));
let stopping=false;
function stop(code=0){if(stopping)return;stopping=true;for(const c of children)c.kill();process.exit(code);}
for(const c of children) c.on('exit',code=>stop(code||0));
process.on('SIGINT',()=>stop());process.on('SIGTERM',()=>stop());
