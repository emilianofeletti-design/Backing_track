import { parseMidiArrayBufferToScore } from './midiScoreLoader';
import type { MidiRepoId, ParsedMusicXmlScore } from './musicXmlLoader';

export interface OpenSourceMidiCollectionMeta {
  id: MidiRepoId;
  label: string;
  repo: string;
  branch: 'main' | 'master';
  licenseLabel: string;
  description: string;
  approxCount: number;
}

export interface OpenSourceMidiEntry {
  id: string;
  repoId: MidiRepoId;
  title: string;
  composer: string;
  category: string;
  path: string;
  isEasy?: boolean;
}

export const MIDI_COLLECTIONS: OpenSourceMidiCollectionMeta[] = [
  {
    id: 'classtab',
    label: 'Chitarra Classica',
    repo: 'mathybit/classtab-ui',
    branch: 'master',
    licenseLabel: 'Open Archive (Classtab)',
    description: '1.946 brani per chitarra classica & fingerstyle (Giuliani, Tárrega, Sor, Carcassi, Bach, Barrios, Villa-Lobos)',
    approxCount: 1946,
  },
  {
    id: 'pop',
    label: 'Pop Hits & Temi',
    repo: 'finnofzoo/MIDI-collection',
    branch: 'main',
    licenseLabel: 'Open-Source',
    description: '103 successi Pop/Rock e temi famosi (Queen, ABBA, Nirvana, Coldplay, Take On Me, Girl From Ipanema)',
    approxCount: 103,
  },
  {
    id: 'rock',
    label: 'Rock & Videogiochi',
    repo: 'lukethemaker/MIDI-Collection',
    branch: 'main',
    licenseLabel: 'Open-Source',
    description: '298 brani Rock (Radiohead, Linkin Park, Blink-182, The Strokes) e colonne sonore classiche',
    approxCount: 298,
  },
  {
    id: 'pianooo',
    label: 'Scuola Piano & Ragtime',
    repo: 'HOAI-droid/Pianooo',
    branch: 'main',
    licenseLabel: 'Open-Source',
    description: 'Clementi, Hanon, Mozart, Beethoven, Debussy, Chopin & Scott Joplin per livello',
    approxCount: 160,
  },
  {
    id: 'classical',
    label: 'Classica (19 Autori)',
    repo: 'aspil/Classical-Music-Composer',
    branch: 'main',
    licenseLabel: 'MIT',
    description: '295 brani classici: Beethoven, Chopin, Mozart, Schubert, Bach, Debussy, Liszt...',
    approxCount: 295,
  },
  {
    id: 'chopin',
    label: 'Chopin: Ballate & Studi',
    repo: 'mac-marg-pianist/chopin_piano_score_dataset',
    branch: 'master',
    licenseLabel: 'MIT',
    description: '30 grandi opere pianistiche di Fryderyk Chopin (Ballate, Studi, Scherzi, Sonate)',
    approxCount: 30,
  },
  {
    id: 'bach',
    label: 'Bach: Goldberg BWV 988',
    repo: 'pier-maker92/bachsformer',
    branch: 'main',
    licenseLabel: 'MIT',
    description: 'Aria + tutte le 30 Variazioni Goldberg di J.S. Bach',
    approxCount: 31,
  },
  {
    id: 'joplin',
    label: 'Scott Joplin Ragtime',
    repo: 'MushroomGD/ScottJoplinMidis',
    branch: 'main',
    licenseLabel: 'Pubblico Dominio',
    description: 'Maple Leaf Rag, The Entertainer, The Easy Winners, Harmony Club Waltz...',
    approxCount: 9,
  },
];

const REPO_META_MAP = new Map<MidiRepoId, OpenSourceMidiCollectionMeta>(
  MIDI_COLLECTIONS.map((m) => [m.id, m])
);

const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const CLASSTAB_CACHE_KEY = 'krono.midi.classtab.v1';
const POP_CACHE_KEY = 'krono.midi.pop.v1';
const ROCK_CACHE_KEY = 'krono.midi.rock.v1';
const PIANOOO_CACHE_KEY = 'krono.midi.pianooo.v1';
const CLASSICAL_CACHE_KEY = 'krono.midi.classical.v1';

// Complete verified static lists for smaller collections (0 network requests needed)
const CHOPIN_STATIC_PATHS: string[] = [
  'scores_midi/Chopin_Ballade_2.mid',
  'scores_midi/Chopin_Ballade_3.mid',
  'scores_midi/Chopin_Ballade_4.mid',
  'scores_midi/Chopin_Berceuse_op_57.mid',
  'scores_midi/Chopin_Etude_op_10_1.mid',
  'scores_midi/Chopin_Etude_op_10_2.mid',
  'scores_midi/Chopin_Etude_op_10_3.mid',
  'scores_midi/Chopin_Etude_op_10_4.mid',
  'scores_midi/Chopin_Etude_op_10_5.mid',
  'scores_midi/Chopin_Etude_op_10_7.mid',
  'scores_midi/Chopin_Etude_op_10_8.mid',
  'scores_midi/Chopin_Etude_op_10_10.mid',
  'scores_midi/Chopin_Etude_op_10_12.mid',
  'scores_midi/Chopin_Etude_op_25_1.mid',
  'scores_midi/Chopin_Etude_op_25_2.mid',
  'scores_midi/Chopin_Etude_op_25_4.mid',
  'scores_midi/Chopin_Etude_op_25_5.mid',
  'scores_midi/Chopin_Etude_op_25_8.mid',
  'scores_midi/Chopin_Etude_op_25_10.mid',
  'scores_midi/Chopin_Etude_op_25_12.mid',
  'scores_midi/Chopin_Polonaises_53.mid',
  'scores_midi/Chopin_Scherzos_20.mid',
  'scores_midi/Chopin_Scherzos_31.mid',
  'scores_midi/Chopin_Sonata_2-1.mid',
  'scores_midi/Chopin_Sonata_2-2.mid',
  'scores_midi/Chopin_Sonata_2-3.mid',
  'scores_midi/Chopin_Sonata_2-4.mid',
  'scores_midi/Chopin_Sonata_3-2.mid',
  'scores_midi/Chopin_Sonata_3-3.mid',
  'scores_midi/Chopin_Sonata_3-4.mid',
];

