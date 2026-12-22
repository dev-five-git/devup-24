import { withBase } from '@/lib/base-path'

/** A file's bytes as base64, for POST /api/uploads. */
export function readBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () =>
      resolve(String(reader.result).replace(/^data:[^,]*,/, ''))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

export interface UploadedFile {
  url: string
  name: string
  size: number
}

/**
 * Sends a logo through the /api proxy with the session cookie. XMLHttpRequest, not fetch:
 * 올리는 중 (11:19020) shows how far the upload is, and [취소] stops it.
 */
export function uploadFile(
  body: { name: string; mime: string; data: string },
  onProgress: (percent: number) => void,
): { done: Promise<UploadedFile>; cancel: () => void } {
  const xhr = new XMLHttpRequest()
  const done = new Promise<UploadedFile>((resolve, reject) => {
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100))
    }
    xhr.onload = () => {
      let answer: { message?: string } & Partial<UploadedFile> = {}
      try {
        answer = JSON.parse(xhr.responseText)
      } catch {
        // A proxy page or an empty body: the general sentence below.
      }
      if (xhr.status === 200 && answer.url) resolve(answer as UploadedFile)
      else
        reject(
          new Error(
            answer.message && /[가-힣]/.test(answer.message)
              ? answer.message
              : '로고를 올리지 못했습니다. 잠시 뒤 다시 올려 주세요.',
          ),
        )
    }
    xhr.onerror = () =>
      reject(new Error('로고를 올리지 못했습니다. 잠시 뒤 다시 올려 주세요.'))
    xhr.onabort = () => reject(new DOMException('취소', 'AbortError'))
  })
  xhr.open('POST', withBase('/api/uploads'))
  xhr.setRequestHeader('content-type', 'application/json')
  xhr.send(JSON.stringify(body))
  return { cancel: () => xhr.abort(), done }
}
