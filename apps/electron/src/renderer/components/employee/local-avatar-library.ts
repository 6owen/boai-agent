/*
 * [INPUT]: 本机员工头像选择器裁剪后的 PNG、上传文件名与已有头像。
 * [OUTPUT]: 保存后返回图片摘要供预览定位，删除后只留摘要，旧头像不会自动重新入库。
 * [POS]: 员工头像选择器的 IndexedDB 缓存。
 * [PROTOCOL]: 修改时同步所属目录 .folder.md。
 */
export interface LocalAvatar {
  id: string
  name: string
  dataUrl: string
  addedAt: number
}

function withImages<T>(mode: IDBTransactionMode, run: (images: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('boai-employee-avatars', 1)
    open.onupgradeneeded = () => {
      const images = open.result.createObjectStore('images', { keyPath: 'id' })
      images.createIndex('addedAt', 'addedAt')
    }
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      try {
        const tx = db.transaction('images', mode)
        const request = run(tx.objectStore('images'))
        tx.oncomplete = () => { db.close(); resolve(request.result) }
        tx.onabort = () => { db.close(); reject(tx.error ?? new Error('本地头像存储操作已中止。')) }
      } catch (error) { db.close(); reject(error) }
    }
  })
}

export async function saveLocalAvatar(dataUrl: string, fileName?: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(dataUrl))
  const id = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
  const record: LocalAvatar = { id, name: fileName || '本地图片', dataUrl, addedAt: Date.now() }
  await withImages('readwrite', images => {
    const existing = images.getKey(id)
    existing.onsuccess = () => {
      // An explicit upload can restore a removed image. Importing an existing employee avatar only fills a missing entry.
      if (fileName !== undefined || existing.result === undefined) images.put(record)
    }
    return existing
  })
  return id
}

export async function listLocalAvatars(currentImage?: string): Promise<LocalAvatar[]> {
  if (currentImage) await saveLocalAvatar(currentImage)
  const images: LocalAvatar[] = await withImages('readonly', store => store.index('addedAt').getAll())
  return images.reverse()
}

export async function removeLocalAvatar(id: string) {
  // Omit the image bytes and the index key so the removed entry no longer appears in the list.
  await withImages('readwrite', images => images.put({ id }))
}
