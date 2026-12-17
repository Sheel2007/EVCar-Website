# Career Center EV website

The site for Arlington Career Center's electric vehicle project: https://sheel2007.github.io/EVCar-Website/

The car's own code lives in [Sheel2007/EVCar](https://github.com/Sheel2007/EVCar).

## Run it

```bash
npm install
npm run dev
```

Then open http://localhost:3000/EVCar-Website. Pushing to `master` builds and deploys to GitHub Pages.

## Where things are

| File | What it does |
|---|---|
| `app/page.tsx` | All the words, links and photos |
| `app/globals.css` | All the styling |
| `lib/steps.ts` | One scroll, swipe or arrow key plays the next scene |
| `lib/stage/index.ts` | Camera and lighting for each section. Edit the `SHOTS` table to reframe one |
| `lib/stage/labels.ts` | Names pinned to parts of the car |
| `lib/stage/car.ts` | The car, modelled in code from photos, in metres |
| `lib/stage/world.ts` | Sky, road, flowers and paint booth |
| `lib/stage/board.ts` | The MCP4725 board |
| `lib/throttle.ts` | The throttle ramp, using the numbers from `backend.py` |
| `photos-src/` | Full-size originals. The site uses the smaller copies in `public/photos/` |

To add a section, give it `data-shot="name"` in `page.tsx` and add `name` to `SHOTS`.
