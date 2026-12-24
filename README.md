# PC-21 | Scattering study

An interactive, bilingual viewer for simulated currents, full-sphere far fields
and radar flight paths on the EMForm aircraft geometry.

## Start in a browser

1. Download the **complete ZIP** from GitHub (Code > Download ZIP).
2. Extract **all** files into one folder. Open the extracted folder.
3. Double-click **index.html**. On Windows, **START.bat** is an optional shortcut.

The viewer selects English or German from your browser. To select a language
directly, open [English](docs/PC21_Presentation_EN.html) or
[Deutsch](docs/PC21_Praesentation.html). Use a recent desktop browser with WebGL
and support for gzip decompression, such as Edge or Chrome. The data loads
locally. No installer, server, Node.js or simulation software is needed to view it.
Keep the filenames and folder layout intact.

## Start auf Deutsch

1. Auf GitHub **Code > Download ZIP** wählen.
2. Das ZIP **vollständig entpacken** und den entpackten Ordner öffnen.
3. **index.html** doppelklicken. Unter Windows geht auch **START.bat**.

Die Sprache richtet sich nach dem Browser. Für Deutsch direkt
[PC21_Praesentation.html](docs/PC21_Praesentation.html) öffnen.
Keine Installation erforderlich. Einen aktuellen Desktopbrowser mit WebGL
verwenden. Bei einer leeren Seite prüfen, ob wirklich alles entpackt wurde.
Die drei Datendateien PC21_data_*.js müssen neben den beiden HTML-Dateien
im Ordner docs bleiben.

## What the simulation covers

| View | Data |
|---|---|
| Aircraft | 200 MHz MoM and 3 GHz MLFMM surface currents, mesh, geometry and 3D far field |
| Full sphere | RCS, complex far field and changes at successive calculation stages |
| Flight paths | 200 MHz T-matrix; monostatic, multistatic and Multidynamic; time windows and correlation |

This is a numerical study of an idealized perfectly conducting exterior in
free space. It uses a modified FlightGear model, not manufacturer CAD or
measurements. The PC-21 is the scatterer. The moving radar and receivers are
observation platforms. All flight paths use 200 MHz. Window analysis compares
monostatic traces, including different truncations of the same matrix.

- **200 MHz:** CheckBand295, 30,218 patches and 60,436 unknowns. The original
  complex T-matrix has 3,360 rows and columns at maximum spherical wave degree
  40. The interactive viewer uses a compact reciprocal representation.
  The input triangle and the full matrix are separate files.
- **3 GHz:** VerifyH, 37,332 patches and 940,950 unknowns. Fixed illumination
  cases 1, 44 and 21, with H and V transmission. Steps 120, 240, 340 and 420
  are GMRES updates on one mesh. RCS differences refer to 420. The local
  mesh comparison passed 33 of 36 checks; the V transmit / H receive cases
  exceeded the 1% complex-field criterion. The 3 GHz results are fixed
  patterns, not a 3 GHz T-matrix.
- Surface currents are diagnostic. Global mesh convergence and local current
  convergence have not been established. The flags in study.json record
  numerical status, separately from the software licence.

**Einordnung:** Vereinfachtes leitendes Modell im freien Raum, Simulationsdaten,
keine Messdaten. 200 MHz: T-Matrix bis Grad 40. 3 GHz: drei feste Einfälle
mit H- und V-Anregung. Im lokalen Netzvergleich bestanden 33 von 36 Prüfungen.
Bei V-Senden/H-Empfang wurde das 1-%-Kriterium des komplexen Feldes überschritten.
Die Schritte sind Iterationen auf demselben Netz. Globale Netzkonvergenz und
Konvergenz lokaler Ströme sind nicht nachgewiesen.

## Source and data

- [NOTICE.txt](NOTICE.txt) documents authors, modifications and upstream files.
  [COPYING](COPYING) contains the GNU GPL version 3 for the combined work.
  Original third-party terms remain in effect. See the notice and
  [dependency versions](third_party/versions.json). No warranty.
- [geometry/PC-21.ac](geometry/PC-21.ac) is the original FlightGear geometry.
  The actual editable solver surfaces are [200.csv](geometry/200.csv) and
  [3.csv](geometry/3.csv). Each patch has 16 ordered XYZ control points in metres,
  one point per row. The viewer uses the mesh data rather than simulator textures.
- [LAB/showcase](LAB/showcase) contains the user interface, signal plots,
  decoding and packaging sources. The flight and live-field calculations are
  in LAB/flight_core.js and LAB/pass_live.js. Editable input tables and raw
  numerical arrays are in LAB/temp/showcase. The reader and array layouts are
  specified by [bundle.cjs](LAB/showcase/bundle.cjs) and
  [packet.js](LAB/showcase/packet.js). The file matrix.raw contains the
  unquantized reciprocal triangle in Float64.
- The complete original N=40 matrix is stored losslessly in three byte ranges
  in [matrix/](matrix/). To assemble it, run `node build.cjs --restore` in
  this folder. This creates matrix/q295_N40.mat, including the complex array T,
  order, frequency, basis ordering, origin and time convention. The SHA-256
  must equal the matrix entry in [study.json](study.json). This step is
  optional and unrelated to starting the viewer.
- [third_party/three](third_party/three) includes the original library source.
  Lucide's original TypeScript files are embedded in sourcesContent in
  [its source map](third_party/lucide/dist/umd/lucide.js.map) in the order
  listed by sources. Both readable UMD builds and the exact minified
  distributions used for the viewer are supplied.

## Rebuild the viewer (optional)

Use a 64-bit, little-endian Node.js 24 installation. No package install is
required. Work on a copy if you edit the study. Run from the repository root:

~~~text
node build.cjs --check
node build.cjs
~~~

The first command verifies the recorded study inputs. The second regenerates
the two language pages and their three shared data files in docs. It also
writes temporary packing and accuracy reports in LAB/temp/showcase.
This builds the visualization from supplied numerical results. Generating new
electromagnetic solutions is a separate research workflow. No external
solver or commercial simulator is bundled or required.

For distribution, keep the full project together. The standard GitHub Pages
project layout is branch main, folder /docs; keep the corresponding source
public in the same repository and publish matching versions together.
See [the licence](COPYING) for modification and redistribution terms.
