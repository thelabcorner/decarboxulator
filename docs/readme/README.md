# Decarboxulator V4 motion identity

The GitHub header is built from the original DCXR dark SVG. The artwork uses the original #AAFF00, white and #212121 brand colors. The thermal-cleavage diagram and gas-evolution field are illustrative graphics, not chemical simulations.

- PHASOR compiles the bubble trajectories, opacity envelopes and molecular diagram into native SVG animation.
- SIEVE compiles a fixed blue-noise lattice with time-varying optical-section shading. The sampled lattice closes exactly at the loop boundary.
- Desktop and mobile compositions have dedicated motionless variants for reduced-motion preferences.
- The four assets are committed-ready standalone SVG files with no playback JavaScript or external resources. The generator is independent of the application build.

## Regenerate

Build PHASOR and SIEVE from their source repositories, then run from the Decarboxulator root:

```sh
node scripts/build-readme-hero.mjs
node scripts/verify-readme-hero.mjs
```

The generator defaults to adjacent Phasor and SIEVE checkouts. Set PHASOR_DIR and SIEVE_DIR to point to other built checkouts. The exact checkout revisions and compiler reports are recorded in provenance.json. The verification script uses the installed Chrome browser through Playwright and tests XML integrity, image-mode playback, mobile source selection and reduced-motion stillness. Preview screenshots are written to the ignored artifacts/readme-hero directory.

No third-party GitHub image proxy or Safari playback guarantee is implied by the local Chrome checks.
