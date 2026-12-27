'use strict';
// 墨墨學堂：畫面、出題、手寫檢查和 PDF。Android 外殼見 MainActivity.java
{
// 較舊的 WebView 沒有這兩個方法
if(![].at)Object.defineProperty(Array.prototype,'at',{value(i){return this[i<0?this.length+i:i]}});
if(![].findLastIndex)Object.defineProperty(Array.prototype,'findLastIndex',{value(f){for(let i=this.length-1;i>=0;i--)if(f(this[i],i,this))return i;return -1}});
// Android 外殼提供的功能；在一般瀏覽器打開時是 undefined
const APP=window.AndroidApp;
// 漢字、詞、句子和筆順在 data.js（由 tools/build_data.py 產生）
// KANJI：{j 日本字, g 年級, t 台灣字, tn 台灣筆畫數, diff 和台灣不同的筆畫}；WORDS：[主要漢字, 詞, 讀音, 1=音讀 0=訓讀, 中文, 年級]（年級＝詞裡最難的漢字）
// FILL：[要寫的漢字|假名]，{其他漢字|假名}；PATHS：KanjiVG 筆畫
let PATHS={},KANJI=[],WORDS=[],FILL={};const KMAP={};
const DIFF={学:[1,2,3],気:[5,6],国:[3,4,5,6,7],歩:[7],黒:[3,5],駅:[11,12,13,14],発:[6,7,8,9],写:[3,4,5],花:[1,2,3],会:[3,4,5,6],来:[2,3],読:[8,9,10,11,12,13,14],絵:[7,8,9,10,11,12],海:[8],数:[1,2,3,4,5,6],楽:[6,7,8,9],鉄:[9,10,11,12,13],礼:[5],対:[1,2,3,4],軽:[8,9,10,11,12],悪:[1,2,3,4,5,6,7],温:[4,5,6,7]};
const loadData=()=>{const x=window.BOOK;PATHS=x.P;WORDS=x.W;FILL=x.F;KANJI=x.K.map(([j,g,t,tn])=>KMAP[j]={j,g,t,tn,diff:DIFF[j]||[]})};
// ---------- 算數出題 ----------
const rnd=(a,b)=>a+Math.floor(Math.random()*(b-a+1)),one=L=>L[rnd(0,L.length-1)];
const dec=(n,k)=>String(+(n/10**k).toFixed(k));
// 計算題：[左, 符號, 右, 答案]；答案可以是整數、小數、分數「3/5」或「7あまり3」。前 7 種的順序不能改，舊紀錄用編號存
const SUMS=[
 {g:1,t:'進位加法',c:1,f:()=>{const a=rnd(2,9),b=rnd(11-a,9);return[a,'＋',b,a+b]}},
 {g:1,t:'退位減法',c:1,f:()=>{const b=rnd(2,9),s=rnd(11-b,9);return[b+s,'−',b,s]}},
 {g:2,t:'兩位數加法',f:()=>{const x=rnd(2,9),y=rnd(11-x,9),i=rnd(1,6),k=rnd(1,8-i),a=i*10+x,b=k*10+y;return[a,'＋',b,a+b]}},
 {g:2,t:'兩位數減法',f:()=>{const y=rnd(2,9),x=rnd(0,y-1),k=rnd(1,7),i=rnd(k+1,9),a=i*10+x,b=k*10+y;return[a,'−',b,a-b]}},
 {g:2,t:'九九乘法',f:()=>{const a=rnd(2,9),b=rnd(2,9);return[a,'×',b,a*b]}},
 {g:3,t:'兩位數乘法',f:()=>{const a=rnd(12,49),b=rnd(12,29);return[a,'×',b,a*b]}},
 {g:3,t:'除法',f:()=>{const b=rnd(2,9),q=rnd(2,9);return[b*q,'÷',b,q]}},
 {g:1,t:'三個數',f:()=>{const a=rnd(1,5),b=rnd(1,9-a),c=rnd(1,a+b);return Math.random()<.5?[a+' ＋ '+b,'−',c,a+b-c]:[a,'＋',(10-a)+' ＋ '+c,10+c]}},
 {g:1,t:'到 100 的數',f:()=>{const a=rnd(2,8)*10,b=rnd(1,9);return Math.random()<.5?[a,'＋',b,a+b]:[a+b,'−',b,a]}},
 {g:2,t:'整百的計算',f:()=>{const a=rnd(2,8),b=rnd(1,9-a);return Math.random()<.5?[a*100,'＋',b*100,(a+b)*100]:[(a+b)*100,'−',b*100,a*100]}},
 {g:3,t:'三位數加減',f:()=>{const a=rnd(125,689),b=rnd(118,299);return Math.random()<.5?[a,'＋',b,a+b]:[a+b,'−',b,a]}},
 {g:3,t:'有餘數除法',f:()=>{const b=rnd(3,9),q=rnd(2,9),m=rnd(1,b-1);return[b*q+m,'÷',b,q+'あまり'+m]}},
 {g:3,t:'小數',f:()=>{const a=rnd(11,59),b=rnd(2,39);return Math.random()<.5?[dec(a,1),'＋',dec(b,1),dec(a+b,1)]:[dec(a+b,1),'−',dec(b,1),dec(a,1)]}},
 {g:3,t:'分數',f:()=>{const n=rnd(4,9),a=rnd(1,n-2),b=rnd(1,n-1-a);return Math.random()<.5?[a+'/'+n,'＋',b+'/'+n,(a+b)+'/'+n]:[(a+b)+'/'+n,'−',b+'/'+n,a+'/'+n]}},
 {g:4,t:'除以一位數',f:()=>{const b=rnd(3,9),q=rnd(24,138);return[b*q,'÷',b,q]}},
 {g:4,t:'除以兩位數',f:()=>{const b=rnd(12,39),q=rnd(3,24);return[b*q,'÷',b,q]}},
 {g:4,t:'兩位數餘數',f:()=>{const b=rnd(12,39),q=rnd(2,9),m=rnd(1,b-1);return[b*q+m,'÷',b,q+'あまり'+m]}},
 {g:4,t:'小數加減',f:()=>{const a=rnd(112,599),b=rnd(105,389);return Math.random()<.5?[dec(a,2),'＋',dec(b,2),dec(a+b,2)]:[dec(a+b,2),'−',dec(b,2),dec(a,2)]}},
 {g:4,t:'小數乘除',f:()=>{const a=rnd(12,68),b=rnd(3,9);return Math.random()<.5?[dec(a,1),'×',b,dec(a*b,1)]:[dec(a*b,1),'÷',b,dec(a,1)]}},
 {g:4,t:'同分母分數',f:()=>{const n=rnd(5,9),a=rnd(2,n-1);let b=rnd(2,n-1);while((a+b)%n==0||a+b<n)b=b%(n-1)+1;return Math.random()<.5?[a+'/'+n,'＋',b+'/'+n,(a+b)+'/'+n]:[(a+b)+'/'+n,'−',b+'/'+n,a+'/'+n]}},
 {g:4,t:'四則混合',f:()=>{const a=rnd(12,48),b=rnd(3,9),c=rnd(3,9);return one([[a,'＋',b+' × '+c,a+b*c],['（'+a+' ＋ '+b+'）','×',c,(a+b)*c],[a+b*c,'−',b+' × '+c,a]])}}];
// 文字題：{漢字|讀音}；[關鍵字]
const TALK=[
 {g:1,f:()=>{const a=rnd(3,9),b=rnd(2,9);return{q:`あめが ${a}こ あります。${b}こ もらうと、[ぜんぶで] なんこですか。`,a,b,o:'＋',s:a+b,u:'こ'}}},
 {g:1,f:()=>{const b=rnd(2,9),n=rnd(2,9);return{q:`いろがみが ${b+n}まい あります。${b}まい つかいました。[のこりは] なんまいですか。`,a:b+n,b,o:'−',s:n,u:'まい'}}},
 {g:1,f:()=>{const b=rnd(2,8),n=rnd(1,8);return{q:`{赤|あか}い おはじきが ${b+n}こ、{白|しろ}い おはじきが ${b}こ あります。[ちがいは] なんこですか。`,a:b+n,b,o:'−',s:n,u:'こ'}}},
 {g:2,f:()=>{const a=rnd(25,58),b=rnd(13,39);return{q:`シールを ${a}まい もっています。おねえさんから ${b}まい [もらいました]。[ぜんぶで] {何|なん}まいに なりましたか。`,a,b,o:'＋',s:a+b,u:'まい'}}},
 {g:2,f:()=>{const a=rnd(2,9),b=rnd(2,9);return{q:`1さらに みかんが ${a}こ[ずつ] のっています。${b}さら{分|ぶん}では、みかんは [ぜんぶで] {何|なん}こですか。`,a,b,o:'×',s:a*b,u:'こ'}}},
 {g:2,f:()=>{const b=rnd(14,45),n=rnd(12,39);return{q:`{赤|あか}い おり{紙|がみ}が ${b+n}まい、{青|あお}い おり{紙|がみ}が ${b}まい あります。[ちがいは] {何|なん}まいですか。`,a:b+n,b,o:'−',s:n,u:'まい'}}},
 {g:2,f:()=>{const a=rnd(12,45)*2,b=rnd(12,49);return{q:`${a}{円|えん}の えんぴつと、${b}{円|えん}の けしゴムを {買|か}います。[ぜんぶで] {何円|なんえん}ですか。`,a,b,o:'＋',s:a+b,u:'円'}}},
 {g:3,f:()=>{const a=rnd(12,36),b=rnd(12,24);return{q:`1{箱|はこ} ${a}まい[{入|い}り]の クッキーを ${b}{箱|はこ} {買|か}いました。クッキーは [{全部|ぜんぶ}で] {何|なん}まい ありますか。`,a,b,o:'×',s:a*b,u:'まい'}}},
 {g:3,f:()=>{const b=rnd(3,9),n=rnd(3,9);return{q:`シールが ${b*n}まい あります。1{人|り}に ${b}まい[ずつ] [{分|わ}けると]、{何人|なんにん}に {分|わ}けられますか。`,a:b*n,b,o:'÷',s:n,u:'人'}}},
 {g:3,f:()=>{const b=rnd(3,9),n=rnd(3,9);return{q:`{赤|あか}い テープは ${b}cm、{青|あお}い テープは ${b*n}cmです。{青|あお}い テープの {長|なが}さは、{赤|あか}い テープの [{何倍|なんばい}]ですか。`,a:b*n,b,o:'÷',s:n,u:'倍'}}},
 {g:3,f:()=>{const b=rnd(3,8),n=rnd(3,9),m=rnd(1,b-1);return{q:`あめが ${b*n+m}こ あります。1{人|り}に ${b}こ[ずつ] {分|わ}けると、{何人|なんにん}に {分|わ}けられて、{何|なん}こ [あまりますか]。`,a:b*n+m,b,o:'÷',s:n+'あまり'+m,u:''}}},
 {g:4,f:()=>{const a=rnd(6,24),b=rnd(5,19);return{q:`たて ${a}cm、{横|よこ} ${b}cmの {長方形|ちょうほうけい}の [{面積|めんせき}]は {何|なん}cm²ですか。`,a,b,o:'×',s:a*b,u:'cm²'}}},
 {g:4,f:()=>{const b=rnd(12,28),n=rnd(4,16);return{q:`{色紙|いろがみ}が ${b*n}まい あります。${b}{人|にん}で {同|おな}じ{数|かず}[ずつ] [{分|わ}けると]、1{人分|りぶん}は {何|なん}まいですか。`,a:b*n,b,o:'÷',s:n,u:'まい'}}},
 {g:4,f:()=>{const a=rnd(12,38),b=rnd(3,9);return{q:`1{箱|はこ} ${dec(a,1)}kgの りんごが ${b}{箱|はこ} あります。[{全部|ぜんぶ}で] {何|なん}kgですか。`,a:dec(a,1),b,o:'×',s:dec(a*b,1),u:'kg'}}},
 {g:4,f:()=>{const b=rnd(12,25),n=rnd(4,9),m=rnd(1,b-1);return{q:`{花|はな}が {全部|ぜんぶ}で ${b*n+m}{本|ほん} あります。${b}{本|ほん}[ずつ] たばにすると、{何|なん}たば できて、{何本|なんぼん} [あまりますか]。`,a:b*n+m,b,o:'÷',s:n+'あまり'+m,u:''}}},
 {g:4,f:()=>{const a=rnd(125,389),b=rnd(104,290);return{q:`{牛|ぎゅう}にゅうが ${dec(a+b,2)}L あります。${dec(b,2)}L {飲|の}みました。[{残|のこ}りは] {何|なん}Lですか。`,a:dec(a+b,2),b:dec(b,2),o:'−',s:dec(a,2),u:'L'}}}];
// 算兩種答案是否相同：分數可以不約分，餘數要完全一樣
const val=x=>{x=String(x);if(/あまり/.test(x))return x;const[a,b]=x.split('/');return b===undefined?+a:+b?+a/+b:NaN};
const same=(x,y)=>{const a=val(x),b=val(y);return typeof a=='number'&&typeof b=='number'?Math.abs(a-b)<1e-9:a===b};
const KEYS={'ぜんぶで':['全部一共','＋ 或 ×','每份一樣多（看到「ずつ」「入り」）就用 ×，不然用 ＋。'],'のこりは':['剩下的是','−','拿走以後還有多少。'],'ちがいは':['相差','−','大的減小的。'],'もらいました':['得到了','＋','變多了。'],'ずつ':['每一份各','× 或 ÷','問總數用 ×，問分幾份用 ÷。'],'入り':['裡面裝有','×','每盒裝一樣多。'],'全部で':['全部一共','＋ 或 ×','每份一樣多（看到「ずつ」「入り」）就用 ×，不然用 ＋。'],'残りは':['剩下的是','−','拿走以後還有多少。'],'あまりますか':['會剩下嗎','÷','分完以後還有剩，答案寫成「幾あまり幾」。'],'面積':['面積','×','長方形的面積＝長 × 寬。'],'分けると':['分開的話','÷','平均分給大家。'],'何倍':['幾倍','÷','問幾倍時，用大的除以小的。']};
// ---------- 狀態 ----------
const $=(s,r=document)=>r.querySelector(s),app=$('#app');
const today=()=>new Date().toLocaleDateString('sv');
const START={hand:'',grade:2,hint:'full',ruby:true,rate:.8,rest:20,lock:false,penSeen:false,scr:'color',pin:'',up:'',w:{},stamps:[],book:[],did:{},day:{}};
const GOAL=5;
let S={...START};try{S={...START,...JSON.parse(localStorage.inkkids1||'{}')}}catch{}
const save=()=>{try{localStorage.inkkids1=JSON.stringify(S)}catch{}};
// 計算簿 NB.m：每頁存題目 q、答案 a、筆跡 s、批改結果 r
let NB={m:[]};try{NB={...NB,...JSON.parse(localStorage.inkkids1nb||'{}')}}catch{}
const saveNB=()=>{try{localStorage.inkkids1nb=JSON.stringify(NB,(k,v)=>typeof v=='number'?Math.round(v*1e3)/1e3:v)}catch{}};
const page=()=>NB[V.s][V.n];
// 國語練習簿 D：每天一份，D[日期]={it:[練習],sv:已存成 PDF 的格數, up:已傳到雲端硬碟的格數}
// 練習 q：w 詞、r 讀音、on 音讀、z 中文、g 年級、s 筆跡（'遍-第幾字'→筆畫，座標以一格為 1）、ok 批改結果
let D={};try{D=JSON.parse(localStorage.inkkids1day||'{}')}catch{}
const REPS=5;
const day=(d=today())=>D[d]||(D[d]={it:[],sv:0,up:0});
const cells=q=>Object.values(q.s).filter(x=>x.length).length;
const filled=d=>D[d].it.reduce((a,q)=>a+cells(q),0);
const saveD=()=>{const t=today(),old=Object.keys(D).sort().filter(d=>d<t);
 for(const d of old)if(!filled(d)||(D[d].sv>=filled(d)&&old.length-old.indexOf(d)>14))delete D[d];
 for(;;)try{localStorage.inkkids1day=JSON.stringify(D,(k,v)=>typeof v=='number'?Math.round(v*1e3)/1e3:v);return true}
 catch{const d=Object.keys(D).sort().find(d=>d<t&&D[d].sv>=filled(d));if(!d)return false;delete D[d]}};
const todayItems=()=>D[today()]?.it.filter(q=>cells(q))||[];
const used=q=>q.s.length>0||!!q.a?.some(Boolean);
function newPage(s,g,sel){
 const q={g,sel,s:[],r:{}};
 if(s=='m'){q.q=[];q.a=Array(6).fill('');while(q.q.length<6){const z=SUMS[sel].f();if(!q.q.some(y=>y.join()==z.join()))q.q.push(z)}}
 const L=NB[s];if(L.length&&!used(L.at(-1)))L.pop();L.push(q);if(L.length>30)L.shift();saveNB();return L.length-1}
const firstSel=(s,g)=>SUMS.findIndex(x=>x.g==g);
let V={p:S.pin?'home':'first'},ink=null,t0=Date.now();
const go=(p,o={})=>{V={...o,p};if(p=='fill'&&!V.j)nextFill();if(p!='rest'&&S.rest&&Date.now()-t0>S.rest*6e4)V={p:'rest',back:V};render()};
const K=j=>KMAP[j];
const all=g=>KANJI.filter(k=>k.g==g).map(k=>k.j);
// 每天的進度：f 填空題數，fr 沒看提示就對的題數，m 算數題目，mc 算數答對題數
const daily=()=>{if(S.day.d!=today())S.day={d:today(),f:0,fr:0,m:[],mc:0};return S.day};
const doneWords=()=>todayItems().filter(q=>q.done).length;
const goal=n=>Math.min(n,GOAL);
// 出現率：沒用過提示＝1，每用一次提示多 3（最多 10）；之後不看提示寫對一次就降一級
const wt=j=>1+3*(S.w[j]||0);
const drawBy=(L,f)=>{let r=Math.random()*L.reduce((a,x)=>a+f(x),0);for(const x of L)if((r-=f(x))<0)return x;return L.at(-1)};
const wkey=x=>x[1]+'|'+x[2];
const pool=g=>WORDS.filter(x=>x[5]==g);
const wordWt=x=>Math.max(...[...x[1]].map(wt));
// 練習簿出題：平常照課程順序出還沒練過的；有用過提示的字時，一半機會先出那些字，提示用越多次越常出現；全部練完就混合複習
const pickWord=g=>{const did=new Set(todayItems().map(q=>q.w+'|'+q.r)),P=pool(g),A=P.filter(x=>!did.has(wkey(x))),L=A.length?A:P,H=L.filter(x=>wordWt(x)>1),N=L.filter(x=>!S.did[wkey(x)]);
 if(H.length&&(!N.length||Math.random()<.5))return drawBy(N.length?H:L,wordWt);return N[0]||drawBy(L,wordWt)};
const newItem=x=>{const L=day().it;if(L.length&&!cells(L.at(-1)))L.pop();L.push({w:x[1],r:x[2],on:x[3],z:x[4],g:x[5],s:{},ok:{}});saveD();return L.length-1};
// 某個漢字的詞；優先不超過目前年級，再挑還沒練過的
const wordsOf=j=>{const m=Math.max(S.grade,K(j).g),L=WORDS.filter(x=>x[1].includes(j)&&x[5]<=m);return[...L.filter(x=>x[0]==j),...L.filter(x=>x[0]!=j)]};
const knows=j=>WORDS.some(x=>x[0]==j&&S.did[wkey(x)]);
const hinted=g=>all(g).filter(j=>S.w[j]).sort((a,b)=>S.w[b]-S.w[a]);
// 填空題出題：練習簿寫過的字和用過提示的字；不夠 10 個就照課程順序補
const fillPool=g=>{const A=all(g),L=A.filter(j=>knows(j)||S.w[j]);for(const j of A){if(L.length>=10)break;if(!L.includes(j))L.push(j)}return L};
const nextFill=()=>{V.j=V.only||drawBy(fillPool(V.g).filter(j=>!V.rec.includes(j)),wt);V.rec=[...V.rec,V.j].slice(-6);V.tip='';V.h=V.used=V.miss=V.ok=false};
// 算數每日 5 題：3 題計算、2 題文字題，題型不重複
const mix=L=>L.map(x=>[Math.random(),x]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
const newMath=g=>[...mix(SUMS.filter(x=>x.g==g)).slice(0,3).map(x=>{const[a,o,b,s]=x.f();return{g,t:x.t,a,o,b,s,c:x.c}}),...mix(TALK.filter(x=>x.g==g)).slice(0,2).map(x=>({g,...x.f()}))];
const mathSet=()=>{const d=daily();if(!d.m.length||(d.m[0].g!=S.grade&&!d.m.some(m=>m.ok)))d.m=newMath(S.grade);return d.m};
const Q=()=>V.fix||daily().m[V.i];
// ---------- 圖形 ----------
const maru=(sz=44)=>`<svg width="${sz}" height="${sz}" viewBox="0 0 44 44" role="img" aria-label="答對"><circle cx="22" cy="22" r="16" fill="none" stroke="var(--ok)" stroke-width="5"/></svg>`;
const hana=(sz,q=2)=>{let sp='',pt='';for(let i=0;i<=90;i++){const a=i/90*Math.PI*5-1.5,r=3+i*.27;sp+=(i?'L':'M')+(50+r*Math.cos(a)).toFixed(1)+' '+(50+r*Math.sin(a)).toFixed(1)}
 const n=8;for(let i=0;i<n;i++){const a=i/n*6.2832,b=(i+1)/n*6.2832;pt+=(i?'':`M${50+31*Math.cos(a)} ${50+31*Math.sin(a)}`)+`A13 13 0 0 1 ${(50+31*Math.cos(b)).toFixed(1)} ${(50+31*Math.sin(b)).toFixed(1)}`}
 return `<svg width="${sz}" height="${sz}" viewBox="0 0 100 100" role="img" aria-label="花丸印章"><g fill="none" stroke="var(--ng)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="${sp}"/>${q?`<path d="${pt}"/>`:''}</g></svg>`};
const strokes=(j,f)=>PATHS[j].map((d,i)=>{const s=f(i+1);return s?`<path d="${d}" fill="none" stroke-linecap="round" stroke-linejoin="round" ${s}/>`:''}).join('');
const cross='<path d="M54.5 0V109M0 54.5H109" stroke="#777" stroke-width=".7" stroke-dasharray="3 3"/>';
const start=(j,i)=>{const m=PATHS[j][i-1].match(/^M\s*([\d.]+)[ ,]+([\d.]+)/i);return[+m[1],+m[2]]};
const ruby=s=>s.replace(/\{(.+?)\|(.+?)\}/g,S.ruby?'<ruby>$1<rt>$2</rt></ruby>':'$1');
const plain=s=>s.replace(/\{(.+?)\|.+?\}/g,'$1').replace(/[\[\]]/g,'');
const say=t=>{if(APP){const r=APP.speak(t,S.rate);if(r)note(r=='voice'?'這台裝置沒有日文語音。請家長到 Android 設定的「文字轉語音」下載日文。':'語音還沒準備好，請等一下再按。');return}
 try{const v=speechSynthesis.getVoices().find(v=>v.lang.startsWith('ja')),u=new SpeechSynthesisUtterance(t);u.lang='ja-JP';u.rate=S.rate;if(v)u.voice=v;speechSynthesis.cancel();speechSynthesis.speak(u)}catch{note('這個瀏覽器不能播放語音。')}};
const note=t=>{const m=$('.msg div');if(m)m.textContent=t};
// ---------- 手寫 ----------
class Ink{
 constructor(c,done){this.c=c;this.s=[];this.x=c.getContext('2d');this.tool='pen';this.done=done;
  c.onpointerdown=e=>this.down(e);c.onpointermove=e=>this.move(e);c.onpointerup=c.onpointercancel=e=>this.up(e);
  this.ro=new ResizeObserver(()=>{const r=devicePixelRatio||1;c.width=c.clientWidth*r;c.height=c.clientHeight*r;this.draw()});this.ro.observe(c)}
 pt(e){const b=this.c.getBoundingClientRect();return[(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.width,e.pointerType=='pen'?e.pressure||.5:.5]}
 down(e){if(e.pointerType=='pen'&&!S.penSeen){S.penSeen=S.lock=true;save();const b=$('[data-a=lock]');if(b){b.setAttribute('aria-pressed',true);b.textContent='只用筆'}}if(this.id!=null||(e.pointerType=='touch'&&S.lock))return;e.preventDefault();this.id=e.pointerId;try{this.c.setPointerCapture(e.pointerId)}catch{}
  this.er=this.tool=='erase'||(e.buttons&32)>0;this.cur=[this.pt(e)];if(!this.er)this.s.push(this.cur);else this.rub(this.cur[0])}
 move(e){if(e.pointerId!==this.id)return;const l=e.getCoalescedEvents?.()||[];for(const q of l.length?l:[e]){const p=this.pt(q);if(this.er)this.rub(p);else{const a=this.cur.at(-1);if(Math.hypot(p[0]-a[0],p[1]-a[1])<.002)continue;this.cur.push(p);this.seg(a,p)}}}
 up(e){if(e.pointerId!==this.id)return;this.id=null;if(!this.er&&this.scrib(this.cur)){const z=this.cur;this.s=this.s.filter(t=>t!==z&&!t.some(p=>z.some(q=>Math.hypot(p[0]-q[0],p[1]-q[1])<.02)))}this.draw();this.done?.()}
 scrib(p){let n=0,d=0,ax=p[0][0],len=0;const xs=p.map(q=>q[0]),ys=p.map(q=>q[1]);p.forEach((q,i)=>{if(i)len+=Math.hypot(q[0]-p[i-1][0],q[1]-p[i-1][1]);const v=q[0]-ax;if(Math.abs(v)>.02){const s=Math.sign(v);if(d&&s!=d)n++;d=s;ax=q[0]}});
  return this.s.length>1&&n>=5&&len>3.5*Math.hypot(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys))}
 rub(p){this.s=this.s.filter(t=>!t.some(q=>Math.hypot(p[0]-q[0],p[1]-q[1])<.03));this.draw()}
 seg(a,b){const x=this.x,w=this.c.width;x.strokeStyle='#000';x.lineCap='round';x.lineWidth=Math.max(2,(this.wd||.011)*w*(.55+.9*b[2]));x.beginPath();x.moveTo(a[0]*w,a[1]*w);x.lineTo(b[0]*w+.01,b[1]*w);x.stroke()}
 draw(){this.x.clearRect(0,0,this.c.width,this.c.height);for(const t of this.s)t.length<2?this.seg(t[0],t[0]):t.forEach((p,i)=>i&&this.seg(t[i-1],p))}
}
// 筆順比對：座標以 109 為單位，和 KanjiVG 相同
const samp=(at,L,n=20)=>Array.from({length:n},(_,i)=>at(L*i/(n-1)));
const refs=j=>PATHS[j].map(d=>{const p=document.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('d',d);return samp(l=>{const q=p.getPointAtLength(l);return[q.x,q.y]},p.getTotalLength())});
const res=(p,n)=>{const c=[0];for(let i=1;i<p.length;i++)c.push(c[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));return samp(l=>{let i=1;while(i<p.length-1&&c[i]<l)i++;if(p.length<2)return p[0];const t=(l-c[i-1])/((c[i]-c[i-1])||1);return[0,1].map(k=>p[i-1][k]+(p[i][k]-p[i-1][k])*t)},c.at(-1),n)};
const box=a=>{const f=a.flat(),x=f.map(p=>p[0]),y=f.map(p=>p[1]),x0=Math.min(...x),x1=Math.max(...x),y0=Math.min(...y),y1=Math.max(...y);return{cx:(x0+x1)/2,cy:(y0+y1)/2,s:Math.max(x1-x0,y1-y0)||1}};
// 檢查以「字有沒有寫對」為主：err 是字形錯誤（算錯），tip 是筆順提醒（不算錯）
const LOOSE={stroke:30,mean:18,near:9,turn:.8,part:.6,gap:40,base:6,bend:.1,len:.4,joinLen:.8,rival:1};
// 一筆經過 part 的比例：位置接近而且方向相近才算
const segs=a=>a.slice(1).map((p,i)=>[(p[0]+a[i][0])/2,(p[1]+a[i][1])/2,Math.atan2(p[1]-a[i][1],p[0]-a[i][0])]);
const covers=(u,part)=>{const v=segs(u),z=segs(part);return z.filter(p=>v.some(q=>Math.hypot(p[0]-q[0],p[1]-q[1])<LOOSE.near&&Math.abs(Math.sin(p[2]-q[2]))<LOOSE.turn)).length>=z.length*LOOSE.part};
const gap=(a,b)=>Math.hypot(a.at(-1)[0]-b[0][0],a.at(-1)[1]-b[0][1]);
// 把相鄰兩筆接成一筆，接 d 次，列出所有接法（連筆或分段寫，最多差 2 筆）
const joins=(L,d)=>{if(!d)return[L];const o=[];for(let i=0;i+1<L.length;i++)if(gap(L[i].p,L[i+1].p)<LOOSE.gap)for(const t of joins(L.slice(i+1),d-1))o.push([...L.slice(0,i),{p:[...L[i].p,...t[0].p],k:[...L[i].k,...t[0].k]},...t.slice(1)]);return o};
const mdist=(p,q)=>p.reduce((t,v,i)=>t+Math.hypot(v[0]-q[i][0],v[1]-q[i][1]),0)/p.length;
const plen=p=>p.reduce((t,v,i)=>i?t+Math.hypot(v[0]-p[i-1][0],v[1]-p[i-1][1]):0,0);
// 兩筆的長度和彎法像不像（先把中心對齊，所以寫歪一點沒關係）
const alike=(u,r,q=LOOSE.len)=>{const a=plen(u),b=plen(r)||1;if(a<b*q-3||a>b/q+6)return false;
 const mid=p=>[0,1].map(k=>p.reduce((t,v)=>t+v[k],0)/p.length),m=mid(u),n=mid(r),s=u.map(v=>[v[0]-m[0]+n[0],v[1]-m[1]+n[1]]);
 return Math.min(mdist(s,r),mdist([...s].reverse(),r))<LOOSE.base+b*LOOSE.bend};
function joined(X,R){const d=R.length-X.length;if(!d||Math.abs(d)>2)return false;
 const one=L=>L.map(p=>({p,k:[p]})),A=d>0?joins(one(R),d):joins(one(X),-d),B=d>0?X:R;
 return A.some(J=>{const Q=J.map(z=>res(z.p)),V=B.map(s=>res(s)),used=new Set;let sum=0;
  for(let i=0;i<Q.length;i++){let best=LOOSE.stroke,at=-1;for(let m=0;m<V.length;m++)if(!used.has(m)){const c=Math.min(mdist(Q[i],V[m]),mdist([...Q[i]].reverse(),V[m]));if(c<best){best=c;at=m}}
   if(at<0||(J[i].k.length>1&&(!alike(Q[i],V[at],LOOSE.joinLen)||!J[i].k.every(k=>covers(B[at],k)))))return false;if(!alike(d>0?V[at]:Q[i],d>0?Q[i]:V[at]))return false;used.add(at);sum+=best}
  return sum/Q.length<LOOSE.mean})}
// 如果筆跡明顯更像字庫裡另一個同筆畫數的字（例如 左／右），就回傳那個字
const memo={},ref=j=>memo[j]||(memo[j]=refs(j));
const fit=(X,R)=>{const L=X.map(s=>res(s)),n=R.length,P=[];L.forEach((u,i)=>R.forEach((r,m)=>P.push([Math.min(mdist(u,r),mdist([...u].reverse(),r)),i,m])));P.sort((a,b)=>a[0]-b[0]);
 const a=new Set,b=new Set;let t=0;for(const[c,i,m]of P)if(!a.has(i)&&!b.has(m)){a.add(i);b.add(m);t+=c}return t/n};
const fits=(U,R)=>{const a=box(U),b=box(R),k=b.s/(a.s||1);return Math.min(fit(U,R),fit(U.map(s=>s.map(p=>[(p[0]-a.cx)*k+b.cx,(p[1]-a.cy)*k+b.cy])),R))};
const rival=(j,U)=>{if(!K(j))return;const me=fits(U,ref(j));return KANJI.map(k=>k.j).find(h=>h!=j&&PATHS[h].length==U.length&&fits(U,ref(h))+LOOSE.rival<me)};
function check(j,user){
 const R=ref(j),N=R.length,n=user.length;if(!n)return{err:['還沒有寫字喔，先用筆寫寫看。'],bad:[]};
 const U=user.map(s=>res(s.map(p=>[p[0]*109,p[1]*109]),40));
 const a=box(U),b=box(R);if(a.s<30)return{err:['字太小了，試著寫滿整個格子。'],bad:[]};
 const k=b.s/a.s,W=U.map(s=>s.map(p=>[(p[0]-a.cx)*k+b.cx,(p[1]-a.cy)*k+b.cy]));
 const half=X=>X.map(s=>res(s));
 // 少寫一筆時，縮放對齊會讓整個字跑掉，所以原位置和對齊後各比一次，取較像的
 const match=X=>{const P=[];half(X).forEach((u,i)=>R.forEach((r,m)=>{const f=mdist(u,r),v=mdist([...u].reverse(),r);P.push([Math.min(f,v)-(n==N&&i==m?3:0),i,m,v+2<f])}));P.sort((x,y)=>x[0]-y[0]);
 const of=Array(n).fill(null),got=new Set;let sum=0;for(const[c,i,m,v]of P)if(c<LOOSE.stroke&&!of[i]&&!got.has(m)){of[i]=[m,v];got.add(m);sum+=LOOSE.stroke-c}return{of,got,sum}};
 const A=match(U),C=match(W),{of,got,sum}=A.sum>C.sum?A:C;
 const B=A.sum>C.sum?U:W,odd=of.flatMap((o,i)=>o&&!alike(res(B[i]),R[o[0]])?[o[0]+1]:[]);
 const bad=[],kj=K(j)||{diff:[]};let like;
 if((n==N&&got.size==N&&LOOSE.stroke-sum/N<LOOSE.mean&&!odd.length&&!(like=rival(j,U)))||(n!=N&&(joined(U,R)||joined(W,R)))){
  if(n!=N)return{err:[],bad,tip:`標準寫法是 ${N} 畫。`};
  let top=-1;const ord=[],rev=[];of.forEach(o=>{if(o[0]<top)ord.push(o[0]+1);else top=o[0];if(o[1])rev.push(o[0]+1)});
  return{err:[],bad,tip:ord.length?`第 ${ord.slice(0,3).join('、')} 筆可以早一點寫。`:rev.length?`第 ${rev.slice(0,3).join('、')} 筆的方向相反。`:''}}
 R.forEach((_,m)=>{if(!got.has(m)||(n==N&&odd.includes(m+1)))bad.push(m+1)});
 const err=[];if(like)err.push(`看起來比較像「<span lang="ja">${like}</span>」。`);
 if(n!=N)err.push(`你寫了 ${n} 畫，日本的「${j}」是 ${N} 畫。`+(n==kj.tn&&bad.length&&bad.every(x=>kj.diff.includes(x))?`${n} 畫是台灣「${kj.t}」的寫法喔。`:''));
 if(bad.length)err.push(n<N?`少了虛線標出的第 ${bad.slice(0,4).join('、')} 筆。`:`看看虛線標出的第 ${bad.slice(0,4).join('、')} 筆，位置或形狀不太一樣。`);
 return{err:err.length?err:['字形不太一樣，看著範字再寫一次。'],bad}}
// ---------- 畫面 ----------
const B=(a,t,c='',x='')=>`<button data-a="${a}" class="${c}" ${x}>${t}</button>`;
const top=(t,back,r='')=>`<header class="top">${back?B(back,'＜ 返回'):''}<h1>${t}</h1>${r}</header>`;
const nav=p=>`<nav class="foot">${[['home','首頁'],['stamps','印章冊'],['pin','家長設定']].map(([a,t])=>B(a,t,'',`aria-pressed="${a==p}"`)).join('')}</nav>`;
const tools=lock=>`<div class="rail">${B('pen','筆','','aria-pressed="true"')}${B('erase','橡皮','','aria-pressed="false"')}${B('undo','復原')}${B('clear','清除')}${B('lock',S.lock?'只用筆':'筆和手','',`aria-pressed="${S.lock}" aria-label="手指鎖定"`)}</div>`;
const face='<svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true"><g fill="#fff" stroke="#000" stroke-width="2.5"><circle cx="28" cy="31" r="19"/><path d="M8 25C8 9 48 9 48 25Z" fill="var(--main)"/><path d="M4 25H52" stroke-width="4" stroke-linecap="round"/></g><circle cx="21" cy="34" r="2.4"/><circle cx="35" cy="34" r="2.4"/><path d="M22 41Q28 46 34 41" fill="none" stroke="#000" stroke-width="2.5" stroke-linecap="round"/></svg>';
const P={
// 第一次打開：家長選年級和慣用手，再設密碼
first:()=>`<div class="scr"><div class="mid" style="gap:28px"><h2>請家長先設定</h2><p>孩子幾年級？</p><div class="row">${[1,2,3,4].map(n=>B('set:grade:'+n,n+' 年級','',`aria-pressed="${S.grade==n}"`)).join('')}</div><p>用哪隻手寫字？工具會放在另一邊，才不會壓到。</p><div class="row">${B('set:hand:l','左手','',`aria-pressed="${S.hand=='l'}"`)}${B('set:hand:r','右手','',`aria-pressed="${S.hand=='r'}"`)}</div>${B('newpin','下一步','go',`style="min-width:200px" ${S.hand?'':'disabled'}`)}</div></div>`,
newpin:()=>`<div class="scr">${top('設定家長密碼',S.pin?'parent':'first')}<div class="mid"><h2>${V.one?'再輸入一次':'請設定 4 位數密碼'}</h2><p>${V.bad||'之後進「家長設定」要用這個密碼。'}</p><p class="dots">${dots(V.ans)}</p></div>${pad(V.ans,1)}</div>`,
home:()=>{const d=new Date(),g=S.grade,D0=daily(),n=S.did,A=pool(g),p=100*A.filter(x=>n[wkey(x)]).length/A.length;
 const task=(t,z,c,go)=>`<div><div class="v"><b lang="ja">${t}</b><span>${z}</span></div><b class="cnt">${goal(c)}/${GOAL}</b>${c<GOAL?B(go,c?'繼續':'開始','go'):`<div class="done">${maru(52)}</div>`}</div>`;
 return`<div class="scr"><header class="top">${face}<h1>今天的功課 <small>小學 ${g} 年級</small></h1><span class="row" style="gap:6px;font-weight:800;font-size:22px">${hana(48)}${S.stamps.length}</span></header><div class="main">
 <section class="diary" aria-label="今日任務"><div><div class="v" lang="ja"><span><i>${d.getMonth()+1}</i>月<i>${d.getDate()}</i>日（${'日月火水木金土'[d.getDay()]}）</span></div></div>
 ${task('漢字','練習簿五題',doneWords(),'wb::'+g)}${task('国語','填空五題',D0.f,'fill')}${task('算数','計算和文字題',D0.mc,'math')}
 <div><div class="v"><b lang="ja">まちがい直し</b><span>${S.book.length?`複習<i>${S.book.length}</i>個`:'沒有要複習的'}</span></div>${S.book.length?B('book','複習'):`<div class="done">${maru(52)}</div>`}</div></section>
 <section class="shelf">${B('wb::'+g,`<span class="ic" lang="ja">字</span><span style="flex:1"><em lang="ja">国語</em><span class="meter" role="img" aria-label="進度 ${Math.round(p)}%"><i style="width:${p}%"></i></span></span>`)}${B('math','<span class="ic">＋</span><span style="flex:1"><em lang="ja">算数</em><span class="small">每天 5 題</span></span>')}
 ${B('list','<span class="ic" lang="ja">表</span><span><em>漢字表</em><span class="small">1～4 年級</span></span>')}${B('nb:m::'+g,'<span class="ic">÷</span><span><em>計算簿</em><span class="small">同類題多練</span></span>')}${B('days',`<span class="ic" lang="ja">簿</span><span><em>紀錄</em><span class="small">每日 PDF</span></span>`)}</section></div>${nav('home')}</div>`},
list:()=>{const g=V.g,A=all(g),N=40,m=Math.ceil(A.length/N),n=V.n||0;return`<div class="scr">${top(`漢字表 <small>${g} 年級 ${A.length} 字，練過 ${A.filter(knows).length} 字</small>`,V.from||'home')}<div class="main"><div class="chips">${[1,2,3,4].map(i=>B('lg:'+i,i+' 年級','',`aria-pressed="${i==g}"`)).join('')}</div><div class="table" lang="ja">${A.slice(n*N,n*N+N).map(j=>B('wb:'+j,j,knows(j)?'did':'',`aria-label="${j}${knows(j)?'，練過':''}"`)).join('')}</div><div class="msg" id="msg"><div>點一個字，就去練習簿寫它的音讀和訓讀。灰底是練過的字。</div></div></div><div class="foot">${B('lp:-1','＜ 上一頁','',n?'':'disabled')}<span class="row">${n+1} / ${m}</span>${B('lp:1','下一頁 ＞','',n<m-1?'':'disabled')}</div></div>`},
nb:()=>{const s=V.s,q=page(),L=NB[s],ch=SUMS.map((x,i)=>[i,x.t]).filter(([i])=>SUMS[i].g==q.g);
 return`<div class="scr">${top(`計算簿 <small>${q.g} 年級 第 ${V.n+1} 頁</small>`,'home')}<div class="main" style="gap:10px"><div class="chips wrapc">${ch.map(([v,t])=>B('nb:'+s+':'+v+':'+q.g,t,'',`aria-pressed="${v==q.sel}"`)).join('')}</div>
 <div class="write ${S.hand}">${tools()}<div class="pad"><div class="sheet" style="--ar:8/9"><div class="sums">${q.q.map((z,i)=>{const h=q.r[i];return`<div class="${h&&!h.ok?'no':''}"><span>${z[0]} ${z[1]} ${z[2]} ＝</span>${B('cell:'+i,q.a[i]||'？','',`aria-label="第 ${i+1} 題答案"`)}${h?.ok?`<i class="r">${maru(36)}</i>`:''}</div>`}).join('')}</div><canvas id="cv" aria-label="練習簿"></canvas></div></div></div>
 <div class="msg" id="msg">${V.msg||(q.done?`${hana(52)}<div><b>這一頁寫完了！</b></div>`:'<div>在格子裡列式計算，再點「？」寫答案。</div>')}</div></div>
 <div class="foot">${B('step:-1','＜ 上一頁','',V.n?'':'disabled')}${B('check','檢查','go')}${B('step:1',V.n<L.length-1?'下一頁 ＞':'新的一頁','',V.n<L.length-1||used(q)?'':'id="nx" disabled')}</div>${V.pad?pad('',0,`${q.q[V.pad-1].slice(0,3).join(' ')} ＝ ${q.a[V.pad-1]||'？'}`,extra(q.q[V.pad-1])):''}</div>`},
wb:()=>{const L=day().it,q=L[V.n],l=V.lay=layout(q),last=V.n>=L.length-1,ks=[...q.w].filter(K);
 const od=()=>{const j=ks[(V.od-1)%ks.length],k=K(j);return`<div class="msg"><div><b lang="ja">${j}</b> ${PATHS[j].length} 畫${k.t==j?'':`，台灣寫「${k.t}」`}</div>${ks.length>1?B('od','下一個字'):''}</div><div class="steps wrapc" aria-label="筆順">${PATHS[j].map((_,n)=>`<svg viewBox="0 0 109 109">${strokes(j,i=>i<=n+1&&`stroke="${i==n+1?'var(--main)':'#999'}" stroke-width="${i==n+1?9:5}"`)}</svg>`).join('')}</div>`};
 return`<div class="scr">${top(`<span class="wd"><b lang="ja">${q.w}</b><span lang="ja">${q.r}</span><i lang="ja">${q.on?'音読み':'訓読み'}</i>${S.hint=='full'?`<span>${q.z}</span>`:''}</span>`,'home',B('say','聽發音'))}<div class="main" style="gap:10px"><div class="chips"><span class="cnt">今天 ${goal(doneWords())}/${GOAL}</span>${B('odt',V.od?'回去寫字':'看筆順','',`aria-pressed="${!!V.od}"`)}${B('list:'+q.g,'漢字表')}</div>
 ${V.od?`<div class="ordr">${od()}</div>`:`<div class="write ${S.hand}">${tools()}<div class="pad"><div class="sheet" style="--ar:${l.c}/${l.r*l.n}"><svg class="g" id="guide" viewBox="0 0 ${l.c*109} ${l.r*l.n*109}"></svg><canvas id="cv" aria-label="練習簿"></canvas></div></div></div>
 <div class="msg" id="msg">${V.msg||(q.done?`${maru()}<div><b>這個寫完 ${REPS} 次了！</b></div>`:`<div>右上角是範字，照順序寫 ${REPS} 次。</div>`)}</div>`}</div>
 <div class="foot">${B('step:-1','＜ 上一個','',V.n&&!V.od?'':'disabled')}${B('check','檢查','go',V.od?'disabled':'')}${B('step:1','下一個 ＞','',V.od?'disabled':!last||cells(q)?'':'id="nx" disabled')}</div></div>`},
days:()=>{const L=Object.keys(D).filter(d=>filled(d)).sort().reverse().slice(0,5);
 return`<div class="scr">${top('練習紀錄',V.from||'home')}<div class="main">${L.length?L.map(d=>{const n=D[d].it.filter(q=>cells(q)),full=filled(d),st=!APP?'':S.up?(D[d].up>=full?'已傳到雲端':'還沒傳到雲端'):D[d].sv>=full?'已存成 PDF':'還沒存成 PDF';return`<div class="day"><p><b>${d==today()?'今天':d.replace(/-/g,'/')}</b>　${n.length} 個　${st}<br><span lang="ja">${n.slice(0,12).map(q=>q.w).join('、')}${n.length>12?'…':''}</span></p>${APP?B('pdf:open:'+d,'看 PDF')+B('pdf:share:'+d,'傳送')+(S.up?B('pdf:up:'+d,'傳到雲端','go'):''):B('pdf:down:'+d,'下載 PDF')}</div>`}).join(''):'<p style="font-size:20px">還沒有練習紀錄。</p>'}<div class="msg" id="msg"><div>${APP?`每天的練習會自動存成 PDF，放在平板的 Documents/Kanji 資料夾${S.up?'，並傳到 Google 雲端硬碟':''}。`:'在瀏覽器試用時，請自己下載 PDF。'}</div></div></div>${nav('')}</div>`},
fill:()=>{const k=K(V.j),q=FILL[V.j].replace(/ /g,'').replace(/\[(.+?)\|(.+?)\]/,(_,a,b)=>`<span class="t"><span class="yo">${b}</span><span class="bk">${V.ok?a:'　'}</span></span>`);
 return`<div class="scr">${top(`填空題 <small>${V.g} 年級${V.only?' 複習':` 今天第 ${V.n} 題`}</small>`,V.only?'book':'home',B('say','聽句子'))}<div class="main" style="gap:10px"><div class="row">${B('hm:0','自己想','',`style="flex:1" aria-pressed="${!V.h}"`)}${B('hm:1','提示模式','',`style="flex:1" aria-pressed="${V.h}"`)}</div>
 <div class="write ${S.hand}">${tools()}<div class="fill"><div class="pad"><div class="sq"><svg viewBox="0 0 109 109" id="guide"></svg><canvas id="cv" aria-label="寫字格"></canvas></div></div><div class="col"><div class="tate" lang="ja">${ruby(q)}</div></div></div></div>
 <div class="msg ${V.ok?'good':''}" id="msg">${V.ok?`${maru()}<div><b>寫對了！</b>${V.used?`「<span lang="ja">${V.j}</span>」用過提示，之後會更常出現。`:V.miss?'':'沒有看提示，好厲害。'}${V.tip?`<br>小提醒：${V.tip}`:''}</div>`:`<div>${V.h?`${k.t==V.j?'':`台灣寫「${k.t}」，`}日本寫「<span lang="ja">${V.j}</span>」。照著虛線寫一次。`:'看旁邊的假名，把漢字寫在格子裡。'}</div>`}</div></div>
 <div class="foot">${V.ok?B('nf',V.only?'回錯題本':V.n%GOAL?'下一題 ＞':'寫完了','go'):B('check','檢查','go')}</div></div>`},
math:()=>{const M=daily().m,m=Q(),h=KEYS[V.kw],q=(m.q||'').replace(/\[(.+?)\]/g,(_,w)=>{const p=plain(w);return S.hint=='off'?w:`<button class="kw" data-a="kw:${p}" aria-pressed="${V.kw==p}">${w}</button>`});
 return`<div class="scr">${top(`<span lang="ja">算数</span> <small>${m.g} 年級 ${V.fix?'複習':`第 ${V.i+1} / ${M.length} 題`}</small>`,V.fix?'book':'home',B('say','聽題目'))}<div class="main" style="gap:10px">${m.q?`<p class="q" lang="ja">${ruby(q)}</p>`:`<p class="calc">${m.a} ${m.o} ${m.b} ＝</p>`}
 <div class="msg" id="msg">${V.msg||`<div>${h?(S.hint=='full'?`<b><span lang="ja">${V.kw}</span>：${h[0]}（${h[1]}）</b><br>${h[2]}`:`<b><span lang="ja">${V.kw}</span>：${h[1]}</b>`):!m.q?'在計算紙上算，再點「？」寫答案。':S.hint=='off'?'先讀題目，再想要用哪一種計算。':'點虛線框的字，看看是什麼意思。'}</div>${m.c?B('cherry','<span lang="ja">さくらんぼ</span>','',`aria-pressed="${!!V.ch}"`):''}`}</div>
 <div class="write ${S.hand}">${tools()}<div class="grid" style="align-self:stretch"><svg id="guide"></svg><canvas id="cv" aria-label="計算紙"></canvas></div></div>
 <div class="row wrap ans">${m.q?`<b lang="ja">しき</b><span class="ops">${['＋','−','×','÷'].map(o=>B('op:'+o,o,'',`aria-pressed="${V.op==o}"`)).join('')}</span>`:''}<span class="row" style="gap:8px;font-size:22px"><b lang="ja" style="font-size:16px">こたえ</b>${B('pad',V.ans||'？','box','aria-label="輸入答案" lang="ja"')}<span lang="ja">${m.u||''}</span></span></div></div>
 <div class="foot">${B('step:-1','＜ 上一題','',V.i>0?'':'disabled')}${B('check','對答案','go')}${B('step:1','下一題 ＞','',!V.fix&&V.i<M.length-1?'':'disabled')}</div>${V.pad?pad(V.ans,0,V.ans||'？',extra([m.a,m.o,m.b,m.s])):''}</div>`},
stamp:()=>`<div class="scr"><div class="mid">${hana(280,V.q)}<h2 lang="ja">${['もうすこし','よくできました','たいへんよくできました'][V.q]}</h2><p>${['再加油一點，錯的已經放進錯題本。','寫得不錯！','做得非常好！'][V.q]}<br>得到第 ${S.stamps.length} 個印章。</p>${B('home','回首頁','go','style="min-width:200px"')}</div></div>`,
stamps:()=>`<div class="scr">${top('印章冊')}<div class="main"><p style="margin:0;font-size:20px">練習簿寫完 5 個、填空 5 題、算數 5 題，或計算簿寫完一頁，各得到一個花丸。</p><div class="stampbook">${Array.from({length:Math.max(20,Math.ceil(S.stamps.length/5)*5)},(_,i)=>`<div>${i<S.stamps.length?hana('86%'):i+1}</div>`).join('')}</div></div>${nav('stamps')}</div>`,
book:()=>`<div class="scr">${top('<span lang="ja">まちがい直しノート</span>','home')}<div class="main">${S.book.length?`<p style="margin:0;font-size:20px">寫對一次，就會從這裡消失。</p><div class="qs">${S.book.slice(0,6).map(b=>B('fix:'+b.k,`<span lang="ja" style="font-size:${K(b.k)?44:18}px;${K(b.k)?'':'flex:1'}">${K(b.k)?b.k:show(b.q)}</span><span>${b.why}</span>`)).join('')}</div>${S.book.length>6?`<p class="small" style="margin:0">還有 ${S.book.length-6} 個，寫對後會往前補。</p>`:''}`:`<div class="mid">${maru(150)}<h2>全部訂正完了</h2></div>`}</div>${nav('')}</div>`,
pin:()=>`<div class="scr">${top('家長設定','home')}<div class="mid"><h2>請輸入 4 位數密碼</h2><p>${V.bad||'這裡是給家長用的。'}</p><p class="dots">${dots(V.ans)}</p></div>${pad(V.ans,1)}</div>`,
parent:()=>{const o=(k,l,a)=>`<div><span>${l}</span>${a.map(([v,t])=>B(`set:${k}:${v}`,t,'',`aria-pressed="${String(S[k])==String(v)}"`)).join('')}</div>`;const n=pool(S.grade),f=n.filter(x=>S.did[wkey(x)]).length;
 return`<div class="scr">${top('家長設定','home')}<div class="main"><p style="margin:0;font-size:19px">${S.grade} 年級的字詞共 <b>${n.length}</b> 個，練過 <b>${f}</b> 個。<br>最近要看提示的字：<b lang="ja">${hinted(S.grade).slice(0,20).join('、')||'沒有'}</b></p><div class="set">${o('grade','年級',[[1,'1'],[2,'2'],[3,'3'],[4,'4']])}${o('hint','中文提示',[['full','中文'],['op','只給符號'],['off','不提示']])}${o('ruby','漢字注音（ふりがな）',[[true,'顯示'],[false,'隱藏']])}${o('rate','發音速度',[[.5,'慢'],[.8,'中'],[1,'正常']])}${o('rest','休息提醒（分鐘）',[[15,'15'],[20,'20'],[25,'25']])}${o('hand','慣用手',[['l','左手'],['r','右手']])}${o('lock','手寫輸入',[[true,'只用筆'],[false,'筆和手指']])}${o('scr','螢幕',[['color','彩色'],['bw','黑白']])}<div>${B('days','練習紀錄 PDF')}${B('drive','Google 雲端硬碟')}${B('newpin','更改密碼')}${B('about','關於')}${B('reset','清除所有紀錄')}</div></div></div></div>`},
drive:()=>`<div class="scr">${top('Google 雲端硬碟','parent')}<div class="main txt"><p>現在：<b>${S.up?'每天的 PDF 會自動傳到雲端硬碟。':'PDF 只存在平板裡。'}</b></p><p>想手動傳，在「練習紀錄」按「傳送」，再選 Google 雲端硬碟就可以，不用設定。</p><p>想每天自動傳，要先在電腦上做一次設定：照 App 的 GitHub 頁面說明，在 Google Apps Script 建立自己的上傳網址，再貼到下面。</p><div class="row wrap"><input id="up" type="url" inputmode="url" autocomplete="off" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(S.up)}" aria-label="上傳網址">${B('upsave','測試並儲存','go')}${S.up?B('upoff','停用'):''}</div><div class="msg" id="msg"><div>這個網址只能用來存 PDF，不要給別人。</div></div></div></div>`,
about:()=>`<div class="scr">${top('關於','parent')}<div class="main txt"><p><b>墨墨學堂</b>${APP?' '+APP.version():''}</p><p>漢字依日本 2020 年度起的學年別漢字配當表，1～4 年級共 642 字。詞、句子和算數題是自編的，沒有經過日本教師審定。</p><p>檢查寫字時主要看字形，筆順和連筆只提醒，不判斷とめ、はね、はらい。</p><p>練習紀錄只存在這台平板。移除 App 會清掉紀錄，已經存好的 PDF 會留著。</p><ul><li>筆順：KanjiVG，© Ulrich Apel，CC BY-SA 3.0</li><li>讀音核對：KANJIDIC（EDRDG），CC BY-SA 4.0</li><li>新舊字形對照：OpenCC，Apache License 2.0</li><li>字型：Klee One、LXGW WenKai TC、Nunito，SIL Open Font License 1.1</li></ul></div></div>`,
rest:()=>`<div class="scr"><div class="mid"><svg width="220" height="150" viewBox="0 0 220 150" aria-hidden="true"><g fill="none" stroke="#000" stroke-width="5" stroke-linecap="round"><path d="M20 75Q110 -10 200 75Q110 160 20 75Z"/><path d="M20 75Q110 130 200 75" /></g></svg><h2>眼睛休息 5 分鐘</h2><p>看看窗外遠遠的地方，喝口水。</p>${B('rested','休息好了','go')}</div></div>`};
// 答案需要小數點、分數線或あまり時，數字鍵上面多一排
const extra=z=>{const t=z.join('');return/あまり/.test(z[3])?['あまり']:/\//.test(t)?['/']:/\./.test(t)?['.']:[]};
const show=m=>m.q?plain(m.q):`${m.a} ${m.o} ${m.b} ＝`;
const dots=v=>'●'.repeat((v||'').length).padEnd(4,'○');
const esc=t=>String(t).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
const pad=(v,pin,t,x=[])=>`<div class="pop" ${pin?'style="position:static"':''}>${t?`<p lang="ja">${t}</p>`:''}${x.map(k=>B('n:'+k,k=='/'?'／（分數線）':k=='.'?'．（小數點）':'あまり（餘）','wide')).join('')}${[1,2,3,'del',4,5,6,0,7,8,9,'ok'].map(n=>B('n:'+n,n=='del'?'刪除':n=='ok'?'好了':n,n=='ok'?'go':'')).join('')}</div>`;
function render(keep){
 const old=keep&&ink?.s;ink?.ro.disconnect();ink=null;app.dataset.scr=S.scr;app.innerHTML=P[V.p]();fitPads();
 const c=$('#cv',app);if(c){ink=new Ink(c);if(old)ink.s=old;ink.wd=V.p=='fill'?.026:V.p=='wb'?.026/V.lay.c:.006;if(V.p=='nb'){ink.s=page().s;ink.done=inked}if(V.p=='wb'){ink.s=toSheet(item(),V.lay);ink.done=inkedWord}guide()}}
// 寫字格取可用空間裡最大的尺寸；--ar 是寬高比
function fitPads(){const e=$('.pad',app);if(!e)return;const f=e.firstElementChild,[a,b]=(f.style.getPropertyValue('--ar')||'1/1').split('/').map(Number),w=Math.floor(Math.min(e.clientWidth,e.clientHeight*a/b));f.style.width=w+'px';f.style.height=Math.floor(w*b/a)+'px'}
// 筆跡改變後存檔；改過的格子要重新批改
function inked(){const q=page();q.s=ink.s;saveNB();unlockNext(used(q))}
const unlockNext=ok=>{const b=$('#nx');if(b&&ok){b.disabled=false;b.removeAttribute('id')}};
// ---------- 國語練習簿 ----------
const item=()=>day().it[V.n];
// 一格範字加 5 遍，共 6 組；挑出讓格子最大的排法。c＝每排幾組，r＝幾排，n＝詞的字數
function layout(q){const n=q.w.length,W=app.clientWidth,H=app.clientHeight,small=W<=520,w=W-(small?20:110),h=H-(small?345:300);
 return[[6,1],[3,2],[2,3]].map(([c,r])=>({c,r,n,z:Math.min(w/c,h/(r*n))})).sort((a,b)=>b.z-a.z)[0]}
// 第 t 組第 i 個字在第幾欄第幾列（直書，由右到左）
const at=(l,t,i)=>[l.c-1-t%l.c,(t/l.c|0)*l.n+i];
const toSheet=(q,l)=>Object.entries(q.s).flatMap(([k,S])=>{const[x,y]=at(l,...k.split('-').map(Number));return S.map(t=>t.map(p=>[(p[0]+x)/l.c,(p[1]+y)/l.c,p[2]]))});
function inkedWord(){const q=item(),l=V.lay,s={},cl=(v,m)=>Math.max(0,Math.min(m,Math.floor(v)));let model=false;
 for(const t of ink.s){const x=cl(t.reduce((a,p)=>a+p[0],0)/t.length*l.c,l.c-1),y=cl(t.reduce((a,p)=>a+p[1],0)/t.length*l.c,l.r*l.n-1),g=(y/l.n|0)*l.c+l.c-1-x;if(!g){model=true;continue}
  const o=[];for(const p of t){const z=[p[0]*l.c-x,p[1]*l.c-y,p[2]],e=o.at(-1);if(!e||p==t.at(-1)||Math.hypot(z[0]-e[0],z[1]-e[1])>.012)o.push(z)}const id=g+'-'+y%l.n;(s[id]||(s[id]=[])).push(o)}
 q.s=s;for(const k in q.ok)if((s[k]||[]).length!=q.ok[k][1])delete q.ok[k];
 if(model){ink.s=toSheet(q,l);ink.draw()}
 if(!saveD())tell('bad','<div>這台裝置的空間滿了，請家長先到「練習紀錄」把 PDF 存好。</div>');guide();unlockNext(cells(q))}
function wordSheet(g){const q=item(),l=V.lay;let h='';
 for(let t=0;t<=REPS;t++){for(let i=0;i<l.n;i++){const[x,y]=at(l,t,i),j=q.w[i],v=q.ok[t+'-'+i];
   h+=`<g transform="translate(${x*109} ${y*109})">${t?cross:''}<rect width="109" height="109" fill="none" stroke="#000" stroke-width="1"/>${!t?strokes(j,()=>'stroke="#000" stroke-width="4.5"'):t==1?strokes(j,()=>'stroke="#d0d0d0" stroke-width="6"')+strokes(j,()=>'stroke="#777" stroke-width=".9" stroke-dasharray="3 3"'):''}${v?v[0]?'<circle cx="96" cy="96" r="7" fill="#fff" stroke="var(--ok)" stroke-width="3.5"/>':'<rect x="5" y="5" width="99" height="99" fill="none" stroke="var(--ng)" stroke-width="4" stroke-dasharray="8 6"/>':''}</g>`}
  const[x,y]=at(l,t,0);h+=`<rect x="${x*109}" y="${y*109}" width="109" height="${l.n*109}" fill="none" stroke="#000" stroke-width="3"/>`}
 g.innerHTML=h}
function checkWord(){const q=item(),n=REPS*q.w.length;let why='';
 for(const k in q.s){if(!q.s[k].length)continue;const j=q.w[k.split('-')[1]],o=check(j,q.s[k]);q.ok[k]=[o.err.length?0:1,q.s[k].length];if(o.err.length&&!why)why=`「<span lang="ja">${j}</span>」${o.err[0]}`}
 const v=Object.values(q.ok),ok=v.filter(x=>x[0]).length,bad=v.length-ok;let cls='';
 if(ok==n){cls='good';if(!q.done){q.done=1;S.did[q.w+'|'+q.r]=1;S.book=S.book.filter(b=>!q.w.includes(b.k));const c=doneWords(),st=c%GOAL==0;if(st)S.stamps.push(1);save();V.msg=st?`${hana(52)}<div><b>${c==GOAL?'今天的漢字練習完成了！':`又練完 ${GOAL} 個！`}</b>得到第 ${S.stamps.length} 個印章。</div>${daily().f<GOAL?B('fill','去填空題','go'):''}`:`${maru()}<div><b>寫對 ${REPS} 次了！</b>${c<GOAL?`今天還有 ${GOAL-c} 個。`:''}</div>`}}
 else if(!v.length)V.msg='<div>還沒有寫喔，先寫幾格再檢查。</div>';
 else{cls=bad?'bad':'good';V.msg=`<div>寫對 ${ok} 格`+(bad?`，虛線框的 ${bad} 格再寫一次。<br>${why}`:`，還有 ${n-ok} 格。`)+`</div>${bad?B('redo','擦掉重寫'):''}`}
 saveD();render();$('#msg').className='msg '+cls;V.msg=''}
// ---------- 每日 PDF ----------
// 每頁畫成 A4 圖片再包成 PDF，所以不用嵌入字型
async function makePdf(d){const W=1240,H=1754,M=70,Z=118,L=D[d].it.filter(q=>cells(q)),pages=[];let c,x,y=H;
 const F=(n,ja=1)=>`600 ${n}px ${ja?'"Klee One"':'"LXGW WenKai TC"'},"LXGW WenKai TC",serif`;
 await Promise.all([document.fonts.load(F(40),L.map(q=>q.w+q.r).join('')+'音訓読み練習簿月日'),document.fonts.load('700 40px "LXGW WenKai TC"','練習簿年月日個字詞'+L.map(q=>q.z).join(''))]).catch(()=>{});
 const add=()=>{c=document.createElement('canvas');c.width=W;c.height=H;x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,W,H);x.fillStyle='#000';pages.push(c);y=M};
 const line=(P,w)=>{x.lineWidth=w;x.lineCap=x.lineJoin='round';x.beginPath();P.forEach((p,i)=>i?x.lineTo(...p):x.moveTo(...p));if(P.length<2)x.lineTo(P[0][0]+.1,P[0][1]);x.stroke()};
 add();const[Y,m,e]=d.split('-').map(Number);x.font=F(46);x.fillText(`練習簿　${Y}年${m}月${e}日`,M,y+46);x.font=F(28,0);x.textAlign='right';x.fillText(`共 ${L.length} 個字詞`,W-M,y+44);x.textAlign='left';y+=90;
 for(const q of L){const n=q.w.length,h=66+n*Z+34;if(y+h>H-M)add();
  x.font=F(38);x.fillText(q.w,M,y+42);let u=M+x.measureText(q.w).width+24;x.font=F(28);const t=`${q.r}（${q.on?'音読み':'訓読み'}）`;x.fillText(t,u,y+40);u+=x.measureText(t).width+12;x.font=F(28,0);x.fillText(q.z,u,y+40);
  for(let k=0;k<=REPS;k++)for(let i=0;i<n;i++){const X=W-M-(k+1)*Z-k*62,T=y+62+i*Z;x.strokeStyle='#999';x.lineWidth=1.5;x.setLineDash([6,6]);if(k){x.beginPath();x.moveTo(X+Z/2,T);x.lineTo(X+Z/2,T+Z);x.moveTo(X,T+Z/2);x.lineTo(X+Z,T+Z/2);x.stroke()}x.setLineDash([]);x.strokeStyle='#000';x.lineWidth=2.5;x.strokeRect(X,T,Z,Z);
   if(!k){x.save();x.translate(X,T);x.scale(Z/109,Z/109);x.lineWidth=4.5;x.lineCap=x.lineJoin='round';PATHS[q.w[i]].forEach(p=>x.stroke(new Path2D(p)));x.restore()}
   else{(q.s[k+'-'+i]||[]).forEach(S=>line(S.map(p=>[X+p[0]*Z,T+p[1]*Z]),4));const v=q.ok[k+'-'+i];if(v){x.strokeStyle=v[0]?'#2e7d32':'#c62828';x.lineWidth=3.5;x.beginPath();if(v[0])x.arc(X+Z-15,T+Z-15,8,0,7);else{x.setLineDash([9,7]);x.rect(X+6,T+6,Z-12,Z-12)}x.stroke();x.setLineDash([])}}}
  y+=h}
 const enc=new TextEncoder(),parts=[],off=[];let len=0;const put=b=>{b=typeof b=='string'?enc.encode(b):b;parts.push(b);len+=b.length},obj=(i,b)=>{off[i]=len;put(`${i} 0 obj\n`);b.forEach(put);put('\nendobj\n')};
 put('%PDF-1.4\n');const n=pages.length;obj(1,['<</Type/Catalog/Pages 2 0 R>>']);obj(2,[`<</Type/Pages/Count ${n}/Kids[${pages.map((_,i)=>3+i*3+' 0 R').join(' ')}]>>`]);
 pages.forEach((p,i)=>{const o=3+i*3,j=Uint8Array.from(atob(p.toDataURL('image/jpeg',.85).split(',')[1]),z=>z.charCodeAt(0)),t='q 595 0 0 842 0 0 cm /I Do Q';
  obj(o,[`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</XObject<</I ${o+1} 0 R>>>>/Contents ${o+2} 0 R>>`]);obj(o+1,[`<</Type/XObject/Subtype/Image/Width ${W}/Height ${H}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${j.length}>>\nstream\n`,j,'\nendstream']);obj(o+2,[`<</Length ${t.length}>>\nstream\n${t}\nendstream`])});
 const at0=len,N=3+n*3;put(`xref\n0 ${N}\n0000000000 65535 f \n`+off.slice(1).map(v=>String(v).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<</Size ${N}/Root 1 0 R>>\nstartxref\n${at0}\n%%EOF`);
 return new Blob(parts,{type:'application/pdf'})}
const pdfName=d=>`練習簿_${d}.pdf`;
const b64=b=>new Promise((ok,no)=>{const f=new FileReader;f.onload=()=>ok(f.result.split(',')[1]);f.onerror=no;f.readAsDataURL(b)});
// 傳到家長自己的 Google Apps Script（tools/drive-upload.gs），由它存進雲端硬碟
async function post(url,body){const c=new AbortController,t=setTimeout(()=>c.abort(),60000);try{const r=await(await fetch(url,{method:'POST',body:JSON.stringify(body),signal:c.signal})).json();if(!r.ok)throw 0}finally{clearTimeout(t)}}
// 存成 PDF 放進平板；同一天的檔案會蓋掉舊的
async function store(d){const n=filled(d),data=await b64(await makePdf(d)),ok=APP.savePdf(pdfName(d),data);if(ok){D[d].sv=n;saveD()}return{n,data,ok}}
const upload=async(d,r)=>{await post(S.up,{name:pdfName(d),data:r.data});if(D[d])D[d].up=r.n;saveD()};
let busy=false;
async function pdf(how,d){if(busy)return;busy=true;const say=(c,t)=>V.p=='days'&&tell(c,`<div>${t}</div>`);say('','正在做 PDF，請等一下。');
 try{if(how=='down'){const a=document.createElement('a');a.href=URL.createObjectURL(await makePdf(d));a.download=pdfName(d);a.click();say('','PDF 做好了。')}
  else{const r=await store(d);if(!r.ok)say('bad','PDF 沒有存成功。請確認平板還有空間，也允許 App 存檔。');
   else if(how=='up'){try{await upload(d,r);if(V.p=='days')render();say('good','已傳到 Google 雲端硬碟。')}catch{say('bad','沒有傳成功。PDF 已經存在平板裡，請確認網路後再試。')}}
   else{const ok=how=='open'?APP.openPdf(pdfName(d)):APP.sharePdf(pdfName(d));if(V.p=='days')render();say(ok?'':'bad',ok?'PDF 在平板的 Documents/Kanji 資料夾。':'這台裝置沒有可以打開 PDF 的 App，檔案在 Documents/Kanji 資料夾。')}}}
 catch{say('bad','PDF 沒有做成功，請再試一次。')}busy=false}
// 自動存：離開 App 時，以及打開 App 時補之前沒存到的
async function autoSave(){if(!APP||busy)return;busy=true;for(const d of Object.keys(D).sort()){const n=filled(d);if(!n)continue;
  try{let r=null;if(D[d].sv<n)r=await store(d);if(S.up&&!((D[d]&&D[d].up)>=n)&&navigator.onLine){r=r||await store(d);await upload(d,r)}}catch{}}busy=false}
// 沒看提示時不能洩漏答案，所以不說哪一筆錯
function checkFill(){const j=V.j,n=ink.s.length;if(!n)return tell('','<div>還沒有寫字喔，先寫寫看。</div>');
 const o=check(j,ink.s);
 if(!o.err.length){V.ok=true;V.tip=o.tip;if(!V.used){if(S.w[j])S.w[j]--;if(!V.miss)S.book=S.book.filter(b=>b.k!=j)}if(!V.only){const d=daily();d.f++;if(!V.used&&!V.miss)d.fr++}save();return render(1)}
 V.miss=true;wrong(j,'填空題寫錯');save();
 if(V.h)guide(o.bad);
 tell('bad',`<div>${V.h?o.err.slice(0,2).join('<br>'):n==K(j).tn&&K(j).t!=j?'還不對。這會不會是台灣的寫法呢？':'還不對，再想想看。想不起來可以按「提示模式」。'}</div>${B('again','再試一次')}`)}
function checkPage(){const q=page(),bad=[],n=6;
 q.q.forEach((z,i)=>{if(q.a[i]==='')delete q.r[i];else{q.r[i]={ok:same(q.a[i],z[3])};if(!q.r[i].ok)bad.push(i)}});
 const ok=Object.values(q.r).filter(x=>x.ok).length,rest=n-ok-bad.length;let cls='';
 if(ok==n){cls='good';if(!q.done){q.done=1;S.stamps.push(1);save()}V.msg=`${hana(52)}<div><b>整頁都對了！</b>得到第 ${S.stamps.length} 個印章。</div>`}
 else if(!ok&&!bad.length)V.msg='<div>還沒有寫喔，先寫幾題再檢查。</div>';
 else{cls=bad.length?'bad':'good';V.msg=`<div>寫對 ${ok} 題`+(bad.length?`，虛線框的 ${bad.length} 題再算一次。`:`，還有 ${rest} 題。`)+'</div>'}
 saveNB();render();$('#msg').className='msg '+cls;V.msg=''}
function guide(bad){const g=$('#guide');if(!g)return;if(V.p=='wb')return wordSheet(g);
 if(V.p=='fill'){const j=V.j,b=bad||[];g.innerHTML=cross+(V.h?strokes(j,()=>'stroke="#c9c9c9" stroke-width="6"')+strokes(j,()=>'stroke="#777" stroke-width=".9" stroke-dasharray="3 3"')+PATHS[j].map((_,i)=>{const[x,y]=start(j,i+1);return`<text x="${x-6}" y="${y-1}" font-size="7" font-weight="800" fill="#000">${i+1}</text>`}).join(''):'')+strokes(j,i=>b.includes(i)&&'stroke="var(--ng)" stroke-width="3" stroke-dasharray="5 5"')}
 else if(V.ch){const m=Q(),sub=m.o=='−',x=sub?70:150;g.innerHTML=`<g font-size="34" font-weight="800" text-anchor="middle"><text x="70" y="50">${m.a}</text><text x="110" y="50">${m.o}</text><text x="150" y="50">${m.b}</text></g><g fill="#fff" stroke="#000" stroke-width="2.5"><path d="M${x} 60L${x-26} 88M${x} 60L${x+26} 88"/><circle cx="${x-28}" cy="108" r="21"/><circle cx="${x+28}" cy="108" r="21"/></g>`}
 else g.innerHTML=''}
const tell=(cls,h)=>{const m=$('#msg');m.className='msg '+cls;m.innerHTML=h};
const wrong=(k,why,q)=>{const f=S.book.find(b=>b.k==k);if(f)f.why=why;else S.book.push({k,why,q})};
// 每答對一題記一次；一組 5 題都對就給印章
function checkMath(){const m=Q(),d=daily();if((m.q&&!V.op)||!V.ans)return tell('bad',`<div>${m.q&&!V.op?'先選要用哪一種計算（＋ − × ÷）。':'算好以後，點「？」寫答案。'}</div>`);
 const o=!m.q||V.op==m.o,n=same(V.ans,m.s),ks=[...(m.q||'').matchAll(/\[(.+?)\]/g)].map(z=>plain(z[1])),id=show(m);
 if(!o||!n){m.miss=1;wrong(id,!m.q||o?'計算錯誤':'選錯計算方法',{...m,ok:0});save();
  return tell('bad',`<div>${o?(m.q?'計算方法選對了，數字':'數字')+'再算一次看看。':`再讀一次題目，想想「<span lang="ja">${ks[0]}</span>」是什麼意思。`}</div>${o||S.hint=='off'?'':B('kw:'+ks[0],'看小提示')}`)}
 let bt='';if(V.fix){S.book=S.book.filter(b=>b.k!=id);bt=B('book','回錯題本','go')}
 else{if(!m.ok){m.ok=1;d.mc++;if(d.m.every(x=>x.ok))S.stamps.push(1)}
  if(d.m.every(x=>x.ok)){V.q=[2,2,1,1,0,0][d.m.filter(x=>x.miss).length];bt=B('stamp','領印章','go')}else bt=B('nm','下一題 ＞','go')}
 save();tell('good',`${maru()}<div><b><span lang="ja">${m.q?'しき ':''}</span>${m.a} ${m.o} ${m.b} ＝ <span lang="ja">${m.s}</span></b></div>${bt}`)}
function act(a,el){const[c,x,y]=a.split(':');
 const A={home:()=>go('home'),stamps:()=>go('stamps'),book:()=>go('book'),pin:()=>go('pin'),rest:()=>go('rest'),
 newpin:()=>go('newpin'),about:()=>go('about'),drive:()=>go('drive'),parent:()=>go('parent'),first:()=>go('first'),
 upsave:async()=>{const u=$('#up').value.trim();if(!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u))return tell('bad','<div>網址不對。應該是 https://script.google.com/macros/s/ 開頭，/exec 結尾。</div>');
  el.disabled=true;tell('','<div>正在測試…</div>');try{await post(u,{ping:1});S.up=u;save();if(V.p=='drive'){render();tell('good','<div>可以用了。之後每天的 PDF 會自動傳過去。</div>')}autoSave()}catch{if(V.p=='drive'){el.disabled=false;tell('bad','<div>連不上。請確認網路，也確認部署時的存取權選「所有人」。</div>')}}},
 upoff:()=>{S.up='';save();render()},
 // 今天的 5 題都做完以後再按，就出新的一組
 math:()=>{const d=daily();if(d.m.length&&d.m.every(m=>m.ok))d.m=[];const M=mathSet();save();go('math',{i:Math.max(0,M.findIndex(m=>!m.ok))})},
 nm:()=>{const M=daily().m,i=M.findIndex((m,k)=>k>V.i&&!m.ok);go('math',{i:i<0?M.findIndex(m=>!m.ok):i})},
 fix:()=>{const k=a.slice(4),b=S.book.find(b=>b.k==k);if(!b)return;K(k)?go('fill',{g:K(k).g,only:k,rec:[],n:1}):go('math',{i:-1,fix:b.q})},
 list:()=>go('list',{g:+x||S.grade,n:0,from:V.p=='wb'?'wb':'home'}),lg:()=>{V.g=+x;V.n=0;render()},lp:()=>{V.n+=+x;render()},
 odt:()=>{V.od=V.od?0:1;render()},od:()=>{V.od++;render()},
 nb:()=>{const[,,,g0]=a.split(':'),L=NB[x],g=+g0||S.grade;
  if(y==='new'||!y){const old=g0?L.findLastIndex(q=>q.g==g):L.length-1;return go('nb',{s:x,n:old>=0?old:newPage(x,g,firstSel(x,g))})}
  const sel=+y;if(V.p=='nb'&&page().sel==sel&&page().g==g)return;go('nb',{s:x,n:newPage(x,g,sel)})},
 fill:()=>go('fill',{g:S.grade,n:daily().f+1,rec:[]}),
 // 同一題開關提示多次只算一次；換到下一題會回到「自己想」
 hm:()=>{if(V.ok)return;if(+x&&!V.used){V.used=true;S.w[V.j]=Math.min(3,(S.w[V.j]||0)+1);save()}V.h=!!+x;render(1)},
 nf:()=>{const d=daily();if(V.only)return go('book');if(V.n%GOAL==0){const n=d.fr;d.fr=0;S.stamps.push(1);save();return go('stamp',{q:n>=4?2:n>=2?1:0})}go('fill',{...V,n:V.n+1,j:null})},
 cell:()=>{V.pad=+x+1;render()},redo:()=>{const q=item();for(const k in q.ok)if(!q.ok[k][0]){delete q.s[k];delete q.ok[k]}saveD();render();tell('','<div>再寫一次，慢慢來。</div>')},
 // wb:漢字 練那個字的詞；wb::年級 接著今天那個年級的最後一個；都沒寫就接著最後一個
 wb:()=>{const L=day().it;if(x){const P=wordsOf(x),did=new Set(todayItems().map(wq=>wq.w+'|'+wq.r));return go('wb',{n:newItem(P.find(w=>!did.has(wkey(w))&&!S.did[wkey(w)])||P.find(w=>!did.has(wkey(w)))||P[0])})}
  const g=+y||S.grade,i=y?L.findLastIndex(q=>q.g==g):L.length-1;if(i>=0&&L[i].done&&i==L.length-1&&doneWords()<GOAL)return go('wb',{n:newItem(pickWord(g))});go('wb',{n:i>=0?i:newItem(pickWord(g))})},
 days:()=>go('days',{from:V.p=='parent'?'parent':'home'}),pdf:()=>pdf(x,y),
 step:()=>{if(V.p=='wb'){const n=V.n+ +x,g=item().g;return go('wb',{n:n<day().it.length?n:newItem(pickWord(g))})}if(V.p=='nb'){const n=V.n+ +x,q=page();return go('nb',{s:V.s,n:n<NB[V.s].length?n:newPage(V.s,q.g,q.sel)})}go('math',{i:V.i+ +x})},
 pen:()=>tool('pen'),erase:()=>tool('erase'),undo:()=>{ink.s.pop();ink.draw();ink.done?.()},clear:()=>{if(V.p=='nb'||V.p=='wb'){if(!el.dataset.sure){el.dataset.sure=1;el.textContent='整頁清掉？';return}el.textContent='清除';delete el.dataset.sure;ink.s=[];ink.draw();return ink.done()}ink.s=[];ink.draw();guide()},
 lock:()=>{S.lock=!S.lock;save();el.setAttribute('aria-pressed',S.lock);el.textContent=S.lock?'只用筆':'筆和手'},
 say:()=>say(V.p=='wb'?item().r:V.p=='fill'?FILL[V.j].replace(/[\[{].+?\|(.+?)[\]}]/g,'$1'):show(Q()).replace(/＋/g,'たす').replace(/−/g,'ひく').replace(/×/g,'かける').replace(/÷/g,'わる').replace('＝','は')),
 kw:()=>{V.kw=V.kw==x?null:x;render(1)},cherry:()=>{V.ch=!V.ch;render(1)},op:()=>{V.op=x;render(1)},pad:()=>{V.pad=!V.pad;render(1)},
 n:()=>{if(V.p=='nb'){const q=page(),i=V.pad-1;if(x=='ok')V.pad=0;else{q.a[i]=x=='del'?q.a[i].replace(/(あまり|.)$/,''):(q.a[i]+x).slice(0,8);delete q.r[i];saveNB()}return render()}let v=V.ans||'';if(x=='ok'){if(V.p=='pin'){if(v==S.pin)return go('parent');V.ans='';V.bad='密碼不對，再試一次。';return render()}if(V.p=='newpin'){if(v.length<4){V.bad='要 4 個數字。';return render()}if(!V.one)return go('newpin',{one:v});if(v!=V.one)return go('newpin',{bad:'兩次不一樣，請重新設定。'});const first=!S.pin;S.pin=v;save();return go(first?'home':'parent')}V.pad=false}else V.ans=x=='del'?v.replace(/(あまり|.)$/,''):(v+x).slice(0,V.p=='pin'||V.p=='newpin'?4:8);render(1)},
 again:()=>{ink.s=[];ink.draw();guide();tell('','<div>再寫一次，慢慢來。</div>')},
 stamp:()=>go('stamp',{q:V.q}),rested:()=>{t0=Date.now();if(V.back){V=V.back;render()}else go('home')},
 set:()=>{S[x]=y=='true'?true:y=='false'?false:isNaN(+y)?y:+y;save();render()},
 reset:()=>{if(el.dataset.sure){S={...START,w:{},stamps:[],book:[],did:{},day:{}};NB={m:[]};D={};saveNB();saveD();save();go('first')}else{el.dataset.sure=1;el.textContent='再按一次就清除'}},
 check:()=>{if(V.p=='wb')return checkWord();if(V.p=='nb')return checkPage();if(V.p=='fill')return checkFill();checkMath()}};
 A[c]?.()}
function tool(t){ink.tool=t;for(const n of['pen','erase'])$(`[data-a=${n}]`).setAttribute('aria-pressed',n==t)}
// 用筆寫字時手掌可能碰到按鈕，所以筆離開不到 0.7 秒的手指觸碰不算
let penAt=0,byTouch=false;
addEventListener('pointerdown',e=>{if(e.pointerType=='pen')penAt=Date.now();byTouch=e.pointerType=='touch'&&Date.now()-penAt<700},true);
addEventListener('pointermove',e=>{if(e.pointerType=='pen'&&e.pressure)penAt=Date.now()},true);
app.addEventListener('click',e=>{if(byTouch)return;const b=e.target.closest('[data-a]');if(b&&!b.disabled&&!newDay())act(b.dataset.a,b)});
// ---------- 給 Android 外殼呼叫 ----------
// 返回鍵：有上一層就回傳 true，在首頁回傳 false（由外殼關閉 App）
window.appBack=()=>{if(V.pad){V.pad=V.p=='nb'?0:false;render(1);return true}if(V.p=='home'||V.p=='first')return false;const b=$('.top [data-a]',app);if(b&&b.textContent.includes('返回'))act(b.dataset.a,b);else if(V.p=='rest')act('rested');else go('home');return true};
let pausedAt=0,born=today();
window.appPause=()=>{pausedAt=Date.now();autoSave()};
// 離開 5 分鐘以上就當作休息過；隔天打開回到首頁，換成新的一天
window.appResume=()=>{if(Date.now()-pausedAt>3e5)t0=Date.now();newDay()};
const newDay=()=>{if(born==today())return false;born=today();if(S.pin)go('home');return true};
// 進出全螢幕或轉向時，重新挑格子的排法
new ResizeObserver(()=>{fitPads();if(V.p=='wb'&&!V.od&&ink&&ink.id==null){const l=layout(item());if(l.c!=V.lay.c)render()}}).observe(app);
loadData();render();setTimeout(autoSave,3000);
}
