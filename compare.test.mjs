import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readRecord, plan, compare } from './compare.mjs'

const records = ['policy','maple','willow','reed'].map(k =>
  readRecord(readFileSync(new URL('./cards/' + k + '.md',import.meta.url),'utf8')))
const [,maple,willow,reed] = records
const run = (r,b,c) => compare(records,[r,b],c)

test('36 red and 12 blue flip the sticker-price ranking', () => {
  const answer = run(36,12,48)
  assert.deepEqual(answer.plans.map(p => p.fen ?? null), [6720,4800,null])
  assert.deepEqual(answer.best, ['willow'])
  assert.deepEqual([answer.sensitivity[0].ifEach.fen, answer.sensitivity[0].ifPooled.fen], [5760,2880])
  assert.deepEqual(answer.plans[2], {id:'reed',status:'clarify'})
  assert.deepEqual(run(48,48,0).best, ['maple'])
})
test('keep units separate, reject excess and do not fill an unrequested colour', () => {
  assert.deepEqual(run(13,35,0).best, [])
  assert.deepEqual(run(13,35,12).plans[1].pieces,[24,36])
  assert.deepEqual(run(0,1,47).plans[1].pieces,[0,48])
  assert.deepEqual(run(0,1,46).best,[])
  assert.deepEqual(run(12,12,24).plans[1].pieces,[36,12])
  assert.deepEqual(plan({...maple,minPieces:49},[1,0],59).pieces,[60,0])
  assert.equal(run(36,12,47).plans[0].status,'over-cap')
})
test('ties stay visible and unresolved suppliers never enter the ranking', () => {
  assert.deepEqual(compare([records[0],maple,{...willow,fenPerBag:840},reed],[48,48],0).best,
    ['maple','willow'])
  assert.deepEqual(run(48,0,0).best,['maple'])
})
test('reject malformed inputs and policy drift', () => {
  for (const args of [[0,0,1],[1,-1,2],[1.1,1,2],[3,6,-1],['2',2,0],[1,2,1000001]]) {
    assert.throws(() => run(...args))
  }
  assert.throws(() => plan({...reed,scope:'maybe'},[1,2],8))
  assert.throws(() => plan({...willow,pcsPerBag:0},[1,2],5))
  assert.throws(() => compare([{...records[0],split:true},maple,willow,reed],[2,1],2))
  assert.throws(() => readRecord('DATA {}\nDATA {}'))
})
test('independent enumeration of 29,760 cap, colour and supplier combinations', () => {
  let checks = 0
  for (let r = 0; r <= 60; r++) for (let b = 0; b <= 60; b++) {
    if (!r && !b) continue
    for (const cap of [0,11,24,96]) for (const quote of [maple,willow]) {
      let minimum = Infinity
      // Five sleeves per colour suffice for this grid (both MOQ and demand fit).
      for (let x=0; x<=60; x+=12) for (let y=0; y<=60; y+=12) {
        if (x<r || y<b || (!r && x) || (!b && y) || x+y-r-b>cap) continue
        if (quote.id === 'maple' && ((r && x<48) || (b && y<48))) continue
        if (quote.id === 'willow' && x+y<48) continue
        minimum = Math.min(minimum,(x+y)/12 * (quote.id === 'maple' ? 840 : 1200))
      }
      const actual = plan(quote,[r,b],cap)
      assert.equal(actual.status === 'eligible' ? actual.fen : Infinity, minimum)
      checks++
    }
  }
  assert.equal(checks,29760)
})
