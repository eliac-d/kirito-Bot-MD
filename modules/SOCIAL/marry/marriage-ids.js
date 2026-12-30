const LID_SERVER = 'lid'
const PN_SERVER = 's.whatsapp.net'
const SERVER_MAP = {
  's.whatsapp.net': PN_SERVER,
  'c.us': PN_SERVER,
  hosted: PN_SERVER,
  lid: LID_SERVER,
  'hosted.lid': LID_SERVER
}
const ALT_TTL = 10 * 60 * 1000
const ALT_MISS_TTL = 30 * 1000
const ALT_LIMIT = 2000

if (!globalThis.__marriageAltCache) globalThis.__marriageAltCache = new Map()
const altCache = globalThis.__marriageAltCache

export function normalizeJid(jid) {
  if (typeof jid !== 'string') return ''
  const at = jid.lastIndexOf('@')
  if (at <= 0) return ''
  const server = SERVER_MAP[jid.slice(at + 1)]
  if (!server) return ''
  const user = jid.slice(0, at).split(':')[0].split('_')[0]
  if (!/^\d+$/.test(user)) return ''
  return user + '@' + server
}

export function isLid(jid) {
  return typeof jid === 'string' && jid.endsWith('@lid')
}

export function isPn(jid) {
  return typeof jid === 'string' && jid.endsWith('@s.whatsapp.net')
}

export function overlap(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || !a.length || !b.length) return false
  const set = new Set(a)
  return b.some((item) => set.has(item))
}

async function lookupAlternate(conn, jid) {
  const cached = altCache.get(jid)
  if (cached && Date.now() - cached.at < (cached.value.length ? ALT_TTL : ALT_MISS_TTL)) {
    return cached.value
  }

  const lid = isLid(jid)
  const found = []
  const add = (value) => {
    const normalized = normalizeJid(value)
    if (!normalized || normalized === jid || isLid(normalized) === lid || found.includes(normalized)) return
    found.push(normalized)
  }

  const repo = conn?.signalRepository
  const mapping = repo?.lidMapping
  const attempts = lid
    ? [
        () => mapping?.getPNForLID?.(jid),
        () => repo?.getPNForLID?.(jid),
        () => conn?.getPNForLID?.(jid)
      ]
    : [
        () => mapping?.getLIDForPN?.(jid),
        () => repo?.getLIDForPN?.(jid),
        () => conn?.getLIDForPN?.(jid)
      ]

  for (const attempt of attempts) {
    try {
      const result = await attempt()
      if (typeof result === 'string') add(result)
      if (found.length) break
    } catch {}
  }

  try {
    const contact = conn?.store?.contacts?.[jid] || global.store?.contacts?.[jid]
    if (contact && typeof contact === 'object') {
      add(contact.lid)
      add(contact.phoneNumber)
      add(contact.jid)
      add(contact.id)
    }
  } catch {}

  altCache.set(jid, { at: Date.now(), value: found })
  while (altCache.size > ALT_LIMIT) altCache.delete(altCache.keys().next().value)
  return found
}

export async function collectIds(conn, jids) {
  const lids = []
  const pns = []
  const seen = new Set()
  const push = (jid) => {
    const normalized = normalizeJid(jid)
    if (!normalized || seen.has(normalized)) return
    seen.add(normalized)
    if (isLid(normalized)) lids.push(normalized)
    else pns.push(normalized)
  }

  for (const jid of Array.isArray(jids) ? jids : []) push(jid)

  for (const jid of [...lids, ...pns]) {
    const alternates = await lookupAlternate(conn, jid)
    for (const alt of alternates) push(alt)
  }

  return [...lids, ...pns]
}

export function senderSources(m) {
  const key = m?.key || {}
  const chat = String(m?.chat || key.remoteJid || '')
  const isGroup = chat.endsWith('@g.us')
  return [
    m?.sender,
    key.participant,
    key.participantAlt,
    isGroup ? null : key.remoteJidAlt,
    isGroup || key.fromMe ? null : key.remoteJid
  ].filter(Boolean)
}

export function quotedSources(m) {
  const q = m?.quoted
  if (!q) return []
  return [q.sender, q.participant, q.key?.participant, q.key?.participantAlt].filter(Boolean)
}

export function targetSourcesFrom(m, text) {
  const mentions = Array.isArray(m?.mentionedJid) ? m.mentionedJid : []
  const mentioned = mentions.find((jid) => normalizeJid(jid))
  if (mentioned) return [mentioned]

  const quoted = quotedSources(m).filter((jid) => normalizeJid(jid))
  if (quoted.length) return quoted

  const digits = String(text || '').replace(/[^0-9]/g, '')
  if (digits.length >= 8 && digits.length <= 15) return [digits + '@s.whatsapp.net']
  return []
}

