import './BrandLogo.css'
import { tx } from '../i18n'

export type BrandLogoSize = 'sidebar' | 'auth' | 'mobile' | 'compact'

type BrandLogoProps = {
  size?: BrandLogoSize
  tagline?: boolean
  onDark?: boolean
  className?: string
}

/** Shared CloudVault mark and wordmark. The icon asset is transparent and reused unchanged. */
export function BrandLogo({ size = 'sidebar', tagline = false, onDark = false, className = '' }: BrandLogoProps) {
  const classes = ['brand-logo-lockup', `brand-logo-lockup--${size}`, onDark && 'brand-logo-lockup--on-dark', className]
    .filter(Boolean)
    .join(' ')

  return (
    <span className={classes}>
      <img className="brand-logo-lockup__mark" src="/cloudvault-mark.png" alt="" aria-hidden="true" />
      {size !== 'compact' && (
        <span className="brand-logo-lockup__label">
          <span className="brand-logo-lockup__wordmark"><span>Cloud</span><span>Vault</span></span>
          {tagline && <span className="brand-logo-lockup__tagline">{tx("DOCUMENT WORKSPACE")}</span>}
        </span>
      )}
    </span>
  )
}
