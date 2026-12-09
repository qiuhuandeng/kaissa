const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const sharedRoot = path.join(__dirname, '..', 'shared');
const port = Number(process.env.PORT || 4178);
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json; charset=utf-8','.md':'text/plain; charset=utf-8'};
http.createServer((req,res)=>{
  let pathname; try { pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname); } catch {res.writeHead(400);res.end();return;}
  const shared = pathname.startsWith('/shared/');
  const root = shared ? sharedRoot : __dirname;
  const relativePath = pathname.replace(/^\/(?:sales|shared)\//, '/');
  const file = path.resolve(root, '.' + (relativePath === '/' ? '/index.html' : relativePath));
  if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
  fs.readFile(file,(err,data)=>{if(err){res.writeHead(404);res.end('Not found');return;}res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);});
}).listen(port,'127.0.0.1',()=>console.log(`Sales mobile: http://localhost:${port}`));
