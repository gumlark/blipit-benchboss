// Local photography from a real seeded match. Vite does not include this entry in the game.
import * as React from "react"
import {createRoot} from "react-dom/client"
import {makeLeague} from "@blipit/league"
import {start,frame,step} from "@blipit/engine"
import {Arena} from "@blipit/scene3d"
const params = new URLSearchParams(location.search)
const seed=params.get('seed')??'winter0'
const [a,b]=makeLeague()
const game=start(a,b,seed)
const root=createRoot(document.getElementById("root")!)
const vector=(key:string, fallback:string)=> (params.get(key)??fallback).split(',').map(Number) as [number,number,number]
const stop=Number(params.get("tick")??"45")
const still={eye:vector('eye','66,6,24'),target:vector('target','72,2,0'),fov:Number(params.get("fov")??26)}
const render=()=>root.render(<Arena camera="Director" still={still} teams={game.teams} frame={frame(game)} quality="High" reduced={false} onError={e=>{throw new Error(e)}}/>)
while(game.tick<stop-1&&game.phase!=="final")step(game)
render()
setTimeout(()=>{step(game);render();document.title='Frame '+game.tick},800)
