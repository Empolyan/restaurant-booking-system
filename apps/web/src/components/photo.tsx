import { photoSrcSet } from '../lib/photos'

interface PhotoProps {
  name: string
  alt: string
  /** The CSS `sizes` value: how wide the photo is on screen. */
  sizes: string
  className?: string
}

export function Photo({ name, alt, sizes, className }: PhotoProps) {
  return (
    <img srcSet={photoSrcSet(name)} sizes={sizes} alt={alt} loading="lazy" className={className} />
  )
}
