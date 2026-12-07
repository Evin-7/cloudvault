import { useEffect, useMemo, useRef } from 'react'
import { formatCount, tx } from '../i18n'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, FormProvider, useForm } from 'react-hook-form'
import { FileText, Upload, X } from 'lucide-react'
import { formatBytes } from '../api'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { FormField } from './FormField'
import { uploadFilesSchema, type UploadFilesValues } from './formSchemas'

export function UploadFilesDialog({
  open,
  onOpenChange,
  onUpload,
  availableBytes,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onUpload: (files: File[]) => Promise<File[]>
  /** Cached quota is advisory only; the API remains authoritative. */
  availableBytes?: number
}) {
  const input = useRef<HTMLInputElement>(null)
  const submitting = useRef(false)
  const form = useForm<UploadFilesValues>({
    resolver: zodResolver(uploadFilesSchema),
    mode: 'onChange',
    reValidateMode: 'onChange',
    defaultValues: { files: [] },
  })
  const { reset } = form
  const files = form.watch('files')
  const selectedBytes = useMemo(() => files.reduce((total, file) => total + file.size, 0), [files])
  const exceedsAvailable = availableBytes !== undefined && selectedBytes > availableBytes

  useEffect(() => {
    if (!open) return
    reset({ files: [] })
    if (input.current) input.current.value = ''
  }, [open, reset])

  async function submit(values: UploadFilesValues) {
    if (submitting.current) return
    submitting.current = true
    try {
      const filesToRetry = await onUpload(values.files)
      if (!filesToRetry.length) {
        form.reset({ files: [] })
        onOpenChange(false)
      } else {
        form.setValue('files', filesToRetry, { shouldDirty: true, shouldTouch: true, shouldValidate: true })
        form.setError('files', { type: 'server', message: 'Some files could not be uploaded. Review the listed files and try again.' })
      }
    } finally {
      submitting.current = false
    }
  }

  const busy = form.formState.isSubmitting
  return <Dialog open={open} onOpenChange={(nextOpen) => { if (!busy) onOpenChange(nextOpen) }} preventClose={busy} title={tx("Upload documents")} description={tx("Choose files to add to the workspace.")} size="md">
    <FormProvider {...form}><form className="cv-dialog-form" noValidate onSubmit={form.handleSubmit(submit)}>
      <FormField name="files" label={tx("Files to upload")} description={tx("Choose up to 20 files. Each can be up to 25 MB. Supported: PDF, PNG, JPG, GIF, WebP, TXT, MD, CSV, LOG, DOCX, XLSX and PPTX.")}>{({ id, invalid, describedBy }) => (
        <Controller control={form.control} name="files" render={({ field }) => (
          <>
            <input ref={(element) => { field.ref(element); input.current = element }} id={id} className="sr-only" type="file" accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.txt,.md,.csv,.log,.docx,.xlsx,.pptx" multiple required onBlur={field.onBlur} onChange={(event) => { field.onChange(Array.from(event.target.files ?? [])); form.clearErrors('files'); event.target.value = '' }} aria-invalid={invalid || exceedsAvailable || undefined} aria-describedby={[describedBy, exceedsAvailable ? 'upload-quota-error' : undefined].filter(Boolean).join(' ') || undefined} />
            <div className="cv-upload-picker">
              <span className="cv-upload-picker__icon"><Upload size={18} aria-hidden="true" /></span>
              <div><strong>{tx("Select files from your device")}</strong><small>{tx("Up to 20 files · 25 MB each")}</small></div>
              <Button type="button" variant="secondary" disabled={busy} onClick={() => input.current?.click()}>{tx("Browse files")}</Button>
            </div>
            {exceedsAvailable && <p id="upload-quota-error" className="cv-form-field__error" role="alert">{tx("Selected files exceed the available workspace storage. Remove one or more files to continue.")}</p>}
          </>
        )} />
      )}</FormField>
      {files.length > 0 && <ul className="cv-upload-files" aria-label={tx("Files to upload")}>
        {files.map((file, index) => <li key={`${file.name}-${file.lastModified}-${index}`}>
          <FileText size={16} aria-hidden="true" />
          <span><strong>{file.name}</strong><small>{formatBytes(file.size)}</small></span>
          <button type="button" aria-label={`Remove ${file.name}`} disabled={busy} onClick={() => { form.clearErrors('files'); form.setValue('files', files.filter((_, fileIndex) => fileIndex !== index), { shouldDirty: true, shouldTouch: true, shouldValidate: true }) }}><X size={15} aria-hidden="true" /></button>
        </li>)}
      </ul>}
      <footer className="cv-dialog__footer">
        <Button type="button" variant="secondary" disabled={busy} onClick={() => onOpenChange(false)}>{tx("Cancel")}</Button>
        <Button type="submit" loading={busy} loadingLabel="Uploading files" disabled={!form.formState.isValid || busy || exceedsAvailable}>{tx("Upload")}{" "}{formatCount(files.length, 'file', 'files')}</Button>
      </footer>
    </form></FormProvider>
  </Dialog>
}
