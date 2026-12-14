import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
for(const name of ['trace','stress','extra']){
 const out=execFileSync(process.execPath,['--permission','--allow-fs-read='+process.cwd(),'diagnostics/'+name+'.mjs'],{encoding:'utf8'});
 writeFileSync('logs/'+name+'.log',out);
 console.log(name,out.trim().split('\n').at(-1));
}