const BACH_GOLDBERG_PATHS: string[] = [
  'data/midi/988-aria.mid',
  ...Array.from({ length: 30 }, (_, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    return `data/midi/988-v${num}.mid`;
  }),
];

const JOPLIN_STATIC_PATHS: string[] = [
  'Scott Joplin - Maple Leaf Rag (1899).mid',
  'Scott Joplin - The Entertainer (1903).mid',
  'Scott Joplin - The Entertainer (Original - 1902).mid',
  'Scott Joplin - The Easy WInners (1901).mid',
  'Scott Joplin - Harmony Club Waltz (1896).mid',
  'Scott Joplin - Swipesy (Cakewalk - 1900).mid',
  'Scott Joplin - Weeping WIllow (1903).mid',
  'Magnetic_Rag_Piano_Roll_Transcribed.mscz.mid',
  'Weeping Willow.mid',
];

// Curated verified fallback tuples [author, title, midiFilename, easyBit]
const CLASSTAB_FALLBACK_ITEMS: Array<[string, string, string, 0 | 1]> = [
  ['Zequinha de Abreu', 'Tico Tico', 'abreu_ticotico.mid', 0],
  ['Zequinha de Abreu', 'Amando Sobre O Mar', 'abreu_amando_sobre_o_mar.mid', 0],
  ['Isaac Albéniz', 'Op. 47 Suite Española - 5. Asturias (Leyenda)', 'albeniz_isaac_op047_no5_espanola_asturias.mid', 0],
  ['Isaac Albéniz', 'Op. 47 Suite Española - 3. Sevilla', 'albeniz_isaac_op047_no3_espanola_sevilla.mid', 0],
  ['Francisco Tárrega', '35 Preludes - Preludio 3 in G (Allegretto)', 'tarrega_35_preludes_03_in_g.mid', 0],
  ['Francisco Tárrega', '35 Preludes - Preludio 4 in E (Allegro)', 'tarrega_35_preludes_04_in_e.mid', 0],
  ['Francisco Tárrega', '35 Preludes - Preludio 6 in Bm', 'tarrega_35_preludes_06_in_bm.mid', 0],
  ['Heitor Villa-Lobos', 'Chóros No. 1 - for guitar', 'villa-lobos_choros_01.mid', 0],
  ['Heitor Villa-Lobos', 'Douze Etudes - No. 1 in Em', 'villa-lobos_douze_etudes_01_in_em.mid', 0],
  ['Agustín Barrios', 'Choro Da Saudade', 'barrios_choro_da_saudade.mid', 0],
  ['Agustín Barrios', 'Danza Paraguaya No. 1 (Galopa)', 'barrios_danza_paraguaya_1.mid', 0],
  ['Fernando Sor', 'Op. 1, Six Divertissements - No. 1 Andante in G', 'sor_op01_no1_andante.mid', 1],
  ['Matteo Carcassi', 'Op. 4, Six Valse - No. 1 in C', 'carcassi_op04_six_valse_no1_in_c.mid', 1],
  ['Matteo Carcassi', 'Op. 4, Six Valse - No. 2 in G', 'carcassi_op04_six_valse_no2_in_g.mid', 1],
  ['Dionisio Aguado', 'Exercices Faciles Op. 10 No. 17 Pastoral', 'aguado_exercices_faciles_op10_no17_pastoral.mid', 1],
];

const POP_FALLBACK_PATHS: string[] = [
  'BohemianRhapsody(1).mid',
  'ComeAsYouAre.mid',
  'ABBA.Chiquitita K.mid',
  'TakeOnMe.mid',
  'VivaLaVida.mid',
  'PianoMan.mid',
  'SmoothCriminal.mid',
  'WhereIsMyMind.mid',
  'HouseOfTheRisingSun.mid',
  'The-Girl-From-Ipanema.mid',
  "FOOL'S GARDEN.Lemon tree.mid",
  'Golden-Brown.mid',
  'HeyYa.mid',
  'Ring-Of-Fire-2.mid',
  'luisfonsi-despacito.mid',
  'Veridis Quo - Daft Punk.mid',
  'On The Floor - Jennifer lopez.mid',
  'Never-Gonna-Give-You-Up-3.mid',
  "Joe Hisaishi - Merry Go Round Of Life (Howl's Moving Castle).mid",
  'Theme of Interstellar - Cornfield Chase___WWW.MIDISFREE.COM.mid',
];

