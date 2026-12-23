const urls = import.meta.glob<string>('../assets/photos/*.webp', {
  eager: true,
  import: 'default',
  query: '?url',
})

const srcSet = (name: string, widths: number[]) =>
  widths.map((width) => `${urls[`../assets/photos/${name}-${width}.webp`]} ${width}w`).join(', ')

interface PhotoProps {
  name: string
  alt: string
  widths: number[]
  /** The CSS `sizes` value: how wide the photo is on screen. */
  sizes: string
  className?: string
}

export function Photo({ name, alt, widths, sizes, className }: PhotoProps) {
  return (
    <img srcSet={srcSet(name, widths)} sizes={sizes} alt={alt} loading="lazy" className={className} />
  )
}

/** Fills its box, with one composition for wide screens and one for upright ones. */
export function FullPhoto({ name, alt, className }: Pick<PhotoProps, 'name' | 'alt' | 'className'>) {
  return (
    <picture>
      <source
        media="(max-aspect-ratio: 1/1)"
        srcSet={srcSet(`${name}-tall`, [900, 1300])}
        sizes="max(100vw, 69vh)"
      />
      <img
        srcSet={srcSet(`${name}-wide`, [1400, 2400])}
        sizes="max(100vw, 178vh)"
        alt={alt}
        loading="lazy"
        className={`size-full object-cover ${className}`}
      />
    </picture>
  )
}
