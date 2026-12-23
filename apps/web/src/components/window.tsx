import type { ReactNode } from 'react'

const urls = import.meta.glob<string>('../assets/photos/*.webp', {
  eager: true,
  import: 'default',
  query: '?url',
})
const url = (name: string, width: number) => urls[`../assets/photos/${name}-${width}.webp`]

interface PhotoProps {
  name: string
  alt: string
  /** The CSS `sizes` value: how wide the photo is on screen. */
  sizes: string
  className?: string
  priority?: boolean
}

export function Photo({ name, alt, sizes, className = '', priority = false }: PhotoProps) {
  const srcSet = [640, 1200, 2000]
    .filter((width) => url(name, width))
    .map((width) => `${url(name, width)} ${width}w`)
    .join(', ')
  return (
    <img
      src={url(name, 1200)}
      srcSet={srcSet}
      sizes={sizes}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      className={`block w-full object-cover ${className}`}
    />
  )
}

/** A painted window surround with a sill, as on the whitewashed houses. */
export function Window({ children }: { children: ReactNode }) {
  return (
    <div>
      <div className="border-[clamp(0.5rem,1vw,0.875rem)] border-b-0 border-indigo">{children}</div>
      <div className="-mx-2 h-4 bg-indigo lg:-mx-3 lg:h-5" />
    </div>
  )
}
