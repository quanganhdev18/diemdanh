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
    if (incoming === undefined) continue // Không có cột trong tệp.
    const old = record[field]
    const next = empty(incoming) ? undefined : incoming
    const different = empty(old) ? !empty(next) : empty(next) || comparable(old) !== comparable(next)
    record[field] = next
    // Dấu lần nhập mới tạo một phiên bản có thể hoàn tác ngay cả khi giá trị trùng.
    doc.set('importMeta.' + prefix + field, stamp)
    if (different) options.hasChanges = true
    row.changes.push({ field, before: display(old), incoming: display(next), after: display(record[field]),
      action: empty(old) && !empty(next) ? 'added' : 'overwritten', blocked: false })
  }
}

export async function finish(report, options, caches) {
  const summary = { total: report.length, added: 0, overwritten: 0, kept: 0, invalid: 0, blocked: 0 }
  for (const row of report) {
    if (row.errors.length) row.action = 'invalid'
    else if (row.created) row.action = 'added'
    else row.action = 'overwritten'
    summary[row.action]++
  }
  summary.valid = summary.total - summary.invalid
  // Phát hiện cả lần nhập trùng giá trị xảy ra sau khi xem trước.
  const versions = caches.map(cache => [...cache.touched].filter(doc => !doc.isNew)
    .map(doc => digest(cache.originals.get(String(doc._id)))).sort())
  const previewId = digest([options.sourceHash, options.type, options.schoolYear, options.term,
    options.dataDate, versions, report])
  if (options.previewId && options.previewId !== previewId) throw httpError(409, 'Dữ liệu đã thay đổi. Vui lòng xem trước lại.')
  const committed = options.dryRun === false && !summary.invalid
  if(committed){
    const values=key=>[...new Set(report.map(r=>r[key]).filter(Boolean))]
    await saveBatch({...options,classes:values('className'),subjects:values('subjectCode'),block:options.block??(values('block').length===1?values('block')[0]:null)},summary,caches)
  }
  return { committed, summary, rows: report, previewId }
}
