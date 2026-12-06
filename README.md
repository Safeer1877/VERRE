# VERRE

A bayside residence concept that opens with a head-tracked 3D loft. Scroll past the loft to explore the homes, materials and neighbourhood.

## Run locally

Use Node.js 22.12 or later and pnpm 11.

```sh
pnpm install
pnpm dev
```

Open [localhost:5173](http://localhost:5173). Run `pnpm build` to generate the site in `dist/`, or `pnpm preview` to serve the production build locally.

## Explore the loft

Move your head to look around with camera access enabled. You can also move the mouse on desktop or drag sideways on a phone. The phone tilt control offers another way to move the view.

Camera tracking works on localhost and HTTPS. Camera frames are processed on your device, and the camera switches off when you scroll past the hero or leave the tab. The loft is hosted on Sketchfab, and a local still is available while it loads.

## Project layout

- [index.html](index.html) contains the hero, navigation and residence chapters.
- [src/](src/) contains the viewer, camera tracking, styles and page interactions.
- [public/assets/](public/assets/) contains the residence illustrations, brochure and face tracking model.

The brochure is available from the navigation. Project enquiries go to the [Virtioz studio contact page](https://virtiozs.com/contact).

## Credits

- Loft model by ChristyHsu. [VR loft | Living room | Baked](https://sketchfab.com/3d-models/vr-loft-living-room-baked-f3e6f16527af4465858a34cc1e9e7a2b)
- Head-tracking inspiration by Dominik Fojcik. [Immersive BORING website](https://immersive-website.fojcikdominik.com/)
- Residence page reference. [Loam House](https://residences.loamhouse.com.au/)
- Face tracking by Google MediaPipe. [Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker) · [Bundled model license](public/assets/face-landmarker.LICENSE.txt)
