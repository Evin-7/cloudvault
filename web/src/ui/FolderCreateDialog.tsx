import { useEffect, useRef } from 'react'
import { tx } from '../i18n'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, FormProvider, useForm } from 'react-hook-form'
import { api, type Folder as FolderRecord, type Page } from '../api'
import { feedback } from '../lib/feedback'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { FormField } from './FormField'
import { applyAllowlistedFieldErrors } from './fieldErrors'
import { Input } from './Input'
import { Select } from './Select'
import { folderSchema, type FolderValues } from './formSchemas'

export function FolderCreateDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const submitting = useRef(false)
  const queryClient = useQueryClient()
  const form = useForm<FolderValues>({
    resolver: zodResolver(folderSchema),
    mode: 'onChange',
    reValidateMode: 'onChange',
    defaultValues: { name: '', parentId: '__root__' },
  })
  const folderName = form.watch('name') ?? ''
  const { reset } = form
  const { isValid } = form.formState
  useEffect(() => {
    if (!open) reset({ name: '', parentId: '__root__' })
  }, [open, reset])
  const folders = useQuery({
    queryKey: ['folders'],
    queryFn: async () => (await api.get<Page<FolderRecord>>('/folders', { params: { page: 0, size: 100 } })).data,
    enabled: open,
  })
  const create = useMutation({
    mutationFn: (values: FolderValues) => api.post('/folders', { name: values.name, parentId: values.parentId === '__root__' ? null : values.parentId }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['folders'] })
      form.reset({ name: '', parentId: '__root__' })
      onOpenChange(false)
      feedback.success(tx("Folder created"))
    },
    onError: (error) => feedback.error(error, tx("Folder could not be created")),
  })

  async function submit(values: FolderValues) {
    if (submitting.current || create.isPending) return
    submitting.current = true
    try {
      await create.mutateAsync(values)
    } catch (error) {
      applyAllowlistedFieldErrors(error, {
        name: {
          field: 'name',
          message: 'Enter a folder name between 1 and 140 characters.',
          alternateMessages: { 'A folder with that name already exists here.': 'A folder with this name already exists in that location.' },
        },
        parentId: { field: 'parentId', message: 'Choose a folder that still exists.' },
      }, form.setError)
    } finally {
      submitting.current = false
    }
  }

  const isPending = create.isPending || form.formState.isSubmitting
  return <Dialog open={open} onOpenChange={(nextOpen) => { if (!isPending) onOpenChange(nextOpen) }} preventClose={isPending} title={tx("Create folder")} description={tx("Add a folder to organize workspace documents.")} size="md">
    <FormProvider {...form}><form className="cv-dialog-form" noValidate onSubmit={form.handleSubmit(submit)}>
      <FormField name="name" label={tx("New folder name")}>{({ id, invalid, describedBy }) => <Input id={id} {...form.register('name')} aria-invalid={invalid || undefined} aria-describedby={describedBy} autoFocus required maxLength={140} />}</FormField>
      <FormField name="parentId" label={tx("Parent folder")} description={folders.isLoading ? 'Loading folders…' : undefined}>{({ id, invalid, describedBy }) => <Controller control={form.control} name="parentId" render={({ field }) => <Select id={id} name={field.name} value={field.value} onValueChange={field.onChange} onBlur={field.onBlur} aria-invalid={invalid || undefined} aria-describedby={describedBy} placeholder={tx("Top level")} options={[
        { value: '__root__', label: tx("Top level") },
        ...(folders.data?.items ?? []).map((folder) => ({ value: folder.id, label: folder.name })),
      ]} />} />}
      </FormField>
      <footer className="cv-dialog__footer">
        <Button type="button" variant="secondary" disabled={isPending} onClick={() => onOpenChange(false)}>{tx("Cancel")}</Button>
        <Button type="submit" loading={isPending} loadingLabel="Creating folder" disabled={!isValid || !folderName.trim() || isPending}>{tx("Create folder")}</Button>
      </footer>
    </form></FormProvider>
  </Dialog>
}
