Light copies (docs chapter 57, 2026-11-30) of Quaternius Stylized Nature MegaKit models (free Standard edition, CC0 1.0,
https://quaternius.com/packs/stylizednaturemegakit.html; licence text and archive hashes in public/licenses/vegetation/):
  tree16-19   from public/tree/16-19 (broadleaf A and B, pine A and B)
  plant12, 14 flowers (single), plant18 clover, plant20 fern, plant21-24 grass tufts, plant29 mushroom (public/plant/N)
Made with tools/slim_glb.py: meshes and materials unchanged, pictures shrunk (trees: leaves 512 px PNG, bark and bark
normal 256 px JPEG; plants: 256 px / 128 px). Drawn by src/diorama/render/vegetation.js (trees) and
render/groundCover.js (ground cover); listed in src/diorama/vegetationPaths.js so the desktop exe ships them.
(2026-12-01, docs chapter 58) deadtree1 from the archive's glTF/DeadTree_1.gltf (+ .bin, Bark_DeadTree.png and
Bark_DeadTree_Normal.png), packed by tools/pack_gltf.py and made light by tools/slim_glb.py (bark 256 px JPEG); sha256 of
the sources in output/fix-2026-12-01-detail/deadtree1-sources.sha256:
  DeadTree_1.gltf            b7ca9e90cbd8e8e3b3b17fd9c8fd57184ebf4986ff433ee3f2212f37f3114469
  DeadTree_1.bin             d623cfc5199a732cc988175fad149e8afcb84516df01a8dc1e378844019f408c
  Bark_DeadTree.png          8f055724c35f8e8c5685a505775b3b9ebfc6b4745308ef35ce1cfe6fd976153f
  Bark_DeadTree_Normal.png   692da2f58909263f074cb17b36defd09f56bf89ab7efda567a9a3e59261747b3
Every copy here then went through tools/vegetation_colors.mjs: vertex colours that are white everywhere (tree leaves)
are dropped, the others stored as 8-bit (geometry, materials and pictures unchanged).
(2026-12-01, docs chapter 59) bush16 from public/plant/16 (MegaKit Bush_Common, the archive above): its one leaf picture
(Leaves_TwistedTree_C, red) turned green by tools/recolor_glb_leaves.py (hue 95 degrees, saturation x0.8, brightness x0.62,
transparency kept; meshes and materials unchanged), then tools/slim_glb.py (512 px) and tools/vegetation_colors.mjs.
(2026-12-01, docs chapter 59) twisted1 from the archive's glTF/TwistedTree_1.gltf (+ .bin, Bark_TwistedTree.png,
Bark_TwistedTree_Normal.png, Leaves_TwistedTree_C.png), packed by tools/pack_gltf.py, its leaf picture turned green by
tools/recolor_glb_leaves.py (hue 92, saturation x0.85, brightness x0.82), then tools/slim_glb.py and tools/vegetation_colors.mjs. sha256 of the sources:
  TwistedTree_1.gltf         8544b084e1fadfbec981e964ce27463f50c39c460513e0d3442160880c5908a7
  TwistedTree_1.bin          58e4c16c16e0a71051af76a37be0641ea8f7089652687f957383d3c4bd24723b
  Bark_TwistedTree.png       01608a96c42954eb725b32824530b51e67a2f3d85432d21a8d8adff958d2084a
  Leaves_TwistedTree_C.png   0e459b56b14c0e81b1b7cf3d1e8c6f0bb71790eb6c46bb02a76a922d8df646ea
