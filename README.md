# abdullah.me

Portfolio of Abdullah Chaudhary, MERN stack developer. Static site built with [Astro](https://astro.build), hand-written CSS and a small raw-WebGL2 block engine. No UI framework, no 3D library, no model files.

```
npm install
npm run dev      # http://localhost:4321
npm run build    # output in dist/
npm run preview  # serve the build
```

## Where things are

| What | Where |
| --- | --- |
| All text, links, projects, EmailJS ids | `src/data/site.ts` |
| Objects made of blocks (logo, car, cup…) | `src/scripts/blocks/shapes.ts` |
| Renderer: morphing, light, shadows | `src/scripts/blocks/engine.ts` |
| Scroll scenes, page colours, form | `src/scripts/app.ts` |
| Styles | `src/styles/global.css` |
| Social preview image | `public/og.jpg` |

## Add a project

1. Put a desktop screenshot (1440 px wide, as tall as you like) and a phone screenshot in `src/assets/projects/`.
2. Add an entry to `projects` in `src/data/site.ts`: `color` is the page colour while the project is on screen, `shape` is what the blocks build.
3. For a new object, write a function in `shapes.ts` that returns a colour for each x, y, z that should be filled, and add it to `make`. Budget: 3,400 visible blocks.

## Deploy

`netlify.toml` holds the build command, output folder and cache headers.
