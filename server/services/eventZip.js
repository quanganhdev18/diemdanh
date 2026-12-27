import mongoose from 'mongoose'
import {createReadStream} from 'node:fs'
import {open,readFile} from 'node:fs/promises'
import {pipeline} from 'node:stream/promises'

export const maxZip=100*1024*1024
const bucketName='eventZips'
export const bucket=()=>new mongoose.mongo.GridFSBucket(mongoose.connection.db,{bucketName})

function directory(tail,start){
  for(let i=tail.length-22;i>=0;i--){
    if(tail.readUInt32LE(i)!==0x06054b50||i+22+tail.readUInt16LE(i+20)!==tail.length)continue
    const offset=tail.readUInt32LE(i+16)
    if(tail.readUInt16LE(i+10)>0 && offset+46<=start+i && offset+tail.readUInt32LE(i+12)===start+i)return offset
  }
  return -1
}

export function validZip(bytes){
  if(!bytes||bytes.length<22||bytes.length>maxZip||bytes.readUInt32LE(0)!==0x04034b50)return false
  const start=Math.max(0,bytes.length-65557)
  const offset=directory(bytes.subarray(start),start)
  return offset>=0&&bytes.readUInt32LE(offset)===0x02014b50
}

export async function validZipFile({path,size}){
  if(size<22||size>maxZip)return false
  const handle=await open(path)
  try{
    const read=async(position,length)=>{
      const bytes=Buffer.alloc(length)
      const {bytesRead}=await handle.read(bytes,0,length,position)
      if(bytesRead!==length)throw Error('Không đọc được ZIP')
      return bytes
    }
    if((await read(0,4)).readUInt32LE(0)!==0x04034b50)return false
    const start=Math.max(0,size-65557)
    const tail=await read(start,size-start)
    const offset=directory(tail,start)
    return offset>=0&&(await read(offset,4)).readUInt32LE(0)===0x02014b50
  }finally{await handle.close()}
}

export async function removeBlobs(ids,session){
  if(!ids.length)return
  const db=mongoose.connection.db
  await db.collection(bucketName+'.chunks').deleteMany({files_id:{$in:ids}},{session})
  await db.collection(bucketName+'.files').deleteMany({_id:{$in:ids}},{session})
}

export async function storeZip({path,size},name,save){
  if(size<=8*1024*1024)return save({data:await readFile(path),sizeBytes:size})
  const gridId=new mongoose.Types.ObjectId()
  try{
    await pipeline(createReadStream(path),bucket().openUploadStreamWithId(gridId,name))
    return await save({gridId,sizeBytes:size})
  }catch(error){
    if(!error.hasErrorLabel?.('UnknownTransactionCommitResult'))await removeBlobs([gridId])
    throw error
  }
}
