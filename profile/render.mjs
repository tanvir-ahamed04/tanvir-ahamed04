import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { spawnSync } from 'node:child_process';

const root = new URL('../', import.meta.url);
const path = p => new URL(p, import.meta.url).pathname;
const config = JSON.parse(await readFile(path('./config.json'), 'utf8'));
const outDir = path('./cards/');
await mkdir(outDir, { recursive: true });
let si = null, subsetFont = null;
try { si = await import('simple-icons'); } catch { console.warn('simple-icons unavailable; using built-in line icons.'); }
try { const mod = await import('subset-font'); subsetFont = mod.default ?? mod; } catch { console.warn('subset-font unavailable; embedding the local monospace font as-is.'); }

const palettes = {
  light: { bg:'#FBF3EC', border:'#EAD3CC', text:'#1E0B0C', muted:'#7A5E5A', squares:['#F1E2DD','#F7C6BF','#F08A80','#E1141A','#9A0B10'], accent:'#E1141A', empty:'#F1E2DD' },
  dark: { bg:'#140A0B', border:'#2E1A1C', text:'#FBF3EC', muted:'#A98F8B', squares:['#24100F','#5A0D12','#9A1218','#E1141A','#FF5A5E'], accent:'#FF5A5E', empty:'#24100F' }
};
const esc = s => String(s ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;');
const fmt = n => Number(n ?? 0).toLocaleString('en-US');
const svgStart = (w,h,p,title,desc) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-labelledby="title desc"><title id="title">${esc(title)}</title><desc id="desc">${esc(desc)}</desc><defs><style>
@font-face{font-family:JBMono;src:url(data:font/${FONT_FORMAT};base64,${FONT_B64}) format('${FONT_FORMAT}');font-weight:100 900}
*{box-sizing:border-box}text{font-family:JBMono,'DejaVu Sans Mono',monospace}.mono{font-family:JBMono,'DejaVu Sans Mono',monospace}.pop{opacity:1;animation:cycle 12s linear infinite;animation-delay:calc(var(--i,0)*.0004s);transform-box:fill-box;transform-origin:center}@keyframes cycle{0%,6%{opacity:1;transform:scale(1) rotateX(0) translateY(0)}8%{opacity:0;transform:scale(.25) rotateX(90deg) translateY(-6px)}24%,84%{opacity:1;transform:scale(1) rotateX(0) translateY(0)}92%,96%{opacity:0;transform:scale(.25) rotateX(90deg) translateY(-6px)}100%{opacity:1;transform:scale(1) rotateX(0) translateY(0)}}.branch{stroke-dasharray:200;stroke-dashoffset:0;animation:branch 12s ease-in-out infinite}@keyframes branch{0%,8%{stroke-dashoffset:200}24%,84%{stroke-dashoffset:0}92%,100%{stroke-dashoffset:200}}.sweep{animation:sweep 12s ease-in-out infinite}@keyframes sweep{0%,24%{transform:translateX(-1200px);opacity:0}35%{opacity:.32}52%{transform:translateX(1300px);opacity:0}100%{transform:translateX(1300px);opacity:0}}@media(prefers-reduced-motion:reduce){.pop{animation:none!important;opacity:1!important;transform:none!important}.sweep{display:none!important}.branch{animation:none!important;stroke-dashoffset:0!important}}
</style></defs><rect width="100%" height="100%" rx="24" fill="${p.bg}"/><rect x="1" y="1" width="${w-2}" height="${h-2}" rx="23" fill="none" stroke="${p.border}" stroke-width="2"/>`;
const svgEnd = '</svg>';
const rect = (x,y,w,hOrFill,fillOrExtra,maybeExtra) => { const h=typeof hOrFill==='number'?hOrFill:w; const fill=typeof hOrFill==='number'?fillOrExtra:hOrFill; const extra=typeof hOrFill==='number'?(maybeExtra??''):(fillOrExtra??''); return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.max(2,Math.min(w,h)*.17)}" fill="${fill}" ${extra}/>`; };
const text = (x,y,t,size,p,weight=500,cls='') => `<text x="${x}" y="${y}" fill="${p.text}" font-size="${size}" font-weight="${weight}" class="${cls}">${esc(t)}</text>`;
const mono = (x,y,t,size,p,weight=500) => text(x,y,t,size,p,weight,'mono');
const wrapText = (str, max=54) => { const words=String(str).split(/\s+/); const lines=[]; let line=''; for(const word of words){ if((line+' '+word).trim().length>max && line){lines.push(line);line=word;}else line=(line+' '+word).trim(); } if(line)lines.push(line);return lines; };
const withAnim = (body, step=0) => body.replaceAll('class="sq"','class="sq pop"').replaceAll('data-i="', 'style="--i:').replaceAll('"/>','"/>');

