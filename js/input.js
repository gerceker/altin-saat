/* Klavye. e.code kullanılır; tuşlar klavye düzeninden (Q/F) bağımsız olarak aynı yerdedir. */
const GAME_KEYS = /^(Arrow\w+|Space|Tab|Shift\w+|Key[WASDRCLMNPGVHTFEQBK]|Equal|Minus|Numpad\w+|Digit[123])$/;

/** @param onPress (code) => void — tek basışlık komutlar; @param isDriving sürüş sırasında mı */
export function createInput(onPress, isDriving) {
  const keys = new Set(), held = (...c) => c.some(k => keys.has(k)) ? 1 : 0;
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (isDriving()) { if (GAME_KEYS.test(e.code) && e.code !== 'Tab') e.preventDefault(); keys.add(e.code); }
    if (!e.repeat || /^(Arrow\w+|Key[WASD])$/.test(e.code)) onPress(e.code, e);                                    // basılı yön tuşu haritayı kaydırmayı sürdürür
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());                 // pencere odağı kaybedince basılı kalmasın
  return {
    clear: () => keys.clear(),
    /** Yaya: ileri, sağa, koşma, zıplama. */
    walk: () => ({ f: held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown'), r: held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft'), run: held('ShiftLeft', 'ShiftRight'), jump: held('Space') }),
    read: () => ({ up: held('KeyW', 'ArrowUp'), down: held('KeyS', 'ArrowDown'), steer: held('KeyA', 'ArrowLeft') - held('KeyD', 'ArrowRight'), hb: held('Space') }),
  };
}
