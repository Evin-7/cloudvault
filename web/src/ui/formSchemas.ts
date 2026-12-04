import { z } from 'zod'
import { passwordMeetsPolicy, passwordPolicyMessage } from './formPolicy'

const trimmedRequired = (label: string, minimum: number, maximum: number) => z.string()
  .trim()
  .min(minimum, `${label} must contain at least ${minimum} characters.`)
  .max(maximum, `${label} must contain no more than ${maximum} characters.`)

const emailSchema = z.string().trim().min(1, 'Enter your work email.').max(254, 'Email address is too long.').email('Enter a valid email address.')
const policyPassword = z.string().refine(passwordMeetsPolicy, passwordPolicyMessage)

export function createAuthSchema(register: boolean) {
  return z.object({
    organizationName: register ? trimmedRequired('Workspace name', 2, 140) : z.string(),
    name: register ? trimmedRequired('Your name', 2, 120) : z.string(),
    email: emailSchema,
    password: register ? policyPassword : z.string().min(1, 'Enter your password.'),
  })
}

export function createAddMemberSchema(isAdmin: boolean) {
  return z.object({
  name: trimmedRequired('Full name', 2, 120),
  email: emailSchema,
  temporaryPassword: policyPassword,
    role: z.enum(['EMPLOYEE', 'MANAGER', 'VIEWER', 'ADMIN'], { error: 'Choose a valid workspace role.' })
      .refine((role) => isAdmin || role !== 'ADMIN', 'Only administrators can add another administrator.'),
  })
}

export const profileSchema = z.object({ name: trimmedRequired('Full name', 2, 120) })
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password.'),
  newPassword: policyPassword,
  confirmPassword: z.string().min(1, 'Confirm your new password.'),
}).refine((values) => values.newPassword === values.confirmPassword, {
  path: ['confirmPassword'],
  message: 'The new passwords do not match.',
})

export function createWorkspaceSettingsSchema(minimumGiB: number) {
  return z.object({
    storageLimitGiB: z.number({ error: 'Enter a storage limit.' }).finite('Enter a valid storage limit.').min(minimumGiB, 'Storage limit cannot be below the minimum or current usage.').max(10240, 'Storage limit cannot exceed 10 TiB.'),
    notificationsEnabled: z.boolean(),
  })
}

export const folderSchema = z.object({ name: trimmedRequired('Folder name', 1, 140), parentId: z.string() })
export const renameFolderSchema = z.object({ name: trimmedRequired('Folder name', 1, 140) })

export const documentMetadataSchema = z.object({
  name: trimmedRequired('File name', 1, 240),
  description: z.string().max(2000, 'Description must be 2,000 characters or fewer.'),
  category: z.string().min(1, 'Choose a category.'),
  folderId: z.string(),
  tags: z.string(),
}).superRefine(({ tags }, context) => {
  const values = tags.split(',').map((tag) => tag.trim())
  if (tags.trim() && values.some((tag) => !tag)) context.addIssue({ code: 'custom', path: ['tags'], message: 'Remove empty tags.' })
  const entries = values.filter(Boolean)
  if (entries.length > 20) context.addIssue({ code: 'custom', path: ['tags'], message: 'Use no more than 20 tags.' })
  if (entries.some((tag) => Array.from(tag).length > 50)) context.addIssue({ code: 'custom', path: ['tags'], message: 'Each tag must be 50 characters or fewer.' })
})

export const retentionSchema = z.object({
  days: z.number({ error: 'Enter the number of days.' }).int('Enter a whole number of days.').min(1, 'Retention must be at least 1 day.').max(36500, 'Retention cannot exceed 36,500 days.'),
  enabled: z.boolean(),
})

const supportedExtensions = new Set(['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'docx', 'xlsx', 'pptx', 'txt', 'md', 'csv', 'log'])
export function isSupportedDocument(file: File): boolean {
  const extension = file.name.split('.').at(-1)?.toLowerCase()
  return Boolean(extension && supportedExtensions.has(extension))
}

export const MAX_UPLOAD_FILES = 20

const uploadFileSchema = z.custom<File>().superRefine((file, context) => {
  if (typeof File === 'undefined' || !(file instanceof File)) {
    context.addIssue({ code: 'custom', message: 'Choose a file to upload.' })
    return
  }
  if (file.size === 0) context.addIssue({ code: 'custom', message: 'Empty files cannot be uploaded.' })
  if (file.size > 25 * 1024 * 1024) context.addIssue({ code: 'custom', message: 'Each document must be 25 MB or smaller.' })
  if (!isSupportedDocument(file)) context.addIssue({ code: 'custom', message: 'Choose a PDF, PNG, JPG, GIF, WebP, text, Markdown, CSV, log, or Office document.' })
})

export const uploadFilesSchema = z.object({
  files: z.array(uploadFileSchema)
    .min(1, 'Select at least one document.')
    .max(MAX_UPLOAD_FILES, `Select no more than ${MAX_UPLOAD_FILES} files at once.`),
})

export const versionUploadSchema = z.object({
  file: uploadFileSchema,
})

export type AuthValues = { organizationName: string; name: string; email: string; password: string }
export type AddMemberValues = z.infer<ReturnType<typeof createAddMemberSchema>>
export type ProfileValues = z.infer<typeof profileSchema>
export type ChangePasswordValues = z.infer<typeof changePasswordSchema>
export type WorkspaceSettingsValues = z.infer<ReturnType<typeof createWorkspaceSettingsSchema>>
export type FolderValues = z.infer<typeof folderSchema>
export type RenameFolderValues = z.infer<typeof renameFolderSchema>
export type DocumentMetadataValues = z.infer<typeof documentMetadataSchema>
export type RetentionValues = z.infer<typeof retentionSchema>
export type UploadFilesValues = z.infer<typeof uploadFilesSchema>
export type VersionUploadValues = z.infer<typeof versionUploadSchema>
