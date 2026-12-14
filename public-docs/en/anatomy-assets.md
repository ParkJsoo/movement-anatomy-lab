# Anatomy assets

[한국어](../ko/anatomy-assets.md)

`apps/web/public/anatomy` contains 34 static right-leg surfaces from BodyParts3D Release 4.0: 30 bones, both gastrocnemius heads, the soleus, and the Achilles tendon. The source does not include joint rigs, skin weights, attachment regions, or motion clips. Acquiring static assets does not complete movement animation.

## Source and license

BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International.

- [Official archive and file descriptions](https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/README.html)
- [Official terms](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- [Provider correction concerning outdated OBJ license headers](https://dbarchive.biosciencedbc.jp/update_histories/181)
- [Geometry quality and version limitations](https://lifesciencedb.jp/bp3d/info_en/index.html)

The terms update on 2025-02-27 and the data release in 2013 are separate dates. On 2026-11-26, the provider clarified that CC BY 4.0 applies despite outdated license headers in some OBJ files. Preserve the attribution and license link in redistributed material and identify changes. The asset license does not assign a license to the project's own code.

## Web conversion

The source OBJ archive is already the provider's 99% polygon-reduced release. It is not high-resolution geometry or recovered detail. The converter preserves the coordinates, triangles, and winding of all 34 selected structures in JSON and omits source normals. The viewer adds display normals and colors. Units are mm according to each source OBJ's `Bounds(mm)` declaration; stored coordinates remain Z-up.

`manifest.json` records SHA256 hashes for the source archive, mapping tables, individual OBJ files, and distributed files, together with structure IDs, Korean/English names, versions, sources, licenses, and changes. Mesh files contain `positions` and `indices`. The subset has 22,702 vertices and 36,330 triangles. License verification and anatomical review are separate activities.

## Heel raise starting poses

`calf-start.bin` derives from the surfaces above with adjustments to bone–muscle spacing and tendon connections. Attachment placement draws on annotations by [Z-Anatomy contributors](https://www.z-anatomy.com/) ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)). Both reference images use this model. Locations and shapes are illustrative approximations.

Each structure stores the first-frame coordinates for standing and seated positions and one shared triangle list. Each pose has 22,667 vertices and 36,350 triangles. `apps/web/src/anatomy/calfReference.json` records the two clip versions, structure order and integrity values for the manifest and coordinate file.

Regular use requires no regeneration. Converting the original OBJ files alone cannot produce the poses. The following command requires Python 3.10 or later and separate directories for the two pinned clips, each containing `manifest.json`, `mesh.json` and `motion.bin`. The default distribution omits these motion files.

```sh
python3 scripts/build-calf-reference.py /path/to/standing /path/to/seated
```

## Rebuilding

Only the Python standard library is needed. Download the following official archive files into a local directory, then run the commands below. The source ZIP is about 136MB.

- `isa_BP3D_4.0_obj_99.zip`
- `isa_parts_list_e.txt`
- `isa_element_parts.txt`

```sh
python3 scripts/build-anatomy-assets.py --source-dir .local/asset-research
.venv/bin/python -m pytest tests/test_anatomy_assets.py
```

Use `--output-dir` to select another output directory. The converter stops if the pinned source hashes or name mappings differ. A change to `LATEST` must not silently replace an existing asset version. Review the source and changes, then assign a distinct version to new assets.

This subset omits skin, plantar soft tissue, joint cartilage, ligaments, nerves, vessels, the opposite leg, and full-body support conditions. It does not calculate muscle activation, force, or individual movement, or establish medical accuracy or learning effectiveness.
