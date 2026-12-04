import * as MenuPrimitive from '@radix-ui/react-dropdown-menu'
import { clsx } from 'clsx'
import type { ReactNode } from 'react'
import './DropdownMenu.css'

export type DropdownMenuItem = {
  label: string
  icon?: ReactNode
  onSelect: () => void
  disabled?: boolean
  destructive?: boolean
}

export function DropdownMenu({
  label,
  trigger,
  items,
  align = 'end',
}: {
  label: string
  trigger: ReactNode
  items: readonly DropdownMenuItem[]
  align?: 'start' | 'center' | 'end'
}) {
  return <MenuPrimitive.Root>
    <MenuPrimitive.Trigger asChild>{trigger}</MenuPrimitive.Trigger>
    <MenuPrimitive.Portal>
      <MenuPrimitive.Content className="cv-menu" align={align} sideOffset={5} collisionPadding={8} aria-label={label}>
        {items.map((item) => <MenuPrimitive.Item
          key={item.label}
          className={clsx('cv-menu__item', item.destructive && 'is-destructive')}
          disabled={item.disabled}
          onSelect={item.onSelect}
        >
          <span className="cv-menu__item-icon" aria-hidden="true">{item.icon}</span>
          <span>{item.label}</span>
        </MenuPrimitive.Item>)}
      </MenuPrimitive.Content>
    </MenuPrimitive.Portal>
  </MenuPrimitive.Root>
}
