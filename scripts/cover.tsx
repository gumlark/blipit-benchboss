// Development-only. Replay a window at five engine ticks per second before
// capturing the requested frame. Starting a few ticks early lets moving
// skaters turn, load a stride, get set and follow through on the release.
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
const stop=Math.max(0,Math.trunc(Number(params.get("tick")??"45")))
const from=Math.max(0,Math.min(stop-1,Math.trunc(Number(params.get('from')??stop-1))))
const still={eye:vector('eye','66,6,24'),target:vector('target','72,2,0'),fov:Number(params.get('fov')??26)}
const camera=params.get("camera")
const render=()=>root.render(<Arena camera={camera||"Director"} still={camera?undefined:still} teams={game.teams} frame={frame(game)} quality="High" reduced={false} onError={e=>{throw new Error(e)}}/>)
while(game.tick<from&&game.phase!=="final")step(game)
render()
function advance(){
  if(game.tick<stop&&game.phase!=="final")step(game)
  render()
  document.title='Frame '+game.tick
  if(game.tick<stop&&game.phase!=="final")setTimeout(advance,200)
}
setTimeout(advance,800)
