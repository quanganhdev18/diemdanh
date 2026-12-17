import Notification from '../models/Notification.js'
import mongoose from 'mongoose'
import { createHash } from 'node:crypto'
import ImportHistory, { ImportChange } from '../models/ImportHistory.js'
import Setting from '../models/Setting.js'
import { CATALOG } from './catalog.js'
import { httpError } from './errors.js'
import { parseDate } from '../rules/parse.js'

export function dateInVietnam() {
  return new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10)
}

export function checkedDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !parseDate(value)) {
    throw httpError(400, 'Ngày không hợp lệ')
  }
  return value
}

export function digest(value) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex')
}

export async function transaction(work) {
  return mongoose.connection.transaction(async session => {
    // Write a common document so concurrent imports and rollbacks retry on a fresh snapshot.
    await Setting.updateOne({ key: 'system' }, { $inc: { importRevision: 1 } }, { session, upsert: true })
    return work(session)
  })
}

export async function saveBatch(options, summary, caches) {
  const { session, batch, user, schoolYear, term, type, dataDate, overwrite, uploadedAt } = options
  const changes = []
  for (const cache of caches) {
    const dirty = [...cache.touched].filter(doc => doc.isNew || doc.isModified())
    if (!dirty.length) continue
    const Model = cache.model
    await Model.bulkSave(dirty, { session, ordered: true })
    const saved = await Model.collection.find({ _id: { $in: dirty.map(doc => doc._id) } }, { session }).toArray()
    if (saved.length !== dirty.length) throw conflict()
    for (const doc of saved) {
      changes.push({ batch, modelName: Model.modelName, target: doc._id,
        before: cache.originals.get(String(doc._id)) ?? null, afterHash: digest(doc) })
    }
  }
  if (changes.length) await ImportChange.insertMany(changes, { session, ordered: true })
  await ImportHistory.create([{ _id: batch, schoolYear, term, type, dataDate, uploadedAt,
    filename:options.filename,block:options.block,subjects:options.subjects,classes:options.classes,
    mode: overwrite ? 'overwrite' : 'fill', actor: user._id, username: user.username, fullName:user.fullName||'', email:user.email||'',
    summary, changedDocuments: changes.length }], { session })
}

const conflict = () => httpError(409, 'Dữ liệu đã thay đổi hoặc đang được sử dụng. Không thể hoàn tác lần nhập này.')

export async function undoBatch(id, user) {
  return transaction(async session => {
    const history = await ImportHistory.findById(id).session(session)
    if (!history) throw httpError(404, 'Không tìm thấy lần nhập')
    if (history.undoneAt || !history.changedDocuments) throw httpError(409, 'Không có thay đổi để hoàn tác')
    const changes = await ImportChange.find({ batch: id }).session(session).lean()
    if (changes.length !== history.changedDocuments) throw conflict()
    const groups = new Map()
    for (const change of changes) {
      if (!groups.has(change.modelName)) groups.set(change.modelName, [])
      groups.get(change.modelName).push(change)
    }
    for (const [name, rows] of groups) {
      const collection = mongoose.model(name).collection
      const current = await collection.find({ _id: { $in: rows.map(c => c.target) } }, { session }).toArray()
      const hashes = new Map(current.map(doc => [String(doc._id), digest(doc)]))
      if (rows.some(c => hashes.get(String(c.target)) !== c.afterHash)) throw conflict()
    }
    for (const [name, rows] of groups) {
      const operations = rows.map(({ target, before }) => before
        ? { replaceOne: { filter: { _id: target }, replacement: before } }
        : { deleteOne: { filter: { _id: target } } })
      await mongoose.model(name).collection.bulkWrite(operations, { session })
    }
    // Check dependencies after the entire batch has been reversed, before commit.
    const refs = new Map()
    function collectRefs(schema, record) {
      for (const [key, path] of Object.entries(schema.paths)) {
        const value = record[key]
        if (!value) continue
        if (path.schema && Array.isArray(value)) {
          for (const item of value) collectRefs(path.schema, item)
        }
        const ref = path.options.ref
        if (!ref) continue
        if (!refs.has(ref)) refs.set(ref, new Set())
        refs.get(ref).add(String(value))
      }
    }
    for (const [name, rows] of groups) {
      const removed = rows.filter(c => !c.before).map(c => c.target)
      if (removed.length) {
        const entry = Object.values(CATALOG).find(item => item.model.modelName === name)
        for (const [model, field] of entry?.usedBy ?? []) {
          if (await model.exists({ [field]: { $in: removed } }).session(session)) throw conflict()
        }
      }
      const { schema } = mongoose.model(name)
      for (const { before } of rows) if (before) collectRefs(schema, before)
    }
    for (const [name, ids] of refs) {
      const count = await mongoose.model(name).countDocuments({ _id: { $in: [...ids] } }).session(session)
      if (count !== ids.size) throw conflict()
    }
    await Notification.deleteMany({batch:history._id},{session})
    history.undoneAt = new Date()
    history.undoneBy = user.username
    history.undoneByFullName = user.fullName || ''
    history.undoneByEmail = user.email || ''
    await history.save({ session })
    return history
  })
}