const ROCK_FALLBACK_PATHS: string[] = [
  'Rock/OK Computer/1. Airbag.mid',
  'Rock/OK Computer/2 Paranoid Android.mid',
  'Rock/OK Computer/4 Exit Music (For a Film).mid',
  'Rock/OK Computer/6 Karma Police.mid',
  'Rock/OK Computer/10 No Surprises.mid',
  'Rock/Linkin Park - Hybrid Theory/5crawling.mid.mid',
  'Rock/Linkin Park - Hybrid Theory/8intheend.mid.mid',
  'Rock/Blink-182 Enema of the State/AdamsSong(2).mid',
  'Rock/Blink-182 Enema of the State/WhatsMyAgeAgain.mid',
  'Rock/IG Fans/The Strokes - Someday.mid',
  'Rock/IG Fans/Soda Stereo - Musica Ligera.mid',
  'Rock/IG Fans/Canon in D.mid',
];

const PIANOOO_FALLBACK_PATHS: string[] = [
  'public/Demo/Mozart - Rondo Alla Turca .mid',
  'public/Demo/Scott Joplin - Entertainer.mid',
  'public/Demo/Vivaldi 4 stagioni - Estate.mid',
  'public/Katalog/1 Einstieg – Clementi-Klavierschule ★/01 Clementi - Lektion 1 Präludium C-Dur.mid',
  'public/Katalog/1 Einstieg – Clementi-Klavierschule ★/02 Clementi - Lektion 2 Aria C-Dur.mid',
  'public/Katalog/1 Einstieg – Clementi-Klavierschule ★/03 Händel - Air (Lektion 3).mid',
  'public/Katalog/1 Einstieg – Clementi-Klavierschule ★/05 Corelli - Allegro (Lektion 6).mid',
  'public/Katalog/1 Einstieg – Clementi-Klavierschule ★/08 Mozart - Arietta (Lektion 12).mid',
  'public/Katalog/1 Einstieg – Clementi-Klavierschule ★/09 Mozart - Menuett (Lektion 13).mid',
  'public/Katalog/1 Einstieg – Clementi-Klavierschule ★/17 Haydn - Adagio (Lektion 27).mid',
  'public/Katalog/1 Einstieg – Clementi-Klavierschule ★/18 Beethoven - Walzer (Lektion 39).mid',
  'public/Katalog/2 Fingerübungen – Hanon und Czerny ★★/01 Hanon - Übung 1.mid',
  'public/Katalog/2 Fingerübungen – Hanon und Czerny ★★/02 Hanon - Übung 2.mid',
  'public/Katalog/6 Fortgeschritten ★★★★/11 Chopin - Revolutionsetüde op. 10 Nr. 12.mid',
  'public/Katalog/6 Fortgeschritten ★★★★/12 Chopin - Ballade g-Moll op. 23.mid',
  'public/Katalog/6 Fortgeschritten ★★★★/13 Debussy - Clair de lune.mid',
  'public/Katalog/6 Fortgeschritten ★★★★/14 Debussy - Erste Arabeske.mid',
  'public/Katalog/6 Fortgeschritten ★★★★/18 Rachmaninow - Prélude cis-Moll op. 3 Nr. 2.mid',
  'public/Katalog/6 Fortgeschritten ★★★★/19 Liszt - Consolation Nr. 3.mid',
  'public/Katalog/7 Ragtime und bekannte Melodien ★★★/01 Joplin - Maple Leaf Rag.mid',
  'public/Katalog/7 Ragtime und bekannte Melodien ★★★/02 Joplin - Elite Syncopations.mid',
  'public/Katalog/7 Ragtime und bekannte Melodien ★★★/03 Joplin - Solace.mid',
  'public/Katalog/7 Ragtime und bekannte Melodien ★★★/04 Joplin - Bethena.mid',
  'public/Katalog/7 Ragtime und bekannte Melodien ★★★/05 Joplin - The Easy Winners.mid',
  'public/Katalog/7 Ragtime und bekannte Melodien ★★★/06 Joplin - Peacherine Rag.mid',
  'public/Katalog/7 Ragtime und bekannte Melodien ★★★/07 Joplin - Pineapple Rag.mid',
  'public/Katalog/7 Ragtime und bekannte Melodien ★★★/09 Turpin - St. Louis Rag.mid',
  'public/Katalog/7 Ragtime und bekannte Melodien ★★★/11 Grieg - In der Halle des Bergkönigs.mid',
  'public/Katalog/7 Ragtime und bekannte Melodien ★★★/12 Bizet - Carmen, Vorspiel.mid',
  'public/Katalog/7 Ragtime und bekannte Melodien ★★★/14 Rameau - Tambourin.mid',
  'public/Katalog/7 Ragtime und bekannte Melodien ★★★/15 Beethoven - 5. Sinfonie (Klavierfassung).mid',
];

