import {readFileSync} from 'node:fs';import {readXlsx,convert} from '/home/claude/samacollect/kobo-core.js';import {scoreFiches} from '/home/claude/samacollect/quality-core.js';
const b=readFileSync(process.argv[2]);const {rows}=await readXlsx(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));const c=convert(rows);
const ids=JSON.parse(readFileSync('/home/claude/ids.json'));scoreFiches(c.form.questions,c.submissions).forEach((x,i)=>{if(x.level!='ok')console.log(...ids[i],x.score,x.level,x.flags.map(f=>f.label+': '+f.detail).join(' | '))});
