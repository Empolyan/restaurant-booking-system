/** The geometric reliefs of Algarve rooflines. Each is drawn around 0,0 with radius 34. */
const petal = 'M0 0 Q 16 -17 0 -34 Q -16 -17 0 0 Z'
const quarters = [0, 90, 180, 270]

export function Diamond() {
  return (
    <>
      <path d="M0 -34 L34 0 L0 34 L-34 0 Z" fill="var(--trim)" />
      <path d="M0 -22 L22 0 L0 22 L-22 0 Z" fill="var(--wall)" />
      <path d="M0 -14 L14 0 L0 14 L-14 0 Z" fill="var(--accent)" />
    </>
  )
}

export function Flower() {
  return (
    <>
      <circle r="31" fill="none" stroke="var(--accent)" strokeWidth="6" />
      {quarters.map((angle) => (
        <path key={angle} d={petal} fill="var(--trim)" transform={`rotate(${angle + 45}) scale(0.8)`} />
      ))}
    </>
  )
}

export function Star() {
  return (
    <>
      <rect x="-23" y="-23" width="46" height="46" fill="var(--leaf)" />
      <rect x="-23" y="-23" width="46" height="46" fill="var(--leaf)" transform="rotate(45)" />
      <circle r="13" fill="var(--wall)" />
      <circle r="6" fill="var(--trim)" />
    </>
  )
}

/** Eight petals in a ring: the centrepiece of a roofline, radius 68. */
export function Rosette() {
  return (
    <>
      <circle r="68" fill="var(--accent)" />
      <circle r="58" fill="var(--wall)" />
      {[...quarters, ...quarters.map((angle) => angle + 45)].map((angle) => (
        <path
          key={angle}
          d={petal}
          fill={angle % 90 ? 'var(--leaf)' : 'var(--trim)'}
          transform={`rotate(${angle}) scale(1.55)`}
        />
      ))}
      <circle r="11" fill="var(--accent)" />
    </>
  )
}
