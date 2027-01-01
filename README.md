# FOV Atlas

A community database of the field of view people actually see in VR headsets, measured by the
people wearing them, with what fits their face and setup.

## Why this exists

As a random person about to buy a VR headset, I had no good way to know what field of view to
expect. [hmdq](https://github.com/risa2000/hmdq) tells what a headset renders, the most anyone can
see with it, but how much of it reaches your eyes depends on your face, and the tools measuring it
disagree: VR Headset Picker follows the same standard as hmdq and TestHMD was tuned by its author
to match it, but both use a different measuring method, WIMFOV uses its own standard, and VRChat worlds are even more unclear. On top of
that, every face differs: a deep-set pair of eyes, a flat face, a high nose, and the type of facial
interface and cushion that come with the headset all change how far your eyes sit from the lenses,
and as such the perceived field of view. Driver tuning also changes how much gets rendered in the
first place.

The purpose of FOV Atlas is to let people add their own measures, filter every result based on
several criteria, one measuring tool at a time, and compare the results in order to get a better
idea of what to expect from a headset: the average, how much it varies, and the highest anyone has
measured, among people whose faces are probably similar to yours.

## Lending me a headset

In the unlikely event you wanna see what I can possibly measure with another headset I don't own
(e.g. Quest 3, PSVR2, Pimax Crystal 50PPD, etc.), when compared to the headsets with supposedly much
smaller field of view (Bigscreen Beyond, Pimax Dream Air), feel free to loan me your unit. I'm not
a professional tech reviewer, and I cannot afford to purchase them all, even if I'm very curious as
to what my perceived field of view would look like. However, to avoid any damage during transit or
package loss and such, it's best if you can personally bring it.

## Development

Requires the Node version in `.nvmrc` (`nvm use`).

```sh
npm ci
npm run dev     # local dev server
npm run check   # lint, typecheck, unit tests with coverage, production build
```

The first mockup of the pages lives in [docs/mockup](docs/mockup/index.html).

## Known issues

- The cockpit view, being a 360 degrees photo, doesn't feel realistic. Also, it feels too huge when viewed in VR.
  It needs to be replaced with a fake cockpit, or removed altogether.
- My own measured field of view seems slightly bigger in the "What you see" view, than what I actually perceive when I try it,
  with some headsets. Probably due to the fact I could still see the marker even when it appeared at the edge of the display panels/rendered view.

## Credits

The way FOV Atlas measures is heavily inspired by [VR Headset Picker](https://vrheadsetpicker.com)'s
measure, a great way of doing it. Showing a field of view as a radar chart is inspired by
[WIMFOV](https://boll.itch.io/wimfov). The "what you see" view, how a field of view looks in VR,
comes from an idea by Reddit user Heliosurge. Its cockpit is the 360° photo of the
[cockpit of an F-4 Phantom II](https://commons.wikimedia.org/wiki/File:Eesti_Lennundusmuuseum._H%C3%A4vitaja_F-4C_Phantom_II_kabiin.jpg)
at the Estonian Aviation Museum by Lauri Veerde, from Wikimedia Commons, under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/); `public/scenes/cockpit.webp` is
that photo reprojected, `public/scenes/cockpit-360.webp` the same photo scaled down to 8192 × 4096
for the headset, and both are shared under the same licence. Its sports car, an invented one and
not a real racing car, is made from
["Garnet Box Racer"](https://vinish.dev/free-3d-models/premium-track-racers) by vinish.dev, under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It was modified by
`scripts/prepare-car-scene.py`: only what the driver sees is kept, the light is painted on, the
door mirrors are moved 8 cm so that the driver sees both, two bars behind the seats are left out,
and pictures in the mirrors and a race track around the car are added. The results,
`public/scenes/car.bin`, `car-details.webp` and `car.webp`, are shared under the same licence.

I described the problem and gave some technical specifications. The entire coding was done by
Claude Code, and the whole design and navigation of the site were its suggestions.

The headset catalog uses [VR Headset Picker](https://vrheadsetpicker.com)'s model ids, so its
share links can preselect the headset. The rendered field of view, what a headset reports it draws
for each eye, is defined as in [hmdq](https://github.com/risa2000/hmdq) by Richard Musil. Each
measure is compared with what its own headset reported drawing. What FOV Atlas measures read from
their headsets is also averaged per model: an estimate of what each model draws, shown with the
tools that follow hmdq's definition.

## License

[MIT License](LICENSE).
