// The emoji that stand for words everywhere in the game. They come with it, as a font, so that they look the same on every device and none is ever blank.
// For places that no emoji looks like, there are signs of our own, see tools/signs.py.
// Pages use it through style.css. This is for drawings on a canvas.
export const SIGN_FONT = 'Signs, ui-rounded, system-ui, sans-serif';

/** A canvas does not wait for a font, so this has to come before the first drawing. Without the font, the device's own emoji have to do. */
export const signsReady = () => document.fonts.load(`20px ${SIGN_FONT}`, '⭐🏞️').catch(() => {});
