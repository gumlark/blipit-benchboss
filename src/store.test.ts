import 'fake-indexeddb/auto'
import {it,expect} from 'vitest'
import {openStore,remember,decode} from './store'
import {makeLeague} from '@blipit/league'
import {simulate,start,box} from '@blipit/engine'
it('survives IndexedDB close and checks versions before reading data',async()=>{
const [a,b]=makeLeague('vault')
const game=start(a,b,'night',{periodSeconds:30,otSeconds:10})
const db=await openStore('icevaulttest')
await db.put('slot:night',{game,label:'night',time:1,seasonId:''})
await db.db.close()
const next=await openStore('icevaulttest')
expect(next.data.slots[0].game).toEqual(game)
expect(()=>decode({id:'slot:future',v:3,value:'{}'})).toThrow()
expect(()=>decode({id:'slot:old',v:1,value:'{"game":{"version":0}}'})).toThrow()
await next.db.remove()
const entry={box:box(simulate(game)),teams:game.teams,seasonId:''}
const first=remember([],entry)
expect(remember(first,entry)).toBe(first)
})