async function safeFindOne(id) {
  try {
    return await global.User.findOne({ id })
  } catch {
    return null
  }
}

async function createUser(id) {
  const User = global.User
  if (!User) return null

  try {
    const doc = await User.findOneAndUpdate(
      { id },
      { $set: { id } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    )
    if (doc && doc.id) return doc
  } catch {}

  try {
    if (typeof User.create === 'function') {
      const doc = await User.create({ id })
      if (doc && doc.id) return doc
    }
  } catch {}

  return await safeFindOne(id)
}

function hasMarry(doc) {
  return Boolean(doc && typeof doc.marry === 'string' && doc.marry.trim() !== '')
}

function buildProfile(ids, docs) {
  const doc = docs.find(hasMarry) || docs[0] || null
  const id = doc ? normalizeJid(doc.id) || String(doc.id) : ids[0] || ''
  return { ids, docs, doc, id, created: false }
}

export async function resolveProfile(conn, sources) {
  const ids = await collectIds(conn, sources)
  const docs = []
  for (const id of ids) {
    const doc = await safeFindOne(id)
    if (doc) docs.push(doc)
  }
  return buildProfile(ids, docs)
}

export async function ensureProfile(profile) {
  if (!profile || !profile.ids.length) return null
  if (profile.docs.length) return profile
  const doc = await createUser(profile.ids[0])
  if (!doc) return null
  const next = buildProfile(profile.ids, [doc])
  next.created = true
  return next
}

export function isMarried(profile) {
  return Boolean(profile && profile.docs.some(hasMarry))
}

export function marriedTo(profile) {
  const doc = profile?.docs.find(hasMarry)
  return doc ? doc.marry.trim() : ''
}

export async function updateProfile(profile, fields) {
  let updated = 0
  for (const doc of profile?.docs || []) {
    await global.User.findOneAndUpdate({ id: doc.id }, { $set: fields })
    updated++
  }
  if (!updated) throw new Error('perfil sin documentos')
  return updated
}

export function syncCaches(profile, fields) {
  const caches = [global.db?.data?.users, global.db?.users, global.users]
  const ids = new Set([...(profile?.ids || []), ...(profile?.docs || []).map((doc) => doc.id)])
  for (const cache of caches) {
    if (!cache || typeof cache !== 'object') continue
    for (const id of ids) {
      const entry = cache[id]
      if (entry && typeof entry === 'object') Object.assign(entry, fields)
    }
  }
}

export function applyToUser(user, fields) {
  if (!user || typeof user !== 'object') return
  try {
    Object.assign(user, fields)
  } catch {}
}

export function labelFromIds(ids) {
  const list = Array.isArray(ids) ? ids : []
  const pick = list.find(isPn) || list[0] || ''
  return '@' + String(pick).split('@')[0]
}

export function mentionList(...lists) {
  return [...new Set(lists.flat().filter(Boolean))]
}

export async function describe(conn, jid) {
  const ids = await collectIds(conn, [jid])
  if (!ids.length) {
    return { label: '@' + String(jid || '').split('@')[0], ids: jid ? [jid] : [] }
  }
  return { label: labelFromIds(ids), ids }
}

export function isBotId(conn, ids) {
  const own = [conn?.user?.id, conn?.user?.lid, conn?.user?.jid].map(normalizeJid).filter(Boolean)
  return overlap(own, ids)
}

export function findPendingGame(chat, profile) {
  const games = global.weddingGames || {}
  const partnerRefs = (profile?.docs || []).map((doc) => normalizeJid(doc.marry)).filter(Boolean)

  for (const [key, game] of Object.entries(games)) {
    if (!game || game.chat !== chat) continue
    if (overlap(game.solicitanteIds, profile.ids)) continue
    const direct = overlap(game.receptorIds, profile.ids)
    const viaMarriage = game.tipo === 'divorcio' && overlap(game.solicitanteIds, partnerRefs)
    if (direct || viaMarriage) return { key, game }
  }

  return null
}

export function dropGames(chat, ids) {
  const games = global.weddingGames || {}
  for (const [key, game] of Object.entries(games)) {
    if (game && game.chat === chat && overlap(game.receptorIds, ids)) {
      clearTimeout(game.timeout)
      delete games[key]
    }
  }
}