const CLASSICAL_FALLBACK_PATHS: string[] = [
  'dataset/classical_music_midi/albeniz/alb_esp1.mid',
  'dataset/classical_music_midi/albeniz/alb_esp2.mid',
  'dataset/classical_music_midi/albeniz/alb_se1.mid',
  'dataset/classical_music_midi/bach/bach_846.mid',
  'dataset/classical_music_midi/bach/bach_847.mid',
  'dataset/classical_music_midi/bach/bach_850.mid',
  'dataset/classical_music_midi/beethoven/appass_1.mid',
  'dataset/classical_music_midi/beethoven/beethoven_hammerklavier_1.mid',
  'dataset/classical_music_midi/beethoven/beethoven_les_adieux_1.mid',
  'dataset/classical_music_midi/chopin/chp_op18.mid',
  'dataset/classical_music_midi/chopin/chp_op31.mid',
  'dataset/classical_music_midi/chopin/chpn-p1.mid',
  'dataset/classical_music_midi/debussy/deb_menu.mid',
  'dataset/classical_music_midi/debussy/deb_prel.mid',
  'dataset/classical_music_midi/debussy/debussy_cc_1.mid',
  'dataset/classical_music_midi/mozart/mz_311_1.mid',
  'dataset/classical_music_midi/mozart/mz_330_1.mid',
  'dataset/classical_music_midi/mozart/mz_331_1.mid',
  'dataset/classical_music_midi/mozart/mz_331_2.mid',
];

const CLASSICAL_COMPOSER_LABELS: Record<string, string> = {
  albeniz: 'Isaac Albéniz',
  bach: 'Johann Sebastian Bach',
  balakir: 'Mily Balakirev',
  beethoven: 'Ludwig van Beethoven',
  borodin: 'Alexander Borodin',
  brahms: 'Johannes Brahms',
  burgm: 'Friedrich Burgmüller',
  chopin: 'Fryderyk Chopin',
  debussy: 'Claude Debussy',
  granados: 'Enrique Granados',
  grieg: 'Edvard Grieg',
  haydn: 'Joseph Haydn',
  liszt: 'Franz Liszt',
  mendelssohn: 'Felix Mendelssohn',
  mozart: 'Wolfgang Amadeus Mozart',
  muss: 'Modest Mussorgsky',
  schubert: 'Franz Schubert',
  schumann: 'Robert Schumann',
  tschai: 'Pëtr Il’ič Čajkovskij',
};

