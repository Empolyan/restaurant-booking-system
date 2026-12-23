const files = import.meta.glob<string>('../assets/photos/*.webp', {
  eager: true,
  import: 'default',
  query: '?url',
})

/** Every size of a photo, smallest first. Files are called `<name>-<width>.webp`. */
export function photoSizes(name: string) {
  return Object.entries(files)
    .flatMap(([path, url]) => {
      const [, file, width] = path.match(/([\w-]+)-(\d+)\.webp$/) ?? []
      return file === name ? [{ url, width: Number(width) }] : []
    })
    .sort((a, b) => a.width - b.width)
}

export const photoSrcSet = (name: string) =>
  photoSizes(name)
    .map(({ url, width }) => `${url} ${width}w`)
    .join(', ')

/** A file without a width in its name, such as a map of embers. */
export const photoFile = (name: string) => files[`../assets/photos/${name}.webp`]
