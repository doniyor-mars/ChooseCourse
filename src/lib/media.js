import { supabase } from './supabase'
import { result } from './account'
export function validateImage(file, avatar) {
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[file.type]
  if (!ext || file.size > (avatar ? 2 : 5) * 1024 * 1024) throw new Error('image-format')
  return ext
}
export async function upload(file, folder, avatar = false) {
  validateImage(file, avatar)
  const image = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  const ratio = Math.min(1, (avatar ? 512 : 1600) / Math.max(image.width, image.height))
  canvas.width = Math.max(1, Math.round(image.width * ratio))
  canvas.height = Math.max(1, Math.round(image.height * ratio))
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.85))
  if (!blob || blob.type !== 'image/webp') throw Error('image-format')
  validateImage(blob, avatar)
  const path = folder + '/' + crypto.randomUUID() + '.webp'
  const storage = supabase.storage.from(avatar ? 'avatars' : 'center-media')
  await result(storage.upload(path, blob, { contentType: 'image/webp' }))
  return avatar ? path : storage.getPublicUrl(path).data.publicUrl
}
