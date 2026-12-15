import mongoose from 'mongoose'
import { digest, saveBatch } from './importHistory.js'
import { httpError } from './errors.js'

const empty = value => value === null || value === undefined || value === ''
const comparable = value => value instanceof Date ? value.toISOString() : String(value)

export async function cache(model, keyOf, options) {
  const originals = new Map()
  const map = new Map()
  const touched = new Set()
  const records = await model.collection.find({}, { session: options.session }).toArray()
  for (const record of records) {
    originals.set(String(record._id), record)
    // Hydration can retain references to mixed fields. Preserve the original for undo.
    const { BSON } = mongoose.mongo
    const doc = model.hydrate(BSON.deserialize(BSON.serialize(record)))
    map.set(keyOf(doc), doc)
    options.labels.set(String(doc._id), doc.code || doc.username || doc.name)
  }
  return {
    model, originals, map, touched,
    get(key, create, track = true) {
      let doc = map.get(key)
      if (!doc && create) {
        doc = new model(create)
        map.set(key, doc)
        options.labels.set(String(doc._id), doc.code || doc.username || doc.name)
      }
      if (doc && track) touched.add(doc)
      return doc
    },
  }
}

export function merge(doc, values, options, row, record = doc, prefix = '') {
  const stamp = { dataDate: options.dataDate, batch: options.batch, uploadedAt: options.uploadedAt }
  const display = value => empty(value) ? null : options.labels.get(String(value)) ?? value
  for (const [field, incoming] of Object.entries(values)) {
    if (empty(incoming)) continue
    const key = prefix + field
    const old = record[field]
    const previous = doc.importMeta?.[key]
    const older = previous?.dataDate > options.dataDate
    const makeup = field === 'status' && old === 'absent' && incoming === 'makeup'
    const equal = !empty(old) && comparable(old) === comparable(incoming)
    let action = 'kept'
    if (empty(old)) action = 'added'
    else if (!equal && !older && (options.overwrite || makeup)) action = 'overwritten'
    if (action !== 'kept') record[field] = incoming
    // A newer file confirming an unchanged value also protects it from an older upload.
    if (action !== 'kept' || (equal && (!previous || previous.dataDate < options.dataDate))) {
      doc.set('importMeta.' + key, stamp)
    }
    if (!equal || field === 'status' || field.endsWith('Score')) {
      row.changes.push({ field, before: display(old), incoming: display(incoming), after: display(record[field]), action,
        blocked: Boolean(older && !equal && !empty(old)) })
    }
  }
}

export async function finish(report, options, caches) {
  const summary = { total: report.length, added: 0, overwritten: 0, kept: 0, invalid: 0, blocked: 0 }
  for (const row of report) {
    if (row.errors.length) row.action = 'invalid'
    else if (row.created) row.action = 'added'
    else if (row.changes.some(c => c.action === 'overwritten')) row.action = 'overwritten'
    else if (row.changes.some(c => c.action === 'added')) row.action = options.type === 'scores' ? 'added' : 'overwritten'
    else row.action = 'kept'
    summary[row.action]++
    if (row.changes.some(c => c.blocked)) summary.blocked++
  }
  summary.valid = summary.total - summary.invalid
  const previewId = digest([options.sourceHash, options.type, options.schoolYear, options.term,
    options.dataDate, options.overwrite, report])
  if (options.previewId && options.previewId !== previewId) throw httpError(409, 'Dữ liệu đã thay đổi. Vui lòng xem trước lại.')
  const committed = options.dryRun === false && !summary.invalid
  if(committed){
    const values=key=>[...new Set(report.map(r=>r[key]).filter(Boolean))]
    await saveBatch({...options,classes:values('className'),subjects:values('subjectCode'),block:options.block??(values('block').length===1?values('block')[0]:null)},summary,caches)
  }
  return { committed, summary, rows: report, previewId }
}