const fontCandidates = [path('../node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2'), '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf'];
let fontPath = fontCandidates[1]; for (const candidate of fontCandidates) { try { await access(candidate); fontPath=candidate; break; } catch {} }
const fontFormat = fontPath.endsWith('.woff2') ? 'woff2' : 'truetype';
let font = await readFile(fontPath).catch(()=>Buffer.from(''));
const usedChars = new Set((JSON.stringify(config)+ 'Everything up-to-date git push origin main commits pull requests issues stars repos contributions').split(''));
if (font.length) { if (subsetFont) { try { font = await subsetFont(font, [...usedChars].join(''), { targetFormat:fontFormat }); } catch(e) { console.warn('subset-font fallback:', e.message); } } else { const tmp=path('./data/subset-mono.ttf'); await mkdir(dirname(tmp),{recursive:true}); const run=spawnSync('pyftsubset',[fontPath,`--text=${[...usedChars].join('')}`,`--output-file=${tmp}`],{encoding:'utf8'}); if(run.status===0){font=await readFile(tmp);console.log('Used pyftsubset fallback to embed only the glyphs used by these cards.');} else console.warn('Font subsetting unavailable; embedding the local monospace font as-is.'); } }
const FONT_B64 = font.toString('base64');
const FONT_FORMAT = fontFormat;

const sampleDays = Array.from({length:371},(_,i)=>({date:new Date(Date.UTC(2025,11,11+i)).toISOString().slice(0,10),contributionCount:((i*7+i*i*3)%13<4)?0:((i*13)%8)}));
let data=null, sample=true;
try { data=JSON.parse(await readFile(path('./data/github.json'),'utf8')); sample=false; } catch {}
if (!data) data={ username:config.githubUsername, followers:0, stats:{commits:128,prs:12,issues:7,stars:34,repos:18}, languages:[{name:'Python',size:58,color:'#3572A5'},{name:'JavaScript',size:19,color:'#f1e05a'},{name:'Dart',size:10,color:'#00B4AB'},{name:'C++',size:7,color:'#f34b7d'},{name:'Java',size:6,color:'#b07219'}], contributionCalendar:{totalContributions:486,days:sampleDays}, repositories:[] };
const sampleLabel = sample ? `<text x="${0}" y="${0}"/>` : '';
const labelSample = (x,y,p) => sample ? `<text x="${x}" y="${y}" fill="${p.muted}" font-size="12" class="mono">SAMPLE DATA</text>` : '';

// Build a face mosaic from the uploaded portrait; crop tightly around the face.
let face=[];
try {
  const meta=await sharp(config.photo).metadata();
  const left=Math.max(0,Math.round(meta.width*.29)), top=Math.max(0,Math.round(meta.height*.025));
  const side=Math.min(Math.round(meta.width*.42),Math.round(meta.height*.42),meta.width-left,meta.height-top);
  const raw=await sharp(config.photo).extract({left,top,width:side,height:side}).resize(40,40,{fit:'fill'}).removeAlpha().raw().toBuffer();
  for(let i=0;i<1600;i++){const r=raw[i*3],g=raw[i*3+1],b=raw[i*3+2];const lum=(r+g+b)/3;const sat=Math.max(r,g,b)-Math.min(r,g,b);const bg=(lum>178 && sat<38)||(lum<45&&sat<20);const shade=Math.min(4,Math.max(0,Math.floor((255-lum)/52)));face.push(bg?null:shade);}
} catch(e) { console.warn('Could not read profile photo:',e.message); face=Array(1600).fill(null); }

