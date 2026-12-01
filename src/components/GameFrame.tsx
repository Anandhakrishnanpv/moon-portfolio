/**
 * The start page's viewfinder, kept over the game: the screen's rounded edge and a hairline frame inset from it with
 * corner ticks (styles/comic.css). Only the frame: no scan lines or glass over the picture. Pointer-transparent,
 * under the HUD.
 */
export function GameFrame() {
  return (
    <div className="game-frame" aria-hidden="true">
      <div className="game-frame__edge" />
      <div className="game-frame__view">
        <i />
        <i />
        <i />
        <i />
      </div>
    </div>
  )
}
