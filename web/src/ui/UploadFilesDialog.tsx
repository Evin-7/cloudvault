import { useRef, useState } from 'react'
import { FileText, Upload, X } from 'lucide-react'
import { formatBytes } from '../api'
import { Button } from './Button'
import { Dialog } from './Dialog'

export function UploadFilesDialog({
  open,
  onOpenChange,
  onUpload,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onUpload: (files: File[]) => Promise<File[]>
}) {
  const input = useRef<HTMLInputElement>(null)
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)

  async function submit() {
    if (!files.length || busy) return
    setBusy(true)
    try {
      const filesToRetry = await onUpload(files)
      setFiles(filesToRetry)
      if (!filesToRetry.length) {
        onOpenChange(false)
      }
    } finally {
      setBusy(false)
    }
  }

  return <Dialog open={open} onOpenChange={(nextOpen) => { if (!busy) onOpenChange(nextOpen) }} title="Upload documents" description="Choose files to add to the workspace." size="md">
    <div className="cv-dialog-form">
      <input ref={input} className="sr-only" type="file" multiple onChange={(event) => setFiles(Array.from(event.target.files ?? []))} />
      <div className="cv-upload-picker">
        <span className="cv-upload-picker__icon"><Upload size={18} aria-hidden="true" /></span>
        <div><strong>Select files from your device</strong><small>Each file can be up to 25 MB.</small></div>
        <Button type="button" variant="secondary" onClick={() => input.current?.click()}>Browse files</Button>
      </div>
      {files.length > 0 && <ul className="cv-upload-files" aria-label="Files to upload">
        {files.map((file, index) => <li key={`${file.name}-${file.lastModified}-${index}`}>
          <FileText size={16} aria-hidden="true" />
          <span><strong>{file.name}</strong><small>{formatBytes(file.size)}</small></span>
          <button type="button" aria-label={`Remove ${file.name}`} disabled={busy} onClick={() => setFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))}><X size={15} aria-hidden="true" /></button>
        </li>)}
      </ul>}
      <footer className="cv-dialog__footer">
        <Button type="button" variant="secondary" disabled={busy} onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button type="button" loading={busy} loadingLabel="Uploading files" disabled={!files.length} onClick={() => void submit()}><Upload size={15} aria-hidden="true" /> Upload {files.length ? `${files.length} file${files.length === 1 ? '' : 's'}` : 'files'}</Button>
      </footer>
    </div>
  </Dialog>
}
