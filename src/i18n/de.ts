// German language file (design.md §17; English is the default). All player-
// visible German text lives here; identifiers and comments stay English.

import type { Strings, TextParams } from './types'
import { namesFromCsv } from './names'

const MONTHS = [
  'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
]

const dec = (v: number) => Math.abs(v).toFixed(1).replace('.', ',')

const PLACES: Record<string, string> = {
  cairo: 'Kairo',
  tangier: 'Tanger',
  khartoum: 'Khartum',
  'st-louis': 'St. Louis',
  timbuktu: 'Timbuktu',
  lagos: 'Lagos',
  boma: 'Boma',
  berbera: 'Berbera',
  zanzibar: 'Sansibar',
  capetown: 'Kapstadt',
  'tuareg-village': 'Dorf der Tuareg',
  'berber-village': 'Dorf der Berber',
  'nubian-village': 'Dorf der Nubier',
  'bambara-village': 'Dorf der Bambara',
  'hausa-village': 'Dorf der Hausa',
  'mandinka-village': 'Dorf der Mandinka',
  'fang-village': 'Dorf der Fang',
  'mongo-village': 'Dorf der Mongo',
  'mbuti-village': 'Dorf der Mbuti',
  'banda-village': 'Dorf der Banda',
  'bambundu-village': 'Dorf der Bambundu',
  'lunda-village': 'Dorf der Lunda',
  'maasai-village': 'Dorf der Maasai',
  'swahili-village': 'Dorf der Suaheli',
  'somali-village': 'Dorf der Somali',
  'sidama-village': 'Dorf der Sidama',
  'baganda-village': 'Dorf der Baganda',
  'wayeyi-village': 'Dorf der Wayeyi',
  'bemba-village': 'Dorf der Bemba',
  'pedi-village': 'Dorf der Pedi',
  'zulu-village': 'Dorf der Zulu',
  'san-village': 'Dorf der San',
  giza: 'Die Pyramiden von Gizeh',
  'abu-simbel': 'Die Tempel von Abu Simbel',
}

const PEOPLES: Record<string, string> = {
  maasai: 'Maasai', pedi: 'Pedi', zulu: 'Zulu', san: 'San',
  wayeyi: 'Wayeyi', lunda: 'Lunda', mbuti: 'Mbuti', swahili: 'Suaheli',
  somali: 'Somali', hausa: 'Hausa', mongo: 'Mongo', sidama: 'Sidama',
  banda: 'Banda', nubians: 'Nubier', tuareg: 'Tuareg', berbers: 'Berber',
  bambara: 'Bambara', mandinka: 'Mandinka', bemba: 'Bemba',
  bambundu: 'Bambundu', baganda: 'Baganda', fang: 'Fang',
}

const LANDMARKS: Record<string, string> = {
  'lake-chad': 'Tschadsee',
  'lake-tana': 'Tanasee',
  'lake-albert': 'Albertsee',
  'lake-edward': 'Edwardsee',
  'lake-victoria': 'Viktoriasee',
  'lake-rudolf': 'Rudolfsee',
  'lake-tanganyika': 'Tanganjikasee',
  'lake-nyasa': 'Njassasee',
  toubkal: 'Toubkal',
  'emi-koussi': 'Emi Koussi',
  kilimanjaro: 'Kilimandscharo',
  'mount-kenya': 'Kenia',
  elgon: 'Elgon',
  'ras-dashen': 'Ras Daschan',
  'mount-cameroon': 'Kamerunberg',
  tahat: 'Tahat',
  rwenzori: 'Ruwenzori',
  meru: 'Meru',
  'thabana-ntlenyana': 'Thabana Ntlenyana',
  'stanley-falls': 'Stanley-Fälle',
  'livingstone-falls': 'Livingstone-Fälle',
  'murchison-falls': 'Murchison-Fälle',
  'victoria-falls': 'Victoria-Fälle',
  'augrabies-falls': 'Augrabies-Fälle',
  'elephant-graveyard': 'Elefantenfriedhof',
  meroe: 'Pyramiden von Meroë',
  giza: 'Pyramiden von Gizeh',
  'abu-simbel': 'Abu Simbel',
  'great-zimbabwe': 'Groß-Simbabwe',
  lalibela: 'Lalibela',
  kilwa: 'Kilwa',
  aksum: 'Aksum',
  gondar: 'Gondar',
  bandiagara: 'Bandiagara',
  ngorongoro: 'Ngorongoro-Krater',
  lengai: 'Ol Doinyo Lengai',
  okavango: 'Okavango-Delta',
  sudd: 'Sudd',
}

