import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync, mkdtempSync, mkdirSync,
  rmSync, realpathSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { withServer } from './stdio.mjs'
import { compare, readRecord, summary } from './compare.mjs'

const repo = dirname(fileURLToPath(import.meta.url))
const root = realpathSync(tmpdir())
const scratch = mkdtempSync(join(root,'colour-minimums-'))
const archive = join(repo,'proof')
const args = process.argv.slice(2)
const record = args[0] === '--record'
const files = new Map([['policy','"pooled shortfall"'], ['maple','"each requested colour"'],
  ['willow','"mixed colours"'], ['reed','"written clarification"']])
const read = f => readFileSync(f,'utf8')
const json = f => JSON.parse(read(f))
const save = (f,v) => writeFileSync(f,JSON.stringify(v,null,2)+'\n',{flag:'wx'})
const env = {HOME:scratch,USERPROFILE:scratch,TMP:scratch,TEMP:scratch,TMPDIR:scratch}
if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot
const options = { cwd:scratch, env, windowsHide:true }
const bin = (pkg,name) => join(repo,'node_modules','@knolo',pkg,'bin',name+'.mjs')
const run = (tool,...argv) =>
  execFileSync(process.execPath,[tool,...argv],{...options,encoding:'utf8',timeout:20000})
const receipt = (...argv) => run(bin('cli','knolo'),'receipt',...argv)

function build() {
  const cards = join(scratch,'cards')
  mkdirSync(cards)
  for (const id of files.keys()) {
    // Never discover or index other folders on the host.
    const card = read(join(repo,'cards',id+'.md')).replace(/\r\n/g,'\n').trimEnd()+'\n'
    writeFileSync(join(cards,id+'.md'),card)
  }
  const config = join(scratch,'box.json')
  const empty = {roots:[]}
  const output = join(scratch,'build')
  save(config,{output,scopes:{files:{roots:[cards]},skills:empty,memory:empty,transcripts:empty}})
  const box = bin('box','knolo-box')
  run(box,'build','--config',config)
  const folder = join(scratch,'pack')
  const check = JSON.parse(run(box,'export','--config',config,'--scope','files',
    '--license','Apache-2.0','--out',folder))
  assert.deepEqual(check.findings,[])
  assert.equal(check.images.length,1)
  const {scope,sha256,stateRoot,chunks} = check.images[0]
  assert.equal(scope,'files')
  assert.equal(chunks,4)
  const pin = {sha256,stateRoot}
  const v5 = join(archive,'files.v5')
  if (record) {
    assert(!existsSync(archive),'Recording requires a fresh directory without proof/')
    mkdirSync(archive)
    save(join(archive,'pin.json'),pin)
    copyFileSync(join(folder,'files.v5'),v5)
  }
  assert.deepEqual(json(join(archive,'pin.json')),pin)
  assert(readFileSync(v5).equals(readFileSync(join(folder,'files.v5'))),'Build differs from archive')
  const configFile = join(scratch,'mcp.json')
  const mount = {id:'files',path:v5,...pin,policyPath:join(output,'policy.json'),
    agents:['box'],principal:'box:reader'}
  save(configFile,{agentId:'box',auditDir:join(output,'audit'),mounts:[mount]})
  return {pin,configFile,v5,cards}
}

function checkProof(folder,id,query,hit,pin,v5) {
  const bundle = join(folder,id+'.bundle.json')
  const {receipt: trail} = json(bundle)
  assert.equal(trail.query,query)
  assert.equal(trail.hitCount,1)
  assert.equal(trail.returned[0].objectId,hit.objectId)
  const verify = JSON.parse(receipt('verify',bundle,'--pack',v5))
  const cite = JSON.parse(receipt('cite',bundle,'--pack',v5))
  assert.equal(verify.ok,true)
  assert.equal(verify.redactedCaller,true)
  assert.equal(verify.decision,'allow')
  assert.equal(verify.stateRoot,pin.stateRoot)
  assert.equal(verify.byteSha256,pin.sha256)
  assert.equal(cite.version,'knolo-verified-answer-v1')
  assert.deepEqual(cite.pack,{byteSha256:pin.sha256,stateRoot:pin.stateRoot})
  for (const [key,value] of Object.entries({verify,cite})) {
    const file = join(folder,id+'.'+key+'.json')
    if (record && folder === archive) save(file,value)
    if (folder === archive) assert.deepEqual(json(file),value)
  }
  return {id,query,objectId:hit.objectId,receiptId:verify.receiptId}
}

async function main() {
  const selected = record ? [] : args
  assert([0,3].includes(selected.length) && selected.every(s => /^\d+$/.test(s)),
    'Run node replay.mjs [red blue spareCap] with whole numbers')
  const {pin,configFile,v5,cards} = build()
  const records = []
  const sources = []
  let question
  await withServer(bin('mcp','knolo-mcp'),configFile,options,async call => {
    for (const [id,query] of files) {
      const search = await call('knolo_search',{query,limit:4})
      assert.equal(search.hits.length,1,query)
      const hit = search.hits[0]
      assert.equal(hit.match,'all')
      const {imageId,objectId,stateRoot} = hit
      assert.equal(stateRoot,pin.stateRoot)
      const doc = await call('knolo_get',{imageId,objectId,stateRoot})
      assert.equal(doc.objectId,objectId)
      assert.equal(doc.stateRoot,pin.stateRoot)
      assert(doc.content.startsWith('source: cards/'+id+'.md\n'))
      assert.equal(doc.content.split('\n\n').slice(1).join('\n\n').trim(),read(join(cards,id+'.md')).trim())
      const data = readRecord(doc.content)
      assert.equal(data.id,id)
      if (id === 'reed') question = doc.content.match(/^ASK (.+)$/m)[1]
      const out = join(record ? archive : scratch,id+'.bundle.json')
      receipt('export',hit.receiptId,'--config',configFile,'--redact','--out',out)
      if (!record) {
        const fresh = checkProof(scratch,id,query,hit,pin,v5)
        assert.equal(fresh.receiptId,hit.receiptId)
      }
      const saved = checkProof(archive,id,query,hit,pin,v5)
      sources.push(saved)
      records.push(data)
      console.log('OK',id,query,'archive',saved.receiptId)
    }
  })
  const baseline = [[36,12,48],[48,48,0],[13,35,0]].map(([r,b,c]) => compare(records,[r,b],c))
  assert.deepEqual(baseline.map(x => x.best),[['willow'],['maple'],[]])
  const result = {sources,baseline,question}
  const report = join(archive,'scenarios.json')
  if (record) save(report,result)
  assert.deepEqual(json(report),result)
  const [r,b,c] = selected.map(Number)
  const answer = selected.length ? [compare(records,[r,b],c)] : baseline
  console.log('\n'+answer.map(summary).join('\n\n')+'\n\n'+question)
}
try { await main() } finally {
  if (dirname(realpathSync(scratch)) === root && basename(scratch).startsWith('colour-minimums-')) {
    rmSync(scratch,{recursive:true,force:true,maxRetries:3})
  }
}
