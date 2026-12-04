import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AddMemberDialog } from './AddMemberDialog'
import { applyAllowlistedFieldErrors } from './fieldErrors'
import { changePasswordSchema, createAuthSchema, MAX_UPLOAD_FILES, uploadFilesSchema } from './formSchemas'
import { UploadFilesDialog } from './UploadFilesDialog'
import { passwordMeetsPolicy } from './formPolicy'

afterEach(() => {
  cleanup()
  delete document.documentElement.dataset.theme
})

describe.each(['light', 'dark'] as const)('validated Add member form in %s theme', (theme) => {
  it('shows inline validation and enables submit as soon as valid values are entered', async () => {
    document.documentElement.dataset.theme = theme
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    render(<AddMemberDialog open onOpenChange={vi.fn()} isAdmin={false} pending={false} onSubmit={onSubmit} />)

    const name = screen.getByLabelText('Full name')
    const email = screen.getByLabelText('Work email')
    const password = screen.getByLabelText('Temporary password')
    const submit = screen.getByRole('button', { name: 'Add member' })
    expect(submit).toBeDisabled()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    fireEvent.change(name, { target: { value: 'Sam Member' } })
    fireEvent.change(email, { target: { value: 'not-an-email' } })
    fireEvent.change(password, { target: { value: 'SecurePass123!' } })
    fireEvent.blur(email)
    expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument()
    expect(email).toHaveAttribute('aria-invalid', 'true')
    expect(submit).toBeDisabled()

    fireEvent.change(email, { target: { value: 'sam@example.test' } })
    await waitFor(() => expect(submit).toBeEnabled())
    fireEvent.click(submit)
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({
      name: 'Sam Member', email: 'sam@example.test', temporaryPassword: 'SecurePass123!', role: 'EMPLOYEE',
    }))
  })

  it('guards against duplicate submissions while a request is pending', async () => {
    let finishRequest!: () => void
    const onSubmit = vi.fn(() => new Promise<void>((resolve) => { finishRequest = resolve }))
    render(<AddMemberDialog open onOpenChange={vi.fn()} isAdmin={false} pending={false} onSubmit={onSubmit} />)
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Sam Member' } })
    fireEvent.change(screen.getByLabelText('Work email'), { target: { value: 'sam@example.test' } })
    fireEvent.change(screen.getByLabelText('Temporary password'), { target: { value: 'SecurePass123!' } })
    const submit = screen.getByRole('button', { name: 'Add member' })
    await waitFor(() => expect(submit).toBeEnabled())
    fireEvent.click(submit)
    fireEvent.click(submit)
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    expect(submit).toBeDisabled()
    finishRequest()
    await waitFor(() => expect(submit).toBeDisabled())
  })
})

describe('shared upload field policy', () => {
  it('accepts allowlisted extensions case-insensitively and rejects unsupported file types', () => {
    const supported = new File(['pdf'], 'REPORT.PDF', { type: 'application/pdf' })
    const unsupported = new File(['heic'], 'photo.heic', { type: 'image/heic' })
    expect(uploadFilesSchema.safeParse({ files: [supported] }).success).toBe(true)
    expect(uploadFilesSchema.safeParse({ files: [unsupported] }).success).toBe(false)
    expect(uploadFilesSchema.safeParse({ files: Array.from({ length: MAX_UPLOAD_FILES + 1 }, () => supported) }).success).toBe(false)
    expect(uploadFilesSchema.safeParse({ files: [] }).success).toBe(false)
  })

  it('blocks a batch that exceeds the last reported workspace quota', async () => {
    const onUpload = vi.fn().mockResolvedValue([])
    render(<UploadFilesDialog open onOpenChange={vi.fn()} onUpload={onUpload} availableBytes={2} />)
    const fileInput = screen.getByLabelText('Files to upload')
    fireEvent.change(fileInput, { target: { files: [new File(['pdf'], 'report.pdf', { type: 'application/pdf' })] } })
    expect(await screen.findByRole('alert')).toHaveTextContent('exceed the available workspace storage')
    expect(screen.getByRole('button', { name: 'Upload 1 file' })).toBeDisabled()
    expect(onUpload).not.toHaveBeenCalled()
  })

  it('rejects tags beyond the count and per-tag length limits', async () => {
    const { documentMetadataSchema } = await import('./formSchemas')
    const base = { name: 'document.pdf', description: '', category: 'General', folderId: '__unfiled__' }
    const tooMany = Array.from({ length: 21 }, (_, index) => `tag${index}`).join(',')
    const tooLong = 'x'.repeat(51)
    expect(documentMetadataSchema.safeParse({ ...base, tags: tooMany }).success).toBe(false)
    expect(documentMetadataSchema.safeParse({ ...base, tags: tooLong }).success).toBe(false)
  })
})

describe('credential policy', () => {
  it('uses code points for the minimum and UTF-8 bytes for the maximum without trimming', () => {
    expect(passwordMeetsPolicy('x'.repeat(12))).toBe(true)
    expect(passwordMeetsPolicy('😀'.repeat(18))).toBe(true)
    expect(passwordMeetsPolicy('😀'.repeat(19))).toBe(false)
    expect(passwordMeetsPolicy(' '.repeat(12))).toBe(true)
  })

  it('keeps sign-in password values uncapped for existing accounts', () => {
    expect(createAuthSchema(false).safeParse({ organizationName: '', name: '', email: 'person@example.test', password: 'x'.repeat(200) }).success).toBe(true)
    expect(createAuthSchema(true).safeParse({ organizationName: 'Workspace', name: 'Person Example', email: 'person@example.test', password: '😀'.repeat(19) }).success).toBe(false)
  })

  it('normalizes workspace and email fields without modifying passwords', () => {
    const parsed = createAuthSchema(true).safeParse({ organizationName: '  Workspace  ', name: '  Person Example  ', email: ' person@example.test ', password: '   '.repeat(4) })
    expect(parsed.success).toBe(true)
    if (parsed.success) expect(parsed.data).toEqual({ organizationName: 'Workspace', name: 'Person Example', email: 'person@example.test', password: '   '.repeat(4) })
  })

  it('accepts matching change-password values that meet the API policy', () => {
    expect(changePasswordSchema.safeParse({
      currentPassword: 'SyntheticCurrentPass123!',
      newPassword: 'SyntheticNewPass123!',
      confirmPassword: 'SyntheticNewPass123!',
    }).success).toBe(true)
  })
})

describe('safe API field error mapping', () => {
  it('maps allowlisted fields to local messages without echoing backend values', () => {
    const setError = vi.fn()
    const error = Object.assign(new Error('validation failed'), {
      isAxiosError: true,
      response: { data: { fieldErrors: { name: '<script>alert(1)</script>', unexpected: 'private server detail' } } },
    })
    const result = applyAllowlistedFieldErrors(error, {
      name: { field: 'name', message: 'Enter a valid name.' },
    }, setError)

    expect(result).toEqual({ mapped: 1, unknown: true })
    expect(setError).toHaveBeenCalledWith('name', { type: 'server', message: 'Enter a valid name.' })
    expect(setError).toHaveBeenCalledTimes(1)
  })
})
