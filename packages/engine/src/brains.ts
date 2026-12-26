import type {Game,Brain,Side,XY} from './types'
import {clamp,dir,dist,emit,info,opp,roll,side,sides,name,newPuck} from './base'
import {overtime} from './rules'
// Decisions are evaluated from the last observed puck, on each individual's reaction clock.
export function restrict(p:XY,limit=0){
const a=Math.max(0,Math.abs(p.x)-72),b=Math.max(0,Math.abs(p.y)-14.5),r=Math.sqrt(a*a+b*b)
if(r>28-limit){p.x=Math.sign(p.x)*Math.min(Math.abs(p.x),72+a*(28-limit)/r);p.y=Math.sign(p.y)*Math.min(Math.abs(p.y),14.5+b*(28-limit)/r)}
}
export function units(g:Game,s:Side,draw=false){
const c=g.coaches[s],old=g.active[s],team=g.teams[s],d=dir(g,s)
const changeWindow=(draw&&g.icing!==s)||(g.puck.x*d>5&&g.puck.owner>=0&&side(g.puck.owner)===s&&g.offside<0)
const age=(g.tick-g.changed[s])/5
const ready=draw?age>=28:age>=45
if(changeWindow&&(ready||c.line!==-1&&c.line!==g.line[s]||c.pair!==-1&&c.pair!==g.pair[s])){
g.line[s]=c.line>=0?c.line:c.match?(3-g.line[opp(s)]):(g.line[s]+1)%4
g.pair[s]=c.pair>=0?c.pair:(g.pair[s]+1)%3;g.changed[s]=g.tick
emit(g,'change',team.abbr+' · line '+(g.line[s]+1)+', pair '+(g.pair[s]+1),-1,-1,s)
}
const f=g.line[s]*3,b=12+g.pair[s]*2
const even=[f,f+1,f+2,b,b+1]
const n=g.strength[s],unit=n>g.strength[opp(s)]?team.units.pp:n<g.strength[opp(s)]?team.units.pk:overtime(g)?team.units.ot:even
const pulled=c.pull||g.delayed?.side===opp(s)
const pool=[...unit,...even,...Array.from({length:18},(_,j)=>j)]
const next:number[]=[]
const carrier=g.puck.owner
for(const slot of pool){
const i=20*s+slot
if(next.includes(i)||g.penalties.some(p=>p.i===i))continue
if(unit!==even&&g.players[i].energy<.32&&unit.includes(slot))continue
next.push(i)
if(next.length>=n+Number(pulled))break
}
if(!draw&&old.includes(carrier)&&!next.includes(carrier)&&carrier%20<18)next[0]=carrier
if(!pulled)next.push(20*s+c.goalie)
for(const i of next)if(!old.includes(i)){
const p=g.players[i];g.stats[i].shifts++;p.shift=0;p.next=g.tick;p.action='change';p.intent='enter';p.since=g.tick
const out=old.find(j=>!next.includes(j)&&j%20<18)
p.x=i%20>=18?-85*d:out===undefined?-15*d:clamp(g.players[out].x,-35,35);p.y=i%20>=18?0:-39;p.vx=0;p.vy=0
}
g.active[s]=next
}
export function lineUp(g:Game){
g.puck={...newPuck(),...g.spot};g.last=-1;g.touches=[];g.offside=-1;g.loose=0
for(const s of sides){units(g,s,true);const d=dir(g,s)
g.active[s].forEach((i,k)=>{
const p=g.players[i],goal=p.slot>=18
p.x=goal?-86*d:g.spot.x-d*(k===0?2:k>2?20:7)
p.y=goal?0:g.spot.y+(k===0?0:(k%2?-1:1)*(k<3?12:17))
p.vx=p.vy=0;p.next=g.tick;p.action='faceoff';p.lastSeen={...g.spot};p.intent='draw';restrict(p,2)
})}
g.icing=-1
}
export function drop(g:Game){
const [a,b]=g.active.map(u=>u[0]),s=roll(g,17)<.5+(info(g,a).awareness-info(g,b).awareness)*.005?0:1
g.stats[a].draws++;g.stats[b].draws++;const i=g.active[s][0];g.stats[i].fo++
g.puck.owner=g.last=i;g.touches=[i];g.held=0;g.phase='play';g.stoppage=''
emit(g,'faceoff',name(g,i)+' wins the draw',i,s?a:b)
}
export function lane(a:XY,b:XY,foes:Brain[]){
const dx=b.x-a.x,dy=b.y-a.y,den=dx*dx+dy*dy||1
let clearance=24
for(const f of foes){const t=clamp(((f.x-a.x)*dx+(f.y-a.y)*dy)/den,0,1)
if(t>.09)clearance=Math.min(clearance,dist(f,{x:a.x+t*dx,y:a.y+t*dy}))}
return clearance}
export function decide(g:Game,p:Brain,mates:Brain[],foes:Brain[],chaser:number){
const s=p.side,d=dir(g,s),c=g.coaches[s],a=info(g,p.i),goal=p.slot>=18
const now=g.tick,own=g.puck.owner>=0&&side(g.puck.owner)===s
const attack=own||g.puck.owner<0&&side(g.last)===s
const traffic=goal&&lane(p,g.puck,[...mates,...foes].filter(q=>q!==p&&q.i!==g.puck.owner))<2.6
const seen=dist(p,g.puck)<24||roll(g,24,p.i)<(traffic?.32:.65)+a.awareness*.003
if(seen)p.lastSeen={x:g.puck.x,y:g.puck.y}
const {x,y}=p.lastSeen,u=x*d
const danger=u< -42&&Math.abs(y)<25
const trailing=g.score[s]<g.score[opp(s)]&&g.period>=3&&g.clock<300
const risk=clamp((c.strategy==='Attack'?.24:c.strategy==='Protect'?-.25:0)+(trailing?.22:0)+(a.aggression+c.risk-100)*.003+.4,.1,.95)
const pk=g.strength[s]<g.strength[opp(s)],pp=g.strength[s]>g.strength[opp(s)]
const defender=a.position==='D',wing=a.position==='LW'?-1:a.position==='RW'?1:p.slot%2?1:-1
let intent='support',tx=u-15,ty=wing*18
const rank=mates.indexOf(p)
if(goal){
intent=traffic?'track screen':'square up';tx=-86+clamp((100+u)/35,0,4)
ty=clamp(y*5/Math.max(6,89+u),-3.4,3.4);p.action='track'
}else if(p.i===g.puck.owner){
intent='carry';tx=u>81?65:Math.min(80,u+26);ty=u<-5&&c.breakout==='Chip'?wing*32:u<25?wing*14:wing*6
if(foes.some(q=>dist(p,q)<10&&d*(q.x-p.x)>0))ty+=(p.y>0?-1:1)*12
}else if(g.offside===s){intent='tag up';tx=16;ty=p.y}
else if(!own&&chaser===p.i&&(!pk||u< -29||g.puck.owner<0)){
intent=g.puck.owner<0?'retrieve':'pressure';tx=u+clamp(g.puck.vx*d*.18,-5,5);ty=y+clamp(g.puck.vy*.15,-5,5)
}else if(attack){
if(defender){
const pinch=u>48&&Math.sign(y)===wing&&risk>.51&&p.energy>.42
intent=pinch?'pinch':'hold point';tx=pinch?58:clamp(u-26,-79,32);ty=wing*21
}else if(a.position==='C'&&mates.some(q=>q.slot>=12&&q.slot<18&&q.intent==='pinch')){
intent='cover pinch';tx=30;ty=-Math.sign(y)*11
}else if(u>32&&(a.position==='C'||rank===0||pp&&c.special==='Crash'&&rank===1)){
intent='screen';tx=80;ty=wing*3.7
}else{
intent='create space';tx=u<22?Math.min(21,u+12+10*risk):Math.min(74,u+10);ty=wing*(pp&&c.special==='Umbrella'?28:22)
if(Math.abs(ty-y)<7)ty=wing*9
}}
else if(pk){
intent='protect slot';tx=(defender||rank>1?-75:-54)+clamp((u+60)*.21,-5,14);ty=(rank%2?1:-1)*10+y*.16
}else if(defender||danger||rank>=c.forecheck){
intent='guard slot';tx=clamp(u-20+c.pressure*.14,-79,24)+(defender?0:12);ty=wing*(danger?7:13)+y*.26
}else{intent='cut lane';tx=u-8-12*(1-risk);ty=y*.46+wing*14}
if(intent!==p.intent){p.memory=p.intent;p.since=now}
p.intent=intent;p.target={x:tx*d,y:ty};restrict(p.target,1.7)
p.next=now+(goal?1:p.reaction)+Number(!seen)+Number(p.energy<.32)
p.trace=intent+' · '+(seen?'puck seen':'last sighting')+' · '+(pk?'PK':pp?'PP':trailing?'late risk':'even')+' · risk '+Math.round(risk*100)
}
export function skate(g:Game){
for(const s of sides){
const mates=g.active[s].map(i=>g.players[i]),foes=g.active[opp(s)].map(i=>g.players[i])
let chaser=-1,best=Infinity
for(const p of mates)if(p.slot<18){const cost=dist(p,g.puck)+(p.slot>=12?6:0)+(1-p.energy)*5;if(cost<best){best=cost;chaser=p.i}}
for(const p of mates){
if(g.tick>=p.next||p.i===g.puck.owner&&g.held===0)decide(g,p,mates,foes,chaser)
const a=info(g,p.i),goal=p.slot>=18
const dx=p.target.x-p.x,dy=p.target.y-p.y,range=Math.sqrt(dx*dx+dy*dy)||.01
const speed=goal?15:(13+a.skating*.16-a.build*.3)*(.72+.28*p.energy)*(p.intent==='pressure'?.83+g.coaches[s].pressure*.002:1)
const mult=Math.min(2.3,speed/range),ax=dx*mult-p.vx,ay=dy*mult-p.vy
const brake=ax*p.vx+ay*p.vy<0,traction=Math.min(1,(brake?7:5.3)/Math.max(.1,Math.sqrt(ax*ax+ay*ay)))
p.vx+=ax*traction;p.vy+=ay*traction;p.x+=p.vx*.2;p.y+=p.vy*.2
if(!goal&&Math.abs(p.y)<3.9&&Math.abs(p.x)>88&&Math.abs(p.x)<94)p.y=p.y<0?-4:4
restrict(p,1)
if(!goal)p.action=brake?'glide':'skate'
p.shift++;g.stats[p.i].toi=(Math.round(g.stats[p.i].toi*5)+1)/5
p.energy=clamp(p.energy-(goal?.000007:(.0028-.000016*a.stamina)*(.65+range*.007)),.1,1)
}}
for(const p of g.players)if(!g.active[p.side].includes(p.i)){p.energy=Math.min(1,p.energy+.0013);p.intent=p.energy>.79?'ready':'recover';p.trace=p.intent+' · bench';p.shift=0}
}
