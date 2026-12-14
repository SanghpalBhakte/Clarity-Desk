import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const names=['index.html','firebase-app-compat.js','firebase-firestore-compat.js','firebase-auth-compat.js','check.js'];
const server=createServer(async(req,res)=>{
 const path=req.url.split('?')[0].slice(1)||'index.html';
 if(req.method!=='GET'||!names.includes(path)||req.headers.host!=='127.0.0.1:4199'){res.writeHead(404);res.end();return}
 try{
 const body=await readFile('./sdk/'+path);
 res.writeHead(200,{'Content-Type':path.endsWith('.js')?'application/javascript':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' http://127.0.0.1:18080 http://127.0.0.1:19099; img-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"});res.end(body)
 }catch{res.writeHead(503);res.end('Preparing test')}
});
server.listen(4199,'127.0.0.1',()=>console.log('SDK TEST READY at http://127.0.0.1:4199/'));
