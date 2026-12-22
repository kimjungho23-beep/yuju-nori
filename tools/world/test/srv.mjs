// 시험용 정적 서버(Range 지원, 저장본 없음): node srv.mjs <폴더> <포트>
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(process.argv[2]), port = +process.argv[3] || 8791;
const T = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.mp3':'audio/mpeg','.wav':'audio/wav','.svg':'image/svg+xml','.ogg':'audio/ogg','.m4a':'audio/mp4','.woff2':'font/woff2'};
http.createServer((q,r)=>{
  let p = decodeURIComponent(new URL(q.url,'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root)) { r.writeHead(403); return r.end(); }
  fs.stat(f,(e,s)=>{
    if (e || !s.isFile()) { r.writeHead(404); return r.end('no'); }
    const h = {'content-type':T[path.extname(f).toLowerCase()]||'application/octet-stream','cache-control':'no-store','accept-ranges':'bytes'};
    const m = /bytes=(\d*)-(\d*)/.exec(q.headers.range||'');
    if (m) { let a = m[1]?+m[1]:0, b = m[2]?+m[2]:s.size-1; b=Math.min(b,s.size-1); h['content-range']=`bytes ${a}-${b}/${s.size}`; h['content-length']=b-a+1; r.writeHead(206,h); return fs.createReadStream(f,{start:a,end:b}).pipe(r); }
    h['content-length']=s.size; r.writeHead(200,h); fs.createReadStream(f).pipe(r);
  });
}).listen(port,()=>console.log('ready',port,root));