export const de: Strings = {
  lang: 'de',
  languageName: 'Deutsch',
  months: MONTHS,

  formatDate(day, startYear) {
    const d = new Date(Date.UTC(startYear, 0, 1) + Math.floor(day) * 86400000)
    return `${d.getUTCDate()}. ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`
  },
  formatDateShort(day, startYear) {
    const d = new Date(Date.UTC(startYear, 0, 1) + Math.floor(day) * 86400000)
    const p = (n: number) => String(n).padStart(2, '0')
    return `${p(d.getUTCDate())}.${p(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`
  },
  formatLatLon(lat, lon) {
    const latDir = lat >= 0 ? 'Nord' : 'Süd'
    const lonDir = lon >= 0 ? 'Ost' : 'West'
    return `Breite ${dec(lat)} Grad ${latDir} · Länge ${dec(lon)} Grad ${lonDir}`
  },
  formatDecimal: dec,

  regions: { north: 'Norden', west: 'Westen', central: 'Zentral', east: 'Osten', south: 'Süden' },
  animals: { lion: 'Löwen', cheetah: 'ein Gepard', leopard: 'ein Leopard', hyena: 'Hyänen', snake: 'eine Schlange', crocodile: 'ein Krokodil' },
  // Naming what ACTS on screen (design.md §17.8). Every noun carries its gender
  // so the qualifier can be declined ("Toter Elefant", "Tote Giraffe", "Totes
  // Zebra"), and the young carries its own compound rather than being pasted
  // together from "jung" plus the species.
  actors: {
    kinds: {
      elephant: { noun: 'Elefant', gender: 'm', young: 'Elefanten-Jungtier' },
      giraffe: { noun: 'Giraffe', gender: 'f', young: 'Giraffen-Jungtier' },
      zebra: { noun: 'Zebra', gender: 'n', young: 'Zebra-Jungtier' },
      wildebeest: { noun: 'Gnu', gender: 'n', young: 'Gnu-Jungtier' },
      antelope: { noun: 'Antilope', gender: 'f', young: 'Antilopen-Jungtier' },
      warthog: { noun: 'Warzenschwein', gender: 'n', young: 'Warzenschwein-Jungtier' },
      flamingo: { noun: 'Flamingo', gender: 'm' },
      crocodile: { noun: 'Krokodil', gender: 'n' },
      plover: { noun: 'Regenpfeifer', gender: 'm', young: 'Regenpfeifer-Jungtier' },
      lion: { noun: 'Löwe', gender: 'm', young: 'Löwen-Jungtier' },
      cheetah: { noun: 'Gepard', gender: 'm' },
      leopard: { noun: 'Leopard', gender: 'm' },
      hyena: { noun: 'Hyäne', gender: 'f' },
      vulture: { noun: 'Geier', gender: 'm' },
      trader: { noun: 'Händler', gender: 'm' },
      porter: { noun: 'Träger', gender: 'm' },
      villager: { noun: 'Dorfbewohner', gender: 'm' },
      child: { noun: 'Kind', gender: 'n' },
      guide: { noun: 'Fremdenführer', gender: 'm' },
      cameleer: { noun: 'Kameltreiber', gender: 'm' },
      donkeyboy: { noun: 'Eseljunge', gender: 'm' },
      tourist: { noun: 'Reisender', gender: 'm' },
      goat: { noun: 'Ziege', gender: 'f' },
      cattle: { noun: 'Rind', gender: 'n' },
      camel: { noun: 'Kamel', gender: 'n' },
      donkey: { noun: 'Esel', gender: 'm' },
      camp: { noun: 'Lager', gender: 'n' },
      canoe: { noun: 'Kanu', gender: 'n' },
    },
    adult: { m: 'Erwachsener', f: 'Erwachsene', n: 'Erwachsenes' },
    dead: { m: 'Toter', f: 'Tote', n: 'Totes' },
    youngGender: 'n', // das Jungtier
  },
  places: PLACES,
  peoples: PEOPLES,
  landmarks: LANDMARKS,
  // Adjective agreement is written out per gender, never assembled from parts:
  // der Hafen/Berg/Wasserfall/See, das Dorf/Denkmal/Wahrzeichen, die Stätte/Ruinen.
  unknownPlaces: {
    port: 'Unbekannter Hafen', monument: 'Unbekanntes Denkmal', village: 'Unbekanntes Dorf',
    mountain: 'Unbekannter Berg', waterfall: 'Unbekannter Wasserfall', lake: 'Unbekannter See',
    cultural: 'Unbekannte Ruinen', natural: 'Unbekanntes Wahrzeichen', site: 'Unbekannte Stätte',
  },
  equipment: {
    shovel: 'Schaufel', rope: 'Seil', machete: 'Machete', rifle: 'Gewehr',
    medicine: 'Medizin', canteen: 'Feldflasche', canoe: 'Kanu',
  },
  gifts: {
    gold: 'Goldschmuck', silver: 'Silberschmuck', emerald: 'Smaragd',
    copper: 'Kupferarmband', ivory: 'Elfenbeinschnitzerei',
  },
  treasures: {
    gold: 'Gold', silver: 'Silber', emerald: 'Smaragde',
    copper: 'Kupfer', ivory: 'Elfenbein', statue: 'Goldene Statue',
  },
  forms: {
    'rock-relief': 'Tonabdruck eines Felsens',
  },
  finds: {
    rockArtefact: 'Fund vom Felsen',
  },
  buildings: {
    shop: 'Laden', weapons: 'Waffenhütte', tools: 'Geräte-Hütte',
    market: 'Markthütte', bazaar: 'Basar', agency: 'Reisebüro', chief: 'Chefhütte',
  },
  sketches: {
    palm: 'Skizze: Palme', acacia: 'Skizze: Akazie', bird: 'Skizze: Vogel',
    mountain: 'Skizze: Berg', antelope: 'Skizze: Antilope', hut: 'Skizze: Hütte',
    harbor: 'Skizze: Hafen', compass: 'Skizze: Kompass', face: 'Skizze: Gesicht',
    grave: 'Skizze: Grab',
  },

  health: {
    states: { healthy: 'gesund', weakened: 'geschwächt', poor: 'in schlechter Verfassung' },
    fever: 'Fieber',
    dehydration: 'Dehydrierung',
    sunblind: 'Sonnenblindheit',
    woundsLight: 'leichte Wunden',
    woundsSevere: 'schwere Wunden',
    report: (state, afflictions) =>
      afflictions.length > 0 ? `Ich fühle mich ${state} (${afflictions.join(', ')}).` : `Ich fühle mich ${state}.`,
  },

  status: {
    date: 'Datum',
    cash: 'Geld',
    provisions: 'Proviant',
    provisionsWeeks: (weeks) => `${weeks} Wochen`,
    gifts: 'Gaben',
    region: 'Region',
  },

  hud: {
    cursorModeLocked: 'Esc: Mauszeiger',
    cursorModeUnlocked: 'Klick ins Bild: Steuerung',
    journalToggle: 'Tagebuch (Tab)',
    campToggle: 'Lager (C)',
    mapToggle: 'Karte (M)',
    useTooltip: 'Anklicken, um es hier einzusetzen',
    passiveTooltip: 'Wirkt automatisch, solange du es dabei hast',
    canteenTooltip: 'Füllstand der Feldflasche – füllt sich an Süßwasser wieder',
    presentTooltip: 'Einem Dorf zeigen (löst eine Reaktion aus)',
    findTooltip: 'Vor dem Oberhaupt anklicken, um es ihm in die Hände zu legen',
    webglFallback: 'Grafik-Hinweis: WebGPU ist nicht verfügbar – das Spiel läuft im WebGL-2-Kompatibilitätsmodus.',
    webglFallbackDismiss: 'Verstanden',
    rendererUnavailable: 'Grafik-Hinweis: Dieses Gerät oder dieser Browser bietet weder WebGPU noch WebGL 2 – die Spielwelt kann nicht gezeichnet werden.',
    deviceLost: 'Grafik-Hinweis: Das Grafikgerät ist ausgefallen, das Bild steht still. Die Seite neu laden, um vom letzten Hafen-Spielstand weiterzuspielen; tritt es wiederholt auf, eine niedrigere Grafikstufe wählen.',
    fps: (fps) => `${fps} FPS`,
    fpsStopped: 'Bild angehalten',
    healthBar: 'Gesundheit',
    movementPenalty: {
      jungle: 'Der dichte Dschungel bremst – mit einer Machete im Gepäck geht es schneller voran.',
      water: 'Schwimmen ist langsam und gefährlich – mit einem Kanu käme ich schneller und sicherer übers Wasser.',
      mountain: 'Der steile Fels bremst den Aufstieg – mit einem Seil geht es sicherer und schneller.',
      canoeOnLand: 'Das Kanu ist an Land totes Gewicht und bremst mich – für lange Landwege lasse ich es besser im Lager.',
    },
    touch: {
      moveStick: 'Bewegen (ziehen zum Gehen)',
      lookArea: 'Umsehen und zoomen (ziehen zum Drehen, spreizen zum Zoomen)',
    },
  },

  prompts: {
    interact: (label) => `Space – ${label}`,
    openCamp: 'C – Lager öffnen',
    enterPlace: (name) => `Space – ${name} betreten`,
  },

  labels: {
    speakToChief: 'Mit dem Oberhaupt sprechen',
    askForDrumMessage: 'Das Oberhaupt um seine Botschaft bitten',
    repeatDrumMessage: 'Die Botschaft noch einmal schlagen lassen',
    repeatDrumAnswer: "Die Antwort noch einmal schlagen lassen",
    callChiefBack: 'Das Oberhaupt zurückrufen',
    askDrummer: 'Den Trommler ansprechen',
    chief: 'Oberhaupt',
    graveDebug: 'Grab (Debug)',
    camp: 'Lager',
  },

  journalPanel: {
    title: 'Tagebuch',
    close: 'Schließen (Tab)',
    readAloud: 'Vorlesen',
    stopReading: 'Vorlesen stoppen',
    voiceLoading: 'Stimme wird geladen …',
    voiceError: 'Die Vorlesestimme konnte nicht geladen werden.',
    entries: 'Einträge',
    observations: 'Gehört',
    observationsHint: 'Was ich sie sagen hörte – und was ich darunter verstehe.',
    hypothesis: 'Meine Deutung',
    hypothesisFor: (utterance: string) => `Meine Deutung von ${utterance}`,
    firstHeard: (date: string) => `Zuerst gehört am ${date}`,
    firstHeardIn: (date: string, place: string) => `Zuerst gehört am ${date} in ${place}`,
    reopenDrumMessage: 'Die Trommelbotschaft noch einmal lesen',
    reopenDrumAnswer: "Die Antwort des Oberhaupts auf den Trommeln noch einmal lesen",
  },

  speechGuess: {
    invite: 'E – Bedeutung raten',
    title: 'Was hat er gemeint?',
    hint: 'Wofür ich seine Worte halte. Meine eigene Notiz – niemand hier sagt mir, ob sie stimmt.',
    readingFor: (utterance: string) => `Meine Deutung von ${utterance}`,
    notePlaceholder: 'Meine Deutung',
    save: 'Notieren (Enter)',
    cancel: 'Lassen (Esc)',
  },

  drumMessage: {
    answerTitle: "Die Antwort des Oberhaupts auf den Trommeln",
    answerHint: "Seine Antwort: zwei Wörter, eines nach dem anderen. Über jedem steht meine eigene Deutung – anklicken, um sie zu ändern; es ist dieselbe Notiz wie in meinem Buch.",
    title: 'Die Botschaft des Oberhaupts auf den Trommeln',
    hint: 'Vier Wörter, eines nach dem anderen. Über jedem steht meine eigene Deutung – ein Klick darauf ändert sie; es ist dieselbe Notiz, die auch mein Buch führt.',
    readingFor: (utterance: string) => `Meine Deutung von ${utterance}`,
    notePlaceholder: 'Meine Deutung',
    close: 'Botschaft weglegen (Esc)',
  },

  mapOverlay: {
    title: 'Karte',
    continent: 'Afrika',
    subtitle: 'Nach den Aufnahmen der Expedition · 1890',
    scaleMiles: 'Englische Meilen',
    explored: (region, percent) => `${region}: ${percent} % erkundet`,
    plan: (place: string) => `Ortsplan von ${place}`,
    close: 'Schließen (M)',
  },

  loadMenu: {
    title: 'Hafenbesuche',
    port: 'Hafenstadt',
    health: 'Gesundheit',
    resume: 'Fortsetzen',
    back: 'Zurück',
  },

  stateDump: {
    title: 'Fehlerbericht',
    download: 'Nur Zustand (JSON)',
    downloadReport: 'Bericht herunterladen',
    copy: 'Kopieren',
    copied: 'Spielzustand in die Zwischenablage kopiert.',
    close: 'Schließen (F6)',
    descriptionLabel: 'Was ist schiefgelaufen?',
    descriptionPlaceholder: 'Beschreibe, was du gesehen hast – was du gerade getan hast und was falsch aussah.',
    contents: 'Das Archiv enthält das Bild, den vollständigen Spielzustand und deine Beschreibung. Du kannst es ungeöffnet weitergeben.',
    saved: 'Fehlerbericht gespeichert.',
    report: {
      heading: 'Das Herz von Afrika – Fehlerbericht',
      description: 'Was schiefgelaufen ist',
      noDescription: '(keine Beschreibung angegeben)',
      environment: 'Umgebung',
      reproduction: 'Reproduktion',
      files: 'Dateien in diesem Archiv',
      pictureNote: 'die 3-D-Szene, aus dem Canvas zurückgelesen. Sie enthält WEDER die Anzeigeleiste NOCH eine schwebende Beschriftung – die sind HTML und kommen nie ins Bild.',
      pictureMissing: '(kein Bildschirmfoto: die Aufnahme ist fehlgeschlagen – Zustand und Beschriftungsliste sind trotzdem vollständig.)',
      stateNote: 'der vollständige Spielzustand, die Balance-Werte und der UI-Zustand als JSON.',
      wildlifeNote:
        'der Abschnitt ebendieser JSON-Datei mit der Tierwelt um den Reisenden: jedes Tier mit Art, Position, Zustand und Ziel, jeder Kadaver mit seiner Restzeit und seinen Fressern sowie jeder Geierschwarm mit dem Kadaver, den er beansprucht. Begrenzt – der Abschnitt nennt seinen Radius, seine Obergrenze und wie viele Einträge weggelassen wurden.',
      placeLifeNote:
        'der Abschnitt ebendieser JSON-Datei mit dem Leben der Siedlung, nur geschrieben, wenn die Meldung in einem Ort entstand: jeder Bewohner mit Art, Position, Geschwindigkeit und Haltung, jedes Kind mit seiner Rolle im Fangspiel, seiner Feststeck-Uhr und den Befreiungsstößen, jeder Erwachsene mit seinem Auftrag, dazu die Runde der Kinder, die Auftragsplanung und die Lehrgeografie. Begrenzt – der Abschnitt nennt seinen Radius, seine Obergrenze und wie viele Bewohner weggelassen wurden.',
      overlayNote: 'jede in diesem Moment sichtbare Beschriftung und jedes Anzeigeelement, mit Text und Bildschirmrechteck – hier stehen die Anzeigeleiste und die Kartenbeschriftungen.',
      duplicateNote: 'Beschriftungen mit gleichem Text an überlappenden Stellen',
    },
  },

  benchmark: {
    title: 'Grafik-Benchmark',
    diagnosisTitle: 'Diagnose der Grafikstufen',
    diagnosisMedia: 'Testbilder und Clips herunterladen',
    diagnosisMediaFailed: 'Die Testbilder und Clips konnten nicht heruntergeladen werden.',
    diagnosisResult: 'Diagnosebericht zu den Grafikstufen',
    diagnosisCheckpoint: 'Gespeicherter Diagnosebericht zu den Grafikstufen',
    diagnosisNoCheckpoint: 'Es wurde kein gespeicherter Diagnosebericht zu den Grafikstufen gefunden.',
    diagnosisInterrupted: {
      text: 'Eine frühere Diagnose der Grafikstufen wurde unterbrochen.',
      resume: 'Fortsetzen',
      discard: 'Verwerfen',
      discardFailed: 'Die unterbrochene Diagnose ließ sich nicht verwerfen. Bitte versuche es noch einmal.',
    },
    diagnosisProbe: (name, index, count) => `Messung ${index}/${count}: ${name}`,
    diagnosisPreset: (preset) => `Grafikstufe: ${preset}`,
    diagnosisExpected: (time) => `Erwartete Laufzeit auf einem langsamen PC (Intel-Grafik der 8. Generation): etwa ${time}`,
    diagnosisPicker: {
      title: 'Diagnose der Grafikstufen',
      intro: 'Jede angehakte Grafikstufe läuft in dieser einen Diagnose mit, jede gegen ihre eigene Vergleichsmessung und in einem eigenen Berichtsabschnitt.',
      presets: { low: 'Niedrig', medium: 'Mittel', high: 'Hoch' },
      start: 'Diagnose starten',
      cancel: 'Abbrechen',
    },
    config: (name, index, count) => `Einstellung ${index}/${count}: ${name}`,
    warmup: 'Aufwärmdurchlauf (wird nicht gemessen)',
    phase: (name) => `Abschnitt: ${name}`,
    phases: {
      savannaStanding: 'Stehend in dichter Savanne',
      desertStanding: 'Stehend in leerer Wüste',
      savannaDriving: 'Fahrt durch die Savanne',
      settlementStanding: 'Stehend in der Hafenstadt Kairo',
      denseHerd: 'Stehend bei einer dichten Herde',
      streamingTraversal: 'Schnelle Fahrt über Streaming-Grenzen',
      firstPersonGlare: 'Ich-Perspektive in Kairo mit Blendung und Belichtung',
      heavyRain: 'Starkregen in einem Dorf',
      nightCampfire: 'Nächtliches Lagerfeuer im Dorf mit bewegten Figuren',
      grassFire: 'Steppenbrand in der Savanne',
      giza: 'Auf dem Plateau von Gizeh',
      spring: 'An einer Flussquelle',
      settlementWalking: 'Gehend durch die Hafenstadt Kairo',
    },
    diagnosisAnalysis: {
      causes: {
        'game-system': 'Spielsysteme', 'render-submit': 'Renderbefehle', 'gpu-pass': 'GPU-Durchlauf',
        'heap-gc': 'Speicherbereinigung', 'pipeline-compile': 'Pipeline-Übersetzung', 'frame-interval': 'Bildausgabe', unattributed: 'ohne Zuordnung',
      },
      rules: {
        'invalid-rerun': 'Ungültige Messung wiederholen', 'baseline-drift': 'Abweichung der Referenzmessungen',
        'noisy-repeat': 'Schwankendes Ergebnis wiederholen', 'promising-repeat': 'Zeiteinsparung bestätigen',
        'interaction-pair': 'Wechselwirkung prüfen', 'spike-detail': 'Langsame Bilder im Detail messen',
        'winner-second-route': 'Auf zweiter Strecke prüfen',
      },
      reasons: {
        'invalid-rerun': ([rowCause]) => rowCause === 'trigger-missed'
          ? 'Die Streckenbedingung wurde nicht erfüllt' : 'Die Messung war beim ersten Durchlauf ungültig',
        'baseline-drift': ([spread, share, base]) => `Referenzmessungen streuen um ${spread} (${share} % von ${base})`,
        'noisy-repeat': ([spread, share]) => `Die Durchläufe weichen um ${spread} (${share} %) ab`,
        'promising-repeat': ([saved, base, factor]) => `Spart ${saved} von ${base} · ${factor}× so viele Messbilder`,
        'interaction-pair': ([a, b]) => `2×2-Versuch mit den wirksamsten Einstellungen ${a} und ${b}`,
        'spike-detail': ([count, slow]) => `${count} Ruckler, ${slow} % langsame Bilder · Zeitmessung je System aktiv`,
        'winner-second-route': ([route, probe]) => `Beste Kombination aus ${route} (${probe})`,
      },
      none: 'keine',
      over: (share, line) => `${share} über ${line} ms`,
      budget: (phase, shares, hitches, causes, unattributed, overhead) =>
        `${phase} · Zeitbudgets · ${shares} · ${hitches} Ruckler/min · Ursachen langsamer Bilder: ${causes} · ${unattributed} ohne Zuordnung · Messaufwand ${overhead} ms/Bild`,
      hitches: (preset, count, unknown, neutral, visible) =>
        `${preset} · ${count} Ruckler untersucht (${unknown} ohne bekannte Abhilfe) · ${neutral} Abhilfen ohne Bildänderung · ${visible} sichtbare Änderungen brauchen Zustimmung`,
      readiness: (preset, firstUse, invalid) => `${preset} · ${firstUse} Erstaufwände separat erfasst · ${invalid} ungültige Messungen`,
      followUps: (preset, planned, measured, unmeasured) => `${preset} · Nachmessungen: ${planned} geplant (${measured} gemessen), ${unmeasured} offen`,
      followUp: (rule, route, probe, detail) => `  Nachmessung · ${rule} · ${route} / ${probe}${detail ? ` · ${detail}` : ''}`,
      unmeasured: (rule, route, probe, detail) => `  Ausstehend · ${rule} · ${route} / ${probe}${detail ? ` · ${detail}` : ''}`,
      budgetSpent: (minutes) => `Zeitbudget von ${minutes} min ausgeschöpft`,
      routeExcluded: 'Die zweite Strecke gehört nicht zu diesem Lauf',
      interaction: (route, pair, ms, additive) => `${route} · ${pair} · Wechselwirkung ${ms} ms (${additive ? 'additiv' : 'nicht additiv'})`,
      drift: (preset, reference, dimensions) => `${preset} · Messumgebung verändert: CPU-Referenz ${reference}${dimensions ? ', Größe der Zeichenfläche geändert' : ''}`,
      groups: (phase, frameMs, groups) => `${phase} · Basis ${frameMs} ms/Bild · Zeichenaufrufe und Dreiecke je Gruppe: ${groups}`,
      cpu: (phase, gameSystems, renderSubmit, systems) => `${phase} · CPU ms/Bild: Spielsysteme ${gameSystems}, Render-Übergabe ${renderSubmit} · je System: ${systems}`,
      gpu: (phase, passes) => `${phase} · GPU ms/Bild je Durchgang: ${passes}`,
      uploads: (phase, groups, sources) => `${phase} · Uploads je Bild nach Gruppe: ${groups} · größte Quellen: ${sources}`,
      uploadKinds: { 'instance-matrix': 'Instanzmatrizen', geometry: 'Geometrie' },
      uncovered: (phase, gc, compile, presentation, unattributed, hitches) =>
        `${phase} · Bildabstand ohne CPU- oder GPU-Arbeit, ms/Bild: Speicherbereinigung ${gc}, Pipeline-Übersetzung ${compile}, Warten auf Ausgabe ${presentation}, ohne Zuordnung ${unattributed} · Ruckler über 100 ms nach Ursache: ${hitches}`,
      gapCauses: (preset, causes) => `${preset} · jede Bildlücke über 100 ms nach Ursache: ${causes}`,
      gapCauseNames: { cpu: 'CPU-Arbeit', gpu: 'GPU-Arbeit', 'pipeline-compile': 'Pipeline-Übersetzung', presentation: 'Ausgabe oder Zeitplanung', indeterminate: 'unbestimmt' },
      cairoLevers: (route, baselineMs, levers) => `${route} · Kairo-Hebel nach gesparter Zeit gegen die Basis von ${baselineMs} ms: ${levers}`,
    },
    remaining: (time) => `Noch etwa ${time}`,
    abortHint: 'Esc bricht den Benchmark ab und stellt alle Einstellungen wieder her.',
    doneTitle: 'Benchmark abgeschlossen',
    abortedNote: 'Der Lauf wurde abgebrochen – der Bericht enthält nur die fertigen Einstellungen.',
    invalidNote: (reason) => `Der Lauf ist UNGÜLTIG und enthält keine Messwerte – ${reason}. Vor einer neuen Messung die Seite neu laden.`,
    headline: {
      gpu: 'Maßgeblich ist die GPU-Spalte: echte GPU-Zeiten vom Grafiktreiber, unabhängig von der Bildwiederholrate.',
      cpu: (reason) =>
        `Keine GPU-Zeiten verfügbar (${reason}), und die Bildzeiten sind durch die Bildwiederholrate gedeckelt. Nur die CPU-Spalte ist aussagekräftig – die Kosten der Grafikkarte selbst misst dieser Lauf nicht.`,
      wall: 'Maßgeblich ist die Bildzeit-Spalte: sie ist hier nicht durch die Bildwiederholrate gedeckelt und misst das ganze Bild.',
    },
    download: 'Bericht herunterladen',
    copy: 'Kopieren',
    copied: 'Benchmark-Bericht in die Zwischenablage kopiert.',
    close: 'Schließen',
    unavailable: 'Der Benchmark braucht die laufende 3D-Ansicht.',
    failed: (message) => `Benchmark abgebrochen: ${message}`,
    lowProfile: {
      title: 'Kostenrangliste auf Niedrig – wo als Nächstes kürzen:',
      dominatedBy: (list) => `Auf der niedrigen Grafikstufe dominiert das Bild: ${list}.`,
    },
  },

  toasts: {
    oceanBlocked: 'Der Ozean ist unpassierbar – ich kann den Kontinent nicht verlassen.',
    mountainNoRopeWarn: 'Ohne Seil wird der Aufstieg gefährlich – ein Fehltritt, und ich stürze. Langsam und vorsichtig!',
    penaltyJungle: 'Der Dschungel bremst mich – eine Machete im Gepäck bahnte den Weg.',
    penaltyWater: 'Kein Kanu – ich muss hinüberschwimmen, langsam und durchnässt.',
    penaltyCanoeLand: 'Das Kanu bremst mich an Land – für Landwege besser im Lager lassen.',
    valuableAlreadyShown: 'Dieses Dorf hat den Schatz bereits gesehen.',
    boughtFood: 'Eine Woche Proviant gekauft.',
    bought: (name) => `${name} gekauft.`,
    notEnoughMoney: 'Nicht genug Geld.',
    digNoShovel: 'Ohne Schaufel in der Hand kann ich nicht graben.',
    digInSettlement: 'Den Boden, auf dem Menschen leben, grabe ich nicht um.',
    digInWater: 'Im Wasser kann ich nicht graben.',
    formNoFit: 'Hier ist nichts, das diese Form aufnehmen würde.',
    formInSettlement: 'Ich presse sie draußen im Freien gegen Stein, nicht hier.',
    rifleReady: 'Sobald Gefahr droht, nehme ich das Gewehr von selbst an die Schulter.',
    rifleInSettlement: 'Hier will ich niemanden bedrohen.',
    ropeReady: 'Beim Aufstieg kommt das Seil von selbst zum Einsatz.',
    ropeInUse: 'Das Seil hält bereits mein Gewicht.',
    ropeInSettlement: 'Hier gibt es nichts zu erklettern.',
    macheteReady: 'Wo der Dschungel dicht wird, schwingt die Machete von selbst.',
    macheteInUse: 'Die Machete bahnt bereits den Weg.',
    macheteInSettlement: 'Unter Menschen schwinge ich keine Klinge.',
    canoeReady: 'An einem Fluss oder See wird das Kanu von selbst zu Wasser gelassen.',
    canoeInUse: 'Das Kanu trägt mich bereits.',
    canoeInSettlement: 'Hier ist kein Wasser, auf dem ich es zu Wasser lassen könnte.',
    canteenReady: 'Ich trinke aus der Feldflasche, wie der Durst es verlangt, und an frischem Wasser füllt sie sich von selbst.',
    valuableNobodyHere: 'Hier draußen ist niemand, dem ich ihn zeigen könnte.',
    valuableBazaar: 'Der Basar handelt damit – bewundern tut er ihn nicht.',
    valuableNobodyAtMonument: 'An diesen Steinen ist niemand, dem ich ihn zeigen könnte.',
    valuableIndifferent: 'Sie betrachten ihn ohne Interesse.',
    pocSolved: 'Dummy-Meldung: Das Rätsel dieses Proof of Concept ist gelöst.',
    drumsSending: 'Das Oberhaupt ruft seinen Trommler. Die Botschaft geht über das Dorf hinaus.',
    chiefStepsOut:
      'Das Oberhaupt tritt aus seiner Hütte und geht hinüber zu seinem Trommler – über die Trommeln wird es auf seine geheimnisvolle Art mit mir sprechen.',
    chiefCalledBack: 'Das Oberhaupt kehrt zu seinem Trommler zurück.',
    chiefNoMessage: 'Das Oberhaupt mustert mich und nickt. Es hat nichts über das Dorf hinauszusenden.',
    findNeedsChief: 'Hier nimmt es niemand entgegen. Es gehört dem Oberhaupt selbst in die Hände – dort, wo er im Freien steht.',
    journalDndOn: 'Tagebuch-Unterbrechungen aus – Einträge erscheinen still.',
    journalDndOff: 'Tagebuch-Unterbrechungen an – neue Einträge öffnen das Tagebuch.',
    graphicsLevel: {
      low: 'Grafik: Niedrig – sparsamste Effekte für die höchste Bildrate.',
      medium: 'Grafik: Mittel – die ausgewogene Voreinstellung.',
      high: 'Grafik: Hoch – die reichsten Effekte.',
    },
    debugLoadout: 'Debug: Volle Ausstattung – alles im Gepäck, Geld und Proviant randvoll, kerngesund.',
    debugCanoeOn: 'Debug: Kanu ins Gepäck genommen.',
    debugCanoeOff: 'Debug: Kanu abgelegt.',
    noMedicine: 'Ich habe keine Medizin mehr.',
    medicineNotNeeded: 'Weder Fieber noch Wunden – ich hebe die Medizin auf.',
    inventoryFull: 'Mein Gepäck ist voll – mehr kann ich nicht tragen.',
    discovered: (name) => `Entdeckt: ${name}. Die Geographische Gesellschaft wird diesen Bericht bezahlen.`,
    sold: (name, amount) => `${name} für ${amount} $ verkauft.`,
    soldForGifts: (name, count) => `${name} für ${count} ${count === 1 ? 'Gabe' : 'Gaben'} verkauft.`,
    notEnoughGifts: 'Nicht genug Gaben – hier zählt kein Geld.',
    bazaarRejected: (name) => `Der Händler winkt ab – mit ${name} wird hier nicht gehandelt.`,
    graveyardEmpty: 'Die gebleichten Knochen geben kein Elfenbein mehr her.',
    campPitched: 'Lager aufgeschlagen – ein X auf meiner Karte markiert die Stelle.',
    campNeedsFriend: 'Nur ein Ehrenfreund dieser Region darf seine Habe im Dorf zurücklassen.',
    positionReport: (coords, region) => `Nach meiner Rechnung: ${coords} – Region ${region}.`,
    stuckHint: (key) => `Festgeklemmt? ${key} befreit dich.`,
    unstuckFreed: 'Ich habe mich losgearbeitet und stehe wieder im Freien.',
    unstuckAlreadyFree: 'Mich hält hier nichts – der Boden unter meinen Stiefeln ist schon frei.',
    unstuckNoRoom: 'In Reichweite finde ich keinen freien Boden; hier muss ich mich Schritt für Schritt herausarbeiten.',
  },

  dialogs: {
    tradeGreeting: '„Willkommen, Reisender! Sieh dich um – beste Ware, ehrliche Preise."',
    tradeGreetingVillage: '„Sei gegrüßt, Fremder. Bei uns zählt kein Geld – biete Gaben, so handeln wir."',
    cash: 'Geld',
    giftsHeld: 'Gaben',
    priceGifts: (n) => `${n} ${n === 1 ? 'Gabe' : 'Gaben'}`,
    sellHeader: 'Ausrüstung verkaufen:',
    sell: 'Verkaufen',
    buy: 'Kaufen',
    leave: 'Verlassen (Esc)',
    foodItem: 'Proviant (1 Woche)',
    gift: (name) => `Gabe: ${name}`,
    stock: (n) => `Vorrat: ${n}`,
    bazaarGreeting: '„Schätze, Effendi! Zeig her, was die Wildnis hergab – oder nimm selbst ein Stück mit heim."',
    bazaarSell: 'Einen Fund anbieten:',
    bazaarBuy: 'Zum Verkauf:',
    offer: 'Anbieten',
    bid: (name, amount) => `Der Händler bietet ${amount} $ für ${name}.`,
    accept: 'Annehmen',
    decline: 'Ablehnen',
    agencyGreeting: '„Passagen in jeden Hafen des Kontinents – schnelle Schiffe, ehrliche Preise."',
    passage: (dest, days) => `Passage nach ${dest} (~${days} Tage)`,
    book: 'Buchen',
    campTitle: 'Lager',
    villageCampTitle: 'Dorflager',
    campHint: 'Was hier bleibt, macht das Gepäck leichter – doch ein unbewachtes Lager kann geplündert werden.',
    villageCampHint: 'Die Dorfbewohner hüten diese Habe wie ihre eigene. Was hier lagert, geht nie verloren.',
    campPack: 'In meinem Gepäck:',
    campContents: 'Hier gelagert:',
    campEmpty: 'Hier ist nichts gelagert.',
    campStore: 'Ablegen',
    campTake: 'Nehmen',
  },

  overlays: {
    title: 'Das Herz von Afrika',
    victoryText: (days) =>
      `Du hast das Grab des großen Königs gefunden und geborgen. Nach ${days} Tagen Reise durch Wüste und Wildnis ist die Expedition vollendet. Dein Name wird in einem Atemzug mit den großen Entdeckern genannt werden.`,
    remainsReport: (cause, days) =>
      `Eine Karawane hat die Überreste des Forschers gefunden – ein grausiger Anblick. Alles deutet darauf hin, dass ${cause}. Das Tagebuch, ${days} Tage voller Hoffnungen und Strapazen, endet hier.`,
    deathCauses: {
      starvation: 'der Hunger ihn zermürbte, bis er nicht mehr weiterkonnte',
      fever: 'das Fieber ihn fern jeder Hilfe verzehrte',
      dehydration: 'er unter der Wüstensonne verdurstete',
      sunblind: 'er sonnenblind im Kreis irrte, bis die Wüste ihn nahm',
      wounds: 'er seinen Wunden erlag',
      eaten: 'wilde Tiere ihn überwältigten – es blieb wenig zu begraben',
    },
    deadlineExpired: (days) =>
      `Die Geduld der Geldgeber ist erschöpft: Nach ${days} Tagen ohne das Grab wird die Expedition zurückgerufen. Das Herz von Afrika behält sein Geheimnis.`,
    successor: 'Ein Nachfolger übernimmt',
    newExpedition: 'Neue Expedition',
    checkpointFound: 'Ein früherer Spielstand (Checkpoint der letzten Hafenstadt) wurde gefunden.',
    loadCheckpoint: 'Checkpoint laden',
  },

  debug: {
    title: 'Debug-Menü (F1)',
    filter: 'Filter',
    filterHint: 'eingrenzen …',
    filterEmpty: 'Kein Regler passt.',
    groups: {
      movement: 'Bewegung und Steuerung',
      travel: 'Zeit und Reise',
      survival: 'Gesundheit, Wasser und Vorräte',
      wildlife: 'Tierwelt und ihre Dramen',
      settlement: 'Siedlungsleben',
      weather: 'Wetter und Jahreszeit',
      economy: 'Wirtschaft und Handel',
      events: 'Zufallsereignisse und Auslöser',
      graphics: 'Grafik und Ton',
      jump: 'Sprungziele',
      tools: 'Werkzeuge',
    },
    renderer: 'Renderer',
    language: 'Sprache',
    travelSpeed: 'Tempo außerorts',
    walkSpeed: 'Tempo innerorts',
    strafeFactor: 'Seitwärts/Rückwärts-Faktor',
    walkerUnstuck: 'Bewohner-Entklemmung (s)',
    placeCollisionFactor: 'Siedlungs-Kollision (Anteil Betretenradius)',
    startupFreezeBudget: 'Ladebild-Stillstand-Budget (ms)',
    enterStallBudget: 'Siedlungseintritt-Stillstand-Budget (ms)',
    labelOverlayMax: 'Namensschilder (max.)',
    mouseSensitivity: 'Maus-Empfindlichkeit (Ego-Sicht)',
    lookPitchLimit: 'Blickgrenze hoch/runter (°)',
    unstuckStallDistance: 'Festhängen: Fortschrittsschwelle (m)',
    unstuckStallSeconds: 'Festhängen: Hinweis nach (s)',
    unstuckSearchRadius: 'Befreien: Suchradius (m)',
    unstuckSearchStep: 'Befreien: Suchschritt (m)',
    invertLook: 'Mausblick invertieren',
    labelModifier: 'Haltetaste für Namensschilder',
    labelModifierCtrl: 'Strg (nur im Vollbild gefahrlos)',
    labelModifierShift: 'Umschalt (keine Browser-Kürzel)',
    labelModifierAlt: 'Alt (Fokus springt beim Loslassen ins Browser-Menü)',
    ambienceVolume: 'Ambiente-Lautstärke',
    footstepVolume: 'Schritt-Lautstärke',
    ambientVolume: 'Übrige Ambiente-Lautstärke',
    birdsongVolume: 'Vogelgezwitscher-Lautstärke',
    mortarVolume: 'Mörser-Lautstärke',
    goatVolume: 'Ziegen-Lautstärke',
    fireVolume: 'Feuerknistern-Lautstärke',
    speechVolume: 'Dorfsprache-Lautstärke',
    drumBedEnabled: 'Ambient-Trommelbett (Debug-Probe)',
    drumBedStep: 'Trommelbett: Schrittlänge (s)',
    drumBedPhraseBars: 'Trommelbett: Takte pro Phrase',
    drumBedGapMin: 'Trommelbett: Phrasenpause min. (s)',
    drumBedGapMax: 'Trommelbett: Phrasenpause max. (s)',
    drumBedTempoSpread: 'Trommelbett: Dorf-Tempostreuung',
    drumBedPitchSpread: 'Trommelbett: Dorf-Tonhöhenstreuung',
    drumBedPitchStart: 'Trommelbett: Anschlagton (Hz)',
    drumBedPitchEnd: 'Trommelbett: Körperton (Hz)',
    drumBedHitSeconds: 'Trommelbett: Schlaglänge (s)',
    drumBedAccentShift: 'Trommelbett: wandernde Akzentstärke',
    drumBedThinAfter: 'Trommelbett: voll ausgedünnt nach (s)',
    drumBedThinFactor: 'Trommelbett: Faktor der ausgedünnten Pause',
    drumBedVillageGain: 'Trommelbett: Lautstärke im Dorf',
    drumBedNearbyGain: 'Trommelbett: Lautstärke in Dorfnähe',
    surfNearRadius: 'Brandung voll bis (°)',
    surfCutoff: 'Brandung still ab (°)',
    speechSyllable: 'Sprache: Silbenlänge (s)',
    speechPhrasePause: 'Sprache: Pause zwischen Wörtern (s)',
    speechHearingRadius: 'Sprache: Hörweite',
    talkReach: 'Sprechen: Reichweite',
    callReach: 'Rufen: Reichweite',
    talkLoudness: 'Sprechen: Lautstärke',
    callLoudness: 'Rufen: Lautstärke',
    callFalloff: 'Rufen: Abfallschärfe',
    speechInstructionHold: 'Sprache: Pause, bis ein Auftrag ausgeführt wird (s)',
    speechConsequence: 'Sprache: sichtbare Folge (s)',
    speechHold: 'Sprache: maximaler Aufschub (s)',
    speechHearingFalloff: 'Sprechen: Abfallschärfe',
    speechLabelSeconds: 'Sprache: Notiz über dem Kopf (s)',
    speechPitch: 'Erwachsene: tiefer Sprachton (Hz)',
    speechChildPitch: 'Kinder: tiefer Sprachton (Hz)',
    speechStereoWidth: 'Sprache: Stereobreite (0 = Mono)',
    speechPitchInterval: 'Beide Altersgruppen: hoher Ton über tiefem (×)',
    speechLabelHeadroom: 'Sprache: Abstand über dem Kopf (px)',
    speechConceptLabels: 'Sprache: Begriffe statt Silben zeigen',
    tagChildCount: 'Fangen: Zahl der Kinder',
    tagSprintSpeed: 'Fangen: Sprint des Fängers (m/s)',
    tagRunnerBoost: 'Fangen: Tempofaktor der Fliehenden',
    tagTrotFactor: 'Fangen: Trab (Anteil am Sprint)',
    tagRecoverFactor: 'Fangen: Erholungstempo (Anteil)',
    tagFloorFactor: 'Fangen: langsamstes Tempo (Anteil)',
    tagDrain: 'Fangen: Kraftverbrauch pro Sekunde',
    tagRecover: 'Fangen: Kraftgewinn pro Sekunde',
    tagBreakOff: 'Fangen: abbrechen unter Kraftstand',
    tagResume: 'Fangen: wieder loslaufen ab Kraftstand',
    tagPressure: 'Fangen: Fliehende sprinten ab Abstand',
    tagReach: 'Fangen: Fänger drückt ab Abstand',
    tagCommit: 'Fangen: letzter Zugriff ab Abstand',
    tagCatch: 'Fangen: Fangabstand',
    tagSwitchMargin: 'Fangen: Wechselschwelle zum Ziel',
    tagImmunity: 'Fangen: Schonfrist nach dem Fang (s)',
    tagResolveCap: 'Fangen: Aufgabegrenze je Fänger (s)',
    tagIdle: 'Fangen: Pause zwischen Runden (s)',
    tagTrendTau: 'Fangen: Glättung des Abstandstrends (s)',
    tagTrendEnter: 'Fangen: Spurt beginnen unter Trend',
    tagTrendLeave: 'Fangen: Spurt beenden über Trend',
    tagVariation: 'Fangen: Streuung je Kind',
    tagUnstuck: 'Fangen: Entklemm-Fenster Kind (s)',
    tagEdge: 'Fangen: Kind umgeht Hindernis einseitig (s)',
    tagSilence: 'Fangen: Alarm, wenn niemand spielt (s)',
    tagLean: 'Fangen: Vorlage beim Sprint (rad)',
    tagTurnRate: 'Fangen: Drehgeschwindigkeit (rad/s)',
    tagCaughtPause: 'Fangen: Gefangenes Kind steht (s)',
    tagCaughtSlumpLean: 'Fangen/Uferspiel: Vorlage des gefangenen Kindes (rad)',
    tagCaughtSlumpArmRoll: 'Fangen/Uferspiel: Armabspreizung des gefangenen Kindes (rad)',
    tagGazeTurn: 'Fangen: Blickwendung des Fängers, Grenze (rad)',
    tagCrySeconds: 'Fangen: Länge des Fangrufs (s)',
    tagCryPitchSpread: 'Fangen: Tonhöhenstreuung des Fangrufs (±)',
    tagCryReach: 'Fangen: Reichweite des Fangrufs (m)',
    tagCryGain: 'Fangen: Lautstärke des Fangrufs',
    bankCatch: 'Uferspiel: Fangabstand (m)',
    tagPlayRadius: 'Fangen: Radius des Spielplatzes',
    bankVisitOpensAtBank: 'Uferspiel: ein Besuch beginnt an den Felsen',
    bankRoam: 'Uferspiel: Streifzug dauert (s)',
    bankRoamSpread: 'Uferspiel: Streuung des Streifzugs',
    bankGather: 'Uferspiel: Lauf zum Ufer, Notbremse (s)',
    bankRun: 'Uferspiel: ein Lauf, Notbremse (s)',
    bankTapPause: 'Uferspiel: Pause beim Antippen (s)',
    bankRegroup: 'Uferspiel: Seitenwechsel, Notbremse (s)',
    bankPart: 'Uferspiel: Heimweg dauert (s)',
    bankEndPause: 'Uferspiel: Gefangene stehen am Ende noch (s)',
    bankReach: 'Uferspiel: Felsen berührt ab (m)',
    bankStandOff: 'Uferspiel: Abstand des Warteplatzes (m)',
    bankSpacing: 'Uferspiel: Abstand der Warteplätze (m)',
    bankLaneSpacing: 'Uferspiel: Abstand der Laufbahnen (m)',
    bankDodgeDistance: 'Uferspiel: Ausweichen ab Abstand (m)',
    bankDodgeReach: 'Uferspiel: Weite des Ausweichbogens (m)',
    bankRoamTurn: 'Uferspiel: Drift der Streifzugsrichtung (rad/s)',
    bankRoamGoal: 'Uferspiel: Ziel beim Streifzug aufgeben nach (s)',
    bankRoamGuard: 'Uferspiel: Fels-Nachweis hält den Zyklus höchstens (s)',
    bankWalkPace: 'Uferspiel: Gehtempo (m/s)',
    bankStrangerBerth: 'Uferspiel: Zusatzabstand zum Fremden (m)',
    bankUtteranceGap: 'Uferspiel: Pause zwischen Rufen (s)',
    bankSilence: 'Uferspiel: Alarm, wenn niemand spricht (s)',
    adultErrandInterval: 'Erwachsene: Sekunden zwischen Aufträgen',
    adultErrandSpread: 'Erwachsene: Streuung dieses Abstands',
    adultErrandDwell: 'Erwachsene: Aufenthalt am Ziel (s)',
    adultErrandDig: 'Erwachsene: Graben dauert (s)',
    adultErrandLife: 'Erwachsene: Auftrag bricht ab nach (s)',
    adultErrandStall: 'Erwachsene: Auftrag ohne Fortschritt freigeben nach (s)',
    adultErrandPace: 'Erwachsene: Tempo beim Auftrag (m/s)',
    adultErrandCount: 'Erwachsene: Dorfbewohner mit Auftrag',
    separationRadius: 'Bewohner: Körperradius',
    separationSlop: 'Bewohner: geduldete Überschneidung (m)',
    separationStiffness: 'Bewohner: Stärke der Trennung',
    separationSpeed: 'Bewohner: Schubgeschwindigkeit (m/s)',
    separationWedge: 'Bewohner: Befreiung aus Klemme nach (s)',
    separationPasses: 'Bewohner: Trenndurchgänge pro Bild',
    noticeRadius: 'Blick: Bemerkradius (m)',
    noticeGlance: 'Blick: Dauer (s)',
    noticeChildFactor: 'Blick: Dauerfaktor Kinder',
    noticeCooldown: 'Blick: Pause je Bewohner (s)',
    noticeMaxAtOnce: 'Blick: höchstens gleichzeitig',
    noticeGoatStep: 'Blick: Ausweichschritt Ziege (m)',
    noticeGoatSeconds: 'Blick: Ausweichzeit Ziege (s)',
    noticeWalkerSpeed: 'Blick: schnellste Bewegung, die noch blickt (m/s)',
    foodPerDay: 'Nahrungsverbrauch/Tag (0 = ewig)',
    canteenDrain: 'Wasserverbrauch/Tag (Land)',
    canteenDesertDrain: 'Wasserverbrauch/Tag (Wüste)',
    canteenCapacity: 'Kapazität der Trinkflasche',
    woundHealLight: 'Leichte Wunde heilt (Tage)',
    woundHealSevere: 'Schwere Wunde bessert sich (Tage)',
    daysPerUnit: 'Tage pro Wegeinheit',
    canoeSpeedup: 'Kanu-Tempofaktor (Wasser)',
    junglePenalty: 'Malusfaktor Dschungel (ohne Machete)',
    riverWidthFactor: 'Flussbreiten-Faktor (greift nach Neuladen)',
    riverMouthSlackDeg: 'Mündungs-Stillwasser in Grad (greift nach Neuladen)',
    springRadius: 'Quellen-Radius (greift nach Neuladen)',
    springDomeHeight: 'Höhe der Quellkuppe (greift nach Neuladen)',
    springBubbleAmplitude: 'Sprudelstärke der Quelle',
    springGlow: 'Leuchten der Quellmitte',
    drownSeconds: 'Ertrinken: Sekunden in starker Strömung',
    wetFlowFactor: 'Ertrinken: Strömungsfaktor Regenzeit',
    floodFlowScale: 'Ertrinken: Strömungsskala Hochwasser',
    floodSweepChance: 'Ertrinken: Hochwasser reißt querendes Kalb mit (pro Sekunde)',
    stragglerLameChance: 'Nachzügler: Lahmheitschance nach überlebter Jagd',
    stragglerSpeedFactor: 'Nachzügler: Tempofaktor des lahmen Jungtiers',
    stragglerHealSeconds: 'Nachzügler: Sekunden bis das Lahmen heilt',
    vigilPredatorDelay: 'Totenwache: Sekunden bis ein Räuber kommt',
    vultureClusterRadius: 'Geier: Radius einer Kadavergruppe',
    rescueBurst: 'Rettungs-Sprint der Elterntiere (Faktor)',
    calfFraction: 'Jungtier-Anteil je Herde',
    calfFollowRadius: 'Jungtier-Leine (Radius)',
    calfGambolRange: 'Jungtier-Spielradius',
    calfGambolBout: 'Jungtier-Spielphase (s)',
    crocStrikeRadius: 'Krokodil: Angriffsradius am Ufer',
    crocAmbushBankBand: 'Krokodil: Hinterhalt-Uferband',
    crocMouthOffset: 'Krokodil: Maul-Ankerabstand',
    juvenilePreyBias: 'Bevorzugung von Jungtieren als Beute',
    juvenileDrinkCrocBias: 'Krokodil: Vorzug trinkender Jungtiere',
    midChannelCalfCrocWeight: 'Krokodil: Vorzug schwimmender Jungtiere in der Flussmitte',
    calfAdoptionRadius: 'Adoptionsradius für Waisen',
    calfEscapeSeconds: 'Fluchtdauer des befreiten Jungtiers (s)',
    calfReunionSeconds: 'Trennungsfenster des Jungtiers (s)',
    calfMourningSeconds: 'Trauerfenster des Waisenjungtiers (s)',
    fightDispositionRate: 'Kampf: Grundrate der Kampflust',
    fightDispositionInterval: 'Kampf: Abstand der Kampflust-Prüfung (s)',
    fightSeekRadius: 'Kampf: Suchradius für den Gegner',
    fightContactRadius: 'Kampf: Kontaktradius',
    fightDriveOffDistance: 'Kampf: Vertreibungsdistanz',
    fightApproachSeconds: 'Kampf: Frist für den Anlauf (s)',
    fightClashSeconds: 'Kampf: Dauer des Zusammenstoßes (s)',
    fightClashIntensity: 'Kampf: Intensität der Kampfpose',
    fightApproachBurst: 'Kampf: Tempofaktor des Anlaufs',
    fightQuarryFleeFactor: 'Kampf: Fluchttempo des Verfolgten',
    fightLethalityScale: 'Kampf: Skalierung der Tödlichkeit',
    fightCooldownSeconds: 'Kampf: Abklingzeit nach einem Kampf (s)',
    elderFraction: 'Greise Tiere: Anteil der Herdenadulten',
    elderSpeedFactor: 'Greise Tiere: Tempofaktor',
    elderDeathRate: 'Greise Tiere: natürliche Tode pro Minute',
    elderDyingSeconds: 'Greise Tiere: Dauer des Sterbens (s)',
    birdTakeoffTrigger: 'Vögel: Auffliegdistanz',
    birdRunningTakeoff: 'Vögel: Anlauf des Flamingos beim Auffliegen (s)',
    birdGroundCatchReach: 'Vögel: Fangreichweite eines Bodenjägers',
    aerialHuntRate: 'Greifvögel: Jagden pro Minute',
    stoopHighY: 'Greifvögel: hohes Band des Sturzflugs',
    stoopLowY: 'Greifvögel: niedriges Band des Sturzflugs',
    stoopDiveSpeed: 'Greifvögel: Tempo des Sturzflugs',
    stoopCatchChance: 'Greifvögel: Fangchance im Sturzflug',
    aerialChaseSpeed: 'Greifvögel: Tempo der Verfolgung',
    aerialChaseCatchChance: 'Greifvögel: Fangchance in der Verfolgung',
    benchmarkStart: 'Render-Benchmark starten',
    crocDragSpeed: 'Krokodil: Tempo beim Ins-Wasser-Ziehen',
    crocDragSeconds: 'Krokodil: Zieh-Deadline (s)',
    crocGripSeconds: 'Krokodil: Griff-Deadline (s)',
    crocDriveOffRest: 'Krokodil: Ruhe nach Vertreiben (s)',
    crocEstuaryReach: 'Krokodil: Ästuar-Reichweite vor einer Mündung (°)',
    huntLeaveOvertime: 'Jagd: Abzugs-Überzeit (s)',
    waterCrossMax: 'Wasser-Querung: max. Breite',
    waterCrossChance: 'Wasser-Querung: Chance',
    seasonStrength: 'Stärke des Saisonwetters',
    wetGroundStrength: 'Stärke des nassen Bodens',
    fireShelteredRainDamp: 'Feuer: Regendämpfung unter Dach',
    fireOpenRainDamp: 'Feuer: Regendämpfung im Freien',
    fireIndoorRainThreshold: 'Feuer: Regen, ab dem es ins Haus geht',
    fireHearthClearance: 'Feuer: Abstand um die Feuerstelle (m, nächster Besuch)',
    fireSmokeDrift: 'Feuerrauch: Neigung je Meter Höhe',
    fireSmokeOpacity: 'Feuerrauch: Deckkraft',
    walkerDustDryBelow: 'Staub beim Gehen: steigt unter Bodennässe',
    walkerDustOpacity: 'Staub beim Gehen: Deckkraft',
    sunHour: 'Sonne: Ortszeit (Stunde)',
    sunShadowFloor: 'Sonne: Mindesthöhe Schattenlicht (°)',
    sunDirection: 'Sonnenhöhe / Azimut',
    exposureMin: 'Augenadaption: min. Belichtung',
    exposureMax: 'Augenadaption: max. Belichtung',
    exposureKey: 'Augenadaption: Bezugsleuchtdichte',
    exposureCompensation: 'Augenadaption: Stärke (0-1)',
    exposureToBright: 'Augenadaption: an Helligkeit (s)',
    exposureToDark: 'Augenadaption: an Dunkelheit (s)',
    glareStar: 'Sonnenblendung: Sternstärke',
    glareStarLength: 'Sonnenblendung: Strahllänge',
    glareGhosts: 'Sonnenblendung: Linsenreflexe',
    edgeBandWidth: 'Ortsrand: Breite (m)',
    edgeBandWander: 'Ortsrand: Mäander (m)',
    edgeBandStrength: 'Ortsrand: Stärke',
    bankWadeDepth: 'Flussufer: Tiefe zum Waten (m)',
    horizonSight: 'Horizontnachbarn: Sichtweite (°)',
    horizonSize: 'Horizontnachbarn: scheinbare Größe',
    bloodStainSize: 'Blutfleck: Größe',
    bloodStainIrregularity: 'Blutfleck: ausgefranster Rand',
    grassFireDrawn: 'Grasbrand: gezeichnet',
    grassFireSpeed: 'Grasbrand: Tempo der Feuerfront',
    grassFireWidth: 'Grasbrand: größte halbe Breite',
    grassFireScarDarkness: 'Grasbrand: Dunkelheit der Brandnarbe',
    season: 'Jahreszeit (Wetter)',
    seasonAuto: 'Nach dem Kalender',
    seasonDry: 'Trockenzeit',
    seasonMid: 'Übergang',
    seasonWet: 'Regenzeit',
    mountainPenalty: 'Malusfaktor Gebirge (ohne Seil)',
    foodUnitDays: 'Proviant pro Nahrungseinheit (Tage)',
    oceanSwimMargin: 'Schwimmbares Küstenband (°)',
    digRadius: 'Grabe-Radius',
    randomEvents: 'Zufallsereignisse',
    triggerEvent: 'Ereignis auslösen:',
    eventNames: {
      lionAttack: 'Löwenangriff', cheetahAttack: 'Gepardenangriff', leopardAttack: 'Leopardenangriff',
      hyenaAttack: 'Hyänenangriff', snakeBite: 'Schlangenbiss',
      robberAttack: 'Räuber', crocodileAttack: 'Krokodil', fever: 'Fieber',
      sunblindness: 'Sonnenblindheit', sandstorm: 'Sandsturm', waterfallSweep: 'Über die Fälle gerissen',
      findRemains: 'Überreste finden',
    },
    stageEvent: 'Ereignis inszenieren:',
    stageGroups: {
      wildlife: 'Tierdramen',
      random: 'Zufallsereignisse',
      hazards: 'Gefahren der Reise',
    },
    dramaNames: {
      calfDrowning: 'Jungtier ins Wasser geraten',
      calfMired: 'Jungtier im Uferschlamm',
      crocodileAmbush: 'Krokodilangriff',
      elephantMourning: 'Elefanten trauern um ein Herdentier',
      elephantTrample: 'Elefant trampelt ein Tier nieder',
      grassFire: 'Steppenbrand',
      huntCalf: 'Raubtier jagt ein Jungtier',
      huntGeneric: 'Raubtier jagt einen Grasfresser',
      intraspeciesFight: 'Zwei Artgenossen kämpfen',
      lionCubDefence: 'Hyäne am Löwenjungen',
      vultureFlock: 'Geier über einem Kadaver',
    },
    hazardNames: {
      mountainFall: 'Sturz beim Klettern',
    },
    stageFailures: {
      noScene: 'Nur unterwegs auf Reisen – hier gibt es keine Tierwelt.',
      noSavanna: 'Keine Savanne in der Nähe – begib dich ins offene Grasland.',
      noWater: 'Kein Wasser in der Nähe – geh näher an einen Fluss oder See.',
      noPrey: 'Kein geeignetes Tier in der Nähe – reise weiter, bis Wild in Sicht ist.',
      noCalf: 'Kein Jungtier in der Nähe – reise weiter, bis eine Herde mit Nachwuchs in Sicht ist.',
      noCub: 'Kein Löwenjunges in der Nähe – Löwinnen ziehen ihre Jungen in der Savanne auf.',
      noElephant: 'Keine Elefantenherde in der Nähe.',
      noFightPair: 'Keine zwei Rivalen einer Art in der Nähe – reise weiter, bis eine Herde in Sicht ist.',
    },
    showHidden: 'Versteckte Objekte anzeigen',
    fpsCounter: 'FPS-Anzeige',
    traa: 'TRAA (zeitliche Kantenglättung)',
    ssao: 'SSAO (Umgebungsverdeckung)',
    shadowMapHalf: 'Schatten in halber Auflösung',
    shadows: 'Sonnenschatten',
    detailLevel: 'Grafikdetails (F9)',
    detailLow: 'Niedrig',
    detailMedium: 'Mittel',
    detailHigh: 'Hoch',
    fireShadows: 'Lagerfeuer-Schatten',
    flatGround: 'Flacher Boden (Debug)',
    foliageCollapse: 'Trockenzeit-Laubkollaps (Debug)',
    health: 'Gesundheit',
    wheelZoom: 'Weiter rauszoomen erlauben (Vogelperspektive)',
    journalDnd: 'Nicht durch Tagebuch unterbrechen (F2)',
    cash: 'Kontostand ($)',
    foodDays: 'Nahrung (Tage)',
    jumpTo: 'Springe zu:',
    jumpGroups: {
      ports: 'Häfen',
      villages: 'Dörfer',
      monuments: 'Monumente',
      mountains: 'Berge',
      waterfalls: 'Wasserfälle',
      lakes: 'Seen',
      cultural: 'Kulturelle Landmarken',
      natural: 'Naturstätten',
      other: 'Sonstiges',
    },
    choose: 'auswählen …',
    grave: 'Grab',
    addEquipment: 'Ausrüstung hinzufügen:',
    addGift: 'Gabe hinzufügen:',
    addTreasure: 'Schatz hinzufügen:',
    giftsTotal: 'Gaben (Anzahl)',
    inventoryCapacity: 'Inventar-Kapazität',
  },

  journal: {
    titles: {
      departure: 'Aufbruch',
      region: (p: TextParams) => `Region: ${de.regions[p.region as keyof typeof de.regions]}`,
      arrival: (p: TextParams) => `Ankunft in ${PLACES[p.place as string]}`,
      portReturn: (p: TextParams) => `${PLACES[p.place as string]} – noch einmal`,
      village: (p: TextParams) => PLACES[p.place as string],
      villageReturn: (p: TextParams) => `Wieder in ${PLACES[p.place as string]}`,
      monument: (p: TextParams) => PLACES[p.place as string],
      monumentReturn: (p: TextParams) => `${PLACES[p.place as string]} – noch einmal`,
      chiefWalk: 'Das Oberhaupt geht voraus',
      drumMessage: 'Die Trommeln sprechen',
      drumAnswer: "Die Trommeln antworten",
      rockArtefact: 'Am Fuß des großen Felsens',
      artefactGiven: 'In die Hände des Oberhaupts',
      mouldFitted: 'Der Ton findet seinen Felsen',
      victory: 'Das Herz von Afrika',
      foodLow: 'Proviant knapp',
      foodOut: 'Proviant aufgebraucht',
      dehydration: 'Durst',
      recovery: 'Genesung',
      healthPoor: 'Am Ende meiner Kräfte',
      attack: 'Angriff!',
      robbery: 'Räuber',
      fever: 'Fieber',
      sunblind: 'Von der Sonne geblendet',
      sandstorm: 'Sandsturm',
      sweptAway: 'Fortgerissen',
      mountainClimb: 'Ohne Seil ins Gebirge',
      penaltyJungle: 'Kampf durch den Dschungel',
      penaltyWater: 'Ins Wasser',
      penaltyCanoeLand: 'Das Kanu an Land',
      dangerUnarmed: 'Wildnis ohne Gewehr',
      dangerDesert: 'Die Glut der Wüste',
      dangerWater: 'Lauernde Krokodile',
      dangerWetland: 'Fieberdunst im Dickicht',
      mountainFall: 'Ein Sturz',
      landmarkDiscovered: (p: TextParams) => {
        const name = de.landmarks[p.landmark as keyof typeof de.landmarks]
        const titles: Record<string, string> = {
          mountain: `${name} in Sicht`,
          falls: `Tosendes Wasser: ${name}`,
          lake: `Ein Binnenmeer: ${name}`,
          grave: 'Wo die Elefanten sterben',
          pyramids: `Die ${name}`,
          'giza-pyramids': `Die großen ${name}`,
          'rock-temples': `Die Felsentempel von ${name}`,
          'stone-city': `Die Steinmauern von ${name}`,
          'rock-churches': `Die Felsenkirchen von ${name}`,
          'coastal-ruins': `Die Ruinen von ${name}`,
          stelae: `Die Stelen von ${name}`,
          castles: `Die Burgen von ${name}`,
          'cliff-dwellings': `Die Felswand von ${name}`,
          crater: `Der grüne Kessel: ${name}`,
          volcano: `Der rauchende Berg: ${name}`,
          delta: `Im Sand verlorene Wasser: ${name}`,
          wetland: `Der große Sumpf: ${name}`,
        }
        return titles[p.kind as string] ?? `${name} in Sicht`
      },
      discovery: 'Ein düsterer Fund',
      deadline1: 'Ein Brief der Geldgeber',
      deadline2: 'Die letzte Warnung',
      successor: 'Eine neue Hand',
      treasure: (p: TextParams) => {
        const name = p.treasure ? de.treasures[p.treasure as keyof typeof de.treasures] : undefined
        return name ? `${name} aus der Erde` : 'Elfenbein zwischen den Knochen'
      },
      bounty: 'Der Lohn der Entdeckungen',
      ferry: 'Passage übers Meer',
      valuableReaction: 'Der Schatz in meiner Hand',
      rescue: 'Von den Dorfbewohnern gerettet',
      friendSupplies: 'Gäste der Region',
      campLooted: 'Das geplünderte Lager',
    },
    start:
      'Kairo, im Januar 1890. [excited]Heute beginnt meine Expedition.[/excited] Mit 250 Dollar in der Tasche, einem Bündel Tauschgaben und mehr Hoffnung als Verstand will ich das Herz von Afrika finden – [awe]das sagenumwobene Grab des großen Königs.[/awe] [breath][somber]Möge das Glück mit mir sein.[/somber]',
    regionEntry: (p: TextParams) => {
      const texts: Record<string, string> = {
        north:
          '[awe]Die Wüste![pause] Ein Meer aus Sand und Licht, so weit das Auge reicht.[/awe] Die Hitze flimmert über den Dünen, und doch spüre ich eine seltsame Erhabenheit. [pause]Man sagt, die Völker des Nordens lesen die Richtung im Ursprung des Windes. [somber]Ich muss ihre Worte erst verstehen lernen.[/somber]',
        west:
          'Endlose Savanne, [awe]golden im Abendlicht.[/awe] Schirmakazien stehen wie Wächter in der Weite, und in der Ferne wandern Herden. [excited]Der Westen empfängt mich mit einem Gefühl von Freiheit[/excited] – und der Ahnung, dass hier andere Worte für die Himmelsrichtungen gelten.',
        central:
          '[fear]Der Dschungel hat mich verschluckt.[/fear] Grünes Dämmerlicht, das Kreischen der Vögel, feuchte Luft, die sich wie ein nasses Tuch auf die Brust legt. [weary]Ohne Machete komme ich hier kaum einen Schritt voran.[/weary] [breath][somber]Alles ist Leben,[pause] und alles ist Gefahr.[/somber]',
        east:
          'Berge und Seen, so klar, dass sich der Himmel darin spiegelt. [awe]Im Osten ragen schneebedeckte Gipfel über die Wolken –[pause] welch ein Anblick mitten in Afrika![/awe] Die Völker hier messen die Welt an Orten, die sie [emph]„Odabi"[/emph] nennen.',
        south:
          'Das Hochplateau des Südens. [pause]Kühle, klare Luft nach all der Hitze, weites Grasland unter einem gewaltigen Himmel. Die Menschen hier, so heißt es, sprechen von Jahreszeiten, wenn sie Richtungen meinen. [pause][awe]Was für ein wunderliches Land.[/awe]',
      }
      return texts[p.region as string]
    },
    portArrival: (p: TextParams) =>
      `Ich habe ${PLACES[p.place as string]} erreicht. [excited]Der Lärm des Hafens, die Rufe der Händler, der Geruch von Salz und Gewürzen[/excited] – hier kann ich Vorräte auffrischen und Kräfte sammeln. [pause]Meine Aufzeichnungen habe ich in Sicherheit gebracht. [mute](Checkpoint gespeichert)[/mute]`,
    // The first entry into a port (point 394): what the traveller actually sees
    // on arriving at THAT city in ~1890 – Khartoum a ruin opposite the Khalifa's
    // Omdurman, Timbuktu a mud town in the sand, Boma a bolted-together station.
    // Berbera reads its documented fair season (docs/peoples-1890.md §4.0.2).
    portFirstVisit: (p: TextParams) => {
      const name = PLACES[p.place as string]
      const texts: Record<string, string> = {
        cairo: `Die Tore von Kairo, und ihr Lärm. [excited]Eseljungen, die um eine Fuhre schreien, Dragomane, die sich in einem halben Dutzend Sprachen anbieten, und die überdachten Gassen des Muski so eng, dass zwei beladene Kamele die ganze Straße verstopfen.[/excited] [awe]Über den Dächern stehen die Minarette der Zitadelle, dahinter ein brauner Strich Wüste, wo die Pyramiden liegen.[/awe] [somber]In den Ezbekiyeh-Gärten trinken englische Offiziere ihren Kaffee, als gehörte ihnen das Land.[/somber]`,
        tangier: `[awe]Tanger ist weiß – ein Haufen gekalkter Würfel, der den Hang hinaufklettert, darüber die Kasbah und die Flagge des Sultans.[/awe] Einen Kai gibt es nicht: Der Dampfer ankerte draußen in der Bucht, maurische Bootsleute ruderten uns durch die Dünung und trugen uns die letzten Schritte auf den Schultern an Land. [pause]Vor den Mauern breitet sich der große Markt über den Hügel, Getreide und Holzkohle und Landvolk aus dem Rif. [somber]Die Konsulate des halben Europa belauern einander in einer einzigen Straße; noch gehört Marokko dem Sultan, und alle hier warten ab.[/somber]`,
        khartoum: `[somber]Khartum ist eine Ruine.[/somber] Seit die Stadt fiel und Gordon auf der Palasttreppe starb, schafft man ihre Ziegel über das Wasser, um daraus Omdurman zu bauen, die Stadt des Khalifa; wo die Konsulate standen, steht Gras in den Straßen. [pause][awe]Unterhalb der Landspitze treffen sich die beiden Nile – der Blaue dunkel und reißend gegen den blassen Weißen –, und der ganze Verkehr des Sudan setzt an der Fähre über.[/awe] [fear]Man duldet mich hier. Mehr ist meine Stellung nicht.[/fear]`,
        'st-louis': `[awe]St. Louis liegt auf seiner langen Insel in der Flussmündung, und es ist das Französischste, was ich in Afrika gefunden habe:[pause] zweistöckige Häuser mit eisernen Balkonen, mit dem Lineal gezogene Straßen, die Trikolore über dem Sitz des Gouverneurs.[/awe] Eine Schiffbrücke führt aufs Festland, und die Schienen laufen von hier hinunter nach Dakar. [excited]In den Schuppen am Kai wird das gesamte Gummi des Senegal gewogen und in Säcke gefüllt,[/excited] und die Signaren der alten Handelsfamilien führen ein Haus, wie ich es unter diesem Breitengrad nicht erwartet hätte.`,
        timbuktu: `[somber]Timbuktu – und ich muss es ehrlich festhalten: Die goldene Stadt der Bücher ist eine Stadt aus grauem Lehm.[/somber] Der Sand steht zwischen den Häusern, ganze Viertel liegen leer, und der Markt ist ein armseliges Ding neben dem von Jenne. [awe]Doch die großen Moscheen stehen, der Turm der Djinguereber aus Lehm und vorstehendem Gebälk über allen flachen Dächern,[pause] und noch immer kommt das Salz aus Taoudenni herein, in Platten so lang wie ein Mann, vierzig Tage durch die Wüste.[/awe] [fear]Die Tuareg nehmen sich von der Stadt, was ihnen beliebt; ein anderes Gesetz gibt es hier nicht.[/fear]`,
        lagos: `[fear]Nach Lagos kommt man über die Barre,[/fear] und die Barre hätte uns beinahe gehabt: Der Dampfer lag draußen in der Dünung, und Brandungsboote brachten uns durch das gebrochene Wasser, die Kru-Leute den Schlag dazu singend. [pause][awe]Dahinter öffnet sich die Lagune still wie ein Mühlteich, und die Stadt liegt an ihr – die britische Flagge, Dächer aus Wellblech, und ein ganzes Viertel, das die aus Bahia Heimgekehrten gebaut haben, mit Fensterläden und Stuck wie in Pernambuco.[/awe] [somber]Alles riecht hier nach Palmöl, und alles wird hier in Fässern davon gerechnet.[/somber]`,
        boma: `[somber]Boma ist keine Stadt; es ist eine Station.[/somber] Eine Reihe eiserner Häuser, in Teilen herausgeschifft und am Ufer zusammengeschraubt, ein Flaggenmast mit dem blauen Banner und seinem goldenen Stern, und beiderseits drängt die Mangrove an die Rodung heran. [pause][awe]Der Kongo zieht gute zwei Meilen breit vorbei, braun und lautlos, und bis zum Meer sind es noch sechzig Meilen hinab.[/awe] [fear]In den Schuppen liegt das Elfenbein gestapelt wie Brennholz, und niemand sagt laut, was es gekostet hat, es herunterzubringen.[/fear] [weary]Das Fieber hat die Belegschaft gelichtet; man warnt mich, nicht am Wasser zu schlafen.[/weary]`,
        berbera:
          p.situation === 'deserted'
            ? `[somber]Berbera ist in den heißen Monaten ein Name an einer Küste.[/somber] Die Mattenstadt der Messe ist Bündel für Bündel fortgetragen worden, auf denselben Kamelen, die sie brachten; geblieben sind ein paar Steinhäuser, die Brunnen und der verbrannte Boden, auf dem zwanzigtausend Menschen den Winter über lagerten. [fear]Ein Mann am Brunnen sagte mir ganz ruhig, jetzt kämen dort die Löwen zum Trinken herunter.[/fear] [weary]Der Karif kommt von den Bergen herab wie ein Atem aus dem Ofen, und was an Handel geschieht, geschieht im Schatten und halb im Flüsterton.[/weary]`
            : `[excited]Berbera ist in seiner Saison eine Stadt aus Matten.[/excited] Tausende Hütten aus Matten und Zweigen sind am Ufer aufgeschlagen, und die Karawanen sind da, aus dem Ogaden und aus Harar – Kamele zu Hunderten, Schafherden, die den Strand bedecken, Häute, Gummi, Straußenfedern, Kaffee in geflochtenen Körben. [awe]Draußen auf der Reede liegen die Dhauen und warten auf den Wind nach Aden.[/awe] [somber]Keiner hier glaubt, dass irgendetwas davon bleibt, und sie haben recht.[/somber]`,
        zanzibar: `[awe]Sansibar riecht man, ehe man es sieht – Nelken, im Wind, ein gutes Stück draußen.[/awe] Der Hafen ist ein Wald aus Dhaumasten; der Palast des Sultans und das große neue Haus der Wunder stehen mit ihren Reihen eiserner Balkone an der Front, und dahinter schließt sich die Steinstadt zu Gassen, in denen zwei Männer kaum aneinander vorbeikommen, jede Tür geschnitzt und beschlagen wie eine Truhe. [pause]Hier werden die Karawanen des ganzen Festlands ausgerüstet – Träger, Tuch, Perlen, Rollen von Draht –, und jeder Konsul dieses Ozeans hält seinen Agenten. [somber]Der Markt, auf dem Menschen verkauft wurden, ist seit siebzehn Jahren geschlossen; der Handel selbst ist nur landeinwärts gezogen.[/somber]`,
        capetown: `[awe]Der Tafelberg steht über der Stadt wie eine Mauer, mit seinem Tuch darüber ausgebreitet,[/awe] und nach dem Afrika, durch das ich gekommen bin, ist Kapstadt ein Schlag: Gaslaternen, Eichenalleen, ein Dock voller Postdampfer und eine Adderley Street, die von nichts spricht als von Diamanten und dem neuen Gold am Rand. [pause]Oberhalb der Stadt hält das Malaienviertel seine eigenen Stunden und seinen eigenen Gebetsruf. [somber]Die Schienen laufen von hier nach Kimberley und jedes Jahr weiter; was in dieser Straße entschieden wird, spürt man tausend Meilen nördlich davon.[/somber]`,
      }
      const text =
        texts[p.place as string] ??
        `Ich habe ${name} erreicht. [excited]Der Hafen, die Rufe der Händler, der Geruch von Salz und Teer[/excited] – ein Ort, um meine Vorräte zu ordnen, ehe es weitergeht.`
      return `${text} [pause]Meine Aufzeichnungen habe ich in Sicherheit gebracht. [mute](Checkpoint gespeichert)[/mute]`
    },
    // Re-entering a port whose situation has changed (point 394): only the
    // change is described. Berbera's fair season is the one modelled today.
    portReturn: (p: TextParams) => {
      const transitionKey = `${p.fromSituation as string}_${p.toSituation as string}`
      const texts: Record<string, Record<string, string>> = {
        berbera: {
          fair_deserted: `[somber]Berbera hat sich geleert, seit ich zuletzt hier stand.[/somber] Die ganze Mattenstadt ist fort – Bündel für Bündel auf denselben Kamelen davongetragen, die sie brachten –, und das Ufer, auf dem die Karawanen lagen, ist nackter, verbrannter Boden. [pause][fear]Am Brunnen sagte man mir ohne besondere Erregung, in dieser Jahreszeit kämen dort die Löwen zum Trinken.[/fear]`,
          deserted_fair: `[excited]Berbera ist wieder voll.[/excited] Wo ich über leeren Boden ging, steht eine Meile Hütten aus Matten und Zweigen, Kamele zu Hunderten aus dem Ogaden, und Häute und Gummi liegen bereit für die Dhauen nach Aden. [pause][awe]Es ist dasselbe Ufer, und ich hätte es nicht wiedererkannt.[/awe]`,
        },
      }
      const text =
        texts[p.place as string]?.[transitionKey] ??
        `[somber]${PLACES[p.place as string]} ist nicht die Stadt, die ich verlassen habe.[pause] Was sich hier seit meinem letzten Besuch geändert hat, steht offen in den Straßen.[/somber]`
      return `${text} [pause]Meine Aufzeichnungen habe ich in Sicherheit gebracht. [mute](Checkpoint gespeichert)[/mute]`
    },
    // Arrival at a walkable monument site (point 394; research: docs/giza-1890.md):
    // the PERIOD picture, not the modern postcard – Khufu's broken apex, Khafre's
    // pale casing cap, the Sphinx buried to the shoulders – and the Nile flood of
    // the visit date, which before the dam made the plateau an island every autumn.
    monumentFirstVisit: (p: TextParams) => {
      const flood = p.situation === 'flood'
      const texts: Record<string, string> = {
        giza: flood
          ? `[awe]Die Überschwemmung steht, und die Pyramiden stehen auf einer Insel.[/awe] Vom Wüstenrand blickte ich zurück über eine braune Wasserfläche, die bis an die Palmen von Kairo reicht, den Damm quer hindurch wie einen Deich und jedes Dorf oben auf seinem Hügel. [pause][awe]Chufu ist ein Berg aus lohfarbenen Stufen mit flach abgebrochener Spitze; Chephren daneben trägt nahe dem Gipfel noch eine blasse, glatte Kappe seiner alten Verkleidung,[pause] als hätte man dem ersten Gipfel einen zweiten, feineren aufgesetzt.[/awe] [somber]Von der Sphinx ragen nur der Kopf, ein wenig der Brust und der lange Grat des Rückens heraus – Pranken, Leib und die ganze Grube liegen unter dem Sand, die Schultern zeichnen sich unter der Wehe ab wie ein Schläfer unter einer Decke, und das Gesicht ist seit Jahrhunderten ohne Nase.[/somber] [pause]Die Eseljungen vom Hotel fahren ihre Gäste in dieser Jahreszeit mit dem Boot hinaus und stehen sich nicht schlechter dabei.`
          : `[awe]Endlich stand ich unter der Großen Pyramide, und kein Stich bereitet einen Menschen darauf vor:[pause] ein Berg aus lohfarbenen Stufen, die Spitze flach abgebrochen, die Lagen so hoch, dass man über jede einzelne hinaufgezogen werden muss.[/awe] Chephren daneben trägt nahe dem Gipfel eine blasse, glatte Kappe seiner alten Verkleidung, [emph]als hätte man dem ersten Gipfel einen zweiten, feineren aufgesetzt.[/emph] [pause][somber]Von der Sphinx sind nur der Kopf, ein wenig der Brust und der Grat des Rückens frei; Pranken, Leib und die ganze Grube liegen unter dem Sand, die Schultern zeichnen sich unter der Wehe ab, und das Gesicht ist seit Jahrhunderten ohne Nase.[/somber] [pause]Unterhalb des Plateaus liegen die Felder trocken und rissig, und Cooks Leute reiten vom Hotel herauf auf Eseln, während die Führer sich um sie zanken, des Bakschischs wegen.`,
        // The ORIGINAL riverside site before the 1960s relocation, in its 1890
        // state (docs/205-world-accuracy-findings.md §F).
        'abu-simbel': `[awe]Ich stieg vom Fluss herauf, und über mir saßen die vier Kolosse des großen Tempels, die Hände auf den Knien, jeder höher als ein Haus von fünf Stockwerken.[/awe] [somber]Dem zweiten von Süden fehlen Kopf und Brust; sie liegen zerbrochen zu seinen Füßen, wie ein Erdbeben sie hinterließ, lange bevor je ein Reisender kam.[/somber] [pause]Von Norden rinnt der Sand die Klippe herab und hat den nördlichen Riesen bis zur Brust begraben, doch die Pforte zwischen ihnen steht offen, [emph]wie Belzoni sie 1817 freigrub[/emph], und die Wehe hat sie nie ganz wieder geschlossen. [pause][awe]Ein Stück stromab ist der kleinere Tempel der Königin in denselben Fels gehauen, seine sechs hohen Gestalten treten aus der Wand dem Wasser entgegen.[/awe]`,
      }
      return (
        texts[p.place as string] ??
        `[awe]Ich habe ${PLACES[p.place as string]} erreicht und stand lange davor, ohne etwas aufzuschreiben.[/awe] [pause]Manche Dinge sind älter als jeder Bericht über sie.`
      )
    },
    // Re-entering a monument site in a changed situation (point 394).
    monumentReturn: (p: TextParams) => {
      const transitionKey = `${p.fromSituation as string}_${p.toSituation as string}`
      const texts: Record<string, Record<string, string>> = {
        giza: {
          lowWater_flood: `[awe]Ich kam zur Flutzeit nach Gizeh zurück, und das Plateau ist eine Insel geworden.[/awe] Die rissigen Felder, über die ich ging, sind ein brauner See bis zum Horizont, der Damm steht daraus hervor wie ein Deich, und die Boote kommen bis an den Wüstenrand, wo sonst die Esel warteten. [pause][somber]Kein Stein hat sich bewegt, und doch steht der ganze Ort anders im Wasser.[/somber]`,
          flood_lowWater: `[somber]Das Wasser ist vom Land gegangen, seit ich hier war.[/somber] Wo ich einen See zwischen der Stadt und dem Plateau sah, liegt schwarzer, rissiger Schlamm, an den Rändern schon grün, Ochsen drehen an den Schöpfrädern, und der Damm ist wieder ein gewöhnlicher Weg. [pause][awe]Über trockenen Feldern wirken die Pyramiden größer als über der Flut – es steht nichts mehr zwischen ihnen und dem Auge.[/awe]`,
        },
      }
      return (
        texts[p.place as string]?.[transitionKey] ??
        `[somber]Ich kam nach ${PLACES[p.place as string]} zurück, und die Jahreszeit hat den Ort mehr verändert als die Jahre.[/somber]`
      )
    },
    villageFirstVisit: (p: TextParams) => {
      const name = PLACES[p.place as string]
      // Each people's village reads like its ~1890 self (design.md §16) –
      // and the rinderpest years are date-dependent (point 133): the plague
      // phase of the visit date picks the Maasai and Sidama vignette. The
      // German struck text carries Baumann's own sentences (Baumann 1894, pp. 31-32).
      const phase = (p.phase as string) ?? 'clean'
      const texts: Record<string, string> = {
        tuareg: `Ich habe das ${name} erreicht – ein Lager der blau verschleierten Reiter der Wüste. [awe]Flache Zelte aus Häuten, Kamele im Sand gelagert, und Männer, deren Gesichter in Indigotuch gehüllt sind –[pause] bei den Tuareg verschleiern sich die Männer, nicht die Frauen.[/awe] Ihre Salzkarawanen durchqueren die Leere wochenlang. [somber]Der Häuptling empfängt Fremde im großen Zelt.[/somber]`,
        berbers: `Ich habe das ${name} erreicht, hoch am Atlas. [awe]Flachdächer aus Stein und Lehm staffeln sich den Hang hinauf,[pause] Walnusshaine säumen den Bach,[/awe] und an den Webstühlen entstehen Teppiche, bunter als alles, was ich heimtragen könnte. Das Haus des Ältesten thront über den Terrassen.`,
        nubians: `Ich habe das ${name} am großen Strom erreicht. [awe]Die Häuser tragen kühne Muster um die Türen,[pause] Dattelpalmen neigen sich über das Ufer, und das Wasserrad knarrt, während es den Nil auf die schmalen Terrassen hebt.[/awe] [somber]Doch dies ist jetzt eine Grenze: Soldaten bewachen die Flussstraße nach Süden, und die Männer sprechen leise vom Reich des Khalifa dahinter,[pause] und vom Hungerjahr, das vor Kurzem die Herden leerte.[/somber] [somber]Man sagt, die Pyramiden alter Könige stünden nicht weit von hier –[pause] dieses Land ist älter als all das.[/somber]`,
        bambara: `Ich habe das ${name} erreicht. [awe]Speicher aus gestampftem Lehm stehen auf Stelzen wie große versiegelte Krüge,[pause] Hirsefelder laufen bis zum Horizont,[/awe] und über den Türen sind Antilopenfiguren geschnitzt – der Geist, so erzählt man mir, der die Menschen das Ackern lehrte. Der Hof des Häuptlings liegt im Herzen des Dorfes.`,
        hausa: `Ich habe das ${name} erreicht, eine ummauerte Stadt des Sahel. [excited]Am Tor dampfen Färbergruben voll Indigo, Lederarbeiter schneiden und punzen ihre berühmten roten Häute,[pause] und Reiter in gesteppten Panzern klappern durch einen Markt, der die Vögel übertönt.[/excited]`,
        mandinka: `Ich habe das ${name} erreicht. [awe]Aus dem Schatten klingt die Kora – einundzwanzig Saiten über einem Kürbis –[pause] und ein Griot singt die Ahnenreihe der Könige ganz aus dem Gedächtnis.[/awe] Kolanüsse gehen zum Gruß von Hand zu Hand; auch mir wurde eine gereicht, und ich nahm sie dankbar.`,
        fang: `Ich habe das ${name} erreicht, eine dem Wald abgerungene Lichtung. [awe]Langhäuser mit Wänden aus Rindenbahnen stehen in geordneten Reihen,[pause] und die Schnitzer formen Figuren aus dunklem Holz, deren ruhiger Blick, so heißt es, die Reliquien der Ahnen bewacht.[/awe] [somber]Neben den Türen hängen Armbrüste bereit.[/somber]`,
        mongo: `Ich habe das ${name} erreicht, tief im Flusswald. [awe]Zwischen den Hütten trocknet Tuch aus Raffiapalme,[pause] Fischwehre aus geflochtenem Rohr spannen sich über den Bach,[/awe] und Pflanzgärten voller Kochbananen sind dem Dschungelrand abgetrotzt. Die Ältesten versammeln sich am Feuer des Häuptlings.`,
        mbuti: `Ich habe das ${name} erreicht, ein Lager des Waldvolkes. [awe]Kuppelhütten aus gebogenen Ruten und breiten Blättern,[pause] Jagdnetze zwischen den Bäumen, und überall der Geruch von Holzrauch und wildem Honig.[/awe] [somber]Sie lesen diesen Wald, wie ich meine Karten lese –[pause] und weit besser.[/somber]`,
        banda: `Ich habe das ${name} erreicht. [awe]Von den Öfen klingt das Hämmern – die Schmiede gewinnen hier feines Eisen aus dem Erz ihrer Hügel –[pause] und beim Versammlungshaus stehen Schlitztrommeln, höher als ein Mann, deren Stimmen meilenweit über den Busch sprechen.[/awe]`,
        bambundu: `Ich habe das ${name} erreicht, versammelt unter einem mächtigen Baobab. [awe]Alte Handelspfade führen von hier hinab zur Küste,[/awe] [somber]und die Alten erzählen noch von der Kriegerkönigin, die den Portugiesen ein ganzes Leben lang trotzte.[/somber] Der Häuptling hält Rat im Schatten des großen Baumes.`,
        lunda: `Ich habe das ${name} erreicht. [awe]Höfische Sitte regiert hier:[pause] jeder Gruß hat seine Form, jeder Rang seinen Platz auf der Matte.[/awe] Mit Ehrfurcht sprechen sie vom Mwata Yamvo, dessen Hof weit im Osten liegt, [pause]und Kreuze aus Kupfer gehen auf dem Markt als Geld um.`,
        maasai:
          phase === 'struck'
            ? `Ich habe das ${name} der Ebenen erreicht – [somber]und es ist ein Ort des Jammers. Die Rinderpest ist durch die Kraale gegangen wie ein Feuer; hinter dem Dornenzaun stehen die Hütten um einen leeren Platz.[/somber] [fear]Ein abgemagertes, halb blödsinniges Massai-Weib wankte mit stierem Blick durch das Lager, die Ueberreste der Trägermahlzeiten sammelnd –[pause] die erste jener schrecklichen Hungergestalten, die wir nun täglich im Massailande sehen sollten, und die, vom Honig der Waldbienen und von wilden Früchten lebend, einem sichern Tode entgegen gehen.[/fear] [somber]Und doch hält ein Kern des Dorfes aus: die Ältesten sitzen am Feuer, und die jungen Männer wachen mit ruhigen Speeren über das, was blieb.[/somber]`
            : phase === 'aftermath'
              ? `Ich habe das ${name} der Ebenen erreicht. [somber]Die großen Kraale stehen leer; die Seuchenjahre haben die Herden genommen, und mit ihnen das Geflecht aus Viehleihe und Verwandtschaft, das dieses Volk zusammenhielt.[/somber] [somber]Manche sind zu den Ackerbauern der Berge gegangen; die geblieben sind, reiten verzweifeltere Raubzüge als je zuvor, erzählt man sich am Feuer.[/somber] [awe]Aber der Ring der Hütten steht, und in der Dämmerung springen die jungen Männer noch immer ihren Tanz – gerade wie Pfeile.[/awe]`
              : `Ich habe das ${name} der Ebenen erreicht. [awe]Hütten aus Geäst und Erde stehen im Ring hinter dem Dornenzaun, und in seiner Mitte das Vieh – Reichtum, Nahrung und Stolz in einem.[/awe] [somber]Doch die Kraale sind weiter, als die Herden sie füllen: die Lungenseuche der letzten Jahre hat tief in den Bestand geschnitten, erzählen die Alten.[/somber] [somber]Die Krieger halten Wache, die langen Speere ruhig, ein Schaffell über der Schulter und von Kopf bis Fuß mit Fett und rotem Ocker eingerieben;[pause] in der Dämmerung sah ich die jungen Männer springen, gerade wie Pfeile, in ihrem Tanz.[/somber]`,
        swahili: `Ich habe das ${name} am Meer erreicht. [awe]Häuser aus Korallenstein säumen enge Gassen, ihre großen Türen mit Ranken und Schriftzeichen beschnitzt,[pause] und Dhaus liegen mit gerefften Lateinersegeln am Strand.[/awe] [excited]Die Passatwinde haben diese Küste zu einer Kreuzung von einem Dutzend Sprachen gemacht.[/excited]`,
        somali: `Ich habe das ${name} erreicht. [awe]Tragbare Häuser aus gebogenen Ästen und geflochtenen Matten stehen bereit, mit den Herden zu ziehen,[pause] Kamele ohne Zahl knien an den Brunnen,[/awe] und die Luft trägt Weihrauch aus den Hügeln. [somber]Ihre Dichter, so sagt man mir, tragen ganze Kriege und Verträge allein im Vers.[/somber]`,
        sidama:
          phase === 'aftermath'
            ? `Ich habe das ${name} im Hochland erreicht. [somber]Die bösen Tage liegen hinter diesem Land – Jahre, in denen Seuche und Heuschrecken das Hochland leerten –[pause] und ihre Spuren stehen noch an den leeren Viehgattern.[/somber] [awe]Doch die Ensete-Haine haben die Dörfer durchgetragen, und zwischen ihnen rösten sie wieder die roten Beeren zu jenem Trank, der Tote wecken könnte.[/awe] [excited]Ich trank drei Tassen.[/excited]`
            : `Ich habe das ${name} im Hochland erreicht – [somber]mitten in dem, was sie die bösen Tage nennen: Seuche über den Rindern, Heuschrecken über den Feldern, Hunger über dem ganzen Hochland.[/somber] [awe]Dass hier überhaupt Leben bleibt, danken sie den Hainen der Ensete – der falschen Banane, deren Mark sie stampfen und vergraben, ein Vorrat gegen genau solche Jahre.[/awe] [somber]Von den Rindern aber steht kaum eines mehr; die Höfe tauschen Saatgut gegen Salz.[/somber]`,
        baganda: `Ich habe das ${name} erreicht. [awe]Bananenhaine stehen in geordneten Reihen, Rindenbasttuch trocknet auf Rahmen, glatt wie feines Papier,[pause] und schilfumzäunte Gehöfte säumen eine gefegte Straße –[/awe] [somber]das Reich des Kabaka wahrt seine Ordnung selbst so fern von seinem Hügel.[/somber]`,
        wayeyi: `Ich habe das ${name} zwischen den Schilfkanälen erreicht. [awe]Die Wayeyi lesen dieses Wasser wie ein Buch – sie staken ihre Mokoro-Einbäume durch Passagen, die ich nicht einmal sehe,[pause] Reusen dort gesetzt, wo die Strömung sich zu laufen erinnert.[/awe] [excited]Das Seltsamste: die Flut kommt in der Trockenzeit, sagen sie mir – der Fluss trinkt von Regen, der fern und vor Monaten fiel.[/excited] Die Hütte des Ältesten steht auf dem ersten trockenen Grund.`,
        bemba: `Ich habe das ${name} erreicht. [awe]Ihre Felder gewinnen sie mit Feuer: Äste werden geschlagen und verbrannt, die Hirse in die warme Asche gesät –[pause] der Wald gibt eine Ernte, dann ruht er.[/awe] [somber]Der Name des Chitimukulu, ihres großen Häuptlings im Osten, wird hier mit gesenktem Kopf gesprochen.[/somber]`,
        pedi: `Ich habe das ${name} erreicht. [awe]Runde Strohhütten stehen um den Viehkraal, Kornkörbe reiten auf Pfählen außer Reichweite der Mäuse,[pause] und in der Dämmerung pfeifen die Hirtenjungen ihr Vieh durch den Staub nach Hause.[/awe] Die Hütte des Häuptlings ist die größte im Ring.`,
        zulu: `Ich habe das ${name} erreicht. [awe]Bienenkorbhütten aus geflochtenem Gras stehen im vollkommenen Ring um den Viehkraal,[pause] Lederschilde lehnen gestapelt am Tor.[/awe] [somber]Die Disziplin der alten Regimenter lebt fort in der Haltung der jungen Männer.[/somber]`,
        san: `Ich habe das ${name} am Rand der Wüste erreicht. [awe]Schutzdächer aus gebogenem Gras, schlanke Bögen mit vergifteten Pfeilen, und Wasser, in Straußeneierschalen gegen die Dürre vergraben.[/awe] [somber]Auf den Felsen nahebei sind Elenantilopen und Jäger gemalt.[pause] Ich hatte diese Menschen für eine Welt für sich gehalten – doch sie sprechen von den Viehleuten im Osten wie von Nachbarn,[pause] und von Schulden und Gefälligkeiten zwischen ihnen, die weiter zurückreichen, als ich folgen konnte.[/somber]`,
      }
      return (
        texts[p.people as string] ??
        `Ich habe das ${name} erreicht. Einfache Hütten aus Lehm und Schilf drängen sich am Wasser, und Kinder laufen mir entgegen, [pause]voller Neugier. Der Häuptling residiert in der großen Hütte in der Dorfmitte. [somber]Ich kann ihn herausrufen,[pause] doch ich weiß noch nicht, was er mir sagen wird.[/somber]`
      )
    },
    // Return vignette (point 170): the situation CHANGED since the last visit –
    // describe only the change, in a shocked register. Keyed on people +
    // fromPhase_toPhase; only the rinderpest peoples ever reach it.
    villageReturn: (p: TextParams) => {
      const transitionKey = `${p.fromPhase as string}_${p.toPhase as string}`
      const texts: Record<string, Record<string, string>> = {
        maasai: {
          preDamaged_struck: `[fear]Ich kam zurück und fand die Kraale leer.[/fear] Wo im vergangenen Jahr noch Rinder standen, [somber]wenige zwar, aber lebendig,[/somber] ist nur gestampfte Erde geblieben. [pause] Eine ausgezehrte Frau las Schoten vom Boden auf und sah durch mich hindurch; man sagt mir, sie lebe von wildem Honig und gehe dem sicheren Tod entgegen. [breath] Nur am Feuer der Alten und an den Speeren der jungen Männer hält sich ein Rest der alten Ordnung.`,
          struck_aftermath: `[somber]Der Hunger, den ich hier mitansah, ist weitergezogen – und hat das halbe Volk mit sich genommen.[/somber] Die großen Kraale stehen offen und still; mit den Herden zerriss das Geflecht aus Viehleihe und Verwandtschaft, das diese Menschen zusammenhielt. [pause] Manche sind zu den Ackerbauern in die Berge gegangen, die Gebliebenen reiten verzweifeltere Raubzüge als je zuvor. [breath] Und doch steht der Ring der Hütten, [emph]und die jungen Männer springen noch ihren Tanz.[/emph]`,
          preDamaged_aftermath: `[fear]Ich kam zurück und erkannte den Ort kaum wieder.[/fear] In den Jahren meiner Abwesenheit ist die Seuche durch die Kraale gegangen [somber]wie ein Feuer[/somber]: Die Rinder, die ich damals noch sah, sind bis auf das letzte Stück dahin, und mit ihnen das Geflecht aus Viehleihe und Verwandtschaft. [pause] Manche sind fort zu den Hackbauern der Berge; die Gebliebenen reiten verzweifelte Raubzüge. [breath] Nur der Ring der Hütten steht noch, [weary]und abends springen die jungen Männer ihren Tanz – schmaler geworden, aber ungebrochen.[/weary]`,
        },
        sidama: {
          struck_aftermath: `[breath] Ich kam zurück und wagte kaum zu hoffen – [somber]doch die Bösen Tage liegen hinter ihnen.[/somber] Die Viehpferche stehen noch immer fast leer, stumme Zeugen dessen, was ich hier mitangesehen habe; aber die Ensete-Haine haben sie durch den Hunger getragen. [pause] Heute rösten sie wieder die roten Kaffeebeeren, [emph]einen Trank, der Tote wecken könnte,[/emph] und reichten mir davon wie in besseren Zeiten.`,
        },
      }
      return (
        texts[p.people as string]?.[transitionKey] ??
        `[somber]Ich kam zurück, und der Ort ist nicht mehr, wie ich ihn verließ.[pause] Was hier seit meinem letzten Besuch geschah, steht stumm in den Gesichtern.[/somber]`
      )
    },
    chiefWalk:
      '[awe]Das Oberhaupt trat aus seiner Hütte und ging hinüber zu seinem Trommler.[/awe] [pause]Er gab mir kein Wort, das ich hätte verstehen können. [somber]Und doch schien seine Absicht deutlich genug:[/somber] [emph]Offenbar sollte ich ihm folgen.[/emph]',
    drumAnswer: "[awe]Zwei Wörter kamen als Antwort auf den Fund von den Trommeln.[/awe] [pause]Beide kannte ich aus dem Dorf. Ich habe ihre Schläge notiert, mit meiner eigenen Deutung darüber; [somber]was sie zusammen bedeuten, muss ich selbst herausbekommen.[/somber]",
    drumMessage:
      '[awe]Das Oberhaupt rief seinen Trommler, und zwei Trommeln sprachen an seiner Statt – eine große und eine kleine.[/awe] [pause]Vier Wörter zu je vier Schlägen, jedes vom nächsten durch dieselbe kurze Stille getrennt – dumpf für die tiefe Silbe, hell für die hohe. Die Stimmen in den Gassen und am Wasser können mir helfen, diese Wörter zu deuten. [pause]Ich habe sie in der Reihenfolge notiert, in der sie geschlagen wurden; was sie von mir verlangen, muss ich selbst lesen.',
    rockArtefact:
      '[excited]Vier Wörter – und es war doch ein Auftrag.[/excited] Ich bin dem Wasser gegen seinen eigenen Zug gefolgt, bis ein Steinblock am Ufer stand – von der Art, die die Kinder an ihren beiden Felsen benennen, und der einzige hier oben. [pause]Meine Deutung habe ich neben den Trommelschlägen in meinen Notizen festgehalten. [pause]Drei Spann tief stieß mein Spaten auf etwas, das kein Stein war: gehämmertes Metall auf verwittertem Holz, eingeschlossen im Lehm des Flusses. [awe]Es liegt hier länger, als das Dorf steht.[/awe] [pause]Ich habe es nicht weiter geöffnet. [somber]Es steht mir nicht zu, es zu öffnen.[/somber]',
    artefactGiven:
      'Ich habe es den Fluss hinab zurückgetragen und dem Oberhaupt in die Hände gelegt.[breath] [pause]Er legte den Fund neben die Trommeln und ließ seinen Trommler antworten – zwei Wörter auf den Trommeln. [excited]Beide hatte ich schon im Dorf gehört.[/excited] [pause]Was die beiden zusammen sagen, muss ich selbst herausbekommen; niemand hier wird es mir in einer meiner Sprachen sagen. [pause]Dann nahm er ein Ding aus gebranntem Ton neben den Trommeln auf und legte es mir in die Hände, ohne ein einziges Wort darüber. [pause]Es ist flach im Rücken und ausgehöhlt an der Vorderseite, und die Höhlung ist keine Schale: Sie ist die Gestalt eines Stücks Fels, ihm abgenommen, wie ein Siegel ein Petschaft abnimmt. [awe]Eine Form, die IN etwas hinein will, nicht auf etwas darauf.[/awe] [pause][somber]Wir haben keine gemeinsame Sprache.[pause] Und doch hat er mir zwei Wörter und eine Gestalt gegeben, und beides ist für jemanden gemeint, der zugehört hat.[/somber]',
    mouldFitted:
      '[whisper]Diesmal bin ich dem Wasser dorthin gefolgt, wohin es selbst will, bis sich das Land in einer langen Wand aus Stein über der Ebene aufrichtete.[/whisper] [pause]Zu den kleinen Kammern in der Wand bin ich nicht hinaufgestiegen – es sind Gräber und Speicher, und sie gehen mich nichts an. [pause]Am Fuß der Wand, auf dem Boden, auf dem die Menschen leben, trug ein verwitterter Block ein Relief, das ich längst in Händen gehalten hatte: Der Ton legte sich dagegen und saß darin ohne ein Haar Spiel. [pause][awe]Hinter dem Stein gab etwas nach – ein Gewicht, das sich verschob, ein langer Zug kalter Luft aus dem Boden.[/awe] [pause][excited]Dafür also waren die Wörter.[/excited] [pause][somber]Was dahinterliegt, ist eine Sache für einen anderen Tag.[/somber]',
    digNothing: '[weary]Ich grub an dieser Stelle, doch der Sand gab nichts preis als Steine und alte Wurzeln.[/weary]',
    victory: (p: TextParams) =>
      `${de.formatDate(p.day as number, 1890)}. [excited]Meine Schaufel stieß auf Stein –[pause] behauenen Stein![/excited] [breath]Mit zitternden Händen legte ich die Grabkammer frei. [awe]Gold glänzt im Licht der Fackel, und auf dem Sarkophag ruht die Maske des großen Königs.[/awe] [breath][awe]Ich habe es gefunden.[pause] Das Herz von Afrika.[/awe] [pause][somber]Die Reise war jeden Schritt wert.[/somber]`,
    foodLow:
      '[somber]Mein Proviant geht zur Neige.[/somber] Ich muss bald eine Stadt oder ein Dorf erreichen, [pause]sonst wird der Hunger mein ständiger Begleiter.',
    foodOut:
      '[weary]Der letzte Proviant ist aufgezehrt.[pause] Der Hunger nagt an mir; jeder Schritt fällt schwerer.[/weary] [fear]Ich muss dringend Nachschub finden.[/fear]',
    dehydrationOn:
      '[weary]Die Zunge klebt mir am Gaumen.[pause] Ohne Feldflasche trinkt die Wüste mich aus;[/weary] [fear]meine Schritte beginnen zu taumeln.[/fear]',
    dehydrationOver:
      '[somber]Endlich Wasser.[/somber] Mit jedem Schluck kehren die Kräfte zurück, und mein Schritt ist wieder fest.',
    sunblindOver:
      '[somber]Das weiße Gleißen ist aus meinen Augen gewichen.[/somber] [excited]Ich kann wieder klar sehen![/excited]',
    woundHealed:
      '[somber]Heute wechselte ich den Verband und fand die Wunde endlich geschlossen.[/somber] [excited]Mein Körper hat sich selbst geheilt –[pause] ich bin wieder ganz.[/excited]',
    woundEased:
      '[somber]Die tiefe Wunde schließt sich.[/somber] [weary]Noch zieht sie bei jedem Schritt, doch das Schlimmste ist vorüber –[pause] mit Ruhe und Proviant heilt sie von allein.[/weary]',
    medicineUsed:
      'Ich habe die Medizin genommen. [pause][somber]Das Fieber bricht, die Wunden schließen sich;[/somber] [excited]bald bin ich wieder der Alte.[/excited]',
    healthPoor:
      '[weary]Ich bin am Ende meiner Kräfte.[pause] Die Hände zittern mir beim Schreiben dieser Zeilen.[/weary] [fear]Finde ich nicht bald Ruhe und Linderung, wird dieses Tagebuch mich überleben.[/fear]',
    animalAttack: (p: TextParams) => {
      const animal = de.animals[p.animal as keyof typeof de.animals]
      const openings: Record<string, string> = {
        lion: `[fear]Ich wurde von ${animal} angegriffen![/fear]`,
        cheetah: `[fear]In rasender Geschwindigkeit brach ${animal} aus dem Gras auf mich zu![/fear]`,
        leopard: `[fear]Aus dem Nichts war ${animal} über mir![/fear]`,
        hyena: `[fear]Mit schnappenden Kiefern kamen ${animal} näher![/fear]`,
        snake: `[fear]Beinahe wäre ich auf ${animal} getreten![/fear]`,
        crocodile: `[fear]Das Wasser brach auf –[pause] ${animal}![/fear]`,
      }
      const results: Record<string, string> = {
        escaped: ' [excited]Ich bin entkommen.[/excited]',
        defended: ' [excited]Ich setzte meine Waffe ein und schlug das Tier in die Flucht.[/excited]',
        light: ' [somber]Ich wurde leicht verletzt.[/somber]',
        severe: ' [weary]Ich wurde schwer verwundet;[pause] jede Bewegung schmerzt.[/weary]',
      }
      return openings[p.animal as string] + results[p.result as string]
    },
    robbery: (p: TextParams) =>
      p.result === 'deterred'
        ? '[fear]Räuber verstellten mir den Weg –[/fear] [excited]doch ein Blick auf das Gewehr, und sie verschwanden im Busch.[/excited]'
        : `[fear]Räuber fielen über mich her![/fear] [somber]Sie nahmen ${p.money} Dollar, ehe ich fliehen konnte.[/somber]`,
    feverOn:
      '[weary]Ein Fieber brennt in mir.[pause] Das Land schwankt vor meinen Augen, und die Beine gehen, wohin sie wollen.[/weary] [fear]Ich muss Medizin finden, sonst wird dieses Sumpfland mein Grab.[/fear]',
    sunblindOn:
      '[fear]Das Wüstenlicht hat mir die Augen versengt![/fear] [weary]Die Welt ist ein weißes Gleißen;[pause] kaum erkenne ich die eigene Hand.[/weary] Nur fern der Wüste werden sie sich erholen.',
    sandstorm:
      '[fear]Ein Sandsturm verschluckte den Horizont![/fear] [weary]Stundenlang kauerte ich hinter meinem Gepäck, während die Welt zu heulendem Staub wurde.[/weary] Kostbare Zeit ist verloren.',
    sweptAway:
      '[fear]Die Strömung packte mich und riss mich über die Fälle![/fear] [weary]Zerschlagen und blutend zog ich mich ans Ufer –[pause] die Hälfte meiner Habe gehört nun dem Fluss.[/weary]',
    landmarkDiscovered: (p: TextParams) => {
      const name = de.landmarks[p.landmark as keyof typeof de.landmarks]
      const flavors: Record<string, string> = {
        mountain: `[awe]Da erhob er sich endlich vor mir –[pause] ${name}, seine Flanken gewaltig gegen den Himmel.[/awe] [excited]Ich habe ihn mit eigenen Augen gesehen, und mein Tagebuch soll es bezeugen.[/excited]`,
        falls: `[awe]Ein fernes Donnern rollte über das Land, lange bevor ich es sah:[pause] ${name}![/awe] [excited]Der Fluss stürzt sich in weißen Wänden in die Tiefe –[pause] ein Anblick, den ich nie vergessen werde.[/excited]`,
        lake: `[awe]Ein großes Wasser öffnete sich vor mir –[pause] ${name}, bis zum Horizont gedehnt wie ein Meer.[/awe] [somber]Ich habe sein Ufer auf meiner Karte vermerkt.[/somber]`,
        grave: `[whisper]Ich gehe zwischen gebleichten Knochen und mächtigen Stoßzähnen –[pause] der Friedhof der Elefanten.[/whisper] [awe]Die alten Geschichten haben also die Wahrheit gesagt.[/awe]`,
        'giza-pyramids': `[awe]Da standen sie jenseits des Stroms, als der Morgendunst sich hob –[pause] die drei großen ${name}, und davor kauerte der löwenleibige Wächter.[/awe] [excited]Von afrikanischen Händen errichtet, viertausend Jahre vor jedem europäischen Reich –[pause] das älteste aller Weltwunder, und es steht in Afrika.[/excited]`,
        'rock-temples': `[awe]Vier sitzende Riesen blicken aus der Felswand über den Nil –[pause] die Felsentempel von ${name}, und daneben ein kleinerer Tempel mit seinen stehenden Gestalten.[/awe] [excited]Ein ganzer Berg nubischen Sandsteins zum Denkmal eines Reiches gehauen, Halle hinter Halle in den lebenden Fels getrieben –[pause] afrikanische Steinmetzen haben das geschaffen, und es wacht seit dreitausend Jahren über den Strom.[/excited]`,
        pyramids: `[awe]Steile Pyramiden drängen sich am Ostufer des Nils –[pause] ${name}, die Königsstadt von Kusch.[/awe] [excited]Ein Reich, das diese Gräber errichtete und in eigener Schrift schrieb –[pause] ein afrikanisches Reich aus eigenem Recht, kein Schatten Ägyptens.[/excited]`,
        'stone-city': `[awe]Fugenlose Mauern aus behauenem Granit schwingen über den Hügel, überragt von einem großen Kegelturm –[pause] ${name}.[/awe] [somber]Afrikanische Hände errichteten diese Hauptstadt, was die Siedler daheim auch behaupten mögen.[/somber]`,
        'rock-churches': `[awe]In den lebenden Fels hinabgehauene Kirchen, Kreuz um Kreuz in den Stein gesenkt –[pause] ${name}.[/awe] [excited]Das Werk eines christlichen äthiopischen Königreichs,[pause] und noch heute knien Gläubige darin.[/excited]`,
        'coastal-ruins': `[somber]Mauern aus Korallenstein und geborstene Bögen stehen über der Flutlinie –[pause] ${name}.[/somber] [awe]Eine Suaheli-Stadt, die eigene Münzen prägte und über den ganzen Indischen Ozean handelte, lange vor jedem europäischen Segel.[/awe]`,
        stelae: `[awe]Granitnadeln, höher als jeder Mast, ragen aus dem Gras, ein gestürzter Riese darunter –[pause] die Stelen von ${name}.[/awe] [excited]Das Reich von Aksum hat sie gehauen, eigene Münzen geprägt und über das Rote Meer gehandelt –[pause] eine afrikanische Macht ersten Ranges.[/excited]`,
        castles: `[awe]Steinerne Burgen mit Zinnen und Rundtürmen stehen auf dem Hochland –[pause] ${name}, Sitz der Kaiser Äthiopiens.[/awe] [somber]Afrikanische Baumeister haben jede dieser Mauern errichtet, allen kolonialen Berichten zum Trotz.[/somber]`,
        'cliff-dwellings': `[awe]Wohnungen, terrassiert in die steile Felswand, Speicher an Simsen hoch über der Ebene –[pause] ${name}.[/awe] [excited]Die Dogon lesen dieses Land senkrecht und bauen ihre Häuser über den älteren Kammern der Tellem.[/excited]`,
        crater: `[awe]Der Kraterrand fiel unter mir in eine gewaltige grüne Schüssel ab –[pause] ${name}, eine ummauerte Welt voller Wild.[/awe] [somber]Sein Ring steht gegen die Ebene wie ein Wall, den die Erde selbst aufgeworfen hat.[/somber]`,
        volcano: `[fear]Der Boden bebte unter den Füßen,[pause] und über mir rauchte der steile Kegel –[/fear] [awe]${name}, der Berg, den die Massai den Berg Gottes nennen.[/awe] [whisper]Ich bin nicht lange an seinen Hängen geblieben.[/whisper]`,
        delta: `[awe]Ein Fluss, der nie das Meer findet –[pause] ${name}, der sich in den Sand verströmt.[/awe] [excited]Sein Wasser flicht sich in ein Labyrinth aus Kanälen und Schilfinseln, so weit das Auge reicht.[/excited]`,
        wetland: `[somber]Der Nil verschwindet hier einfach –[pause] verschluckt vom ${name}, einem endlosen Papyrussumpf.[/somber] [weary]Tagelang verliert sich die Fahrrinne im treibenden Schilf;[pause] kein Ufer, keine Landmarke, nur Grün.[/weary]`,
      }
      return flavors[p.kind as string] ?? flavors.mountain
    },
    mountainNoRope:
      '[weary]Kein Seil in der Hand, und doch führt kein Weg um dieses Gebirge herum.[/weary] [fear]Ich klettere langsam, Griff um Griff –[pause] ein Fehltritt hier, und der Fels wird mich nicht halten.[/fear]',
    penaltyJungle:
      '[weary]Der Dschungel schließt sich um mich, dicht von Ranken und Dornen.[/weary] [emph]Ohne Machete[/emph] muss ich jeden Schritt erzwingen –[pause] eine Klinge in der Hand bahnte den Weg.',
    penaltyWater:
      '[weary]Das Wasser versperrt mir den Weg, und ich habe kein Kanu.[/weary] Ich wate und schwimme hinüber, langsam und durchnässt;[pause] [emph]ein Kanu[/emph] trüge mich mühelos und sicher darüber.',
    penaltyCanoeLand:
      '[weary]Das Kanu auf meinem Rücken ist an Land eine schwere Last.[/weary] Es bremst jeden Schritt –[pause] [emph]für lange Wege über Land[/emph] lasse ich es besser in einem Lager zurück.',
    dangerUnarmed:
      '[somber]Ich brach in die Wildnis auf,[pause] und mir wurde bewusst, dass ich unbewaffnet bin.[/somber] [fear]Löwen, Leoparden und Schlangen lauern in diesem Land.[/fear] [emph]Ein Gewehr im Gepäck[/emph] ist der beste Schutz –[pause] besser noch als eine Machete.',
    dangerDesert:
      '[weary]Die Wüste glüht ohne Gnade.[/weary] [fear]Ohne Wasser drohen Verdursten und die Sonnenblindheit, die tödlich enden kann.[/fear] [emph]Eine gefüllte Trinkflasche[/emph] hält den Durst fern –[pause] doch gegen die Blindheit hilft nur, die Wüste zu verlassen.',
    dangerWater:
      '[fear]Im Wasser lauern Krokodile.[/fear] [weary]Ohne Kanu bin ich ihnen ausgeliefert, und mein Gewehr wird nass und nutzlos.[/weary] [emph]Ein Kanu[/emph] trägt mich sicher hinüber und hält die Waffe trocken;[pause] sonst hilft nur die Machete.',
    dangerWaterCanoe:
      '[fear]Im Wasser lauern Krokodile –[pause] ihre Augen stehen über der Oberfläche.[/fear] [somber]Gut, dass das Kanu mich trägt:[/somber] [emph]außerhalb ihrer Reichweite,[/emph] und das Gewehr bleibt an Bord trocken.',
    dangerWetland:
      '[somber]Feuchter Dunst hängt über dem Dickicht.[/somber] [fear]Hier brütet das Fieber, das den Verstand trübt und die Kräfte zehrt.[/fear] [emph]Medizin im Gepäck[/emph] heilt es –[pause] ich sollte stets welche bei mir tragen.',
    mountainFall:
      '[fear]Der Fels brach unter meinem Fuß, und ich stürzte![/fear] [weary]Zerschunden und benommen kam ich weiter unten zum Liegen –[pause] ohne Seil wäre dieser Aufstieg beinahe mein Ende gewesen.[/weary]',
    mountainFallItem:
      '[fear]Der Fels brach unter meinem Fuß, und ich stürzte![/fear] [weary]Zerschunden schleppte ich mich weiter –[pause] und beim Sturz riss sich ein Stück meiner Ausrüstung los und verschwand in der Tiefe.[/weary]',
    findRemains: (p: TextParams) =>
      `[somber]Ich stieß auf die Überreste eines Reisenden, der nicht weiterkam.[pause] Eine düstere Mahnung dieses Landes.[/somber] Zwischen den Knochen lag eine Börse mit ${p.money} Dollar – [whisper]mögen sie einem besseren Schicksal dienen.[/whisper]`,
    deadline1:
      '[somber]Ein Brief der Geldgeber hat mich erreicht.[pause] Ihre Geduld wird dünn: Mehr als die Hälfte der gewährten Zeit ist verstrichen, und ich habe kein Grab vorzuweisen.[/somber] [emph]Ich muss vorankommen.[/emph]',
    deadline2:
      '[fear]Die letzte Warnung![/fear] [somber]Die Geldgeber schreiben, die Expedition werde bald zurückgerufen.[pause] Finde ich das Grab jetzt nicht, war alles vergebens.[/somber]',
    successor:
      '[somber]Ich übernehme dieses Tagebuch aus den Händen meines Vorgängers, der alles dafür gab.[pause] Seine Aufzeichnungen sollen mich leiten.[/somber] [emph]Die Suche geht weiter, wo er sie ließ.[/emph]',
    treasureFound: (p: TextParams) =>
      `[excited]Meine Schaufel stieß auf etwas Hartes![/excited] [breath]Aus der Erde hob ich ein Versteck voll [emph]${de.treasures[p.treasure as keyof typeof de.treasures]}[/emph] – vor langer Zeit vergraben und von allen vergessen außer vom Sand. [awe]Das Glück lächelt dem geduldigen Gräber.[/awe]`,
    ivoryFound: (p: TextParams) =>
      `[awe]Der Elefantenfriedhof.[pause] Gebleichte Knochen ragen um mich auf wie die Rippen gestrandeter Schiffe.[/awe] [somber]Mit stiller Ehrfurcht löste ich ${p.count === 1 ? 'einen mächtigen Stoßzahn' : `${p.count} mächtige Stoßzähne`} aus dem Boden –[pause] Elfenbein von einer Reinheit, wie ich sie nie gesehen habe.[/somber]`,
    bounty: (p: TextParams) => {
      const names = [namesFromCsv(p.villages, PLACES), namesFromCsv(p.landmarks, LANDMARKS)].filter(Boolean).join(', ')
      return `[excited]Die Geographische Gesellschaft hat meine Berichte gewürdigt![/excited] Für ${p.count} ${Number(p.count) === 1 ? 'dokumentierte Entdeckung' : 'dokumentierte Entdeckungen'} – [emph]${names}[/emph] – ließ man mir vorab Nachricht zukommen: eine [emph]telegrafische Überweisung[/emph] über [emph]${p.amount} Dollar[/emph] erwartete mich im Hafen. [pause]Das Entdecken, so zeigt sich, bezahlt seinen eigenen Proviant.`
    },
    ferry: (p: TextParams) =>
      `Ich habe eine Passage von ${PLACES[p.from as string]} nach ${PLACES[p.to as string]} gebucht. [pause]${p.days} Tage auf See – [somber]die Küste zog vorbei wie ein langsames Panorama,[/somber] [excited]und ich kam ausgeruht an, ausnahmsweise mit trockenen Stiefeln.[/excited]`,
    valuableRevered: (p: TextParams) =>
      `Kaum betrat ich das Dorf, richteten sich alle Blicke auf [emph]${de.treasures[p.treasure as keyof typeof de.treasures]}[/emph] in meiner Hand. [excited]Ehrfürchtiges Raunen folgte mir durch die Gassen –[pause] die ${PEOPLES[p.people as string]} verehren, was ich trage.[/excited]`,
    valuableRejected: (p: TextParams) =>
      `[fear]Ein Fehler, es offen zu tragen![/fear] Die ${PEOPLES[p.people as string]} wichen vor [emph]${de.treasures[p.treasure as keyof typeof de.treasures]}[/emph] in meiner Hand zurück wie vor einem bösen Omen. [somber]Türen schlossen sich;[pause] Mütter zogen ihre Kinder ins Haus.[/somber]`,
    friendRescue: (p: TextParams) => {
      // After "von" the animal takes the dative, which de.animals (nominative) lacks.
      const dative: Record<string, string> = {
        lion: 'Löwen', cheetah: 'einem Geparden', leopard: 'einem Leoparden', hyena: 'Hyänen',
        snake: 'einer Schlange', crocodile: 'einem Krokodil',
      }
      const animal = dative[p.animal as string] ?? de.animals[p.animal as keyof typeof de.animals]
      const hurt = p.result === 'light' ? ' [somber]Ich wurde nur leicht verletzt.[/somber]' : ' [excited]Ich blieb unversehrt.[/excited]'
      return `[fear]Ich wurde von ${animal} angegriffen![/fear] [excited]Eine Gruppe der ${PEOPLES[p.people as string]} eilte mir sofort zu Hilfe und vertrieb das Tier.[/excited]${hurt} [pause][somber]Ich verdanke diesen Menschen mein Leben.[/somber]`
    },
    friendRescueRobbers: (p: TextParams) =>
      `[fear]Räuber verstellten mir den Weg –[/fear] [excited]doch Männer der ${PEOPLES[p.people as string]} traten mit erhobenen Speeren aus dem Busch, und die Banditen stoben auseinander wie aufgescheuchte Vögel.[/excited] [somber]Das Gelöbnis des Oberhaupts wiegt mehr als jedes Gewehr.[/somber]`,
    friendAid: (p: TextParams) =>
      `[weary]Ich konnte nicht mehr weiter;[pause] das Land verschwamm vor meinen Augen.[/weary] [somber]Dann hoben mich Hände auf –[/somber] [excited]Leute der ${PEOPLES[p.people as string]} hatten mich gefunden.[/excited] Sie brachten Wasser, Nahrung und bittere Medizin und blieben, bis meine Kräfte zurückkehrten. [pause][awe]Ich lebe, weil ich ihr Freund bin.[/awe]`,
    friendSupplies: (p: TextParams) =>
      `Im Dorf der ${PEOPLES[p.people as string]} empfing man mich wie Familie: [excited]Man füllte mein Gepäck mit Proviant und drückte mir Medizin in die Hände,[/excited] von Bezahlung wollte niemand hören. [pause][somber]Die Freundschaft dieser Region ist mein sicherster Besitz.[/somber]`,
    campLooted:
      '[somber]Ich fand mein Lager verwüstet vor –[pause] die Stangen umgerissen, der Boden von fremden Füßen zerwühlt.[/somber] [weary]Alles, was ich zurückgelassen hatte, ist fort.[/weary] [fear]Nichts ist sicher in dieser Wildnis, was nicht getragen oder bewacht wird.[/fear]',
  },
}
