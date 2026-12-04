import { useState, type FormEvent } from 'react'
import { UserPlus } from 'lucide-react'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { Input } from './Input'
import { PasswordInput } from './PasswordInput'
import { Select } from './Select'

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
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [temporaryPassword, setTemporaryPassword] = useState('')
  const [role, setRole] = useState('EMPLOYEE')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    if (!form.checkValidity()) return
    try {
      await onSubmit({ name: name.trim(), email: email.trim(), temporaryPassword, role })
      setName('')
      setEmail('')
      setTemporaryPassword('')
      setRole('EMPLOYEE')
    } catch {
      // Keep the form open and its values intact; the mutation reports through the global snackbar.
    }
  }

  return <Dialog open={open} onOpenChange={onOpenChange} preventClose={pending} title="Add member" description="Create an account for a workspace member." size="md" className="cv-member-dialog">
    <form className="cv-dialog-form" onSubmit={(event) => void submit(event)}>
      <label className="cv-field"><span>Full name</span><Input name="name" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={160} required autoFocus /></label>
      <label className="cv-field"><span>Work email</span><Input name="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
      <label className="cv-field"><span>Temporary password</span><PasswordInput name="temporaryPassword" autoComplete="new-password" value={temporaryPassword} onChange={(event) => setTemporaryPassword(event.target.value)} minLength={12} required /><small>Use at least 12 characters, then share it securely.</small></label>
      <label className="cv-field"><span>Role</span><Select name="role" value={role} onValueChange={setRole} options={memberRoles.map((item) => ({ ...item, disabled: item.value === 'ADMIN' && !isAdmin }))} aria-label="New member role" /></label>
      <footer className="cv-dialog__footer">
        <Button type="button" variant="secondary" disabled={pending} onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button type="submit" loading={pending} loadingLabel="Adding member"><UserPlus size={16} aria-hidden="true" /> Add member</Button>
      </footer>
    </form>
  </Dialog>
}
