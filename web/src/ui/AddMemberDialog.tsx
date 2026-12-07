import { zodResolver } from '@hookform/resolvers/zod'
import { tx } from '../i18n'
import { useEffect, useRef } from 'react'
import { Controller, FormProvider, useForm } from 'react-hook-form'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { FormField } from './FormField'
import { applyAllowlistedFieldErrors } from './fieldErrors'
import { Input } from './Input'
import { PasswordInput } from './PasswordInput'
import { Select } from './Select'
import { createAddMemberSchema, type AddMemberValues } from './formSchemas'

const memberRoles = [
  { value: 'EMPLOYEE', label: 'Employee' },
  { value: 'MANAGER', label: 'Manager' },
  { value: 'VIEWER', label: 'Viewer' },
  { value: 'ADMIN', label: 'Admin' },
] as const

export type NewMember = { name: string; email: string; temporaryPassword: string; role: string }

export function AddMemberDialog({
  open,
  onOpenChange,
  isAdmin,
  pending,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  isAdmin: boolean
  pending: boolean
  onSubmit: (member: NewMember) => Promise<void>
}) {
  const submitting = useRef(false)
  const form = useForm<AddMemberValues>({
    resolver: zodResolver(createAddMemberSchema(isAdmin)),
    mode: 'onChange',
    reValidateMode: 'onChange',
    defaultValues: { name: '', email: '', temporaryPassword: '', role: 'EMPLOYEE' },
  })
  const { reset } = form
  useEffect(() => {
    if (!open && !pending) reset({ name: '', email: '', temporaryPassword: '', role: 'EMPLOYEE' })
  }, [reset, open, pending])

  async function submit(values: AddMemberValues) {
    if (pending || submitting.current) return
    submitting.current = true
    try {
      await onSubmit(values)
      form.reset({ name: '', email: '', temporaryPassword: '', role: 'EMPLOYEE' })
    } catch (error) {
      applyAllowlistedFieldErrors(error, {
        name: { field: 'name', message: 'Enter a name between 2 and 120 characters.' },
        email: {
          field: 'email',
          message: 'Enter a valid work email address.',
          alternateMessages: { 'An account with this email already exists.': 'A member with this email already exists.' },
        },
        temporaryPassword: { field: 'temporaryPassword', message: 'Use a password that meets the length requirements.' },
        role: { field: 'role', message: 'Choose a valid workspace role.' },
      }, form.setError)
      // Keep the form open and its values intact; the mutation reports through the global snackbar.
    } finally {
      submitting.current = false
    }
  }

  const isPending = pending || form.formState.isSubmitting
  return <Dialog open={open} onOpenChange={onOpenChange} preventClose={isPending} title={tx("Add member")} description={tx("Create an account for a workspace member.")} size="md" className="cv-member-dialog">
    <FormProvider {...form}><form className="cv-dialog-form" noValidate onSubmit={form.handleSubmit(submit)}>
      <FormField name="name" label={tx("Full name")}>{({ id, invalid, describedBy }) => <Input id={id} {...form.register('name')} aria-invalid={invalid || undefined} aria-describedby={describedBy} autoComplete="name" autoFocus required maxLength={120} />}</FormField>
      <FormField name="email" label={tx("Work email")}>{({ id, invalid, describedBy }) => <Input id={id} {...form.register('email')} aria-invalid={invalid || undefined} aria-describedby={describedBy} type="email" autoComplete="email" required maxLength={254} />}</FormField>
      <FormField name="temporaryPassword" label={tx("Temporary password")} description={tx("Use at least 12 characters and no more than 72 UTF-8 bytes, then share it securely.")}>{({ id, invalid, describedBy }) => <PasswordInput id={id} {...form.register('temporaryPassword')} aria-invalid={invalid || undefined} aria-describedby={describedBy} autoComplete="new-password" required />}</FormField>
      <FormField name="role" label={tx("New member role")}>{({ id, invalid, describedBy }) => <Controller control={form.control} name="role" render={({ field }) => <Select id={id} name={field.name} value={field.value} onValueChange={field.onChange} onBlur={field.onBlur} required aria-invalid={invalid || undefined} aria-describedby={describedBy} options={memberRoles.map((item) => ({ ...item, label: tx(item.label), disabled: item.value === 'ADMIN' && !isAdmin }))} />} />}</FormField>
      <footer className="cv-dialog__footer">
        <Button type="button" variant="secondary" disabled={isPending} onClick={() => onOpenChange(false)}>{tx("Cancel")}</Button>
        <Button type="submit" loading={isPending} loadingLabel="Adding member" disabled={!form.formState.isValid || isPending}>{tx("Add member")}</Button>
      </footer>
    </form></FormProvider>
  </Dialog>
}
