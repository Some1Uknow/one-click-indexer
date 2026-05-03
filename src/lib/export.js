import JSZip from 'jszip'

export async function buildProjectZip({ projectName, files }) {
  const zip = new JSZip()
  const root = zip.folder(projectName)

  for (const [relativePath, content] of Object.entries(files)) {
    root.file(relativePath, content)
  }

  return zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: {
      level: 9,
    },
  })
}
