import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FolderPlus } from 'lucide-react'
import { api, type Folder as FolderRecord, type Page } from '../api'
import { feedback } from '../lib/feedback'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { Input } from './Input'
import { Select } from './Select'

export function FolderCreateDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [name, setName] = useState('')
  const [parentId, setParentId] = useState('__root__')
  const queryClient = useQueryClient()
  const folders = useQuery({
    queryKey: ['folders'],
    queryFn: async () => (await api.get<Page<FolderRecord>>('/folders', { params: { page: 0, size: 100 } })).data,
    enabled: open,
  })
  const create = useMutation({
    mutationFn: () => api.post('/folders', { name: name.trim(), parentId: parentId === '__root__' ? null : parentId }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['folders'] })
      setName('')
      setParentId('__root__')
      onOpenChange(false)
      feedback.success('Folder created')
    },
    onError: (error) => feedback.error(error, 'Folder could not be created'),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!event.currentTarget.checkValidity()) return
    create.mutate()
  }

  return <Dialog open={open} onOpenChange={onOpenChange} title="Create folder" description="Add a folder to organize workspace documents." size="md">
    <form className="cv-dialog-form" onSubmit={submit}>
      <label className="cv-field"><span>Folder name</span><Input name="folderName" value={name} onChange={(event) => setName(event.target.value)} maxLength={140} required autoFocus /></label>
      <label className="cv-field"><span>Parent folder</span><Select value={parentId} onValueChange={setParentId} placeholder="Top level" aria-label="Parent folder" options={[
        { value: '__root__', label: 'Top level' },
        ...(folders.data?.items ?? []).map((folder) => ({ value: folder.id, label: folder.name })),
      ]} />
        {folders.isLoading && <small>Loading folders…</small>}
      </label>
      <footer className="cv-dialog__footer">
        <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button type="submit" loading={create.isPending} loadingLabel="Creating folder"><FolderPlus size={16} aria-hidden="true" /> Create folder</Button>
      </footer>
    </form>
  </Dialog>
}
