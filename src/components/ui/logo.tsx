/* eslint-disable @next/next/no-img-element */

type LogoProps = {
  className?: string
  /** auto: cambia solo con el tema (clases dark:). white: para fondos verdes o fotos. */
  variant?: 'auto' | 'white'
}

/** Logo de Fidelitap en vector (public/brand). La versión clara u oscura se elige por CSS, sin parpadeo. */
export function Logo({ className = 'h-9', variant = 'auto' }: LogoProps) {
  if (variant === 'white') {
    return <img src="/brand/fidelitap-logo-white.svg" alt="Fidelitap" className={`${className} w-auto`} />
  }
  return (
    <>
      <img src="/brand/fidelitap-logo.svg" alt="Fidelitap" className={`${className} w-auto dark:hidden`} />
      <img src="/brand/fidelitap-logo-dark.svg" alt="Fidelitap" className={`${className} hidden w-auto dark:block`} />
    </>
  )
}