const pixelFont={T:['11111','00100','00100','00100','00100','00100','00100'],a:['00000','01110','00001','01111','10001','10011','01101'],n:['00000','11010','10101','10101','10101','10101','10101'],v:['00000','10001','10001','10001','10001','01010','00100'],i:['00100','00000','01100','00100','00100','00100','01110'],r:['00000','10110','11001','10000','10000','10000','10000']};
function header(p,mode){let s=svgStart(1280,420,p,'Tanvir — AI/ML developer profile','Animated pixel portrait, name, role and location.');
 s+=`<g transform="translate(54 35)">`;
 for(let y=0;y<40;y++)for(let x=0;x<40;x++){const v=face[y*40+x];const f=v===null?p.bg:p.squares[Math.max(0,Math.min(4,mode==='light'?v:4-v))];s+=rect(x*7.4,y*7.4,6.1,f,`class="sq pop" style="--i:${y*40+x}"`);}
 s+=`</g><g transform="translate(420 92)">`;
 const name=config.name.slice(0,8);let offset=0;for(const ch of name){const bits=pixelFont[ch]||pixelFont[ch.toLowerCase()]||['11111','10001','10001','10001','10001','10001','11111'];for(let y=0;y<7;y++)for(let x=0;x<5;x++){if(bits[y][x]==='1')s+=rect(offset*14+x*14,y*14,11,p.squares[3],`class="sq pop" style="--i:${offset*7+x+y}"`);}offset+=6;}
 s+=`<rect class="sweep" x="0" y="-4" width="16" height="110" fill="url(#shine)" opacity="0"/>`;
 s+=`</g><defs><linearGradient id="shine"><stop stop-color="${p.bg}" stop-opacity="0"/><stop offset=".5" stop-color="${p.accent}" stop-opacity=".8"/><stop offset="1" stop-color="${p.bg}" stop-opacity="0"/></linearGradient></defs>`;
 s+=text(420,245,config.role,27,p,600)+text(420,292,`⌖  ${config.location}`,21,p,500)+mono(420,350,'// building things one square at a time',16,p,500);
 s+=text(54,390,'TANVIR / PROFILE',12,p,700,'mono');return s+svgEnd;}

function aboutCard(p){let s=svgStart(1280,330,p,'About me — git log','Commit-style timeline of what Tanvir is building, learning and has shipped.');s+=text(42,54,'$ git log --graph --oneline',22,p,700,'mono');s+=labelSample(1070,52,p);s+=`<path class="branch" d="M64 86 V284" stroke="${p.accent}" stroke-width="3" stroke-dasharray="5 7"/>`;
 config.about.forEach((item,i)=>{const y=112+i*53;const hash=Array.from(item.message).reduce((a,c)=>(a*31+c.charCodeAt(0))>>>0,7).toString(16).slice(0,7).padEnd(7,'0');s+=`<circle cx="64" cy="${y-5}" r="7" fill="${p.accent}" class="pop" style="--i:${i*40}"/>`;s+=mono(90,y-1,hash,15,p,600)+text(176,y-1,item.message+(i===0?'  (HEAD -> main)':''),17,p,600)+mono(1100,y-1,item.date,14,p,500);});return s+svgEnd;}

