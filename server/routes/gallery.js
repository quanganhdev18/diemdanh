import mongoose from 'mongoose'
import multer from 'multer'
import AcademicEvent from '../models/AcademicEvent.js'
import EventArchive from '../models/EventArchive.js'
import EventPhoto from '../models/EventPhoto.js'
import { httpError } from '../services/errors.js'

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 10, fields: 2, fieldSize: 1024 },
  defParamCharset: 'utf8',
})
const missing = () => httpError(404, 'Không tìm thấy sự kiện, thư mục hoặc ảnh')
function nameOf(value) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 120) {
    throw httpError(400, 'Tên phải có từ 1 đến 120 ký tự')
  }
  return value.trim().normalize('NFC')
}
function image(file) {
  const data = file?.buffer
  if (data?.subarray(0,8).toString('hex') === '89504e470d0a1a0a') return { data, type:'image/png' }
  if (data?.subarray(0,3).toString('hex') === 'ffd8ff') return { data, type:'image/jpeg' }
  throw httpError(400,'Chọn ảnh PNG hoặc JPEG')
}
function folderId(event, value) {
  if (value == null || value === '') return null
  if (typeof value !== 'string' || !event.folders.id(value)) throw missing()
  return value
}
function folderName(event, value, except) {
  const name = nameOf(value)
  if (event.folders.some(f => String(f._id) !== except && f.name.localeCompare(name,'vi',{sensitivity:'accent'}) === 0)) {
    throw httpError(409,'Tên thư mục đã tồn tại')
  }
  return name
}

export function registerGallery(router, eventFilter) {
  const root = '/events/:id'
  const eventQuery = req => ({ _id:req.params.id, ...eventFilter(req) })
  const photoQuery = req => ({ event:req.params.id, _id:req.params.photoId })
  async function access(req,res,next) {
    res.set('Cache-Control','private, no-store')
    const event = await AcademicEvent.findOne(eventQuery(req)).select('folders')
    if (!event) throw missing()
    req.academicEvent = event
    next()
  }

  // A write to the event serializes uploads, reassignment and folder deletion.
  function modify(work, status = 204) {
    return async (req,res) => {
      const result = await mongoose.connection.transaction(async session => {
        const event = await AcademicEvent.findOneAndUpdate(eventQuery(req),
          { $inc:{ galleryRevision:1 } }, { session, returnDocument:'after' })
        if (!event) throw missing()
        return work(req,event,session)
      })
      if (status === 204) return res.status(204).end()
      res.status(status).json(result)
    }
  }

  router.get(root+'/gallery',access, async (req,res) => {
    const photos = await EventPhoto.find({ event:req.params.id }).sort({createdAt:-1}).lean()
    const archives=await EventArchive.find({event:req.params.id}).sort({createdAt:-1}).lean()
    res.json({folders:req.academicEvent.folders,photos,archives})
  })
  router.post(root+'/folders',modify(async (req,event,session) => {
    const folder = { _id:new mongoose.Types.ObjectId(), name:folderName(event,req.body?.name) }
    await AcademicEvent.updateOne({_id:event._id},{$push:{folders:folder}},{session})
    return folder
  },201))
  router.patch(root+'/folders/:folderId',modify(async (req,event,session) => {
    const id = req.params.folderId
    if (!event.folders.id(id)) throw missing()
    const name = folderName(event,req.body?.name,id)
    await AcademicEvent.updateOne({_id:event._id,'folders._id':id},{$set:{'folders.$.name':name}},{session})
  }))
  router.delete(root+'/folders/:folderId',modify(async (req,event,session) => {
    const id = req.params.folderId
    if (!event.folders.id(id)) throw missing()
    if(await EventArchive.exists({event:event._id,folder:id}).session(session)) {
      throw httpError(409,'Thư mục đang chứa hồ sơ ZIP, không thể xóa')
    }
    const result = await EventPhoto.deleteMany({event:event._id,folder:id},{session})
    if (req.query.count !== undefined && result.deletedCount !== Number(req.query.count)) {
      throw httpError(409,'Số ảnh đã thay đổi. Hãy làm mới trước khi xóa thư mục.')
    }
    await AcademicEvent.updateOne({_id:event._id},{$pull:{folders:{_id:id}}},{session})
  }))

  router.post(root+'/photos',access,upload.array('photos',10),modify(async (req,event,session) => {
    if (!req.files?.length) throw httpError(400,'Chưa chọn ảnh')
    const folder = folderId(event,req.body.folder)
    const photos = req.files.map(file => ({
      event:event._id, folder, name:nameOf(file.originalname), ...image(file),
    }))
    await EventPhoto.insertMany(photos,{session,ordered:true})
    return {count:photos.length}
  },201))
  router.get(root+'/photos/:photoId',access,async (req,res) => {
    const photo = await EventPhoto.findOne(photoQuery(req)).select('+data')
    if (!photo) throw missing()
    res.set('X-Content-Type-Options','nosniff').type(photo.type).send(photo.data)
  })
  async function updatePhoto(req,session,fields) {
    const result = await EventPhoto.updateOne(photoQuery(req),{$set:fields},{session,runValidators:true})
    if (!result.matchedCount) throw missing()
  }
  router.patch(root+'/photos/:photoId',modify(async (req,event,session) => {
    const fields = {name:nameOf(req.body?.name)}
    if (Object.hasOwn(req.body,'folder')) fields.folder = folderId(event,req.body.folder)
    await updatePhoto(req,session,fields)
  }))
  router.put(root+'/photos/:photoId',access,upload.single('photo'),modify(async (req,event,session) => {
    await updatePhoto(req,session,image(req.file))
  }))
  router.delete(root+'/photos/:photoId',modify(async (req,event,session) => {
    const result = await EventPhoto.deleteOne(photoQuery(req),{session})
    if (!result.deletedCount) throw missing()
  }))
  router.delete(root+'/photo',async (req,res) => {
    const result = await AcademicEvent.updateOne({...eventQuery(req),photo:{$exists:true}},
      {$unset:{photo:1,photoUpdatedAt:1}})
    if (!result.matchedCount) throw missing()
    res.status(204).end()
  })
}
