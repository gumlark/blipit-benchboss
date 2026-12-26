import {createRxDatabase,type RxCollection} from 'rxdb'
import {getRxStorageDexie} from 'rxdb/plugins/storage-dexie'
import type {Team,Season,Box} from '@blipit/league'
import type {Game} from '@blipit/engine'
import {defaultAudio,type AudioSettings} from '@blipit/broadcast'
export type Slot={game:Game;label:string;seasonId:string;time:number}
export type RecordGame={box:Box;teams:[Team,Team];seasonId:string}
export type Library={teams:Team[];seasons:Season[];slots:Slot[];history:RecordGame[]}
export type Prefs={view:'Classic'|'3D'|'Radio';speed:string;pace:string;audio:AudioSettings;quality:'Auto'|'High'|'Low';captions:boolean;alerts:boolean;replays:boolean;keys:boolean;disabled:string[];aiRisk:number;threshold:number;reduced:boolean}
export const defaults:Prefs={view:'Classic',speed:'Normal',pace:'Realistic',audio:defaultAudio,quality:'Auto',captions:false,alerts:false,replays:true,keys:true,disabled:[],aiRisk:50,threshold:50,reduced:false}
export const readPrefs=():Prefs=>{try{return {...defaults,...JSON.parse(localStorage.getItem('ice:settings:v1')||'{}')}}catch{return defaults}}
type Row={id:string;v:number;value:string}
export function decode(row:Row){
const v=JSON.parse(row.value)
if(row.v!==1)throw Error('Newer data version. Open with an updated copy of Ice.')
if(row.id.startsWith('slot:')&&(v.game?.version!==1||v.game?.rules?.version!==1||v.game?.seedVersion!==1||!Array.isArray(v.game?.players)||v.game.players.length!==40||!v.game.teams?.[0]?.players))throw Error('Incompatible game. Its original data is still stored.')
if(row.id.startsWith('season:')&&v.version!==1)throw Error('Incompatible season.')
return v}
export async function openStore(name='blipiticev1'){
const db=await createRxDatabase<{items:RxCollection<Row>}>({name,storage:getRxStorageDexie(),multiInstance:true})
await db.addCollections({items:{schema:{version:0,primaryKey:'id',type:'object',properties:{id:{type:'string',maxLength:200},v:{type:'integer'},value:{type:'string'}},required:['id','v','value']}}})
const data:Library={teams:[],seasons:[],slots:[],history:[]}
let error='',first=true
for(const row of await db.items.find().exec()){
try{
const item=decode(row)
switch(row.id.split(':')[0]){
case 'teams':data.teams=item;first=false;break
case 'slot':data.slots.push(item);break
case 'season':data.seasons.push(item);break
case 'record':data.history.push(item);break
}
}catch{error='Some local records use an incompatible format. They remain stored. Open the original version to recover them.';first=false}}
data.slots.sort((a,b)=>b.time-a.time)
let pending=Promise.resolve()
function put(id:string,value?:unknown){
const row=value===undefined?undefined:{id,v:1,value:JSON.stringify(value)}
pending=pending.catch(()=>{}).then(async()=>{if(row)await db.items.incrementalUpsert(row);else await db.items.findOne(id).remove()})
return pending}
return {db,put,data,first,error,flush:()=>pending}}
export function remember(history:RecordGame[],entry:RecordGame){return history.some(r=>r.box.id===entry.box.id)?history:[entry,...history]}