function logo(name,x,y,p){let pathData=null; if(si){const aliases={Python:'siPython',PyTorch:'siPytorch',OpenCV:'siOpencv',JavaScript:'siJavascript','Node.js':'siNodedotjs',React:'siReact',Flutter:'siFlutter',Dart:'siDart','C++':'siCplusplus',Java:'siJava',MySQL:'siMysql',MongoDB:'siMongodb',Flask:'siFlask',Git:'siGit',NumPy:'siNumpy',Pandas:'siPandas',Instagram:'siInstagram',GitHub:'siGithub',LinkedIn:'siLinkedin'};const key=aliases[name]||('si'+name.replace(/[^a-z0-9]/gi,'').toLowerCase());const icon=si[key];if(icon?.path)pathData=icon.path;}
 if(pathData)return `<svg x="${x}" y="${y}" width="30" height="30" viewBox="0 0 24 24"><path fill="${p.text}" d="${pathData}"/></svg>`;
 return `<g transform="translate(${x} ${y})" fill="none" stroke="${p.text}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="24" height="24" rx="5"/><path d="M8 19V11l7-5 7 5v8M12 19v-5h6v5"/></g>`;
}
function stackCard(p){let s=svgStart(1280,360,p,'Technology stack','Sixteen square technology tiles in two rows.');s+=text(42,52,'// STACK',22,p,700,'mono');s+=labelSample(1080,52,p);config.stack.forEach((name,i)=>{const x=42+(i%8)*151,y=82+Math.floor(i/8)*128;s+=`<g class="pop" style="--i:${i*50}">${rect(x,y,132,p.bg,`stroke="${p.border}" stroke-width="1.5"`)}${logo(name,x+51,y+18,p)}${text(x+66,y+94,name,14,p,600,'mono').replace('<text','<text text-anchor="middle"')}</g>`;});return s+svgEnd;}
function statsCard(p){let s=svgStart(630,360,p,'GitHub statistics','Commits, pull requests, issues, stars and public repositories.');s+=text(28,42,'// STATS',19,p,700,'mono')+labelSample(500,40,p);const items=[['COMMITS',data.stats.commits],['PULL REQUESTS',data.stats.prs],['ISSUES',data.stats.issues],['STARS',data.stats.stars],['REPOS',data.stats.repos]];items.forEach(([label,val],i)=>{const x=28+i*120;const h=30+Math.log10(Number(val)+1)*62;const y=282-h;s+=mono(x,y-12,fmt(val),19,p,700)+`<g>`;for(let j=0;j<Math.max(1,Math.ceil(h/13));j++)s+=rect(x,282-(j+1)*13,84,11,p.squares[Math.min(4,Math.floor((j/Math.max(1,h/13))*5))],`class="sq pop" style="--i:${i*50+j}"`);s+=`</g>`+mono(x,315,label,10,p,600);});return s+svgEnd;}
function languageCard(p){let s=svgStart(630,360,p,'Most used languages','A one hundred square language composition grid and legend.');s+=text(28,42,'// LANGUAGES',19,p,700,'mono')+labelSample(500,40,p);const langs=data.languages.slice(0,5);const total=langs.reduce((a,l)=>a+l.size,0)||1;let units=[];langs.forEach(l=>{const n=Math.round(l.size/total*100);for(let i=0;i<n;i++)units.push(l);});while(units.length<100)units.push({name:'Other',color:p.empty});units=units.slice(0,100);for(let i=0;i<100;i++){const x=28+(i%10)*22,y=68+Math.floor(i/10)*22;s+=rect(x,y,17,units[i].color||p.empty,`class="sq pop" style="--i:${i}"`);}langs.forEach((l,i)=>{const x=286+(i%2)*165,y=92+Math.floor(i/2)*48;s+=`<circle cx="${x}" cy="${y-5}" r="5" fill="${l.color||p.accent}"/>`+text(x+14,y,l.name,13,p,600)+mono(x+14,y+18,`${Math.round(l.size/total*100)}%`,11,p,500);});return s+svgEnd;}
function streakCard(p){let s=svgStart(1280,290,p,'Contribution streak','A year of contribution squares with total contributions and streak highlights.');s+=text(38,48,'// CONTRIBUTION STREAK',20,p,700,'mono')+labelSample(1090,47,p);const days=data.contributionCalendar.days.slice(-364);days.forEach((d,i)=>{const x=38+(i%52)*17,y=76+Math.floor(i/52)*22;const n=d.contributionCount||0;const shade=n===0?0:Math.min(4,Math.ceil(n/3));s+=rect(x,y,12,p.squares[shade],`class="sq pop" style="--i:${i}"`);});const longest=longestStreak(data.contributionCalendar.days);s+=text(940,103,fmt(data.contributionCalendar.totalContributions),31,p,700)+mono(940,124,'TOTAL CONTRIBUTIONS',10,p,500)+text(940,163,`${longest.current} days`,21,p,700)+mono(940,181,'CURRENT STREAK',10,p,500)+mono(940,198,longest.currentStart||'—',9,p,500)+text(940,232,`${longest.longest} days`,21,p,700)+mono(940,250,'LONGEST STREAK',10,p,500)+mono(940,267,`${longest.longestStart||'—'} → ${longest.longestEnd||'—'}`,9,p,500);return s+svgEnd;}
function longestStreak(days){let longest=0,current=0,run=0,start=0,longestStart='',longestEnd='';for(let i=0;i<days.length;i++){if(days[i].contributionCount>0){if(run===0)start=i;run++;if(run>longest){longest=run;longestStart=days[start].date;longestEnd=days[i].date;}}else run=0;}let currentStart='';for(let i=days.length-1;i>=0&&days[i].contributionCount>0;i--){current++;currentStart=days[i].date;}return{longest,current,currentStart,longestStart,longestEnd};}
function projectCard(p,proj,i){let s=svgStart(630,220,p,proj.name,proj.description);s+=text(26,42,proj.name,19,p,700)+mono(26,74,proj.language,12,p,600);s+=`<circle cx="${31}" cy="${103}" r="6" fill="${proj.language==='Python'?'#3572A5':proj.language==='Dart'?'#00B4AB':p.accent}"/>`;const lines=wrapText(proj.description,61).slice(0,2);lines.forEach((line,j)=>s+=text(48,108+j*22,line,13,p,500));proj.tags.forEach((tag,j)=>{const x=26+j*145;s+=`<rect x="${x}" y="166" width="${Math.min(135,tag.length*8+22)}" height="28" rx="7" fill="${p.squares[0]}"/>`+text(x+10,185,tag,11,p,600);});s+=mono(26,207,'OPEN REPOSITORY  ↗',10,p,600);return s+svgEnd;}
function headingCard(p){return svgStart(1280,92,p,'Featured projects','Selected projects from Tanvir Ahamed.')+text(34,56,'// SELECTED PROJECTS',24,p,700,'mono')+mono(930,54,'4 REPOSITORIES / BUILD LOG',13,p,500)+svgEnd;}
function linkCard(p,name,url){let s=svgStart(300,88,p,`${name} link`,`Open ${name} profile link.`);s+=logo(name,22,25,p)+text(72,51,name,18,p,700);s+=mono(72,70,name==='Email'?'SEND A NOTE':'OPEN PROFILE',9,p,500);return s+svgEnd;}
function footerCard(p){let s=svgStart(1280,120,p,'Git push footer','A terminal-style push progress animation.');s+=mono(36,42,'$ git push origin main',18,p,600);for(let i=0;i<48;i++)s+=rect(36+i*18,58,13,p.squares[Math.min(4,Math.floor(i/10))],`class="sq pop" style="--i:${i}"`);s+=mono(36,101,'Everything up-to-date',15,p,600);return s+svgEnd;}

