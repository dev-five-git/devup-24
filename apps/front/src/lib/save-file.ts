/** Hands something over as a download of the browser. */
export function saveFile(name: string, content: BlobPart) {
  const url = URL.createObjectURL(new Blob([content]))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}
