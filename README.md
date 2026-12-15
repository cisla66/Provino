# Provino

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/icon/png/provino-logo-dark.png">
    <img src="assets/icon/png/provino-logo-light.png" alt="Provino" width="420">
  </picture>
</p>

Provino grew out of my passion for photography and for the Fujifilm world, and out of a simple need: getting photos onto my computer easily, by cable or over the network, without opening a photo editing program just to copy them.
I believe in open source, so I'm sharing Provino's source code along with ready-to-use apps for macOS and Linux (Fedora and Ubuntu), hoping other photographers find it useful too.
With a card reader, Provino works with photos from any Fujifilm. The direct connection, over USB cable and Wi-Fi, is available for the X-Pro3 and the X100VI for now: they're my own cameras, the ones I could build and test every feature with. If I get my hands on other models in the future, I'll add their direct connection too.
Suggestions and bug reports are welcome: just use the [Issues](../../issues) here on GitHub.
— Marco Cislaghi

*Provino nasce dalla mia passione per la fotografia e per il mondo Fujifilm, e da un bisogno molto semplice: scaricare le foto sul computer in modo agevole, con il cavo o in rete, senza dover aprire programmi di ritocco fotografico solo per copiarle.
Credo nell'open source, per questo metto a disposizione i sorgenti di Provino insieme alle app pronte per macOS e Linux (Fedora e Ubuntu), sperando che possa essere utile anche ad altri fotografi.
Con il lettore di schede Provino funziona con le foto di qualsiasi Fujifilm. Il collegamento diretto, con il cavo USB e via Wi-Fi, per ora è disponibile per la X-Pro3 e la X100VI: sono le mie fotocamere, quelle con cui ho potuto sviluppare e provare ogni funzione. Se in futuro potrò mettere le mani su altri modelli, aggiungerò anche il loro collegamento diretto.
Suggerimenti e segnalazioni di bug sono benvenuti: usate pure le [Issues](../../issues) qui su GitHub.*

---

**Pick photos from your Fujifilm on your computer and download only those.**
With a card reader it works with any Fujifilm; with the X-Pro3 and X100VI also over USB cable and Wi-Fi. On Mac and Linux. Provino is read-only: it never touches your card.

**Scegli dal computer le foto della tua Fujifilm e scarica solo quelle.**
Con il lettore di schede funziona con qualsiasi Fujifilm; con la X-Pro3 e la X100VI anche con il cavo USB e via Wi-Fi. Su Mac e Linux. Provino legge soltanto: non tocca mai la scheda.

> Independent project, not affiliated with FUJIFILM Corporation.
> Progetto indipendente, non affiliato a FUJIFILM Corporation.

**Status / Stato:** version **1.1.5**: native apps for Mac (`.dmg`) and GNOME/Linux (AppImage). New: filters for shutter speed, ISO and focal length, compare two photos side by side, rotate the photo in view, show the focus point.
Versione **1.1.5**: app native per Mac (`.dmg`) e GNOME/Linux (AppImage). Novità: filtri per tempo di posa, ISO e focale, confronto di due foto affiancate, rotazione della foto in visione, punto di messa a fuoco.

