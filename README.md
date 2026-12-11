# KRONO — Backing Track Studio, Metronomo & Batterista Virtuale

Applicazione web gratuita e open-source in stile **Band-in-a-Box** per creare, personalizzare e suonare basi musicali complete di **batteria, basso e piano/chitarra** direttamente nel browser.

Costruita con **React, TypeScript, Tailwind CSS e Web Audio API** su uno scheduler unificato con lookahead ad alta precisione (zero drift di fase tra metronomo, batteria, basso e accompagnamento armonico), combina un'interfaccia essenziale basata sul **foglio accordi** con una suite completa di **strumenti Pro espandibili** e risorse open-source caricate on-demand da GitHub.

---

## Funzionalità principali

### 1. Foglio Accordi stile Band-in-a-Box & Open Real Book (GitHub)
- **Griglia a 4 battute per riga** con stanghette verticali, lettere di sezione (`A`, `B`, `C`), indicatore live **Accordo corrente → Prossimo accordo** e loop rapido su singola sezione.
- **Inserimento diretto da tastiera**: clicca qualsiasi battuta per scrivere gli accordi (es. `Dm7 G7` divide automaticamente una battuta da 4/4 in 2+2 battiti) e premi `Invio` o `Tab` per passare subito alla battuta successiva.
- **Tastierino Accordi opzionale**: pannello espandibile per comporre accordi con un clic (tonica, qualità, estensioni, slash chord e durata), oltre a supporto completo per notazioni jazz/iReal Pro (`maj7`, `m7b5`, `dim7`, `7#9`, `7b9`, `7alt`, `7sus4`, `6/9`, `NC`/`X`, ecc.).
- **Trasposizione istantanea (`−6` / `+6` semitoni)** in tempo reale con aggiornamento immediato del foglio accordi e dei voicing.
- **Catalogo Open Real Book integrato (1.382 Standard)**: sfoglia, cerca per titolo/compositore/tonalità e filtra per stile (*Swing*, *Bossa & Latin*, *Ballad*, *Waltz 3/4*, *Funk & Rock*) oltre **1.382 standard** caricati direttamente dal repository open-source [`mikeoliphant/JazzStandards`](https://github.com/mikeoliphant/JazzStandards), con adattamento automatico di metro, ritmo, BPM e struttura (inclusi 1°/2° finale).
- **8 Basi Complete Preimpostate**: *Neo-Soul Rhodes Pocket*, *Jazz II–V–I Turnaround*, *12-Bar Blues Shuffle (A)*, *Funk Pocket Jam (Em7)*, *Bossa Nova Session (F)*, *West Coast Studio (G)*, *Seattle Rock Drive (Dm)* e *Reggae Dub Pocket (Am)*.

### 2. Band Virtuale Multi-Campionata & Mixer 4 Canali
- **Mixer essenziale a 4 canali** sempre a portata di mano (*Batteria*, *Basso*, *Piano / Chitarra*, *Click Metro*) con volume, selezione strumento, tasto di anteprima audio e **Mute 1-clic** per esercitarsi in modalità **Minus-One** (es. silenziando basso o piano/chitarra).
- **4 Strumenti di Basso**:
  - *Squier Jazz Bass* (multi-velocity CC0, Karoryfer)
  - *Contrabbasso 1958 Pizzicato* (acustico reale CC0, D. Smolken)
  - *Warm Dub / Precision* (finger morbido + cabinet caldo)
  - *Analog Sub Synth* (sintesi DSP immediata, zero download)
- **6 Strumenti Armonici (Piano, EP & Chitarra)**:
  - *Fender Rhodes '77* (Mark I Stage 73 stereo multi-velocity, jRhodes3d)
  - *Steinway Grand Piano* (coda da concerto, Splendid Grand)
  - *Wurlitzer EP200* (vintage reed piano, Greg Sullivan)
  - *Yamaha CP80* (Electric Grand anni '80, Greg Sullivan)
  - *Strat Clean / Funk* (chitarra elettrica reale WAV, DamiensFunkyGuitar)
  - *Warm Analog Pad* (tappeto polifonico caldo DSP)
- **Motore Armonico & Arranger Dinamico**:
  - **Voice-leading automatico** per passaggi fluidi tra gli accordi senza salti innaturali.
  - **7 stili di basso**: *Auto*, *Root & 5th*, *Walking Bass*, *Rock 8ths*, *Funk Sincopato*, *Bossa / Latin*, *Reggae Dub*, *Pedale*.
  - **7 stili di comping**: *Auto*, *Jazz Comping*, *Pop Quarti*, *Funk Stabs*, *Bossa Comp*, *Reggae Skank*, *Arpeggio*, *Pad Sostenuto*.
  - Fallback DSP integrato per ogni strumento in modo da poter suonare anche offline.

### 3. Strumenti Pro Espandibili
Per mantenere l'area di lavoro pulita e immediata, le funzioni avanzate sono organizzate in **pannelli espandibili chiusi di default** (con barra riassuntiva sempre visibile):

- **Stili Band & Ottave (Pro)**: personalizzazione indipendente di stile basso, stile comping, ottava basso, registro voicing, Solo per traccia e gestione sezioni/ripetizioni.
- **Metronomo di Precisione & Tempo Trainer (Pro)**:
  - Range **20–300 BPM** con inserimento diretto, slider, pulsanti `−5 / −1 / +1 / +5` e **Tap Tempo** (`T`).
  - Metri (`2/4`, `3/4`, `4/4`, `5/4`, `6/8`, `7/8`, `9/8`, `12/8`), suddivisioni (`1/4`, `1/8`, `1/8T`, `1/16`, `1/8D`, quintuple `5`), accenti per singolo battito e 4 timbri click (*Legno/Clave*, *Meccanico*, *Rimshot*, *Cyber Pulse*).
  - **Ramp Mode** (accelerazione/decelerazione graduale ogni *N* battute) e **Gap Training** (silenzia ciclicamente tutta la band — click, batteria, basso e piano — per allenare il senso del tempo).
- **Drum Machine, Campioni WAV & Sequencer Poliritmico (Pro)**:
  - Sequencer fino a **64 step** (1 o 2 battute) su **8 tracce** (`BD`, `SD`, `CH`, `OH`, `CS`, `LT`, `MT`, `RD`) con 3 dinamiche (*Ghost*, *Normale*, *Accento*), lunghezza indipendente per traccia (poliritmia 3–64 step) e Mute/Solo.
  - **12 Kit WAV studio e vintage**: *LA Session Rock*, *Open Source Studio*, *Seattle 90s Raw*, *Sunset Strip 80s*, *Reggae-Rock Tight*, *Jazz Vintage Dry*, *Breakbeat Vinyl*, *Analog 909*, *Analog 808*, *CR-78 Vintage*, *MRK-2 Retro*, *Cyber Industrial*.
  - **Cambio campioni dal vivo** con frecce `<` / `>`, modale **Libreria WAV Free** (60+ one-shot filtrabili) e caricamento di file locali (`.wav`, `.mp3`).
  - **5 Riverberi a Convoluzione Studio (IR)**: *Studio Drum Room*, *Small Tight Booth*, *EMT-140 Bright Plate*, *EMT-140 Warm Plate*, *Concrete Arena*.
  - **Groove & Feel Live**: *Swing* (`1/16` o `1/8`), *Umanizzazione (Pocket)*, *Variazione Dinamica* e *Variazione Ritmica & Fill* in tempo reale.
- **Libreria Basi, Groove & Salvataggi JSON (Pro)**:
  - **8 Basi Complete** + **16 Stili Ritmici Preimpostati**.
  - **Salvataggio locale** nel browser (`localStorage`) ed **Export / Import JSON** dell'intera sessione (batteria, metronomo, accordi, strumenti e mix).

---

## Scorciatoie da tastiera

| Tasto | Azione |
| --- | --- |
| `Spazio` | Avvia / Ferma l'intera band (batteria, basso, piano e click) |
| `Invio` / `Tab` | Conferma gli accordi nella battuta corrente e passa alla successiva |
| `Esc` | Annulla la modifica dell'accordo o l'inserimento BPM |
| `T` | Tap Tempo (quando il focus non è su un campo di testo) |
| `0`–`9` | Digita direttamente i BPM |
| `+` / `-` | Aumenta o riduce di 1 BPM |

---

## Struttura del progetto

```text
src/
├── App.tsx                         # Layout principale, trasporto globale e pannelli Pro espandibili
├── audio/
│   ├── backingPresets.ts           # 8 basi complete multi-strumento preimpostate
│   ├── bandEngine.ts               # Motore audio multi-sample per basso, piano/EP e chitarra + DSP fallback
│   ├── bandSampleManifest.ts       # Manifest multi-velocity e mirror CDN/GitHub degli strumenti band
│   ├── harmony.ts                  # Parser accordi jazz/pop, trasposizione, voice-leading, linee basso & comping
│   ├── openRealBook.ts             # Loader & parser per i 1.382 standard da mikeoliphant/JazzStandards
│   ├── presets.ts                  # 16 stili ritmici di batteria preimpostati
│   ├── realSampleManifest.ts       # Manifest dei 12 kit WAV batteria, 5 IR studio e catalogo 60+ one-shot
│   └── sampleEngine.ts             # Motore batteria Web Audio API, convoluzione IR e sintesi di backup
├── components/
│   ├── BackingTrackStudio.tsx      # Foglio accordi stile Band-in-a-Box, mixer 4 canali e pannello stili Pro
│   ├── RealBookModal.tsx           # Browser cercabile e filtrabile per i 1.382 standard Open Real Book
│   ├── MetronomeConsole.tsx        # Consolle Metronomo, metri/suddivisioni, accenti e Tempo Trainer
│   ├── DrumMachine.tsx             # Sequencer poliritmico 64 step, kit WAV, riverbero IR e groove live
│   ├── FreeSampleBrowserModal.tsx  # Browser one-shot WAV gratuiti e import file audio locali
│   └── PresetLibrary.tsx           # Libreria basi complete, groove batteria e salvataggi/export JSON
├── hooks/
│   └── useKronoScheduler.ts        # Master clock unificato con lookahead per metronomo, drum machine e band
└── types/
    └── audio.ts                    # Tipi TypeScript per tracce, accordi, sezioni, preset e configurazioni
```

---

## Sviluppo locale e Build

Requisiti: **Node.js 18+**.

```bash
# Installa le dipendenze
npm install

# Avvia il server di sviluppo (porta 3000)
npm run dev

# Verifica i tipi TypeScript
npm run lint

# Crea la build statica di produzione in dist/
npm run build

# Anteprima locale della build di produzione
npm run preview
```

---

## Pubblicazione gratuita su GitHub Pages & PWA Desktop

Il progetto è configurato come **Web App Desktop installabile (PWA)** progettata appositamente per convivere con altri progetti sullo stesso account GitHub Pages (`https://<utente>.github.io/<nome-repo>/`):

- `vite.config.ts` usa `base: './'` e `vite-plugin-pwa` con `id: './'`, `start_url: './'`, `scope: './'`, icone relative (`./pwa-192x192.png`, `./pwa-512x512.png`, `./pwa-maskable-512x512.png`, `./apple-touch-icon.png`) e `cacheId: 'krono-backing-studio'` isolato per evitare collisioni di Service Worker o cache con gli altri tuoi repository su `github.io`.
- Include già il workflow automatico `.github/workflows/deploy.yml` oltre a `public/.nojekyll`.

Per pubblicare:
1. Carica il repository su GitHub (branch `main` o `master`).
2. Vai su **Settings → Pages → Build and deployment → Source** e seleziona **GitHub Actions**.
3. Ad ogni push su `main`/`master` (o tramite **Run workflow** nella scheda **Actions**), GitHub eseguirà `npm install`, `npm run lint`, `npm run build` e pubblicherà automaticamente l'app statica installabile anche come app desktop tramite il pulsante **Installa App**.

---

## Risorse Audio e Cataloghi Open-Source (GitHub)

Tutti i campioni audio reali, le risposte all'impulso e gli standard armonici vengono caricati on-demand da repository GitHub gratuiti e open-source tramite CDN pubbliche abilitate CORS:

- **Standard & Progressioni Armoniche**:
  - [`mikeoliphant/JazzStandards`](https://github.com/mikeoliphant/JazzStandards) — 1.382 standard jazz, bossa, ballad, waltz e funk in formato JSON strutturato.
- **Basso, Piano, EP & Chitarra (Multi-Sample)**:
  - [`sfzinstruments/karoryfer.growlybass`](https://github.com/sfzinstruments/karoryfer.growlybass) — Squier Jazz Bass multi-velocity (CC0).
  - [`smpldsnds/sfzinstruments-dsmolken-double-bass`](https://github.com/smpldsnds/sfzinstruments-dsmolken-double-bass) — Contrabbasso acustico Otto Rubner 1958 pizzicato (D. Smolken, CC0).
  - [`smpldsnds/sfzinstruments-jlearman-jrhodes3d`](https://github.com/smpldsnds/sfzinstruments-jlearman-jrhodes3d) — Fender Rhodes 1977 Mark I Stage 73 stereo (jRhodes3d).
  - [`smpldsnds/sfzinstruments-splendid-grand-piano`](https://github.com/smpldsnds/sfzinstruments-splendid-grand-piano) — Steinway Grand Piano (Splendid Grand).
  - [`smpldsnds/sfzinstruments-greg-sullivan-e-pianos`](https://github.com/smpldsnds/sfzinstruments-greg-sullivan-e-pianos) — Wurlitzer EP200 e Yamaha CP80 Electric Grand (Greg Sullivan).
  - [`sfzinstruments/DamiensFunkyGuitar`](https://github.com/sfzinstruments/DamiensFunkyGuitar) — Chitarra elettrica clean/funk WAV.
- **Batteria & Riverberi a Convoluzione (IR)**:
  - [`oramics/sampled`](https://github.com/oramics/sampled) — AVL Drumkits, Pearl Master Studio, Linn LM-2, TR-808, TR-909, TR-505, CR-78, MRK-2, Voxengo & EMT-140 Impulse Responses.
  - [`crabacus/the-open-source-drumkit`](https://github.com/crabacus/the-open-source-drumkit) — Open Source Drumkit close-miked studio samples.