const cards=[];
for(const [mode,p] of Object.entries(palettes)){
 const write=async(name,svg)=>{const file=`${name}-${mode}.svg`;await writeFile(join(outDir,file),svg);cards.push({name,mode,file});};
 await write('header',header(p,mode));await write('about',aboutCard(p));await write('stack',stackCard(p));await write('stats',statsCard(p));await write('languages',languageCard(p));await write('streak',streakCard(p));await write('projects-heading',headingCard(p));
 for(let i=0;i<config.projects.length;i++)await write(`project-${i+1}`,projectCard(p,config.projects[i],i));
 for(const name of Object.keys(config.links))await write(`link-${name.toLowerCase()}`,linkCard(p,name,config.links[name]));
 await write('footer',footerCard(p));
}
const picture=(base,alt,width='100%')=>`<picture>\n  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${base}-dark.svg">\n  <img src="profile/cards/${base}-light.svg" alt="${esc(alt)}" width="${width}" />\n</picture>`;
let readme=`<!-- Generated by profile/render.mjs. Edit profile/config.json, then run npm run build. -->\n# ${config.fullName}\n\n${picture('header','Tanvir pixel portrait and developer profile')}\n\n${picture('about','Git commit style about me timeline')}\n\n${picture('stack','Technology stack tiles')}\n\n<table><tr><td width="50%">\n\n${picture('stats','GitHub statistics: commits, pull requests, issues, stars and repositories')}\n\n</td><td width="50%">\n\n${picture('languages','Programming language composition')}\n\n</td></tr></table>\n\n${picture('streak','Full-year GitHub contribution graph and streak statistics')}\n\n${picture('projects-heading','Selected projects heading')}\n\n<table><tr>\n`;
for(let i=0;i<config.projects.length;i++){const proj=config.projects[i];readme+=`<td width="49%"><a href="${esc(proj.url)}">\n\n${picture(`project-${i+1}`,`${proj.name}: ${proj.description}`)}\n\n</a></td>`+(i%2===1 && i<config.projects.length-1?'</tr><tr>':'')+'\n';}
readme+='</tr></table>\n\n';
const linkEntries=Object.entries(config.links).filter(([,url])=>url);
readme+='<table><tr>\n';for(const [name,url] of linkEntries){readme+=`<td width="23%"><a href="${esc(url)}">\n\n${picture(`link-${name.toLowerCase()}`,`${name} link`) }\n\n</a></td>\n`; }readme+='</tr></table>\n\n'+picture('footer','Terminal push status: Everything up-to-date')+'\n';
await writeFile(join(root.pathname,'README.md'),readme);
console.log(`Rendered ${cards.length} SVG cards (${Object.keys(palettes).length} themes) and README.md${sample?' using labelled sample data':''}.`);