const PIANOOO_CATEGORY_LABELS: Array<[RegExp, string]> = [
  [/^public\/Demo\//i, 'Demo & Classici'],
  [/1 Einstieg/i, '1 · Primi Passi (Clementi)'],
  [/2 Fingerübungen/i, '2 · Tecnica (Hanon & Czerny)'],
  [/3 Erste Stücke/i, '3 · Primi Brani'],
  [/4 Etüden/i, '4 · Studi & Sonatine'],
  [/5 Mittelstufe/i, '5 · Livello Intermedio'],
  [/6 Fortgeschritten/i, '6 · Livello Avanzato'],
  [/7 Ragtime/i, '7 · Ragtime & Temi Celebri'],
];

const POP_ARTIST_PREFIX_MAP: Array<[RegExp, string]> = [
  [/^ABBA\./i, 'ABBA'],
  [/^FOOL'S GARDEN\./i, "Fool's Garden"],
  [/^luisfonsi-/i, 'Luis Fonsi'],
  [/^mac_demarco_/i, 'Mac DeMarco'],
  [/^Mariah_Carey_-_/i, 'Mariah Carey'],
  [/^Eminems?/i, 'Eminem'],
  [/^BohemianRhapsody/i, 'Queen'],
  [/^ComeAsYouAre/i, 'Nirvana'],
  [/^PianoMan/i, 'Billy Joel'],
  [/^TakeOnMe/i, 'a-ha'],
  [/^VivaLaVida/i, 'Coldplay'],
  [/^SmoothCriminal/i, 'Michael Jackson'],
  [/^WhereIsMyMind/i, 'Pixies'],
  [/^HeyYa/i, 'OutKast'],
  [/^HouseOfTheRisingSun/i, 'The Animals'],
  [/^The-Girl-From-Ipanema/i, 'Tom Jobim'],
  [/^Golden-Brown/i, 'The Stranglers'],
  [/^Ring-Of-Fire/i, 'Johnny Cash'],
  [/^Never-Gonna-Give-You-Up/i, 'Rick Astley'],
  [/^HomewardBound/i, 'Simon & Garfunkel'],
  [/^Dont go yet/i, 'Camila Cabello'],
  [/^Not Like Us/i, 'Kendrick Lamar'],
  [/^TheSweetEscape/i, 'Gwen Stefani'],
];

let midiCatalogMemoryCache: OpenSourceMidiEntry[] | null = null;
const midiBufferMemoryCache = new Map<string, ArrayBuffer>();

function encodeGithubPath(repoPath: string): string {
  return repoPath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

let htmlDecoderEl: HTMLTextAreaElement | null = null;
function decodeHtmlEntities(raw: string): string {
  if (!raw.includes('&')) return raw;
  if (typeof document !== 'undefined') {
    if (!htmlDecoderEl) htmlDecoderEl = document.createElement('textarea');
    htmlDecoderEl.innerHTML = raw;
    return htmlDecoderEl.value;
  }
  return raw;
}

function prettifyClassicalTitle(filename: string, composerKey: string): string {
  const base = filename.replace(/\.(mid|midi)$/i, '');
  if (composerKey === 'bach' && /^bach_(\d+)$/i.test(base)) {
    const bwv = /^bach_(\d+)$/i.exec(base)?.[1] ?? '';
    return `Preludio & Fuga BWV ${bwv}`;
  }
  if (composerKey === 'mozart' && /^mz_(\d+)_(\d+)$/i.test(base)) {
    const m = /^mz_(\d+)_(\d+)$/i.exec(base);
    return `Sonata KV ${m?.[1]} · Mov. ${m?.[2]}`;
  }
  if (composerKey === 'chopin' && /^chpn-p(\d+)$/i.test(base)) {
    const num = /^chpn-p(\d+)$/i.exec(base)?.[1] ?? '';
    return `Preludio Op. 28 n. ${num}`;
  }
  if (composerKey === 'chopin' && /^chp_op(\d+)$/i.test(base)) {
    const op = /^chp_op(\d+)$/i.exec(base)?.[1] ?? '';
    return `Opera Pianistica Op. ${op}`;
  }
  if (composerKey === 'debussy' && /^debussy_cc_(\d+)$/i.test(base)) {
    const num = /^debussy_cc_(\d+)$/i.exec(base)?.[1] ?? '';
    return `Children's Corner n. ${num}`;
  }
  return base
    .replace(/^(alb|beethoven|burgm|deb|mz|chp|chpn)[_-]+/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

function splitPascalOrSlug(raw: string): string {
  return raw
    .replace(/(\.mid)+$/i, '')
    .replace(/\.mscz$/i, '')
    .replace(/___WWW\.MIDISFREE\.COM/i, '')
    .replace(/\(\d+\)$/g, '')
    .replace(/-\d+$/g, '')
    .replace(/^\d+[\s._-]*/, (m) => (/^\d+$/.test(raw) ? m : ''))
    .replace(/_/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatMidiEntryFromPath(
  repoId: MidiRepoId,
  repoPath: string
): OpenSourceMidiEntry {
  const id = `midi-${repoId}-${repoPath}`;
  const filename = repoPath.split('/').pop() ?? repoPath;

  if (repoId === 'classtab') {
    const clean = filename.replace(/\.(mid|midi)$/i, '').replace(/[_-]+/g, ' ').trim();
    const parts = clean.split(' ');
    const guessAuthor =
      parts[0] ? parts[0].charAt(0).toUpperCase() + parts[0].slice(1) : 'Chitarra Classica';
    const guessTitle = parts
      .slice(1)
      .join(' ')
      .replace(/\b\w/g, (c) => c.toUpperCase())
      .trim();
    return {
      id,
      repoId,
      title: guessTitle || clean,
      composer: guessAuthor,
      category: 'Chitarra Classica',
      path: repoPath,
    };
  }

  if (repoId === 'pop') {
    const folder = repoPath.includes('/') ? repoPath.split('/')[0] : '';
    const cleanedFile = filename
      .replace(/\.(mid|midi)$/i, '')
      .replace(/___WWW\.MIDISFREE\.COM/i, '')
      .replace(/-Anonymous-\d+-nonstop2k\.com/i, '')
      .replace(/__168\d+/g, '')
      .replace(/^MIDI File\s*-\s*/i, '')
      .trim();

    if (folder) {
      const title = splitPascalOrSlug(cleanedFile).replace(/^C418\s*-?\s*/i, '');
      return {
        id,
        repoId,
        title: title || cleanedFile,
        composer: folder === 'Minecraft' ? 'C418 (Minecraft)' : folder,
        category: `Pop & Temi · ${folder}`,
        path: repoPath,
      };
    }

    for (const [re, artist] of POP_ARTIST_PREFIX_MAP) {
      if (re.test(cleanedFile)) {
        const rest = cleanedFile.replace(re, '').replace(/^[\s._-]+/, '');
        const title = splitPascalOrSlug(rest || cleanedFile);
        return {
          id,
          repoId,
          title: title || artist,
          composer: artist,
          category: 'Pop & Rock Hits',
          path: repoPath,
        };
      }
    }

    const dashParts = cleanedFile.split(/\s+-\s+/);
    if (dashParts.length >= 2) {
      const a = splitPascalOrSlug(dashParts[0]);
      const b = splitPascalOrSlug(dashParts.slice(1).join(' - '));
      // Some files are "Title - Artist" (e.g. On The Floor - Jennifer lopez, Veridis Quo - Daft Punk)
      const secondIsArtist = /daft punk|jennifer lopez|joy again/i.test(b);
      return {
        id,
        repoId,
        title: secondIsArtist ? a : b,
        composer: secondIsArtist ? b : a,
        category: 'Pop & Rock Hits',
        path: repoPath,
      };
    }

    return {
      id,
      repoId,
      title: splitPascalOrSlug(cleanedFile) || cleanedFile,
      composer: 'Pop / Soundtrack',
      category: 'Pop & Temi Famosi',
      path: repoPath,
    };
  }

  if (repoId === 'rock') {
    const parts = repoPath.split('/');
    const topGenre = parts[0] || 'Rock';
    const albumOrFolder = parts.length >= 3 ? parts[1] : topGenre;
    let composer = 'Rock / Soundtrack';
    let category = albumOrFolder;

    if (/OK Computer/i.test(albumOrFolder)) {
      composer = 'Radiohead';
      category = 'Rock · OK Computer';
    } else if (/Linkin Park/i.test(albumOrFolder)) {
      composer = 'Linkin Park';
      category = 'Rock · Hybrid Theory';
    } else if (/Blink-182/i.test(albumOrFolder)) {
      composer = 'Blink-182';
      category = 'Rock · Enema of the State';
    } else if (topGenre === 'VideoGames') {
      composer = albumOrFolder;
      category = `Videogiochi · ${albumOrFolder}`;
    } else {
      category = `Rock · ${albumOrFolder}`;
    }

    const rawBase = filename
      .replace(/(\.mid|\.midi)+$/i, '')
      .replace(/^\d+[.\s]*/, '')
      .replace(/\(\d+\)$/, '')
      .trim();

    const dashIdx = rawBase.indexOf(' - ');
    if (dashIdx > 0 && composer === 'Rock / Soundtrack') {
      composer = rawBase.slice(0, dashIdx).trim();
      return {
        id,
        repoId,
        title: splitPascalOrSlug(rawBase.slice(dashIdx + 3)),
        composer,
        category,
        path: repoPath,
      };
    }

    return {
      id,
      repoId,
      title: splitPascalOrSlug(rawBase) || rawBase,
      composer,
      category,
      path: repoPath,
    };
  }

  if (repoId === 'pianooo') {
    const matchedCat =
      PIANOOO_CATEGORY_LABELS.find(([re]) => re.test(repoPath))?.[1] ?? 'Pianooo';
    const rawName = filename
      .replace(/\.(mid|midi)$/i, '')
      .replace(/^\d+\s+/, '')
      .trim();
    const dashIdx = rawName.indexOf(' - ');
    if (dashIdx > 0) {
      const composer = rawName.slice(0, dashIdx).trim();
      const title = rawName.slice(dashIdx + 3).trim();
      return { id, repoId, title, composer, category: matchedCat, path: repoPath };
    }
    const knownComposerMatch = /^(Vivaldi|Mozart|Scott Joplin|Joplin|Bach|Beethoven|Chopin|Debussy|Schubert|Haydn|Händel|Corelli|Clementi|Pleyel|Hanon|Czerny|Rachmaninow|Liszt|Grieg|Bizet|Turpin|Strauss|Rameau)\b[\s-]*(.*)$/i.exec(
      rawName
    );
    if (knownComposerMatch && knownComposerMatch[2]) {
      return {
        id,
        repoId,
        title: knownComposerMatch[2].trim(),
        composer: knownComposerMatch[1].trim(),
        category: matchedCat,
        path: repoPath,
      };
    }
    return {
      id,
      repoId,
      title: rawName,
      composer: 'Repertorio Pianistico',
      category: matchedCat,
      path: repoPath,
    };
  }

  if (repoId === 'classical') {
    const parts = repoPath.split('/');
    const compKey = (parts[2] ?? 'classica').toLowerCase();
    const composer =
      CLASSICAL_COMPOSER_LABELS[compKey] ??
      compKey.charAt(0).toUpperCase() + compKey.slice(1);
    const title = prettifyClassicalTitle(filename, compKey);
    return {
      id,
      repoId,
      title,
      composer,
      category: 'Classica · Piano',
      path: repoPath,
    };
  }

  if (repoId === 'chopin') {
    const clean = filename
      .replace(/\.(mid|midi)$/i, '')
      .replace(/^Chopin_/i, '')
      .replace(/_/g, ' ')
      .replace(/\bop (\d+) (\d+)\b/i, 'Op. $1 n. $2')
      .replace(/\bop (\d+)\b/i, 'Op. $1')
      .replace(/Sonata (\d+)-(\d+)/i, 'Sonata n. $1 · Mov. $2')
      .trim();
    return {
      id,
      repoId,
      title: clean,
      composer: 'Fryderyk Chopin',
      category: 'Chopin Piano Score',
      path: repoPath,
    };
  }

  if (repoId === 'bach') {
    const base = filename.replace(/\.(mid|midi)$/i, '');
    const title =
      base === '988-aria'
        ? 'Variazioni Goldberg BWV 988 · Aria'
        : `Variazioni Goldberg BWV 988 · Var. ${base.replace('988-v', '')}`;
    return {
      id,
      repoId,
      title,
      composer: 'Johann Sebastian Bach',
      category: 'Bach Goldberg BWV 988',
      path: repoPath,
    };
  }

  // joplin
  const cleanJoplin = filename
    .replace(/\.mscz\.(mid|midi)$/i, '')
    .replace(/\.(mid|midi)$/i, '')
    .replace(/^Scott Joplin\s*-\s*/i, '')
    .replace(/_/g, ' ')
    .replace(/\bWInners\b/g, 'Winners')
    .replace(/\bWIllow\b/g, 'Willow')
    .trim();

  return {
    id,
    repoId,
    title: cleanJoplin,
    composer: 'Scott Joplin',
    category: 'Ragtime Originali',
    path: repoPath,
  };
}

function tuplesToClasstabEntries(
  tuples: Array<[string, string, string, 0 | 1]>
): OpenSourceMidiEntry[] {
  return tuples.map(([author, title, midiFile, easyBit]) => ({
    id: `midi-classtab-midi/${midiFile}`,
    repoId: 'classtab',
    title: decodeHtmlEntities(title),
    composer: decodeHtmlEntities(author),
    category: easyBit === 1 ? 'Chitarra · Facile ★' : 'Chitarra Classica',
    path: `midi/${midiFile}`,
    isEasy: easyBit === 1,
  }));
}

async function loadClasstabEntriesWithCache(): Promise<OpenSourceMidiEntry[]> {
  try {
    const raw = localStorage.getItem(CLASSTAB_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as {
        savedAt?: number;
        items?: Array<[string, string, string, 0 | 1]>;
      };
      if (
        typeof parsed.savedAt === 'number' &&
        Date.now() - parsed.savedAt < CACHE_TTL_MS &&
        Array.isArray(parsed.items) &&
        parsed.items.length > 100
      ) {
        return tuplesToClasstabEntries(parsed.items);
      }
    }
  } catch {
    // Ignore localStorage read errors
  }

  const urls = [
    'https://cdn.jsdelivr.net/gh/mathybit/classtab-ui@master/songs_data.js',
    'https://raw.githubusercontent.com/mathybit/classtab-ui/master/songs_data.js',
  ];

  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const bracketIdx = text.indexOf('[');
      if (bracketIdx < 0) continue;
      const jsonStr = text.slice(bracketIdx).trim().replace(/;\s*$/, '');
      const rawArr = JSON.parse(jsonStr) as Array<{
        author?: string;
        title?: string;
        midi?: string;
        easy?: boolean;
      }>;
      const tuples: Array<[string, string, string, 0 | 1]> = [];
      for (const item of rawArr) {
        if (!item.midi || !/\.(mid|midi)$/i.test(item.midi)) continue;
        tuples.push([
          item.author || 'Chitarra Classica',
          item.title || item.midi,
          item.midi,
          item.easy ? 1 : 0,
        ]);
      }
      if (tuples.length > 0) {
        try {
          localStorage.setItem(
            CLASSTAB_CACHE_KEY,
            JSON.stringify({ savedAt: Date.now(), items: tuples })
          );
        } catch {
          // Ignore quota errors
        }
        return tuplesToClasstabEntries(tuples);
      }
    } catch {
      // Try next mirror
    }
  }

  return tuplesToClasstabEntries(CLASSTAB_FALLBACK_ITEMS);
}

async function loadJsDelivrFlatMidiWithCache(params: {
  repo: string;
  branch: string;
  cacheKey: string;
  fallbackPaths: string[];
}): Promise<string[]> {
  try {
    const raw = localStorage.getItem(params.cacheKey);
    if (raw) {
      const parsed = JSON.parse(raw) as { savedAt?: number; paths?: string[] };
      if (
        typeof parsed.savedAt === 'number' &&
        Date.now() - parsed.savedAt < CACHE_TTL_MS &&
        Array.isArray(parsed.paths) &&
        parsed.paths.length > 10
      ) {
        return parsed.paths;
      }
    }
  } catch {
    // Ignore cache parse error
  }

  try {
    const res = await fetch(
      `https://data.jsdelivr.com/v1/package/gh/${params.repo}@${params.branch}/flat`
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      files?: Array<{ name?: string }>;
    };
    const paths = (data.files ?? [])
      .map((f) => (typeof f.name === 'string' ? f.name.replace(/^\/+/, '') : ''))
      .filter((p) => p && /\.(mid|midi)$/i.test(p));

    if (paths.length > 0) {
      try {
        localStorage.setItem(
          params.cacheKey,
          JSON.stringify({ savedAt: Date.now(), paths })
        );
      } catch {
        // Ignore quota errors
      }
      return paths;
    }
  } catch {
    // Fall back gracefully
  }

  return params.fallbackPaths;
}

async function loadRepoMidiPathsWithCache(params: {
  repo: string;
  branch: string;
  cacheKey: string;
  filter: (path: string) => boolean;
  fallbackPaths: string[];
}): Promise<string[]> {
  try {
    const raw = localStorage.getItem(params.cacheKey);
    if (raw) {
      const parsed = JSON.parse(raw) as { savedAt?: number; paths?: string[] };
      if (
        typeof parsed.savedAt === 'number' &&
        Date.now() - parsed.savedAt < CACHE_TTL_MS &&
        Array.isArray(parsed.paths) &&
        parsed.paths.length > 10
      ) {
        return parsed.paths;
      }
    }
  } catch {
    // Ignore localStorage parse error
  }

  try {
    const res = await fetch(
      `https://api.github.com/repos/${params.repo}/git/trees/${params.branch}?recursive=1`,
      { headers: { Accept: 'application/vnd.github+json' } }
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      tree?: Array<{ path?: string; type?: string }>;
    };
    const paths = (data.tree ?? [])
      .filter(
        (n) =>
          n.type === 'blob' &&
          typeof n.path === 'string' &&
          /\.(mid|midi)$/i.test(n.path) &&
          params.filter(n.path)
      )
      .map((n) => n.path as string);

    if (paths.length > 0) {
      try {
        localStorage.setItem(
          params.cacheKey,
          JSON.stringify({ savedAt: Date.now(), paths })
        );
      } catch {
        // Ignore quota errors
      }
      return paths;
    }
  } catch {
    // Fall back gracefully to verified subset if GitHub API is rate-limited
  }

  return params.fallbackPaths;
}

/**
 * Loads and indexes all 8 verified open-source MIDI collections (2,870+ .mid files total),
 * spanning classical/fingerstyle guitar, pop/rock hits, piano pedagogy, Chopin, Bach, and Scott Joplin.
 */
export async function loadOpenSourceMidiCatalog(): Promise<OpenSourceMidiEntry[]> {
  if (midiCatalogMemoryCache && midiCatalogMemoryCache.length > 0) {
    return midiCatalogMemoryCache;
  }

  const [classtabEntries, popPaths, rockPaths, pianoooPaths, classicalPaths] =
    await Promise.all([
      loadClasstabEntriesWithCache(),
      loadJsDelivrFlatMidiWithCache({
        repo: 'finnofzoo/MIDI-collection',
        branch: 'main',
        cacheKey: POP_CACHE_KEY,
        fallbackPaths: POP_FALLBACK_PATHS,
      }),
      loadJsDelivrFlatMidiWithCache({
        repo: 'lukethemaker/MIDI-Collection',
        branch: 'main',
        cacheKey: ROCK_CACHE_KEY,
        fallbackPaths: ROCK_FALLBACK_PATHS,
      }),
      loadRepoMidiPathsWithCache({
        repo: 'HOAI-droid/Pianooo',
        branch: 'main',
        cacheKey: PIANOOO_CACHE_KEY,
        filter: (p) => p.startsWith('public/'),
        fallbackPaths: PIANOOO_FALLBACK_PATHS,
      }),
      loadRepoMidiPathsWithCache({
        repo: 'aspil/Classical-Music-Composer',
        branch: 'main',
        cacheKey: CLASSICAL_CACHE_KEY,
        filter: (p) => p.startsWith('dataset/classical_music_midi/'),
        fallbackPaths: CLASSICAL_FALLBACK_PATHS,
      }),
    ]);

  const entries: OpenSourceMidiEntry[] = [
    ...classtabEntries,
    ...popPaths.map((p) => formatMidiEntryFromPath('pop', p)),
    ...rockPaths.map((p) => formatMidiEntryFromPath('rock', p)),
    ...pianoooPaths.map((p) => formatMidiEntryFromPath('pianooo', p)),
    ...JOPLIN_STATIC_PATHS.map((p) => formatMidiEntryFromPath('joplin', p)),
    ...CHOPIN_STATIC_PATHS.map((p) => formatMidiEntryFromPath('chopin', p)),
    ...BACH_GOLDBERG_PATHS.map((p) => formatMidiEntryFromPath('bach', p)),
    ...classicalPaths.map((p) => formatMidiEntryFromPath('classical', p)),
  ];

  midiCatalogMemoryCache = entries;
  return entries;
}

/**
 * Downloads a .mid file from verified jsDelivr CDN / raw.githubusercontent mirrors
 * and parses it into a full KRONO score (notation + playable melody + auto-detected chords).
 */
export async function fetchOpenSourceMidiScore(
  entry: OpenSourceMidiEntry
): Promise<ParsedMusicXmlScore> {
  const meta = REPO_META_MAP.get(entry.repoId);
  if (!meta) {
    throw new Error(`Archivio MIDI sconosciuto: ${entry.repoId}`);
  }

  const cacheKey = `${entry.repoId}:${entry.path}`;
  let buffer = midiBufferMemoryCache.get(cacheKey);

  if (!buffer) {
    const encoded = encodeGithubPath(entry.path);
    const urls =
      entry.repoId === 'classtab'
        ? [
            `https://raw.githubusercontent.com/${meta.repo}/${meta.branch}/${encoded}`,
            `https://cdn.jsdelivr.net/gh/${meta.repo}@${meta.branch}/${encoded}`,
          ]
        : [
            `https://cdn.jsdelivr.net/gh/${meta.repo}@${meta.branch}/${encoded}`,
            `https://raw.githubusercontent.com/${meta.repo}/${meta.branch}/${encoded}`,
          ];

    let lastErr: unknown = null;
    for (const url of urls) {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        buffer = await res.arrayBuffer();
        midiBufferMemoryCache.set(cacheKey, buffer);
        break;
      } catch (err) {
        lastErr = err;
      }
    }

    if (!buffer) {
      throw new Error(
        `Impossibile scaricare "${entry.title}" (${
          lastErr instanceof Error ? lastErr.message : 'errore di rete'
        }).`
      );
    }
  }

  const filename = entry.path.split('/').pop() ?? `${entry.title}.mid`;
  return parseMidiArrayBufferToScore(buffer, {
    filename,
    fallbackTitle: entry.title,
    fallbackComposer: entry.composer,
    sourceLabel: `MIDI Open-Source · ${meta.label}`,
    shareRef: {
      source: 'midi',
      repoId: entry.repoId,
      path: entry.path,
    },
  });
}

export async function fetchOpenSourceMidiByRef(
  repoId: MidiRepoId,
  path: string
): Promise<ParsedMusicXmlScore> {
  const entry = formatMidiEntryFromPath(repoId, path);
  return fetchOpenSourceMidiScore(entry);
}
