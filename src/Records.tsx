import * as React from 'react'
import {Table,TeamBadge,Segments} from '@blipit/sports-core/ui'
import {clock} from '@blipit/sports-core/playback'
import {rates,sumStats,type Team,type Box,type Player,type Stats} from '@blipit/league'
import type {RecordGame} from './store'
type Go=(path:string)=>void
export const period=(n:number)=>n<=3?'P'+n:n===4?'OT':(n-3)+'OT'
export function Score({teams,box}:{teams:Team[];box:Pick<Box,'periods'|'score'|'shots'|'shootout'>}){
return <div className="line-score"><Table headers={['Club',...Array.from({length:Math.max(3,box.periods.length)},(_,i)=>period(i+1)),...(box.shootout.some(Boolean)?['SO']:[]),'SOG','G']} rows={teams.map((t,s)=>[<TeamBadge team={t} size={32}/>,...Array.from({length:Math.max(3,box.periods.length)},(_,i)=>box.periods[i]?.[s]??'–'),...(box.shootout.some(Boolean)?[box.shootout[s]]:[]),box.shots[s],<strong>{box.score[s]}</strong>])}/></div>}
export function Totals({rows,select}:{rows:{p:Player;v:Stats;games?:number}[];select:(p:Player)=>void}){
const link=(p:Player)=><button className="link" onClick={()=>select(p)}>#{p.number} {p.name}</button>
return <div className="stack"><Table headers={['Skaters','GP','G','A','PTS','SOG','+/−','PIM','PPG','SHG','TOI','FO','BLK','HIT','TA','Shifts']} rows={rows.filter(r=>r.p.position!=='G').map(({p,v,games})=>[link(p),games??+(v.toi>0),v.goals,v.assists,<b>{v.goals+v.assists}</b>,v.shots,v.plus,v.pim,v.pp,v.sh,clock(v.toi),v.fo+'/'+v.draws,v.blocks,v.hits,v.takeaways,v.shifts])}/>
<Table headers={['Goalies','GP','SA','SV','GA','SV%','GAA','SO','TOI']} rows={rows.filter(r=>r.p.position==='G').map(({p,v,games})=>[link(p),games??+(v.toi>0),v.against,v.saves,v.against-v.saves,v.against?(rates(v).sv*100).toFixed(1):'—',v.toi?rates(v).gaa.toFixed(2):'—',v.shutouts,clock(v.toi)])}/></div>}
export function Scoring({teams,box}:{teams:Team[];box:Pick<Box,'goals'>}){
const player=(i:number)=>teams[+(i>=20)].players[i%20].name
return <div className="stack"><h3>Scoring summary</h3>{!box.goals.length&&<p className="muted">No goals in open play.</p>}{box.goals.map((goal,i)=><div key={i}><small>{period(goal.period)} · {clock(goal.clock)} · {teams[+(goal.player>=20)].abbr} · {goal.type}</small> <b>{player(goal.player)}</b> <span className="muted">{goal.helpers.map(player).join(' & ')||'Unassisted'}</span></div>)}</div>}
export function BoxScore({teams,box,go}:{teams:readonly Team[];box:Box;go:Go}){
const [s,set]=React.useState(0)
return <section className="stack"><Score teams={[...teams]} box={box}/><Scoring teams={[...teams]} box={box}/><Segments label="Club" values={teams.map(t=>t.name)} value={teams[s].name} change={v=>set(teams.findIndex(t=>t.name===v))}/><Totals rows={teams[s].players.slice(0,20).map((p,i)=>({p,v:box.stats[s*20+i]}))} select={p=>go('/stats/players/'+p.id)}/><small>Seed {box.seed}</small></section>}
export function careers(records:RecordGame[]){
const players=new Map<string,{p:Player;stats:Stats[];club:string}>()
for(const {box,teams} of records)box.stats.forEach((v,i)=>{if(!v.toi)return
const team=teams[+(i>=20)],p=team.players[i%20]
if(!players.has(p.id))players.set(p.id,{p,stats:[],club:team.id})
players.get(p.id)!.stats.push(v)})
return [...players.values()].map(({p,stats,club})=>({p,v:sumStats(stats),games:stats.length,club})).sort((a,b)=>b.v.goals+b.v.assists-a.v.goals-a.v.assists)}
export function Records({path,records,go,teams}:{path:string;records:RecordGame[];go:Go;teams:Team[]}){
const id=path.split('/').at(-1)!,game=records.find(r=>r.box.id===id)
const [q,set]=React.useState('')
if(game)return <div className="stack"><h1>Box score</h1><BoxScore {...game} go={go}/></div>
const clubs=new Map([...records.flatMap(r=>r.teams),...teams].map(t=>[t.id,t])),club=clubs.get(id)
const lookup=path.includes('/players/')
const log=records.filter(r=>club?r.box.teams.includes(id):!lookup||r.teams.some(t=>t.players.some(p=>p.id===id)))
const rows=careers(log).filter(x=>(!club||x.club===id)&&(!lookup||x.p.id===id)&&x.p.name.toLowerCase().includes(q.toLowerCase()))
return <div className="stack"><h1>{club?.name??(lookup?rows[0]?.p.name??'Player':'Career stats')}</h1>{!log.length?<div className="card stack"><p>No completed games yet. Finish a game to start this record.</p><button onClick={()=>go('/exhibition/new')}>New exhibition game</button></div>:<>
{!lookup&&!club&&<Table headers={['Club','GP','W','L','OTL','GF','GA','DIFF']} rows={[...clubs.values()].filter(t=>log.some(r=>r.box.teams.includes(t.id))).map(t=>{let gp=0,w=0,ot=0,gf=0,ga=0;for(const {box:b} of log){const s=b.teams.indexOf(t.id);if(s<0)continue;gp++;gf+=b.score[s];ga+=b.score[1-s];if(b.score[s]>b.score[1-s])w++;else if(b.period>3&&b.forfeit!==s)ot++}return [<button className="link" onClick={()=>go('/stats/'+t.id)}>{t.name}</button>,gp,w,gp-w-ot,ot,gf,ga,gf-ga]})}/>}
{!lookup&&<label>Find a player<input type="search" value={q} onChange={e=>set(e.target.value)}/></label>}
<Totals rows={rows} select={p=>go('/stats/players/'+p.id)}/>
<h2>Game log</h2>{log.map(({box:b,teams:t})=><button key={b.id} className="between" onClick={()=>go('/stats/game/'+b.id)}><span>{t[0].name} at {t[1].name}</span><b>{b.score.join(' – ')} · {b.shootout.some(Boolean)?'SO':period(b.period)}</b></button>)}</>}</div>}
