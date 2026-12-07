import { useEffect, useRef, useState } from 'react'
import { tx } from './i18n'
import { useQuery } from '@tanstack/react-query'
import { Expand, FileCheck2, FileImage, FileText, Minimize2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react'
import { api, type DocumentItem } from './api'
import { StatusBadge } from './ui/StatusBadge'
import { LoadingState } from './ui/LoadingState'

type DocumentPreviewProps = {
  document: DocumentItem
  onDownload: () => void
}

export function DocumentPreview({ document, onDownload }: DocumentPreviewProps) {
  const panelRef = useRef<HTMLElement>(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [imageFailed, setImageFailed] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [fullscreen, setFullscreen] = useState(false)
  const isImage = document.contentType.startsWith('image/')
  const isPdf = document.contentType === 'application/pdf'
  const isText = document.contentType === 'text/plain' || document.contentType === 'text/csv' || document.contentType === 'application/json'
  const enabled = isImage || isPdf || isText
  const preview = useQuery({
    queryKey: ['document-preview', document.id, document.version ?? 1, document.contentType],
    queryFn: async () => (await api.get<Blob>(`/documents/${document.id}/content?disposition=inline`, { responseType: 'blob' })).data,
    enabled,
    staleTime: 60_000,
  })

  // Cache the authenticated response bytes, never the revocable blob URL.
  // A fresh URL is scoped to this mounted preview and is revoked on replacement/unmount.
  useEffect(() => {
    if (!preview.data) return
    const url = URL.createObjectURL(preview.data)
    // This effect synchronizes the fetched Blob with the browser's revocable URL API.
    // oxlint-disable-next-line react/set-state-in-effect
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [preview.data])

  useEffect(() => {
    function syncFullscreen() { setFullscreen(globalThis.document.fullscreenElement === panelRef.current) }
    globalThis.document.addEventListener('fullscreenchange', syncFullscreen)
    return () => globalThis.document.removeEventListener('fullscreenchange', syncFullscreen)
  }, [])

  async function toggleFullscreen() {
    if (!panelRef.current) return
    try {
      if (globalThis.document.fullscreenElement === panelRef.current) await globalThis.document.exitFullscreen()
      else await panelRef.current.requestFullscreen()
    } catch {
      // Fullscreen is an optional enhancement; the preview remains usable without it.
    }
  }

  function retry() {
    setImageFailed(false)
    void preview.refetch()
  }

  const PreviewIcon = isImage ? FileImage : isPdf ? FileCheck2 : FileText
  const failed = preview.isError || imageFailed
  return <section className="panel document-preview-card" ref={panelRef} aria-label={tx("Document preview")}>
    <header className="document-preview-heading">
      <span className={`file-type-icon ${isImage ? 'image' : isPdf ? 'pdf' : ''}`}><PreviewIcon size={18} /></span>
      <div className="document-preview-heading__text"><b>{tx("Preview")}</b><small>{document.contentType}</small></div>
      <StatusBadge status={document.status} />
      <div className="preview-tools">
        {isImage && <>
          <button type="button" className="detail-tool-button" aria-label={tx("Zoom out")} title={tx("Zoom out")} disabled={zoom <= 0.5} onClick={() => setZoom((value) => Math.max(0.5, value - 0.25))}><ZoomOut size={16} /></button>
          <button type="button" className="detail-tool-button preview-zoom-reset" aria-label={tx("Reset zoom")} title={tx("Reset zoom")} onClick={() => setZoom(1)}><RotateCcw size={15} /><span>{Math.round(zoom * 100)}%</span></button>
          <button type="button" className="detail-tool-button" aria-label={tx("Zoom in")} title={tx("Zoom in")} disabled={zoom >= 3} onClick={() => setZoom((value) => Math.min(3, value + 0.25))}><ZoomIn size={16} /></button>
        </>}
        <button type="button" className="detail-tool-button" aria-label={fullscreen ? 'Exit fullscreen' : 'View fullscreen'} title={fullscreen ? 'Exit fullscreen' : 'View fullscreen'} onClick={() => void toggleFullscreen()}>{fullscreen ? <Minimize2 size={16} /> : <Expand size={16} />}</button>
      </div>
    </header>
    {!enabled ? <div className="detail-preview-stage detail-preview-message">
      <FileText size={30} />
      <b>{tx("Preview unavailable for this file type")}</b>
      <span>{tx("Download the original file to open it.")}</span>
      <button className="button primary" onClick={onDownload}>{tx("Download file")}</button>
    </div> : preview.isLoading || (!previewUrl && !failed) ? <div className="detail-preview-stage detail-preview-loading" aria-live="polite">
      <div className="preview-skeleton" aria-hidden="true"><span /><span /><span /></div>
      <LoadingState label={tx("Preparing secure preview")} size={20} />
    </div> : failed ? <div className="detail-preview-stage detail-preview-message" role="alert">
      <FileText size={30} />
      <b>{tx("We couldn’t display this file")}</b>
      <span>{tx("The secure preview request may have expired or the file may be unavailable. Retry to fetch a fresh preview.")}</span>
      <button type="button" className="button secondary" onClick={retry} disabled={preview.isFetching}>{preview.isFetching ? 'Retrying…' : tx("Retry preview")}</button>
    </div> : <div className={`detail-preview-stage ${isImage ? 'is-image' : ''}`}>
      {isImage ? <img
        className="detail-preview-image"
        src={previewUrl}
        alt={document.name}
        onError={() => setImageFailed(true)}
        style={{ transform: `scale(${zoom})` }}
      /> : <iframe
        className={`detail-preview-frame ${isPdf ? 'is-pdf' : 'is-text'}`}
        src={previewUrl}
        title={`Preview of ${document.name}`}
        sandbox={isPdf ? undefined : ''}
        referrerPolicy="no-referrer"
      />}
    </div>}
  </section>
}
