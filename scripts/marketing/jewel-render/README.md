# Jewel render

A 3D render reel of the pink moissanite studs (p-live-05): a blush studio, a white pedestal, a slow turntable,
the camera's path of a jewellery "render visualisation" (wide, close orbit, macro across one stone, pull back,
wide), star glints drawn only on the stones' own highlights, and a LikeLink end card that says
"הדמיה תלת־ממדית". It is a computer render of the product, never a photo, and is labelled as one.

- `scene.py`: builds the set and the studs in Blender (bpy) and renders the frames it is given.
- `post.py`: frames → 1080x1920 H.264 with a silent AAC track (the trending sound is added in the app).
- `job.json`: resolution, samples, frame count, parallel parts. A push that changes it renders again.

Actions → "Jewel render" renders the frames on parallel runners and puts the reel on the
`jewel-render-preview` pre-release. Nothing is posted from here.
