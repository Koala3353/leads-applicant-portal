# Credits: pictures for "write to them" (docs/write/plates and docs/write/film)

- `gate.jpg`, the film, and its sources in `../film/` (`poster.jpg`, `iris*.png`, `white*.png`, `open*.png`): made from James Montgomery Flagg, "I Want You for U.S. Army", 1917. Scan by the Library of Congress, Prints and Photographs Division, digital ID ppmsca.50554 (http://hdl.loc.gov/loc.pnp/ppmsca.50554), taken from https://commons.wikimedia.org/wiki/File:J._M._Flagg,_I_Want_You_for_U.S._Army_poster_(1917).jpg. **Public domain**: the source page states it was published before January 1, 1931 (US). Flagg died in 1960.
  Changed for this film: the army lettering, border, and stars are removed; the words, the lens and the figures are ours; the eyes are Flagg's own, moved to the side and back. `gate.jpg` is one frame: `node render.js 760 900 gate.png times=5.1 sw=760 caps=bare`, cropped to 760x728. Made with `../film/make_plates.py`.
- `../film/hall.jpg`, the corridor, is `docs/receipt/plates/hall.png` softened (see `docs/receipt/index.html` for its photo credits).
- Sound: `../film/sound.py` makes all of it in code. No recordings, nothing to credit.
