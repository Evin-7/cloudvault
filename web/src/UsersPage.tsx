import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { tx } from './i18n'
import { formatCount, formatDate, formatNumber, formatRole } from './i18n'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, MoreHorizontal, UserPlus } from 'lucide-react'
import { api, initials, type Page } from './api'
import { useAuth } from './auth'
import { feedback } from './lib/feedback'
import { AddMemberDialog, type NewMember } from './ui/AddMemberDialog'
import { Button } from './ui/Button'
import { DropdownMenu } from './ui/DropdownMenu'
import { IconButton } from './ui/IconButton'
import { Select } from './ui/Select'
import { StatusBadge } from './ui/StatusBadge'
import { LoadingState } from './ui/LoadingState'
import { useConfirmation } from './ui/useConfirmation'

type Member = { id: string; name: string; email: string; role: string; active: boolean; createdAt: string }

const roles = [
  { value: 'ADMIN', label: 'Admin' },
  { value: 'MANAGER', label: 'Manager' },
  { value: 'EMPLOYEE', label: 'Employee' },
  { value: 'VIEWER', label: 'Viewer' },
]

export function UsersPage() {
  useTranslation()
  const [addOpen, setAddOpen] = useState(false)
  const [queryText, setQueryText] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [activeFilter, setActiveFilter] = useState('')
  const [page, setPage] = useState(0)
  const currentUser = useAuth((state) => state.user)
  const isAdmin = currentUser?.role === 'ADMIN'
  const confirm = useConfirmation()
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: ['users', queryText, roleFilter, activeFilter, page],
    queryFn: async () => (await api.get<Page<Member>>('/users', { params: { q: queryText || undefined, role: roleFilter || undefined, active: activeFilter || undefined, page, size: 25 } })).data,
    placeholderData: (previous) => previous,
  })
  const createUser = useMutation({
    mutationFn: (member: NewMember) => api.post('/users', member),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['users'] })
      feedback.success(tx("Member added"), 'member-create')
    },
    onError: (error) => feedback.error(error, tx("Could not add the member. Try again."), 'member-create'),
  })
  const roleMutation = useMutation({
    mutationFn: ({ id, role }: { id: string; role: string }) => api.patch(`/users/${id}/role`, { role }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['users'] }); feedback.success(tx("Member role updated")) },
    onError: (error) => feedback.error(error, tx("Member role could not be changed")),
  })
  const activeMutation = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => api.post(`/users/${id}/${active ? 'activate' : 'deactivate'}`),
    onSuccess: (_data, variables) => { void queryClient.invalidateQueries({ queryKey: ['users'] }); feedback.success(variables.active ? tx("Member activated") : tx("Member deactivated")) },
    onError: (error) => feedback.error(error, tx("Member access could not be changed")),
  })

  async function addMember(member: NewMember) {
    await createUser.mutateAsync(member)
    setAddOpen(false)
  }

  async function changeRole(member: Member, role: string) {
    if (!role || role === member.role || member.id === currentUser?.id) return
    const roleLabel = formatRole(role)
    await confirm({
      title: tx("Change member role?"),
      description: tx('Change {{name}}’s role to {{role}}? Their workspace access may change.', { name: member.name, role: roleLabel }),
      confirmLabel: tx("Change role"),
      variant: 'warning',
      onConfirm: async () => { await roleMutation.mutateAsync({ id: member.id, role }) },
    })
  }

  async function changeAccess(member: Member) {
    if (member.id === currentUser?.id) return
    const active = !member.active
    await confirm({
      title: active ? tx('Reactivate member?') : tx('Deactivate member?'),
      description: active ? tx('Restore {{name}}’s workspace access?', { name: member.name }) : tx('Remove {{name}}’s access to this workspace?', { name: member.name }),
      confirmLabel: active ? tx('Reactivate') : tx('Deactivate'),
      variant: active ? 'info' : 'danger',
      onConfirm: async () => { await activeMutation.mutateAsync({ id: member.id, active }) },
    })
  }

  const total = query.data?.total ?? 0
  const localizedRoles = roles.map((role) => ({ ...role, label: tx(role.label), disabled: role.value === 'ADMIN' && !isAdmin }))

  return <div className="page-enter">
    <div className="page-heading">
      <div><span className="eyebrow">{tx("Workspace administration")}</span><h1>{tx("People")}</h1><p>{tx("Manage workspace access.")}</p></div>
      <Button onClick={() => setAddOpen(true)}><UserPlus size={16} aria-hidden="true" />{" "}{tx("Add member")}</Button>
    </div>
    <section className="panel document-panel people-panel">
      <div className="panel-heading table-title">
        <div><h2>{tx("Workspace members")}</h2><p>{formatCount(total, 'member', 'members')}</p></div>
        <div className="people-filters">
          <input aria-label={tx("Search members")} placeholder={tx("Search name or email")} value={queryText} onChange={(event) => { setQueryText(event.target.value); setPage(0) }} />
          <Select aria-label={tx("Filter by role")} value={roleFilter || '__all__'} onValueChange={(value) => { setRoleFilter(value === '__all__' ? '' : value); setPage(0) }} options={[{ value: '__all__', label: tx("All roles") }, ...localizedRoles]} />
          <Select aria-label={tx("Filter by status")} value={activeFilter || '__all__'} onValueChange={(value) => { setActiveFilter(value === '__all__' ? '' : value); setPage(0) }} options={[{ value: '__all__', label: tx("All statuses") }, { value: 'true', label: tx("Active") }, { value: 'false', label: tx("Inactive") }]} />
        </div>
      </div>
      {query.isError ? <div className="table-state">{tx("Could not load workspace members.")}</div> : <div className="table-scroll">
        <table className="document-table people-table">
          <thead><tr><th>{tx('PERSON')}</th><th>{tx('ROLE')}</th><th>{tx('STATUS')}</th><th>{tx('JOINED')}</th><th>{tx('ACTIONS')}</th></tr></thead>
          <tbody>{query.isLoading ? <tr className="loading-row"><td colSpan={5}><LoadingState label={tx("Loading records")} /></td></tr> : query.data?.items.map((person) => <tr key={person.id}>
            <td><div className="owner-cell"><span className="owner-avatar">{initials(person.name)}</span><div className="user-name">{person.name}<small>{person.email}</small></div></div></td>
            <td><Select aria-label={tx('Role for {{name}}', { name: person.name })} className="member-role-select" value={person.role} disabled={person.id === currentUser?.id || roleMutation.isPending} onValueChange={(value) => void changeRole(person, value)} options={localizedRoles} /></td>
            <td><StatusBadge status={person.active ? 'active' : 'inactive'} /></td>
            <td>{formatDate(person.createdAt)}</td>
            <td><DropdownMenu label={tx('Actions for {{name}}', { name: person.name })} trigger={<IconButton label={tx('Actions for {{name}}', { name: person.name })} className="subtle" disabled={person.id === currentUser?.id || activeMutation.isPending}><MoreHorizontal size={17} aria-hidden="true" /></IconButton>} items={[{ label: tx(person.active ? 'Deactivate access' : 'Reactivate access'), onSelect: () => void changeAccess(person), destructive: person.active }]} /></td>
          </tr>)}</tbody>
        </table>
      </div>}
      <div className="pagination"><span>{tx("Page")}{" "}{formatNumber(page + 1)} · {formatCount(total, 'member', 'members')}</span><div>
        <button className="button small" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}><ChevronLeft size={14} />{" "}{tx("Previous")}</button>
        <button className="button small" disabled={(page + 1) * 25 >= total} onClick={() => setPage((value) => value + 1)}>{tx("Next")}{" "}<ChevronRight size={14} /></button>
      </div></div>
    </section>
    <AddMemberDialog open={addOpen} onOpenChange={setAddOpen} isAdmin={isAdmin} pending={createUser.isPending} onSubmit={addMember} />
  </div>
}
