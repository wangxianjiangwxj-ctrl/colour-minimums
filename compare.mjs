import assert from 'node:assert/strict'

function count(n, min = 0) {
  assert(Number.isSafeInteger(n) && n >= min && n <= 1000000,
    'Expected an integer between ' + min + ' and 1000000')
  return n
}

export function readRecord(content) {
  const matches = [...content.matchAll(/^DATA (\{[^\r\n]+\})$/gm)]
  assert.equal(matches.length, 1, 'Expected a single data row')
  return JSON.parse(matches[0][1])
}

// This fixture uses a total cap, no unrequested colours and single-colour sleeves.
export function plan(quote, quantities, cap) {
  assert(Array.isArray(quantities) && quantities.length === 2)
  const [red, blue] = quantities.map(n => count(n))
  assert(red + blue > 0, 'Request at least one clip')
  count(cap)
  const { scope, id } = quote
  const size = count(quote.pcsPerBag, 1)
  const price = count(quote.fenPerBag, 1)
  const floor = Math.ceil(count(quote.minPieces, 1) / size)
  if (scope === 'unknown') return { id, status:'clarify' }
  assert(['each','pooled'].includes(scope), 'Unsupported minimum scope')
  const bags = quantities.map(n => n ? Math.max(Math.ceil(n / size), scope === 'each' ? floor : 0) : 0)
  if (scope === 'pooled') {
    bags[red ? 0 : 1] += Math.max(0, floor - bags[0] - bags[1])
  }
  const total = bags[0] + bags[1]
  const spare = size * total - red - blue
  const fen = total * price
  assert(Number.isSafeInteger(fen) && Number.isSafeInteger(spare))
  return { id, status:spare <= cap ? 'eligible' : 'over-cap',
    pieces:bags.map(n => n * size), spare, fen }
}

export function compare(records, quantities, cap) {
  const [policy,...quotes] = records
  assert.deepEqual(policy, {id:'policy',currency:'CNY',fill:['red','blue'],split:false,
    unknown:'hold',capUnit:'totalSparePieces'}, 'Check the policy before using this method')
  assert.equal(new Set(quotes.map(q => q.id)).size, 3)
  assert.equal(quotes.length, 3)
  const plans = quotes.map(q => plan(q, quantities, cap))
  const rank = (a,b) => a.fen - b.fen || a.spare - b.spare
  const allowed = plans.filter(p => p.status === 'eligible').sort(rank)
  const best = allowed.filter(p => rank(p,allowed[0]) === 0).map(p => p.id)
  const missing = quotes.filter(q => q.scope === 'unknown')
  const sensitivity = missing.map(q => ({
    id:q.id,
    ifEach:plan({...q,scope:'each'},quantities,cap),
    ifPooled:plan({...q,scope:'pooled'},quantities,cap)
  }))
  return { quantities, cap, plans, best, sensitivity }
}

const money = n => 'CNY ' + (n/100).toFixed(2)
export function summary(result) {
  const { quantities, cap, plans, best, sensitivity } = result
  const lines = ['Red ' + quantities[0] + ', blue ' + quantities[1] + ', max spares ' + cap]
  for (const p of plans) {
    const detail = p.status === 'clarify' ? 'hold for clarification'
      : p.pieces.join(' + ') + ' pieces, ' + p.spare + ' extra, ' + money(p.fen) + ' (' + p.status + ')'
    lines.push(p.id + '  ' + detail)
  }
  lines.push('Best among eligible quotes  ' + (best.join(' = ') || 'none'))
  for (const s of sensitivity) {
    const fmt = p => money(p.fen) + ' (' + p.status + ')'
    lines.push('What if ' + s.id + ' were clarified? Per colour ' + fmt(s.ifEach)
      + ', pooled ' + fmt(s.ifPooled) + '. Both hypothetical.')
  }
  return lines.join('\n')
}
