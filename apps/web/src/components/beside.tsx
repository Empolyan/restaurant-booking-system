import type { ReactNode } from 'react'
import { Film, ScenePicture } from '../film/film'
import type { Scene } from '../film/scenes'
import { useMedia } from '../lib/motion'

/** Where the photo is above the words. The classes below say the same. */
export const photoAbove = '(max-width: 47.99rem), (max-aspect-ratio: 1/1)'

interface Props {
  scenes: Scene[]
  active: number
  /** Words at the foot of the photo. Only where the photo stands beside the page. */
  caption?: ReactNode
  children: ReactNode
}

/**
 * A page with one photo beside it, which stays while the page scrolls. On upright and
 * narrow screens the photo is above the words. It changes the way the home page does.
 */
export function Beside({ scenes, active, caption, children }: Props) {
  const still = useMedia('(prefers-reduced-motion: reduce)')
  return (
    <div data-beside className="md:not-upright:grid md:not-upright:grid-cols-[minmax(0,1fr)_44vw]">
      <div className="relative isolate h-[42svh] overflow-hidden md:not-upright:sticky md:not-upright:top-0 md:not-upright:order-last md:not-upright:h-svh">
        {/* It ends one pixel before the gradient that covers its edge. On screens at 125% or 150%
            both end between two pixels, and the photo would show as a thin bright line. */}
        <div className="absolute inset-0 bottom-px md:not-upright:bottom-0 md:not-upright:left-px">
          {still ? (
            scenes.map((scene, index) => (
              <ScenePicture
                key={scene.photo}
                scene={scene}
                alt=""
                eager={index === active}
                visible={index === active}
              />
            ))
          ) : (
            <Film scenes={scenes} alts={[]} active={active} eager lit />
          )}
        </div>
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-linear-to-t from-night from-8% to-transparent to-70% md:not-upright:bg-linear-to-r md:not-upright:from-4% md:not-upright:via-night/55 md:not-upright:via-18% md:not-upright:to-42%"
        />
        {caption}
      </div>
      <div className="wrap relative -mt-[8svh] pb-20 md:not-upright:mt-0 md:not-upright:pt-[max(8rem,17svh)] md:not-upright:pb-28">
        {children}
      </div>
    </div>
  )
}
