# Decarboxulator V4 motion identity

The GitHub header combines the original DCXR dark SVG and the scientific studio's zinc-and-lime design system with the domain-warped caustics of the live research-paper CTA (src/components/ScienceCaustics.tsx). The field is decorative, not a physical simulation.

- SIEVE compiles the adapted three-wave ridge field using the CTA's ordered 4×4 Bayer quantization and palette. A periodic phase trajectory closes exactly at the loop boundary.
- PHASOR compiles the accent trace and breathing indicator into native SVG animation. No playback JavaScript is required.
- Desktop and mobile compositions preserve the same typographic hierarchy with separately composed field masks. Dedicated still variants support reduced motion.
- Generated assets have a 600 KB per-image budget and no external resources. The generator is independent of the application build.

## Regenerate

Build PHASOR and SIEVE from their source repositories, then run from the Decarboxulator root:

```sh
node scripts/build-readme-hero.mjs
node scripts/verify-readme-hero.mjs
```

The generator defaults to adjacent Phasor and SIEVE checkouts. Set PHASOR_DIR and SIEVE_DIR to point to other built checkouts. The exact checkout revisions and compiler reports are recorded in provenance.json. The verification script uses installed Chrome and Playwright WebKit and tests XML integrity, image-mode playback, mobile source selection and reduced-motion stillness. Preview screenshots are written to the ignored artifacts/readme-hero directory.

Generated hero files use content-addressed names from assets.json; the publisher updates all four README picture references whenever artwork changes, preventing stale image cache keys. No third-party GitHub image proxy or Safari playback guarantee is implied by the local browser checks.
