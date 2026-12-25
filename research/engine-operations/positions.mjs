import * as R from '../../src/rules.js';import {writeFileSync} from 'fs';
const rules={allowCheckingDrops:false,experiment:'capture-bank',bankCapacity:6};let s=11;const r=()=>(s=(s*1103515245+12345)&0x7fffffff)/0x7fffffff;const out=[];
while(out.length<24){let p=R.createInitialPosition(rules),n=0;const l=6+out.length%12;while(n<=l&&!R.getResult(p)){const a=R.legalActions(p);p=R.applyAction(p,a[Math.floor(r()*a.length)]);n++;}if(!R.getResult(p))out.push(p);}
writeFileSync('positions.json',JSON.stringify(out));