[English](#english) · [Italiano](#italiano) · Website and guide / Sito e guida: [cisla66.github.io/Provino](https://cisla66.github.io/Provino/)

---

## English

### What it does
- Thumbnails of every shot, RAW+JPG grouped into a single frame; each day has its own color.
- Pick with the **JPG** / **RAF** labels, Shift+click, drag box, "All …" or **By date…** (tick the days and Provino picks their photos).
- Filters by file type, film simulation, **shutter speed, ISO and focal length**, all combinable. Filters only change what you see: what you picked stays picked.
- Large photo next to the grid or full screen, 100% zoom.
- **Compare** two photos side by side: tick "Compare" under two shots and zoom and position move together. Zoom with the slider or type the exact percentage, then choose which one to download.
- **Rotate** the photo in view, left or right. Only the view changes: the file stays as it is.
- **Focus** shows where the AF point was when the photo was taken (checked on the X-Pro3 with a single point).
- **META** panel: the full recipe (film, grain, Color Chrome, white balance, dynamic range…), shooting data and focus mode; "Copy recipe" copies it as text.
- Downloads into one folder per day or **one folder per event** (`2026_10_30_EventName`), with subfolders by type (RAF, JPG, VIDEO) if you like.
- **Show all**: the download queue with thumbnails and status, with the current file always in the middle.
- Asks what to do when a file already exists. If the connection drops, no half-written files are left and the missing ones are selected again.

### Connections
| | X-Pro3 | X100VI | What you see |
|---|---|---|---|
| **Card reader** | yes | yes | JPG, RAF and video; works with **any Fujifilm** |
| **USB cable** | yes | yes | JPG, RAF and video, both cards |
| **Home Wi-Fi** | yes | no | JPG and RAF |
| **Direct Wi-Fi** | yes | no | JPG only, card 1 only (camera limit) |

**Tested firmware:** X-Pro3 2.00 · X100VI 1.31. Other versions should work but haven't been tested.

**Card reader:** put the card in the reader and Provino finds it. It's the fastest and reads photos from any Fujifilm, HEIF included (always read-only). META recipe tested with the X-Pro1, X-T1, X100T, X-T2, X100F, X-Pro3 and X100VI.

**Cable:** on the camera set USB CARD READER mode first, then plug in the cable. On the X100VI set USB power supply to AUTO.
**Home Wi-Fi**, first time: MENU/OK › wrench › CONNECTION SETTING › PC AUTO SAVE SETTING › MANUAL SETUP › SELECT FROM NETWORK LIST. Provino registers the computer by itself. To download: PLAY › MENU/OK › playback menu › PC AUTO SAVE.
**Direct Wi-Fi:** PLAY › MENU/OK › WIRELESS COMMUNICATION, then join the `FUJIFILM-…` network.

### Installing
**Mac** (macOS 11 or later, Intel and Apple Silicon): open `Provino-…-mac.dmg` and drag Provino to Applications. Nothing else to install: Python is inside the app. Provino isn't signed by Apple yet: the first time macOS blocks it; open System Settings › Privacy & Security and click "Open Anyway".
**Linux** (GNOME: Fedora, Ubuntu…): download `Provino-…-x86_64.AppImage`, make it executable (right click › Properties › Run as a program) and open it. It uses GTK 4, libadwaita and WebKitGTK 6, already on recent GNOME desktops; the cable uses libgphoto2.
From source: `python3 provino_finestra.py` (GNOME window) or `python3 provino.py` (in the browser, Mac too).

### Compatibility and roadmap

With a card reader Provino works with any Fujifilm. Verified on real files: X-Pro1, X-T1, X100T, X-T2, X100F, X-Pro3, X100VI, X-T3, X-T4, X-T5, X-H2, X-H2S, X-S10, X-S20, X-T30 II, X-T30 III, X-T50, X-E5, X-M5, X100V, GFX 50S, GFX 50R, GFX50S II, GFX 100, GFX 100S, GFX100S II, GFX100RF (direct cable and Wi-Fi only for X-Pro3 and X100VI). Sample files are needed for all other models: how to contribute, each model's status and ideas for upcoming versions are on the [Compatibility and roadmap page](https://cisla66.github.io/Provino/compatibilita.html). Photos and serial numbers are never published.

### Safety
Provino never deletes, changes or formats anything on the card. It never overwrites files on your computer without asking. The `log` folder has one file per run, useful if something goes wrong. Details and checks: [SECURITY.md](SECURITY.md).

## Italiano

### Cosa fa
- Miniature di tutti gli scatti, con RAW+JPG raggruppati in un solo provino; ogni giornata ha il suo colore.
- Scegli con le etichette **JPG** / **RAF**, Maiusc+clic, riquadro, «Tutti i …» o **Per data…** (spunti i giorni e Provino sceglie le loro foto).
- Filtri per tipo di file, simulazione pellicola, **tempo di posa, ISO e focale**, tutti combinabili. I filtri cambiano solo cosa vedi: quello che hai scelto resta scelto.
- Foto grande accanto alla griglia o a tutto schermo, zoom al 100%.
- **Compara** due foto affiancate: spunti «Compara» sotto due scatti e zoom e posizione si muovono insieme. Regoli lo zoom con il cursore o scrivi la percentuale esatta, poi scegli quale scaricare.
- **Ruota** la foto che stai guardando, a sinistra o a destra. Cambia solo la vista: il file resta com'è.
- **Fuoco** mostra dove era il punto AF al momento dello scatto (controllato sulla X-Pro3 con il punto singolo).
- Pannello **META**: la ricetta completa (pellicola, grana, Color Chrome, bilanciamento del bianco, gamma dinamica…), i dati di scatto e il modo di messa a fuoco; «Copia ricetta» la copia come testo.
- Download in una cartella per ogni giorno o in **una cartella per l'evento** (`2026_10_30_NomeEvento`), con sottocartelle per tipo (RAF, JPG, VIDEO) se vuoi.
- **Mostra tutti**: la coda dello scaricamento con miniature e stato, con il file in corso sempre al centro.
- Se un file c'è già, chiede cosa fare. Se il collegamento cade, nessun file resta a metà e quelli mancanti tornano selezionati.

### Collegamenti
| | X-Pro3 | X100VI | Cosa vedi |
|---|---|---|---|
| **Lettore di schede** | sì | sì | JPG, RAF e video; funziona con **tutte le Fujifilm** |
| **Cavo USB** | sì | sì | JPG, RAF e video, entrambe le schede |
| **Wi-Fi di casa** | sì | no | JPG e RAF |
| **Wi-Fi diretto** | sì | no | solo JPG, solo scheda 1 (limite della fotocamera) |

**Firmware provati:** X-Pro3 2.00 · X100VI 1.31. Con altre versioni dovrebbe funzionare, ma non è stato provato.

**Lettore di schede:** metti la scheda nel lettore, Provino la trova da solo. È il più veloce e legge le foto di qualsiasi Fujifilm, anche HEIF (sempre in sola lettura). Ricetta META provata con X-Pro1, X-T1, X100T, X-T2, X100F, X-Pro3 e X100VI.

**Cavo:** sulla fotocamera imposta prima la modalità LETTORE SCHEDA USB, poi collega il cavo. Sulla X100VI l'alimentazione USB va su AUTO.
**Wi-Fi di casa**, la prima volta: MENU/OK › chiave › IMPOSTAZIONI CONNESSIONE › IMP. SALV.AUT. PC › IMPOSTAZIONE MANUALE › SELEZ. LISTA RETI. Provino registra il computer da solo. Per scaricare: PLAY › MENU/OK › menu riproduzione › SALVAT. AUTOM. PC.
**Wi-Fi diretto:** PLAY › MENU/OK › COMUNIC. WIRELESS, poi collega il computer alla rete `FUJIFILM-…`.

### Installazione
**Mac** (macOS 11 o successivo, Intel e Apple Silicon): apri `Provino-…-mac.dmg` e trascina Provino in Applicazioni. Non serve installare altro: Python è già dentro l'app. Provino non è ancora firmato da Apple: la prima volta macOS lo blocca; apri Impostazioni di Sistema › Privacy e sicurezza e premi «Apri comunque».
**Linux** (GNOME: Fedora, Ubuntu…): scarica `Provino-…-x86_64.AppImage`, rendilo eseguibile (tasto destro › Proprietà › Esegui come programma) e aprilo. Usa GTK 4, libadwaita e WebKitGTK 6, già presenti nei desktop GNOME recenti; il cavo usa libgphoto2.
Dai sorgenti: `python3 provino_finestra.py` (finestra GNOME) oppure `python3 provino.py` (nel browser, anche su Mac).

### Compatibilità e roadmap

Con il lettore di schede Provino funziona con qualsiasi Fujifilm. Verificato su file reali: X-Pro1, X-T1, X100T, X-T2, X100F, X-Pro3, X100VI, X-T3, X-T4, X-T5, X-H2, X-H2S, X-S10, X-S20, X-T30 II, X-T30 III, X-T50, X-E5, X-M5, X100V, GFX 50S, GFX 50R, GFX50S II, GFX 100, GFX 100S, GFX100S II, GFX100RF (cavo e Wi-Fi diretti solo per X-Pro3 e X100VI). Servono file di prova per tutti gli altri modelli: come contribuire, stato di ogni modello e idee per le prossime versioni sono sulla [pagina Compatibilità e roadmap](https://cisla66.github.io/Provino/compatibilita.html). Foto e numeri di serie non vengono mai pubblicati.

### Sicurezza
Provino non cancella, non modifica e non formatta mai nulla sulla scheda. Non sovrascrive file sul computer senza chiederlo. Nella cartella `log` c'è un file per ogni avvio, utile se qualcosa non va. Dettagli e controlli fatti: [SECURITY.md](SECURITY.md).

---

---

Wi-Fi protocol based on the open-source work of [libfuji](https://github.com/petabyt/libfuji) (petabyt), MIT license.
Protocollo Wi-Fi basato sul lavoro open source di [libfuji](https://github.com/petabyt/libfuji) (petabyt), licenza MIT.

License / Licenza: [MIT](LICENSE)
