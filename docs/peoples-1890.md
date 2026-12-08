# The Peoples around 1890: dress, the seasonal year, and who is even there

Research basis for the settlement side of the seasons/weather model (TASKS point
120 step (a2)): how the seasons reach the *people* of design.md §3.2/§4.5 — what
they wore, when they worked, and when a village stands empty. Companion to
`docs/climate-1890.md`, which supplies the rainfall calendar this keys against.

**Status: PARTIAL. Do not treat this as finished research.** Every people of the
roster now has a §7 entry, but several answers are GAPs or inferences and §6
lists what stays open. Gaps are marked as gaps rather than filled with
plausible-sounding text, because the subject is real peoples and a confident
invention here is worse than an admitted hole.

Evidence markers used throughout:

| Marker | Meaning |
| --- | --- |
| **PERIOD** | pre-1910 eyewitness (explorer, missionary, early ethnography, photograph); a later publication of pre-1910 observation counts (Roscoe 1911, resident through the 1890s) |
| **MODERN** | present-day scholarship *about* the period |
| **RETRO-APPLIED** | mid-20th-century fieldwork projected back onto 1890 |
| **CONTESTED** | sources genuinely disagree |
| **GAP** | not researched — do not assume |

---

## 1. Naming and placement problems in the world model

These are **design content** (design.md §3.2/§4.5 fixes the peoples), so they were
recorded here as findings for the user to rule on, not changed unilaterally
(CLAUDE §2).

> **STATUS: acted on.** `src/world/geo.ts` now carries `pedi-village`,
> `baganda-village`, `mbuti-village`, `san-village`, `sidama-village` and
> `wayeyi-village` (19.0S 22.5E); the Bambara village sits at Ségou
> (13.45N 6.27W, see §7.2). The findings below are kept as the record of why.

**Four labels are category errors, not merely dated spellings:**

- **"Bantu"** (`bantu-village`, 24.5S 29.5E) — Bantu is a *language family of
  ~500 languages* across half a continent; labelling one village "Bantu" is like
  labelling one "Indo-European". At that coordinate the people are the **Bapedi
  (Northern Sotho)**, whose polity was crushed by the Transvaal in 1879. The
  existing vignette (round huts about the cattle kraal, herd boys whistling the
  cattle home) is a sound Sotho-Tswana picture — the *content* is fine, the
  *label* is the error.
- **"Uganda"** (`uganda-village`, 0.75N 32.55E) — a colonial territory name (from
  the Swahili for Buganda), not a people. The people are the **Baganda**, the
  kingdom **Buganda**, the language Luganda. The vignette already says "the
  Kabaka's kingdom", so the text knows better than the label.
- **"Pygmies"** (`pygmy-village`, 1.4N 28.6E) — an exonym now widely rejected as
  pejorative. At that coordinate (Ituri) the people are the **Mbuti** (and
  **Efe** to the north-east).
- **"Bushmen"** (`bushmen-village`, 22.5S 21.0E) — exonym, contested. **San**, or
  better the specific group: that coordinate is near the **Ju/'hoansi** range.
  (Botswana officially uses *Basarwa*, itself contested. There is no clean
  answer; "Bushmen" is not it.)

**Dated spellings/exonyms:** "Bombara" → **Bambara** (self-name *Bamana*);
"Mandingo" → **Mandinka**/Maninka; "Masai" → **Maasai**.

**"Sidamo" → "Sidama" — and this one is period-specific in a way that settles
it.** *Sidamo* is a derogatory exonym, and it was **coined in 1891 by Menelik's
invading generals** as psychological warfare to degrade the newly occupied land;
*Sidama* is the people's own name for themselves and their country
([Sidama people](https://en.wikipedia.org/wiki/Sidama_people);
[Sidaama dictionary, Yri & Pepper](https://dictionaria.clld.org/contributions/sidaama))
— MODERN scholarship on a period fact. **At the game's 1890 start the word
"Sidamo" does not yet exist.** "Sidama" is both correct and period-correct.
(The coordinate 6.7N 38.4E is good — Hawassa is ~7.05N 38.48E.)

### 1.1 Three more villages sit in the wrong place — and the era is wrong too

**Bambara at 17.2N 3.5W is wrong three times over.** The point is ~50 km
north-west of **Timbuktu**, on the Saharan fringe, where annual rainfall is on
the order of 150–200 mm — **rain-fed millet is marginal to impossible**, so the
vignette's "millet fields run to the horizon" cannot happen there; what farming
exists is Niger flood-recession. The **people** are wrong (that area in 1890 is
Songhai/Tuareg/Arma/Fulani country; the French took Timbuktu in 1894), and the
**polity** is wrong (the Ségou Bambara state fell to al-Hajj Umar Tal in **1861**
and to the French in **1890–91** — it is not a live thing to walk into). The
Bambara heartland is **Ségou, 13.45N 6.27W**
([Ségou](https://en.wikipedia.org/wiki/S%C3%A9gou);
[Bambara states](https://www.britannica.com/place/Bambara-states);
[africanhistoryextra on Segu](https://www.africanhistoryextra.com/p/the-empire-of-segu-1712-1861-ethnic-ambiguity-in-a-pre-colonial-african-state))
— MODERN. **Either move the point to ~13.4N 6.2W, or relabel it Songhai/Tuareg
and rebuild its economy around flood-recession, *bourgou* dry-season grazing and
the Timbuktu caravan trade.**

**The Nubian village at 21.8N 31.6E is Wadi Halfa — a war frontier in 1890, not
a farming village.** It sits on the east bank ~10 km below the Second Cataract,
just south of the Egyptian border, and in 1890 it is the **Anglo-Egyptian
frontier garrison facing the Mahdist state**: the Mahdist army entered the town
in 1889 en route to the Battle of Tushki, and Kitchener's railway south was built
from here from 1896 ([Britannica](https://www.britannica.com/place/Wadi-Halfa);
[Wadi Halfa](https://en.wikipedia.org/wiki/Wadi_Halfa);
[Anglo-Egyptian conquest of Sudan](https://en.wikipedia.org/wiki/Anglo-Egyptian_conquest_of_Sudan))
— PERIOD-RELEVANT. It is a garrison and customs station taxing Nile commerce in
ivory, gum arabic and ostrich feathers. The Sudan south of it is in 1890
**the Mahdiyya**, not Egyptian-ruled.

**The Batwa village is on the wrong side of the continent.** `batwa-village` sits
at **19.0S 22.5E — the Okavango Delta, Botswana**. The Batwa/Twa are Great Lakes
and Congo-swamp forest people (Rwanda, Burundi, Kivu) roughly 2,000 km away. The
peoples actually at the Okavango in the early 1890s are the **Hambukushu,
Dxeriku, Wayeyi (BaYei), Bugakwe and Xanekwe**, under **Tawana** overlordship in
Ngamiland — MODERN
([CSU Fullerton](https://anthro.fullerton.edu/Okavango/bnr.html);
[Okavango Delta](https://en.wikipedia.org/wiki/Okavango_Delta)).
The vignette makes the mismatch worse rather than covering it: it describes
"hunters of the high woods" and praised potters — an accurate *Great Lakes Twa*
portrait attached to a semi-arid inland delta.
Two honest options: move the village to ~2S 29E, or rename it
**Wayeyi/Hambukushu** and rewrite the vignette around the flood, fishing and the
**mekoro** dugout — the BaYei are specifically noted for refining that canoe
([itravelto](https://www.itravelto.com/people-of-okavango.html)). The game
already has a canoe, which makes the second option cheap and rewarding.

---

## 2. Dress around 1890

> **⏩ FORWARD-POINTER (added by the point-148 cleanup, 16.07.2026).** §7 (the
> point-137 second pass) went deeper into the period sources and OVERTURNED
> several of this section's findings. §2 is kept as the record of what
> was known when (only small corrections added since), but read it alongside §7:
> the §2.6 "Sahel harmattan: EVIDENCE ABSENT" is answered for the Tuareg and
> Hausa in §7.2 (a bernus, a zenne) and §2.6's San gap in §7.3 (a ‡nau) — all
> period-sourced; the §2.7 Pankhurst snippet ("Verify before use") is replaced
> by Parkyns' own sentence in §7.1; Baumann (1894, listed unread in §2.1) is
> read in §5.1; §2.4's unread Duveyrier is quoted in §4.0.6; the §2.3b kanzu, marked THIN here, is
> period-sourced in §7.1 (New 1873); and the §4.0.4 Okavango inversion, marked
> MODERN, is period-confirmed twice in §7.3 (Andersson + Livingstone). What
> shipped is §7's answer.

### 2.1 The Maasai red shuka is an anachronism — SETTLED from the period text ✅

**Thomson, *Through Masai Land* (fieldwork 1883–84), read directly via the
archive.org full-text index — PERIOD SOURCE.** This settles it:

- Warrior everyday dress: **"A square piece of sheep-skin was tied over the left
  shoulder, leaving the legs quite bare."** (p. 268)
- Women: **"They wear a dressed bullock's hide from which the hair has been
  scraped."** (p. 272); "A dressed skin forms her clothing, while arms and legs
  are loaded with iron and brass wire." (p. 83)
- Body: "glorious layer of grease and clay plastered on lavishly from head to
  foot" (p. 88); "new plastering of grease and red clay" (p. 116)
- **Cloth reached the Maasai in exactly one form:** "Cloth was accepted by the
  Masai only in the shape of ready-made war-dresses, known as **naibere**."
  Thomson had **300 made up** before leaving Taveta (p. 78). The naibere is "a
  piece of cotton, six feet long, two feet broad, with a longitudinal stripe of
  coloured cloth sewed down the middle", tied at the neck and falling loose, as
  part of a warrior's **formal battle attire** (p. 276); the trade version used
  "a strip of crimson or checked cloth" down the centre, fringed (p. 78).
- **Negative evidence:** the words "merikani"/"americani" occur **zero times** in
  Thomson's entire text.
- Skin garments were still central to Maasai vocabulary in 1905: "the garment of
  calf-skin, and the piece of goat's skin fastened to the waist"
  ([Hollis, *The Masai: their language and folklore*, 1905](https://archive.org/details/masaitheirlangua00holl))
  — PERIOD SOURCE.

Source: [Thomson, *Through Masai Land*, archive.org](https://archive.org/details/throughmasailand01thomuoft).

**The 1890 picture, with confidence:** greased and ochred **sheepskin and scraped
bullock-hide**; cotton present **only** as the **naibere** — a white sheet with a
single coloured stripe, worn as war/prestige dress. **Never an all-over red
plaid.**

Two nuances worth keeping:

- A **crimson or checked element genuinely existed in 1883** — but as a *narrow
  strip sewn down the middle of a white sheet*. The motif is period; the garment
  is not.
- **Do not conflate with the Chagga:** Thomson saw them at Kilimanjaro (1883)
  "enveloped in voluminous lengths of cotton dyed in ochre" (p. 98). Ochred
  *cotton* existed in the region — just not among the Maasai.

⚠️ The popular "Maasai rubbed merikani with fat and ochre to mimic hide" story is
repeated verbatim across commercial sites with **no primary citation and no
date**. Thomson's silence on merikani argues against it for 1883. It is not
implausible — the identical practice is *documented* among the Zulu (§2.3) — but
**do not present it as fact.**

⚠️ Rinderpest is **not** an explanation for cloth adoption here: no period source
links the hide-supply collapse to Maasai cloth. And the timing runs the wrong way
for the game — rinderpest arrives in *1890–91*, so its dress consequences
are still in the future at the start date.

**Still unread:** Baumann (1894) and Merker (1904); dated museum accessions
(British Museum, Pitt Rivers, Smithsonian, V&A) — a dated collected garment would
settle what texts leave open.

### 2.2 The Basotho blanket is period-correct — the suspicion inverts

A trader presented a wool blanket to **King Moshoeshoe I in 1860**; he wore it as
he had worn his kaross, and royal approval sparked mass adoption. Blankets had
already been sold by European traders for some time, and **"by 1872 a large
majority of sheepskin covers had been replaced by poor quality cotton or wool"**
([Basotho blanket](https://en.wikipedia.org/wiki/Basotho_blanket);
[Africa Blanket](https://www.africablanket.co.za/pages/basotho-blanket-history))
— MODERN; treat the 1860 gift story as semi-legendary rather than documented.

**So in Lesotho the blanket is normal dress by 1890** — ~30 years in, ~18 years
past the majority replacement of skins. Three traps:

1. **The iconic branded blanket post-dates 1890 by seven years — now pinned.**
   The **"Victoria England" design dates to 1897**, created by Donald Fraser to
   replace increasingly rare leopard skins and named for Victoria's diamond
   jubilee (Fraser's store at Liphiring opened 1877; Moshoeshoe had secured
   production of "special blankets" in 1876) — MODERN. An 1890 figure wears a
   **plain trade blanket**; the patterned heraldic range is an anachronism.
   (The rival legend that Victoria visited Lesotho in 1897 is explicitly false.)
2. **The usual origin story imports 1897 into 1890.** Sources partly attribute
   the rush to blankets to cattle loss "made worse by rinderpest" — but southern
   African rinderpest is **1896–97**, *after* the game's start (§5). That driver
   has not happened yet.
3. **None of this is about the Zulu** — see §2.3, which has its own period source
   and a different answer. The game has no Basotho village; Lesotho is not
   Zululand.

⚠️ Even the 1860 gift is hedged in the sources themselves ("legend has it",
"possibly a man called Howel") — folklore, not documentation. The 1872 figure
rests on a single weak citation; treat as indicative only.

### 2.3 The Zulu in 1890 are mid-transition — and this is where the seasonal question is answered ✅

**Franz Mayr, "The Zulu Kafirs of Natal. V. Clothing and Ornaments", *Anthropos*
2(4), 1907 — PERIOD SOURCE, and the best single find in this research**
([PDF, UCT emandulo](https://emandulo.apc.uct.ac.za/collection/Mayr/Publications/Mayr_The_Zulu_K-words_of_Natal_V_Clothing_and_Ornaments.pdf);
[JSTOR](https://www.jstor.org/stable/40442221)).

Mayr names the transition himself: the Zulu "was once wholly and solely dependent
on nature for his clothing… the Zulu of that period we will call the
'**Skin-Zulu**' and after the advent of the Whites the Zulu became as regards to
clothing the '**Blanket-Zulu**'."

- ***isipuku***: tanned ox-hide cloak, **"greased and worn by day in cold weather
  as a cloak by males and females. During the night this cloak served as sleeping
  blanket."** Mayr lists it among the things that had "disappeared" by 1907.
- **"On journeys or in cold weather women, like men, protect themselves with
  blankets which take the place of the ox, goat and bush buck skins formerly used
  as cloaks."**
- ***isidwaba***: short skin petticoat for married women, tanned and blackened
  with charcoal — **still current in 1907**, with prices: goat skin ~£1.10, a
  well-made ox hide £3.00 "or formerly an ox".
- Cloaks "were always well greased and appeared then black. Some would mix with
  the grease a small quantity of **red ochre (ibomvu)**."
- And the independent parallel to the unsourced Maasai story: of girls' trade
  cloth, "It is impossible to find out the age of such woollen or cotton blankets
  as they have been **coloured with red ochre and well soaked in grease**."

**For 1890: mid-transition — both Skin-Zulu and Blanket-Zulu visible, with hide
petticoats persisting for married women.** ⚠️ Mayr writes in **1907, in Natal** —
a colony since 1843 and the most cloth-saturated Zulu-speaking region. Pushing
"isipuku has disappeared" back to 1890, or across to Zululand proper, is **not**
warranted.

### 2.3b The kanga is period-correct, and only just ✅

Coastal women from the 1850s–60s bought uncut sheets of six printed handkerchief
squares (*leso*) and sewed them into larger cloths; **by 1875 Zanzibar merchants
were importing purpose-modified leso**, and **1876–1886** is exactly when the
standard kanga consolidated — MODERN, high quality (MacKenzie & Fee, "A Decade of
Design: The Global Invention of the Kanga, 1876–1886", *Textile History* 48(1),
[T&F](https://www.tandfonline.com/doi/abs/10.1080/00404969.2017.1294815);
[Kanga](https://en.wikipedia.org/wiki/Kanga_(African_garment))).

**So the Swahili village can dress women in kanga in 1890 without
anachronism** — as a *fashionable novelty* 4–14 years old, not an ancient
tradition. (The village stood at 6.5S 38.7E when this was written and now
stands at **2.4S 40.6E**, Lamu — see §7.1; the kanga argument is a coastal
one and holds at either point.) Caveat: the **printed proverb/text**, the thing everyone associates
with the kanga, arrives at the *end* of that decade — keep slogans minimal or
absent.

**The trade cloths behind it, and a price gradient worth having.** *Merikani* was
unbleached US cotton sheeting developed in **Lowell, Massachusetts** mills for
the East African market, with a following from the late 1830s — prized for
durability, "unlike its British counterpart which African consumers of any means
shunned". *Kaniki* was Indian indigo-dyed sheeting (and locally, merikani dyed
dark with local indigo). The 1859 gradient: **1 m merikani = $0.14 at Zanzibar,
$0.75 at Tabora, $1.00 at Ujiji**; 16 kg of ivory ≈ 40 m merikani at Tabora
([africanhistoryextra](https://www.africanhistoryextra.com/p/economic-growth-and-cultural-synchretism))
— PERIOD DATA via MODERN SCHOLARSHIP. Cloth *was* the caravan currency.

⚠️ The **kanzu** (coast and Buganda court) is almost certainly correct for 1890,
but its dating rests entirely on tertiary sources — **no period source, no
scholarly citation found. THIN.**

### 2.4 The Tuareg tagelmust — safe, but it is not a hat

Indigo-dyed cotton veil-turban up to 10 m, worn **by men, not women**. Often dyed
by pounding dry indigo into the cloth (water being scarce), which leaches onto
the skin — the "blue men" effect, considered **beautiful and a mark of
affluence**, not an accident. It serves against wind-borne sand, night cold and
day sun, and assuming it is a **rite of passage into manhood**
([Litham](https://en.wikipedia.org/wiki/Litham);
[imuhar.eu](http://imuhar.eu/site/en/imuhartuareg/clothing.php)) — MODERN.

**The design note that matters:** the veil is **not seasonal gear that comes off
in mild weather**. It is worn before others as a matter of propriety — men keep
it up even while eating. Modelling it as "dust protection, equipped during dust
storms" turns a cultural institution into a hat. Model it **always-on**; drawing it
tighter against dust is inference only (§7.2 found no period source for it).

⚠️ **Why men veil is genuinely unknown** — Keenan: "the origin of the veil
remains obscure and conjectural" despite "numerous hypotheses"
([*REMMM* 17, 1974](https://www.persee.fr/doc/remmm_0035-1474_1974_num_17_1_1266))
— CONTESTED. Do not have the game explain it. Duveyrier (1864) is the period
source and was **not** readable; he is also known to have romanticised the Tuareg
("lords of the desert"), so his ethnography needs handling, not quoting.

**The indigo is Kano's, and that part is solid** — Barth (1851–54) documents Kano
cloth reaching "Murzuk, Ghat, and even Tripoli… not only to Timbucktu, but… even
as far as the shores of the Atlantic", with dye pits growing from >2,000 in 1855
to **15,000–20,000 by the end of the century** — so **1890 is the industry at or
near its peak**. A useful cost anchor for the game's economy: a Kano family could
live on 50–60,000 cowries a year including clothing, while a popular dyed robe
cost 2,500–3,000 — **a dyed robe ≈ 4–6 % of a family's annual expenditure**.
Robinson (1896): "it would be well within the mark to say that Kano clothes more
than half the population of the central Sudan." Narrow strips (1.25–6 cm) went
into the salt/natron trade toward Bornu and **Aïr — Tuareg country**
([africanhistoryextra, citing Barth/Shea/Kriger](https://www.africanhistoryextra.com/p/an-empire-of-cloth-the-textile-industry))
— PERIOD SOURCE via MODERN SCHOLARSHIP.

### 2.5 Baganda bark cloth — the one existing vignette that can be affirmed ✅

*Lubugo*, beaten from the bark of the *mutuba* fig, the tree wrapped in banana
leaves to regenerate its bark over about a year; used for clothing, bedding and
partitions; documented by the missionary **John Roscoe, *The Baganda* (1911)** —
PERIOD-adjacent (Roscoe was resident through the 1890s)
([Smarthistory](https://smarthistory.org/olubugo-barkcloth/);
[UNESCO ICH](https://ich.unesco.org/en/RL/barkcloth-making-in-uganda-00139)).
The game's existing Uganda vignette — "bark-cloth dries on frames, smooth as fine
paper" — **is correct and well sourced. Keep it.**

**And it is still the NORM in 1890, which is the datable part:** imported cotton
was present at court and among converts (Swahili-Arab traders reached Buganda
mid-century; Islam became the court religion in 1875), but the barkcloth decline
is mostly *ahead* of the game — Uganda becomes a British colony in **1894**, and
the colonisers "favoured cotton"
([Smarthistory](https://smarthistory.org/olubugo-barkcloth/);
[National Museums Scotland](https://www.nms.ac.uk/discover-catalogue/the-ancient-craft-of-barkcloth-across-the-world))
— MODERN, and the decline is dated only vaguely. **Baganda at large in cotton is the
anachronism here, not barkcloth** (court and converts excepted). Worden, "Tradition and Transition: The
changing fortunes of barkcloth in Uganda"
([TSA](https://digitalcommons.unl.edu/tsaconf/1012/)) is the scholarly treatment
— located, not read.

### 2.6 Does the same person wear more in the cold? — YES for southern Africa, from a period source ✅

**Answered by Mayr (§2.3), and it gives the mechanic directly:** the *isipuku*
ox-hide cloak is "**greased and worn by day in cold weather** as a cloak by males
and females. During the night this cloak served as sleeping blanket." And later:
"**On journeys or in cold weather** women, like men, protect themselves with
blankets which take the place of the… skins formerly used as cloaks."

Three things fall out of that one passage, all usable:

1. The cold-weather cloak is **added over** the everyday dress — the same figure,
   visibly more.
2. **It is the same object as the bedding.** A cloak/blanket is bedroll by night
   and coat by day.
3. **Travel triggers it too**, not only cold ("on journeys or in cold weather").

**Elsewhere the evidence is thin or absent — do not extrapolate this to every
people:**

- **Ethiopian highlands:** the *principle* is supported by Pankhurst (PERIOD via
  MODERN, an unverified snippet, §2.7) — the poor wrapped in a single sheet "by
  day and by night" — and the shamma existed
  in "two heavier weights". But the *gabi*-for-cold-months detail is MODERN and
  THIN, and **no period account of kiremt-season dress was found**.
- **Kalahari/San:** "a fur kaross was used as a covering in cold weather", and
  winter (May–September) frosts thinned food plants so bands split into
  households — **THIN**, tertiary sources only. The kaross as
  cloak-blanket-carrying-bag is consistently reported and safe; the *seasonal*
  claim is not period-sourced.
- **Sahel harmattan: EVIDENCE ABSENT — do not invent.** The harmattan itself is
  well defined (late Nov–mid Mar, cold at night and hot by day), but **no period
  explorer account of harmattan-season wrapping was found.** Barth and Clapperton
  are the leads and were not searchable in the time available.
- **Tuareg: no period evidence.** The only seasonal claims found (winter sweaters
  and vests) are obviously 20th-century tourism copy. Nicolaisen (1963) would
  settle it — and is itself exactly the retro-application risk.

**The structural inference that still stands** (marked as inference): dress here
is largely **cloaks and wraps** — adjustable single pieces, not layered fitted
garments — so the honest seasonal signal is often **how** a garment is worn
(drawn tight, pulled over head and shoulders, wrapped across the face) rather
than how many are worn. Mayr shows the *added cloak* is real for the Zulu; for
peoples without evidence, prefer the "worn differently" reading over inventing an
extra garment.

---

### 2.7 Ethiopian dress — and the period words the game could actually use ✅

**Mansfield Parkyns, *Life in Abyssinia* (resident Adwa in the early 1840s, publ.
1853), read directly — PERIOD SOURCE**
([archive.org](https://archive.org/details/lifeinabyssiniab11853park)):

- The white bordered body-sheet is there, but he spells it **"quarry"**, not
  *shamma*: "was now bedecked in a clean white quarry or sheet, **with red
  border**" (p. 250); and comparatively, "a small cloth wrapped round the body,
  not more than a third the size of the Abyssinian 'quarry'" (p. 379).
- **Negative evidence:** the word "shamma" does **not** appear in the volume's
  full-text index. The period term may simply differ from the modern one.
- He also gives the period orthography of *kiremt*: "I once travelled through a
  whole '**krumt**' or rainy season" (p. 33), and "The season most to be dreaded
  is immediately after the rains (about September)" (p. 32) — useful if the game
  ever puts a season name in a traveller's mouth.

Pankhurst adds that the shamma was "the most characteristic piece of national
clothing as depicted by nineteenth and early twentieth century foreign
travellers"; that the fine *derib shamma* with a check silk band was worn by
chiefs and "usually received… from **Emperor Menelik** as a decoration or
reward"; and that the poor wore "no more than a simple sheet in which the owner
would wrap himself **by day and by night**", the heavier weights doubling as
blanket and shroud
([allAfrica](https://allafrica.com/stories/200103020303.html)) — PERIOD SOURCE
via MODERN SCHOLARSHIP, ⚠️ **but the page returned 403 and this is a search
snippet only. Verify before use.**

## 3. The seasonal work calendar

### 3.1 The Sahel's hungry season IS the rainy season — the best-verified finding

**June–September in the Sahel: it is raining, the granaries are empty, the work
is hardest and food prices are highest — all at once.** The old harvest has run
out and the new one does not come until **October**
([Action Against Hunger](https://www.actionagainsthunger.org.uk/press-releases/the-hunger-season-is-beginning-in-the-sahel-against-the-most-complex-backdrop-in-recent-years);
[Springer, *Reg. Environ. Change*](https://link.springer.com/article/10.1007/s10113-016-0945-z))
— MODERN.

This maps exactly onto the rainfall calendar in `climate-1890.md` (Sahel wet
Jun–Sep, peak August, harvest October) and **inverts the intuition players bring
("rain = plenty"): the green months are the hungry months.**

⚠️ Two caveats. The sources are *modern* food-security literature — a stable
agronomic structure, so retro-projection is reasonable, but it is inference.
And `climate-1890.md` finds the Sahel was climatically **wet** in 1870–95, so in
1890 the hungry season should bite as an ordinary annual rhythm, **not famine**.

### 3.2 Somali: four named seasons, and milk is the signal

**Jilaal** (Dec–Mar, the long dry — livestock migration, milk production falls),
**Gu** (Apr–Jun, heaviest and most reliable rain — pasture, water and milk),
**Hagaa** (Jul–Sep, dry, light coastal rains), **Deyr** (Oct–Nov, short, less
reliable) ([FSNAU](https://fsnau.org/analytical-approach/methodologies/climate);
[nomadilab](https://www.nomadilab.org/post/the-climate-of-somalia)) — MODERN
(climatological). Swayne's period boundaries differ by about a month, and for an
1890 game Swayne wins (§4.0.2).
**The gameplay hook: Gu = milk; Jilaal = no milk and movement.**

### 3.3 Bemba citemene — real, but the record is 1930s

*Chitemene* (ciBemba, "place where branches have been cut for a garden") is the
slash-and-burn system of northern Zambia — MODERN
([Chitemene](https://en.wikipedia.org/wiki/Chitemene)). But the documentation is
**Audrey Richards' fieldwork of 1930–31, 1933–34 and 1957** (*Land, Labour and
Diet in Northern Rhodesia*, 1939) — **RETRO-APPLIED** if used for 1890
([Audrey Richards](https://en.wikipedia.org/wiki/Audrey_Richards)). She recorded
that though men cut the trees, **women supplied most of the labour**.

**No period (1880s–90s) attestation of citemene was found.** Depicting it is
*probably* safe (the system is old and ecologically determined) but leans on
1930s ethnography. The dry-season-cut / pre-rains-burn / sow-with-the-rains
sequence could **not** be confirmed with month precision — **THIN**.

### 3.4 Baganda — the non-seasonal outlier, unverified

The perennial banana economy plausibly means Buganda has no grain harvest season;
the bark-cloth evidence corroborates a tree-crop ecology. But no clean source was
found stating it. **Directionally right, formally unverified — GAP.** Roscoe
(1911) is the right source and was not read here; §7.1 has since read him for
the Ganda year (six months, two seasons), but the banana-harvest question stays
open.

### 3.5 GAP — not researched, do not assume

Hausa millet/sorghum and the dry-season craft/trade economy; Nubian Nile
flood-recession farming and the saqia; Mandinka rice; Zulu/Pedi summer-rain maize
and the first-fruits ceremony; Ethiopian meher/belg and the ox-plough; Sidama
enset; **all fishing seasons (Nile, Congo, the lakes)**; Mongo, Banda, Bambundu,
Lunda, Fang. (Since answered in part: the Hausa market and caravan season in
§4.9, Lunda sedentism and capitals in §4.0.5; §7 adds dress and season for the
rest.)

---

## 4. Transhumance and seasonal presence

This is the section that matters most for the game ("who is not there in the
wrong month?"). Two findings reframe the question itself.

### 4.0 ★★ The emutai: for this game's dates the question is the wrong YEAR, not the wrong month

**The game runs 1890–95. That is precisely the collapse.** A traveller reaching
the Maasai enkang at 2.5S 36.8E in those years should not find a seasonally
reduced camp — he should find a **catastrophe**:

- **1883–87** bovine pleuropneumonia sweeps Maasailand (so it is *already*
  damaged at the game's start);
- **1890–91** rinderpest strikes East Africa — within two years **95 % of the
  buffalo and wildebeest** are dead (Sinclair & Norton-Griffiths, *Serengeti*);
- **1891** the triple disaster: "smallpox decimated the human population,
  rinderpest annihilated the cattle herds and a plague of locusts destroyed much
  of the grassland" — **90 %** of Maasai herds gone;
- **1892** smallpox again; then famine. Famine years in northern Tanzania:
  **1883–6, 1891–2, 1897–1900** (Spear, *Mountain Farmers*).
- Recovery takes **~10 years** — i.e. they are back by ~1901, *after* the game's
  window closes.

**And the answer to "who is not there" is: the Maasai, because they left.** "All
Maasai cattle were wiped out and **the surviving people took refuge with the
agricultural tribes of the edge of the steppe**" (the "all" is the source's
hyperbole: §5.1 gives 80–90 % as the defensible band); some "forage on wild roots or
seek help from agricultural neighbors they once lorded over"; the disease
"**removed the Masai and their cattle from the crater**" — Ngorongoro, which the
game already carries as a natural landmark. Among those who stayed, "cattle
raiding became more desperate and violent as the intricate network of
relationships built upon cattle loans fell apart" (Waller, "Emutai", 1988 —
**abstract only, not verified in full**).
And the sting in the tail: "with the Maasai tribes in such a devastated
condition… **the early Europeans thought they were settling empty lands**."
([1890s African rinderpest epizootic](https://en.wikipedia.org/wiki/1890s_African_rinderpest_epizootic);
[ntz.info](https://ntz.info/gen/n00526.html);
[Old Africa](https://oldafricamagazine.com/rinderpest-brings-disaster-in-the-1890s/))
— MODERN, densely corroborated.

**It is not a Maasai-only story.** Fulani herds lost **80–90 %** (98 % in French
West Africa and German Cameroon); rinderpest reached Ouaddaï by 1891 and Dori
(Burkina Faso) in **April 1891**. The collapse runs west and south straight
through the game's window.

⚠️ **Consequence for the model:** normal transhumance is arguably the *wrong*
model for this game's own dates. Whether to depict this is **design content and
therefore the user's call** — but building seasonal Maasai movement as if 1890
were a normal year would be modelling a year that did not happen.

### 4.0.1 ★ The best mechanic found: "the young men are gone"

Independently attested for two different peoples, and far better game material
than a locked door:

- **Fulani:** "Families tend to remain in wet-season camp while **sending younger
  males** — or, increasingly, hiring non-Fulani herders — **to accompany the
  cattle to dry-season camps**"
  ([Fulani herdsmen](https://en.wikipedia.org/wiki/Fulani_herdsmen)) — MODERN.
- **Tuareg:** "Men from the Aïr spend **five to seven months each year** on camel
  caravans, traveling to Bilma for dates and salt, and then to Kano"
  ([Encyclopedia of World Cultures](https://www.encyclopedia.com/social-sciences-and-law/anthropology-and-archaeology/people/tuareg))
  — MODERN/RETRO-APPLIED. (Note: that is **Aïr (Kel Ewey)**; the game's point is
  **Ahaggar** — applying it there is an extrapolation.)

**The settlement is there; the people the player needs are not.** A camp of women,
children and elders, and the men who know the country are 300 km away with the
cattle. That is the shape to build.

### 4.0.2 ★ Swayne (1895) gives a PERIOD Somali season table — and it disagrees with the modern one ✅

**Swayne, *Seventeen Trips through Somáliland* (1895), from observations
1885–93 — the game's exact date and region — PERIOD SOURCE**
([Gutenberg](https://www.gutenberg.org/cache/epub/57907/pg57907.txt)), verbatim:

> "(1) *Jilál* — **January to April** — the driest season; great heat.
> (2) *Gu* — **May, June** — the heavier rains (little felt on the coast).
> (3) *Haga* — **July, August, September** — the hot weather. The *karíf* wind,
> or south-west monsoon, blows furiously… cold on the Haud and other parts of
> the high interior. (4) *Dair* — **October, November, December** — the lighter
> rains."

⚠️ **This shifts jilal/gu about a month later than the modern FSNAU convention**
(jilaal Dec–Mar, gu Apr–Jun) recorded in §3.2 and in `climate-1890.md`. **For an
1890 game, Swayne wins** — he was on the ground in the exact years.

And the dispersal is quantified by the same period eyewitness:

> "When rain has fallen, and the grass is green, camels, sheep, and goats are
> sometimes **not watered for three months**. We often found **tens of thousands
> of camels and sheep grazing at least forty miles from water**."

**So in the rains the people are 40 miles from the wells** — a well-side location
is *empty* in the wet months and crowded in jilal. The Haud is "for the most part
uninhabited during the dry season (January to April)"
([Haud](https://en.wikipedia.org/wiki/Haud)) — MODERN, unsourced for the 19th c.
but agreeing exactly with Swayne. Note also that **birkeds (reservoirs) are a
20th-century addition**: before them families ranged over hundreds of kilometres
between seasons, so **1890 ranges are longer than modern ones**.

⚠️ **Not transferable: Berbera.** The best-documented emptying in Africa —
"**by the first week in April, Berbera is again deserted, nothing being left to
mark the site of a town lately containing 20,000 inhabitants**", with "**lions
commonly seen at the town well during the hot weather**" (Burton, *First
Footsteps in East Africa*, 1856 — PERIOD, multiply corroborated;
[Wikisource](https://en.wikisource.org/wiki/First_Footsteps_in_East_Africa/Chapter_10))
— but Berbera is at **10.43N 45.01E**, and the game's Somali point stood
~550 km south of it when this was written (5.5N). The village has since moved
north to **9.0N 45.0E** on the Haud (§7.1), so the gap is now ~160 km — still
Burton's coastal town rather than the interior village, so this remains not
directly transferable. It would need a coastal port to use; the game has one,
Berbera itself, as a port city.

### 4.0.3 Maasai transhumance, if a normal year is ever modelled

Two corrections to the naive picture, both worth having:

- **Dry-season movement is to the HIGHLANDS**, not to the river — Maasai shift to
  **higher, better-watered** ground where forage stays green, and to the lower
  grasslands in the rains. The opposite of "dry season = go to the water".
- **An enkang is never fully empty.** Bomas of 6–12 households cluster into
  neighbourhoods centred on a permanent water point, each with "**a core of
  people who resided there permanently**". It is *reduced*, not abandoned.
  ([FAO, Maasai socio-historical context](https://openknowledge.fao.org/server/api/core/bitstreams/0ce87f59-bca8-48ad-aa67-51fed1898f1f/content/x5552e05.htm))
  — MODERN/RETRO-APPLIED; the direction is PERIOD since §7.1 (Thomson). ⚠️
  **No source gives month boundaries** for Maasai
  transhumance; keying it to the rift calendar is inference, not citation.

⚠️ **Do not encode "Il-Maasai pastoralists vs Il-Kwavi agriculturalists" as
fact.** Berntsen, "The Enemy Is Us: Eponymy in the Historiography of the Maasai"
(*History in Africa* 7, 1980) shows the dichotomy is a colonial-era misreading:
**"Iloikop" meant "enemies" generically**, not an ethnic category, and Thomson,
Fischer and Baumann took the terminology from local traders "without rigorous
verification". All Maa-speaking groups depended on agricultural neighbours for
grain
([Cambridge Core](https://www.cambridge.org/core/journals/history-in-africa/article/abs/enemy-is-us-eponymy-in-the-historiography-of-the-maasai/EA59D6497D0D3F3101AA2BB7877329F8))
— MODERN; the received 19th-c. view is CONTESTED. Prefer a
pastoral–agricultural *continuum*. **This is the same failure the game's own
language/direction mechanic is about: outsiders' names for insiders' realities.**

### 4.0.4 ★ The Okavango flood pulse is inverted — now period-confirmed and shipped

At **19.0S 22.5E** (the former Batwa point, now `wayeyi-village`, §1) the water arrives **when
the sky is driest**: the Angolan summer rains (Nov–Mar) feed the Cubango and
Cuito, the pulse becomes noticeable **March–April at the panhandle**, and reaches
the distal area at Maun **June–August** — "while most river systems flood during
the local rainy season, **the Okavango does the opposite — its waters peak in the
middle of the dry season**, when rainfall in Botswana has stopped entirely and
the surrounding Kalahari is at its most parched." The floodplains are inundated
**in the dry winter**; the flood recedes as the hot summer rains begin, and
**molapo (flood-recession) farming** keys to that recession
([Okavango Delta](https://en.wikipedia.org/wiki/Okavango_Delta)) — MODERN, but
**physical geography, so retro-application to 1890 is far safer here than for any
cultural claim in this document**.

This is a genuinely surprising, verifiable, historically safe seasonal mechanic.
When written the game could not express it because the people at that
coordinate were the wrong ones (§1); since then §7.3 confirms the inversion from
period sources (Andersson's June–August months) and `okavangoFloodAt`
(`src/systems/season.ts`) ships it.

### 4.0.5 Bemba and Lunda are sedentary — no month empties them

- **Bemba:** occupied year-round; the *village* relocates every **5–6 years** on
  the citemene cycle — a different axis of mobility, not a seasonal one.
  ⚠️ The 5–6 year figure comes via the Encyclopedia of World Cultures (ultimately
  Richards, 1930s); **not verified against Richards directly**.
- **Lunda:** sedentary with **permanent capitals** — "since the **1890s**
  Mwansabombwe (Mwata Kazembe's capital) has been one of the largest centres of
  trade, population and culture in the Luapula Valley with a population estimated
  at **50,000**" ([Lunda Kingdom](https://en.wikipedia.org/wiki/Lunda_Kingdom))
  — MODERN, and dated on the game's own decade. Village form: circular clay
  houses round a central meeting house, **alternate generations building on
  opposing hemispheres of the circle**, main gardens fanning out at a distance —
  a concrete layout rule for design.md §4.5.

### 4.0.6 The Tuareg "village" is a category error

Rural Tuareg settlement is **clusters of six to ten nomadic tents**, each tent one
nuclear household **named for the married woman who owns it**. Duveyrier (1864 —
PERIOD) set out to study them "sous la tente, au milieu de leurs habitudes à demi
nomades" — he confirms **tents, not villages, as the unit**. And the settled
Ahaggar oasis gardens were worked by **harratin** (tenant gardeners) and
**iklan** (servile class), not by the imajeghen nobles the player expects to meet
([Encyclopedia of World Cultures](https://www.encyclopedia.com/social-sciences-and-law/anthropology-and-archaeology/people/tuareg);
[Tamanrasset](https://www.britannica.com/place/Tamanrasset)) — MODERN.

The **azalai** salt caravans ran **twice yearly, departing November and March**
(Taoudenni from Timbuktu; Bilma/Fachi from Agadez) — but ⚠️ the only near-period
figure in the source is a **1906** camel count; treat the Nov/March rhythm as a
well-attested traditional pattern rather than documented-for-1890
([Azalai](https://en.wikipedia.org/wiki/Azalai)) — THIN for 1890.

### 4.1 The older anchors (Mbuti, San) — still the least certain

**Mbuti honey season — a real month range.** In the Ituri there is a **"honey
season", usually around July and August**, during which Efe hunter-gatherers
**move deep into the forest**
([ResearchGate](https://www.researchgate.net/publication/32171186_Honey_and_Holidays_The_Interactions_Mediated_by_Honey_between_Efe_Hunter-Gatherers_and_Lese_Farmers_in_the_Ituri_Forest))
— MODERN. Mbuti live in flexible bands of 20–100, net-hunting cooperatively
(women set the nets, men drive the game), and **part of the year live alongside
farming villagers, trading labour for goods and garden produce**
([Peaceful Societies, UNCG](https://peacefulsocieties.uncg.edu/societies/mbuti/))
— MODERN.

**So: in July–August the camp is deep in the forest and the village edge is
empty** — exactly the mechanic wanted. Two caveats: the honey-season source
concerns the **Efe**, the Mbuti's neighbours, not the Mbuti proper; and the
forest/village oscillation rests on **Turnbull, *The Forest People* (1961)** —
1950s fieldwork, **RETRO-APPLIED**, and contested. **The period source that would
fix this is Stanley's Emin Pasha Relief Expedition through the Ituri, 1887–89 —
contemporaneous with the game's start.** Not reached — high-value gap.

**San / the Kalahari Debate — the wet-disperse/dry-aggregate model is 1960s, and
it is ideologically loaded.** It comes from the **Harvard Kalahari Project (Lee
and DeVore)** — RETRO-APPLIED — who chose the Kalahari believing the San exhibit
"an elementary form of economic life", to be understood once "stripped of the
accretions and complications" of contact with other groups. That is, the model
was built by *deliberately subtracting* the San's real entanglement with
neighbours. **Wilmsen's *Land Filled with Flies* (1989)** argued from historical,
archival and archaeological data that the San were **a historically-constituted
underclass within larger social formations**, and that the isolationist picture
was "analytically distorting and… politically pernicious for living groups"
([Kalahari Debate](https://en.wikipedia.org/wiki/Kalahari_Debate);
[Kuper 1992, *Social Anthropology*](https://onlinelibrary.wiley.com/doi/10.1111/j.1469-8676.1992.tb00240.x))
— MODERN, **CONTESTED and genuinely unresolved**.

**Why this bites at exactly our date:** the revisionist case is strongest around
1890, when many San stood in **client relationships to Tswana cattle-holders**
rather than roaming a timeless wilderness. The game's existing San vignette —
grass shelters, poisoned arrows, ostrich-egg water stores, eland paintings older
than memory — is **the pure isolationist image**. Nothing in it is false, but as
a *total portrait* of 1890 it takes a side in a live scholarly fight, on the side
with the weaker historical evidence. **Siegfried Passarge was in the Kalahari
1896–98** — a genuine period source almost inside the window. Not reached; the
highest-value unread source for this village.

**GAP:** Tuareg salt-caravan (azalai) months; Maasai transhumance months; Somali
well-concentration geography; Fulani transhumance; Bemba/Lunda village-shifting
cycles; **the Okavango flood-pulse timing** (the peoples were confirmed, the
flood months not from a period source). Since answered in part: azalai
departures (§4.0.6, THIN for 1890), Somali wet-season dispersal and the Haud
(§4.0.2), the Bemba five-to-six-year cycle and permanent Lunda capitals
(§4.0.5), the Maasai dry-season move to the highlands (§7.1, months still
absent), Fulani transhumance (§4.0.1, MODERN only), and the Okavango flood
months (§7.3, PERIOD).

---

## 4.9 Seasonal daily life at eye height — period evidence

### ★ The fire image, and a period thermometer

**Barth, *Travels and Discoveries in North and Central Africa* vol. 2 — PERIOD
SOURCE, mined via the archive.org full text**
([archive.org](https://archive.org/details/travelsdiscoveri02bart_2)):

- p. 600: schoolboys **"in the cold season, and with scarcely a rag of a shirt
  on, sitting round a miserable fire as early as four o'clock in the morning,
  learning their lessons."** — **the eye-height image for the fire-glow
  requirement**: pre-dawn cold-season fires, under-dressed figures round them.
- p. 62: **"Starting early in the morning, we felt cold very sensibly, the
  thermometer standing at 48° Fahr."** — **8.9 °C, measured, in period.**

Modern climate agrees: Kano January lows **13–14 °C**, extremes to **8 °C**;
Timbuktu coldest nights **~10 °C**; Agadez lows **11.7 °C** against 27.9 °C highs
— MODERN. **The Sahel night is genuinely cold enough to want a fire.**

⚠️ **San night fires:** firelit night gathering is well documented (Wiessner,
*Embers of society*, [PNAS](https://www.pnas.org/doi/10.1073/pnas.1404212111)) —
**but that work is about talk and sociality, not warmth.** The night fire is
real; the "for warmth" motive is **not sourced** here — §7.3 supplies it from
Passarge (San huddled at a fire after a frost night). Kalahari winter nights do
dip below freezing: typical winter nights near freezing, snaps to ~−5 °C
(Passarge, PERIOD), extremes to ~−9 °C (Ghanzi station record, MODERN) — see
§7.3.

### ★ The market has a season, and the caravans stop for a physical reason

- **Barth p. 150: "The market-place is necessarily much less frequented during
  the rainy season, when most of the people are busy with the labours of the
  field."** — PERIOD. **The market empties in the rains.**
- **Barth p. 416:** stalls "have the great inconvenience in the rainy season,
  that while they do not exclude the rain, they retain the humidity." — PERIOD.
  **The stalls leak and go clammy.**
- **Barth p. 240: "camels from the coast will not stand the effects of a rainy
  season in Negroland."** — PERIOD. A **physical, non-negotiable** reason
  caravans do not move in the rains — better than a generic "dry roads".

**A period market contrast, exactly on the game's era** — Dubois, *Timbuctoo the
Mysterious* (1896), PERIOD: Jenne **"cries 'Commerce! commerce!' at every step of
the way"**, shops on three sides and the mosque on the fourth, women selling
vegetables, milk, fish, shea butter, spices, soap, firewood — while **Timbuktu's
market "is the most miserable in the world"**, only women with little baskets and
calabashes. **In the 1890s Jenne is the rich market and Timbuktu a shadow.**

⚠️ **Market-week correction:** the **7-day week prevails throughout Hausaland**
and the Islamized savanna; the **4-/8-day** weeks belong to the **forest zone**
([*J. African History*](https://www.cambridge.org/core/journals/journal-of-african-history/article/abs/notes-on-traditional-market-authority-and-market-periodicity-in-west-africa1/31871FCD18E53DFB68BCC9345ADF2923))
— MODERN. **Do not give Kano a 4-day ring.**

### ★ Indoor vs outdoor in the rains — the intuition is BACKWARDS

In Barth's Sahel, people do **not** retreat indoors in the wet season; they move
**out to field huts** (the Ethiopian highlands, where the house is for cold or
wet nights, are the exception — §7.1):

- **Barth p. 400:** "Most of them have fixed villages, where they live **during
  the rainy season, attending the labours of the field**." — PERIOD.
- **Barth p. 628:** "people **during the rainy season dwell in huts, scattered
  through the fields**, while during the dry season they retire to the tops of
  the mountains." — PERIOD. A seasonal **residence shift**.

**Game implication: in the rains a village looks EMPTIER, not more shuttered** —
the people are out in field huts and the market is thin. It sits beside §4.0.1
("the young men are gone"), which thins a camp in the DRY season instead: two
emptinesses, in different seasons and for different peoples.

### The rains destroy mud architecture — period-confirmed

- **Park p. 264:** "**fourteen huts which had fallen** in this manner, since the
  commencement of the rainy season." — PERIOD.
- **Barth p. 425:** a hut and **the granary** "had fallen in" — PERIOD; also
  confirms the granary standing **inside the courtyard**, behind the same light
  fence of mats and thorn.
- **Park p. 382:** a bridge "is carried away **every year** by the swelling of
  the river in the rainy season." — PERIOD. Annual, expected destruction.

⚠️ **Pre-rains re-thatching as a *scheduled communal* practice: THIN** — the
damage is period-attested, the scheduled repair is not.
⚠️ **Granaries visibly filling and emptying: NOT ATTESTED** anywhere, period or
modern. A reasonable inference from the harvest cycle — **designer inference, not
history.**

### ⚠️ The Great Mosque of Djenné did not exist in 1890

The original fell to ruin under Sekou Amadou (**1818–43**); Caillié saw ruins in
1828; **the mosque standing today was built 1906–07**. Dubois' 1896 plates are
titled "**The Ruins of the Old Mosque**" and "**The Cemetery in the midst of the
Ruins**" — the ruined interior was in use as a graveyard
([Great Mosque of Djenné](https://en.wikipedia.org/wiki/Great_Mosque_of_Djenn%C3%A9))
— MODERN + PERIOD confirmation. The famous **crépissage festival is post-1907**,
an anachronism in an 1890 game by 17 years.
(The game's own mosque is **Timbuktu's Djinguereber** — a different building,
standing since 1327, unaffected by this.)

### ⚠️ "Dry season = war season" is regionally INVERTED

- **Southern Africa: the opposite.** Campaigns could not run in the grassless dry
  season — no grazing for oxen and horses — and the Zulu **preferred January**, a
  wet summer month
  ([Greaves, Anglo-Zulu War tactics and logistics](https://www.anglozuluwar.com/images/Journal_2/4_Tactics_and_Logistics_-_AG.pdf))
  — MODERN. **On the southern plateau, war follows the grass, i.e. the rains.**
- **Sahel dry-season raiding: NOT CONFIRMED.** "razzia" returns **zero matches**
  in Barth vol. 2 despite Barth having accompanied Bornu raids. **Do not assert.**

### ⚠️ The dry season is not agriculturally empty

**Barth p. 602:** "This remarkable change in the aspect of the country, and this
**second harvest, which takes place in the middle of the cold season**…" —
PERIOD. There is an irrigated **second, cold-season harvest** in the Sahel.

### Water in the dry season — period-attested crisis

**Park among the Moors at Benowm — PERIOD:** "The scarcity of water was greater
here than at Benowm"; "hungry cattle licked up the withered grass"; "**This great
scarcity of water was felt severely by all the people of the camp**" (p. 187);
Moors departing "on account of the scarcity of water" (p. 161). Strong for the
dry-season water crisis, **conflict at the water point**, and dying stock.

## 5. The 1890 overlay: rinderpest, and it reshapes the start date

An Italian force occupied **Massawa in 1885**; cattle imported from India or
the Arabian Peninsula to supply the troops introduced the virus, which swept
coastal Eritrea in **1887–88** (§5.1: do not assert a single year)
and "entered the continent in 1888" (sources are internally inconsistent by a
year; the standard framing is **1888–1897**)
([1890s African rinderpest epizootic](https://en.wikipedia.org/wiki/1890s_African_rinderpest_epizootic);
[Oxford Research Encyclopedia](https://oxfordre.com/africanhistory/display/10.1093/acrefore/9780190277734.001.0001/acrefore-9780190277734-e-375))
— MODERN. Senegal River **by 1891**; East Africa **1890–91**; **stalled north of the
Zambezi from July 1892 until March 1896** (§5.1), then Zimbabwe, Mozambique, Botswana, South Africa, Namibia
and southern Angola. Mortality: **80–90 %** of cattle (the defensible band, §5.1) (and, in Ethiopia, of buffalo
and antelope too); ~**5.2 million** cattle south of the Zambezi.

**Maasai *emutai* ("to finish off completely") is a STACK, not one event:**
bovine pleuropneumonia **1883–87**, rinderpest **1891**, smallpox **1892**, then
famine; the rains failed again 1897–98
([Maasai people](https://en.m.wikipedia.org/wiki/Maasai_people);
Waller, "Emutai: crisis and response in Maasailand 1883–1902", in Johnson &
Anderson eds., *The Ecology of Survival*, 1988,
[T&F](https://www.taylorfrancis.com/chapters/edit/10.4324/9780429310249-5/emutai-crisis-response-maasailand-1883%E2%80%931902-richard-waller))
— MODERN, high quality. **The pleuropneumonia predates the game: Maasailand was
already damaged in 1890, before rinderpest arrived.**

Waller's human consequence is the part that matters for a village scene: some
Maasai **abandoned pastoralism temporarily and took refuge with agricultural
neighbours**, and among those who stayed, **"cattle raiding became more desperate
and violent as the intricate network of relationships built upon cattle loans
fell apart"** — the crisis destroyed the *social* fabric (cattle loans were the
kinship-and-obligation system), not only the herds.

**The period eyewitness is Oscar Baumann**, whose Maasai expedition ran
**1891–93** (*Durch Massailand zur Nilquelle*, 1894). From Ngorongoro: "Large
numbers of the woeful creatures who now populate Masailand congregated around the
thorn fence of our camp. There were skeleton like women with the madness of
starvation in their sunken eyes, children looking more like frogs than human
beings" ([ntz.info](https://ntz.info/gen/n00051.html)) — **PERIOD EYEWITNESS,
dated squarely inside the playable window.**
⚠️ The "two-thirds of the Maasai died" figure is **CONTESTED** — it traces to a
German lieutenant's impression. Treat all such fractions as colonial estimates,
not census.

**Ethiopia — the *Kifu Qen* ("Evil Days"), 1888–92**, possibly the worst famine
in Ethiopia's recorded history; **as much as a third of the population died**.
Pankhurst attributes it to a *combination* — rinderpest, harvest failure,
drought, locusts, armyworm — not cattle plague alone
([Pankhurst & Johnson](https://www.taylorfrancis.com/chapters/edit/10.4324/9780429310249-4/great-drought-famine-1888%E2%80%9392-northeast-africa-richard-pankhurst-douglas-johnson);
[Kaplan, *Paideuma* 36, 1990](https://journals.ub.uni-frankfurt.de/paideuma/index.php/paideuma/article/download/1185/1322/1919))
— MODERN, high quality. **The Sidama village sits inside this: a game starting in
1890 in the Ethiopian highlands starts in the middle of a catastrophe.**

**Who is NOT affected in 1890–95** — southern Africa is clean until **1896**: the
**Zulu** (28.4S), **Pedi** (24.5S), **San** (22.5S) and **Wayeyi** (19.0S).
Rinderpest arrives there in 1896, just after the game's window (the calendar
stops at 31.12.1895, design.md §5.1).

### 5.1 Corrections and closures from the deeper pass

**★ Camels ARE immune — now verified at the authoritative source.** FAO, *Manual
on the Preparation of Rinderpest Contingency Plans*: **"Camels are apparently not
infected and appear to have no role in rinderpest transmission and
maintenance."** ([FAO](https://www.fao.org/4/x2720e/X2720E02.htm)) — MODERN,
AUTHORITATIVE. Consequence, independently stated: "communities such as the Maasai
were hit hard while the **Somali people and Gabra were almost untouched as they
relied on camels**." **The game's Somali point (now 9.0N 45.0E, the Haud — it
was 5.5N when this was written, see §7.1) sits in exactly the camel-dependent
interior** to which this applies; the move north only strengthens the fit.

**★ But the Tuareg take an INDIRECT hit worth having:** "Across the sahel,
rinderpest **exterminated pack oxen needed to deliver grain to Saharan oases**."
Their own herds survive; the **grain-freight system that feeds the oases does
not**. A price-and-supply shock rather than a herd shock.

Also from the FAO manual, useful for the game's own fauna: severe disease in
**cattle, buffalo, yaks**; **highly susceptible wildlife** = African buffalo,
eland, **giraffe**, lesser kudu, **warthog**; **less susceptible** = antelopes,
hippopotamus.

**★ The Bemba premise collapses — they were NOT a cattle people.** The disease
did reach the region (north of Lake Nyasa **July 1892**; the Luangwa by Feb
1896), but the Bemba "settled in a **tsetse fly-infested region, making it
challenging to raise cattle**" and lived by **citemene finger millet**. Sunseri's
general rule: "pastoral societies faced devastation while **tsetse-belt regions
had few cattle anyway**." What rinderpest destroyed for them was **game** — it
killed "many of the indigenous antelopes along its southward course" — and their
economy ran on **elephant ivory**. **In 1890–95 the Bemba are an independent,
ivory-and-slave-trading, millet-farming, cattle-less power** under the paramount
Chitimukulu; "when the British arrived on the scene in 1890, the Bemba were still
an independent political state"
([Bemba people](https://en.wikipedia.org/wiki/Bemba_people);
[zambianhistory.com](https://www.zambianhistory.com/agriculture)) — MODERN.
**Model it as game depletion, not herd loss.**

**★ Buganda: rinderpest is the wrong crisis.** The cattle blow landed on the
**neighbours** — "as a result of rinderpest in 1891 'all the countless herds of
cattle died' in **Bunyoro and Nkore [Ankole]**" (Lugard reported the same). Those
are the cattle kingdoms; **Buganda is banana-based**, and cattle mattered mainly
as manure for the groves. What actually dominates Buganda in 1890–92 is the
**religious civil wars**: Mwanga II ousted by a Muslim coup in 1888, restored in
1890 by a Protestant–Catholic coalition allied with the IBEAC; **Lugard arrives
1890**; in 1892 the Protestants and Catholics resume their war
([Protectorate of Uganda](https://en.wikipedia.org/wiki/Protectorate_of_Uganda))
— MODERN. ⚠️ **Do not use sleeping sickness** — that epidemic is 1895–1906,
at the very end of the game's window at the earliest.

**★ The Sudan: rinderpest arrived BEFORE the game starts, on top of the worst
famine in Sudanese memory.** ***Sanat Sitta***, "the Famine of the Year Six"
(**1889–90**), "**the greatest of all Sudanese famines**", countrywide — drought,
insecurity, the cost of feeding Mahdist armies, Kitchener's grain blockade, and
"**a rinderpest epizootic depleted cattle stocks… at the end of 1889**".
"Between 1889 and 1892 the Sudan suffered its most devastating and terrible
years" ([Springer](https://link.springer.com/chapter/10.1057/9781137383877_4)) —
MODERN. **A traveller at the game's Nubian coordinate in 1890 stands on a
militarised frontier, at the tail of that famine, in a region whose herds are
already gone.** (The Khalifa's invasion of Egypt was crushed at **Toski, 3 August
1889 — near Abu Simbel, right at that coordinate**.)

**★ Menelik gets STRONGER from the famine — the counterintuitive one.** It "**contributed
directly to the pace of the southern expansion**" because "communities already
devastated by famine and epidemic were in no position to sustain military
opposition", and it "allowed Menelik to draw on the masses of Amhara peasantry.
With them he assembled an immense army"
([Menelik II's conquests](https://en.wikipedia.org/wiki/Menelik_II%27s_conquests))
— MODERN. **In 1890–95 Menelik is expanding, not collapsing.**

**★ The Zulu kingdom does not exist in 1890.** Britain annexed the remainder of
Zululand in **1887**, and "**in 1890 Dinuzulu was captured by the British and
exiled to the island of Saint Helena for seven years**"
([Zulu Kingdom](https://en.wikipedia.org/wiki/Zulu_Kingdom)) — MODERN. **A
British colony with its king deported.** Likewise the **Pedi** state is gone: the
Transvaal "divided Sekhukhuneland into small tribal units… which effectively
destroyed one of the greatest empires of the century" after 1879.

**Dates and figures, tightened:**

- ⚠️ **The entry year is CONTESTED.** The specialist survey (Sunseri, Oxford
  Research Encyclopedia) titles it "**1888–1897**" and dates the Italian cattle
  import to **March 1888**; other sources say 1887. **Game-safe: "landed with
  Italian army cattle at Massawa in the late 1880s (1887–88)."** Do not assert a
  single year. (Trap: Italy *occupied* Massawa in 1885 — that is a different
  event.) The cattle came from "**either India or the Arabian Peninsula**".
- ⚠️ **Mortality: "over 90 % continent-wide" is the headline; 80–90 % is the
  defensible band.** Sunseri concedes contemporaries "used vague terms" with
  "few veterinarians on the ground" — **these are impressionistic colonial
  estimates, not counts.** "90–95 % everywhere" is not defensible.
- **The Zambezi line, precisely:** north of it from **July 1892**; crossed **March
  1896** (Bulawayo 3 March, diagnosed by Charles Gray); Cape **1897**. So "halted
  at the Zambezi" means *stalled north of it for four years*, not absent.
- **Period names for it:** Hausa ***sannu*** (from the greeting of sympathy);
  East Africa ***sadoka***; Maasai ***enkidaaroto*** ("destruction"); Borana
  Oromo ***ciinna***.

**★ Baumann's quote — the citation, and a warning for the German text.** It sits
at **Baumann 1894, pp. 31–32**, narrative date **mid-March 1892** — inside the
game's window. ⚠️ "Walking skeletons" is **not his phrase**; it is a paraphrase
that drifted into circulation, and the widely-quoted English renderings silently
delete his "children looking more like frogs than human beings". **Do not compose
German text by back-translating the English.** Verbatim German verified from the
[Gutenberg original](https://www.gutenberg.org/files/68057/68057-h/68057-h.htm)
and usable as-is:

> "ein abgemagertes, halb blödsinniges Massai-Weib wankte mit stierem Blick durch
> das Lager, die Ueberreste der Trägermahlzeiten sammelnd."
> "die erste jener schrecklichen Hungergestalten, die wir nun täglich im
> Massailande sehen sollten, und die, vom Honig der Waldbienen und von wilden
> Früchten lebend, einem sichern Tode entgegen gehen."

And his own period observation of the wildlife die-off: it struck "**nicht nur
Rinder, sondern auch Büffel, Gnus und Antilopen**".

**★ The one dress link that IS sound — the shield, not the shuka.** The Maasai
shield (***elongo***) was made of **buffalo hide**, "**only male buffalo skin**,
which they acquired by hunting"
([Google Arts & Culture](https://artsandculture.google.com/story/the-elongo-the-power-of-the-maasai-shield/VAISgEywZgThIQ);
[Met Museum](https://www.metmuseum.org/art/collection/search/311103)) — and
rinderpest killed **~95 % of East African buffalo in two years**, which Baumann
himself recorded. **So the shield-hide supply demonstrably collapsed in the same
years as the cattle** — as a renewal failure over years, not overnight (§7.1's
glut warning). Both legs independently sourced.
⚠️ **Still do not assert** a rinderpest→Maasai-cloth-adoption link: no scholarly
source makes it. And the period account of famine diet says they ate "bones,
skins and even horns **of slaughtered cattle**" — slaughter by-products, **not
worn garments or shields**. Do not claim that.

**A framework worth knowing — and it is contested.** Kjekshus, *Ecology Control
and Economic Development in East African History* (1977), argues pre-colonial
East Africans actively managed their environment and that rinderpest broke that
control: fewer cattle and cultivators → **bush regenerated → tsetse expanded** →
land became unusable, blocking recovery. He cites Baumann 1894:31–32 directly.
⚠️ **CONTESTED** — a well-known target of critique in African environmental
history (over-reliance on colonial impressions, romanticising a pre-colonial
equilibrium); the specific critiques were not retrieved.

**Remaining GAP:** how the post-1896 game die-off affected **San** subsistence —
for hunter-gatherers the *game* collapse, not the herd collapse, is the
catastrophe, and it lands just after the game's window. No source found.

---

## 6. What is still missing

> **STATUS (cleanup, 28.09.2026).** This list predates §7. Since then §7 gives
> every people named below a dress-and-season entry (Sidama resolves to a
> confirmed GAP); §4.9 covers market-stall seasonality, indoor/outdoor life in
> the rains, dry-season water journeys the harmattan/Kalahari night
> temperatures and the warmth fire (Barth's dawn fire; Passarge's San in §7.3), and gives Barth's period support for the market and caravan
> parts of the hypothesis below; §1.1 and §7.2 (Ohrwalder) settle the Nubian
> region's 1890 government; Thomson (§2.1), Baumann (§5.1), Passarge (§7.3),
> Stanley (§7.4) and Roscoe (§7.1) have been read. Still open: Merker (1904),
> fishing seasons, granary and re-thatching timing, and the building, craft and
> marriage parts of the hypothesis.

Unresearched or thin when written: **Mongo, Banda, Bambundu, Lunda, Fang, Mandinka, Bambara,
Berbers, Nubians, Sidama** (dress and calendar alike); all fishing seasons;
seasonal daily life at eye height almost entirely (market-stall seasonality,
warming vs cooking fires, granary filling/emptying, pre-rains re-thatching and
re-mudding, indoor/outdoor life in the rains, dry-season water journeys);
harmattan and Kalahari night temperatures.

One structural pattern is **promising but unsourced**, so it is recorded as a
hypothesis only: the "dry season is when everything else happens" rhythm —
caravans, building, craft, marriage — which would fit the hungry-season evidence
(wet = all hands farming and stores empty; dry = food, dry roads, free labour).
**Not asserted.**

**Highest-value unread sources, in order:** Thomson (1885), Baumann (1894) and
Merker (1904) for Maasai dress; **Passarge (1896–98)** for the San against a
period source rather than a 1960s model; **Stanley's Ituri accounts (1887–89)**
for period Mbuti; the **Mahdiyya** for the Nubian region's actual 1890
government; **Roscoe (1911)** for the Ganda year.

---

## 7. Second dress pass (TASKS point 137) — seasonal dress by educated guessing

**Why this section exists.** Point 120g shipped a deliberately narrow rule: a
cold-weather cloak for the **Zulu alone**, because Mayr (§2.3) is the one period
source among the game's peoples, and nothing for anyone else because §2.6 found
the evidence absent. The project owner reversed that on 16.07.2026: where period
proof is thin, an **educated guess grounded in indicia** is wanted — clear
regional and seasonal differences wherever they are *plausible*. §2's negative
findings stay above, unedited, as what they were; this section is the second,
deeper pass. The bar every inference must clear: a **physical driver** the
climate research states, a **garment the people demonstrably had**, a
**plausible use**, and **no costume cliché**. An inference whose indicia cannot
be named is invention and does not ship.

New marker in this section: **INFERRED**, always followed by the indicia it
rests on.

### 7.0 ★★ The cross-cutting find: one re-tie, three peoples, three garments

§2.6's structural inference — that dress here is cloaks and wraps, so the honest
signal is **how** a garment is worn rather than how many — is now **confirmed by
three independent period sources on three different peoples, in the same rule**:

- **Maasai** — Thomson (1885) p. 276: *"The kid-skin garment which hangs at his
  shoulder is now folded up, and tied tightly round his waist like a belt, **so
  as to leave his arms free**."*
- **Baganda** — Roscoe (1911): *"A man wore a barkcloth knotted over the right
  shoulder… hanging down like a Roman toga; **when at work, he tied a band round
  the waist**, to keep the barkcloth together, and allow him the full use of his
  arms."*
- **Somali** — Swayne (1895): *"**for a fight** the chest and arms are left bare,
  the part which was thrown over the shoulders being **wound many times round the
  waist**."*

Three garments (kidskin, barkcloth, cotton tobe), one identical re-tie:
**shoulder-drape → waist-belt, to free the arms.** PERIOD, triple-attested.

**But it fires on ACTIVITY, not on season** — and that is itself the finding:
the record hands the game a *work/fight* toggle far more clearly than it hands
it a *season* toggle.

### 7.1 East and the Horn — the seasonal signal is real, but DISPLACED

The headline of this pass: east of the Nile the evidence for seasonal *dress* is
genuinely thin (§2.6 was right), but the seasonal signal exists — it just does
not land on the body. It lands on the **hut**, the **sleeping place** and the
**week**.

#### Maasai (−2.5, 36.8 — village at 1731 m): the hides go on the HUT

- **Climate, PERIOD and it settles the equator question.** Thomson: *"a night of
  low temperature — and even frequently of intense cold… you rise, shivering, in
  the morning, to see the grass covered with **hoar frost**, and then in the
  afternoon find yourself perspiring… with the temperature above 90° Fahr."*
  **Hoar frost at dawn, 90 °F by afternoon, at this village's altitude.** The
  cold is a NIGHT, not a season — exactly as `coldnessAt` says.
- **The reading — INFERRED, and it is architectural.** Thomson, twice
  independently: *"To keep out the wind a composition of cow's dung was liberally
  plastered over the boughs. This sufficed for the dry season, but **for the rainy
  one a further covering of hides had to be laid upon it**"*; and of a stone
  kraal, *"holes in the centre, which **in the inclement weather could be covered
  with bullock's hides**"*. Indicia: two independent PERIOD passages, both
  answering the rains with hides on the DWELLING. Fully compatible with the
  ochred-leather figure — it never touches the garment.
- **§4.0.3 UPGRADE: RETRO-APPLIED → PERIOD.** Thomson has the transhumance
  direction from a period pen: *"moving up from the plains to the **highlands in
  the dry season** and vice versa in the wet season."* Months still absent; the
  counter-intuitive direction is no longer an inference.
- ⚠️ **A passage the next reader will misread.** Thomson: *"it was simply
  wonderful to see how the men would lie in the open air without a shred of
  clothing, and with the temperature at the freezing-point."* **"The men" are his
  own coast porters, not Maasai** — the next paragraph turns to the damp cold
  being *"singularly fatal to the coast natives"*. NOT evidence about Maasai
  practice.
- ⚠️ **Rinderpest and hides — chased, and it inverts.** FAO (MODERN): sheep and
  goats mostly survive rinderpest (subacute form); cattle die at ~90%. Mapped onto
  Thomson's gendered dress, the **warrior's sheepskin sits on an unaffected supply
  while the women's ox-hide garment sits on the collapsed one** — INFERRED. But
  the timing trap runs the other way: mass death is a short-term **glut** of
  hides, not a shortage; any scarcity is a renewal failure over years, not an 1891
  event. The rinderpest→cloth-adoption link is NOT asserted (no scholarly source
  makes it).
- Hollis (1905) Plate II shows *"Masai elder wearing a fur cloak"* — the cloak is
  period-attested, but the caption explains its shape (*"supposed to resemble a
  cobra's hood"*) and says **nothing about weather**. Do not turn it into a
  winter coat.

#### Swahili (−2.4, 40.6 — Lamu; MOVED 16.07 from −6.5, 38.7): nothing seasonal — but something WEEKLY

> **STATUS — the village was moved, and this section records why.** The old
> point sat 0.69° from Zanzibar while the next-closest village↔port pair in
> the world is 4.16° away, a factor of six; and that spot is **Bagamoyo**,
> which in 1890 is not a village at all but German East Africa's capital and
> the caravan terminus. The village now stands at **2.4S 40.6E — Lamu**, one
> of the oldest and most characteristic Swahili towns, 4.2° clear of Zanzibar,
> on land, in region East, in the same east-rift climate zone and clear of the
> design.md §4.2 village-river clearance. Nothing below changes: the New (1873) dress evidence and
> Burton's season names are coastal-Swahili evidence and apply at Lamu as at
> Bagamoyo.

- **§2.3b UPGRADE: THIN → PERIOD.** §2.3b said the kanzu's dating "rests entirely
  on tertiary sources — no period source found". There is one. **Charles New,
  *Life, Wanderings and Labours in Eastern Africa* (1873)**, PERIOD, gives the
  whole outfit with its in-world names: *"a loin cloth… called **kikoi**… Next
  over this is drawn the **kansu**, a long, straight, narrow garment… often of
  white calico… Upon this is worn a **kisbao**, a kind of sleeveless waistcoat…
  On great occasions, and generally on Friday… the **joho** is worn. This is a
  long overcoat of fine cloth… reaching to the very heels… sometimes a red fez…
  a white needleworked cap, called **kofia**, and about this is bound the
  **kilemba** or turban."*
- **The reading — INFERRED, and the honest cycle is WEEKLY.** The only period
  statement locating the joho in time locates it on **"great occasions, and
  generally on Friday"** — not on weather. Indicium: that sentence. A game that
  puts the joho on for the cool *kipupwe* is inventing; a game that puts it on
  **on Fridays** is quoting New. The calendar already knows the day.
- **Burton (1872) reframes the equatorial question, PERIOD:** *"where tropical
  downfalls are heavy, the excessive humidity intercepting the solar rays… **make
  the rainy season the cold weather**."* And: *"It has **two winters**; the
  shorter in December, and in **July the longer**."* He gives the period in-world
  season names — **Kipupwe** (first winter, Jul–early Aug), Kaskazi, Masika Mku,
  Kausi/Kusi, Demani — and notes the Zanzibaris reckon **five** seasons.
  **In period understanding the rains ARE the cold season** in equatorial East
  Africa. Useful for design.md §13's in-world words.
- **Seasonal dress change: GAP.** No period source states coast dress changes with
  the monsoon.
- ⚠️ Burton's izar/kilemba/burka passages describe the **Omani-Arab elite of
  Zanzibar town**, not mainland Swahili villagers; Burton himself: *"Respectable
  Wasawahili dress like Arabs."* And his blanket-coats and *"bit of fire"* against
  chills are advice to **European sailors**, not a description of Swahili
  practice — the easiest misreading in that chapter.

#### Somali (9.0, 45.0 — the Haud; MOVED 16.07 from 5.5, 45.0): the one real seasonal dress change — and the point was moved to where it applies

> **STATUS — the recommendation below was acted on.** The village stood at
> 5.5N/349 m, the *Guban* half of Swayne's own contrast, so the karif muffle
> he documents could not honestly apply to it. It now stands at **9.0N 45.0E,
> 964 m — the Haud**, the high interior Swayne names, which is also the more
> canonical Somali pastoral heartland. The karif tobe-over-the-head is
> therefore SHOWN in the game (design.md §19.15) rather than held as a gap.
> The move exposed a real model bug on the way: 9.0N/45.0E classified as
> `congo-north`, because the east-rift rule stopped at lat < 6 and nothing
> covered the Horn — the moved village would silently have been given the
> Congo's unimodal June–September rains. There is now a `horn` climate zone
> keyed to Swayne's PERIOD four seasons (jilal driest with great heat, gu the
> main rains, haga Jul–Sep hot and dry with the karif, dayr Oct–Dec the lesser
> rains); its month table rains from April and peaks in May, a month ahead of
> Swayne's gu (May–June, jilal Jan–Apr, §4.0.2) — so it reads jilal Jan–Mar
> and gu Apr–Jun, arid throughout and far drier than the rift
> beside it. The reasoning that led there is kept in full below.

- **The best single find of the pass.** Swayne (1895, fieldwork **1885–93** — the
  game's exact decade and region), PERIOD, gives the tobe **and its states**:
  *"The tobe is a simple cotton sheet… about fifteen feet long, and is **worn in
  a variety of ways**. Generally it is thrown over one or both shoulders, a turn
  given round the waist, and allowed to fall to the ankles. **In cold weather the
  head is muffled up in it after the fashion of an Algerian 'burnouse.'** When
  sleeping round a camp fire the body is **enveloped in it from head to foot, as
  in a winding-sheet**. …for a fight the chest and arms are left bare, the part
  which was thrown over the shoulders being wound many times round the waist."*
  **One cloth, four documented configurations, from an eyewitness on the exact
  people in the exact years.** Nothing else in this research is this clean.
- **The cold is a WIND in the HOT season, and altitude-gated.** Swayne's period
  table: *"(3) **Haga** — July, August, September — the hot weather. The **karíf**
  wind… blows furiously. It is **hot in Guban**, with sand-storms, but **cold on
  the Haud and other parts of the high interior**."* The intuitive "harsh dry
  season = cold" is **wrong** here: *jilál* (Jan–Apr on Swayne's period reckoning)
  is *"the driest season; great heat"*.
- **The reading — INFERRED:** in the karif (haga, Jul–Sep) the tobe goes up over
  the head as a burnouse; otherwise it drapes. Indicia: (a) Swayne's explicit
  *"In cold weather the head is muffled up in it"*, (b) his explicit location of
  the cold in haga via the karif, (c) both from one source, one people, the game's
  own years.
- ✅ **GEOGRAPHY CAVEAT — RESOLVED by moving the point.** Swayne puts that cold
  *"on the Haud and other parts of the high interior"* (~8–9°N, 1000 m+), and his
  own contrast is that the same wind is *"hot in Guban"*. The game's Somali
  village stood at 5.5°N, 45.0°E — south of the Haud and low, i.e. in the Guban
  half of that sentence — so the muffle was defensible **for the Haud and not at
  that coordinate**. Of the two honest options (move the point north into the
  Haud/Ogo, or hold the muffle as GAP-at-this-latitude and use the tobe's three
  location-free states), the FIRST was taken on 16.07: the village is now at
  **9.0°N, 45.0°E, 964 m — on the Haud**, so Swayne's muffle applies to it
  directly and is what the game shows.
- Also PERIOD: some tobes *"dipped in red clay… of a bright burnt-sienna colour"*;
  the elite **khaili**; *"In no tribe that I have seen do the Somáli women cover
  the face"*; married women's hair in *"a chignon, enclosed in a dark blue bag"*.
  And the cold-morning image: the men *"**warming their spears**, thereby storing
  up heat for ten minutes longer to comfort their hands on their cold morning
  march."*
- ⚠️ **Camels are immune to rinderpest** (FAO) — the Somali are the one East
  African people the game's window does NOT devastate. Their cloth economy is
  imported cotton, untouched. Do not import the Maasai catastrophe here.

#### Sidama (6.7, 38.4 — village at 1801 m): GAP, and a NEW category-error trap

- ⚠️⚠️ **"Sidama" in a period source means the OMO BASIN — not this people.** The
  source that looks decisive is **Jules Borelli, *Éthiopie méridionale: journal de
  mon voyage aux pays Amhara, Oromo et Sidama* (1890, fieldwork 1885–88)** —
  published in the game's start year, naming the Sidama in its title, and he wears
  the dress himself. **It cannot be used.** Borelli defines his own term in his
  annexe: *"Les pays sidama sont bornés au nord par la Godjeb et s'étendent sur la
  **rive gauche de l'Omo**… **A l'est, les pays sidama ont pour limites le
  territoire des Arroussi-Galla**"* — and lists Kaffa, Garo, Zingéro,
  Koullo/Daouro. **His "Sidama" is a 19th-century regional cover term for the
  Omo-basin kingdoms, bounded on the EAST by Arsi country; the game's village at
  38.4°E lies ~130 km east of the Omo, outside it entirely.** His dress
  descriptions (the nettle-fibre *dosseh*; the Koullo embroidered trousers) belong
  to Kullo/Dawro and Janjero — **different peoples**. Transferring them would be
  the §1 category error, and WORSE than the existing ones, because it would carry
  a period citation and therefore look settled.
- **Nuance for §1, offered as a finding.** §1 says the word "Sidamo" does not
  exist at the 1890 start (coined 1891). Compatible — but **"Sidama" was already
  in European print as a REGIONAL label before 1891** (Borelli's 1890 title,
  fieldwork from 1885). Both hold: the derogatory *Sidamo* is the 1891 coinage;
  *Sidama* in period European usage names an Omo-basin **region**. The practical
  consequence is sharp: **a period source saying "Sidama" is probably not talking
  about this village.**
- **Sidama (Hawassa) dress ~1890: GAP.** Confirmed after direct searching of
  Parkyns, Borelli and Donaldson Smith. **The §2.6 gap stands.**
- **Climate, PERIOD, measured — and it settles the altitude question.** Borelli's
  own highland journal: *"Malgré la latitude, le climat est relativement froid"*
  (the period traveller names the equator paradox himself); *"Le temps est froid;
  — huit degrés et demi"* (8.5 °C, measured); *"La terre est blanche de givre; le
  froid me coupe le visage"*; *"Le froid est vif. J'ai la figure et les mains
  gercées par une véritable bise."* **Hoar frost and 8.5 °C in the Ethiopian
  highlands, period-measured** — an ELEVATION effect, year-round, not a season.
- **What CAN be shown is behavioural, and it is period-sourced — for highlanders
  generally (Parkyns, Tigray-observed, marked as such).** Two mechanics:
  * **§2.7 UPGRADE — the day-cloth IS the night-blanket, now direct from the
    period source** (§2.7 had it only as a 403'd Pankhurst snippet): *"It is the
    custom always to sleep naked, but **covered with the quarrie or cotton cloth
    worn in the daytime**; and the only bedding used is a piece of native-tanned
    leather."* This anchors §2.6's mechanic (2) for the highlands as well as for
    Mayr's Zulu.
  * **The season moves the BODY, not the wardrobe** — INFERRED, indicium: this one
    Parkyns sentence: *"In these hot climates… **it is more usual to sleep out of
    doors**; the 'arat' inside of the house being used for **cold or wet weather
    only**."* Compounds with §4.9's Barth finding (the rains move people out to
    field huts) as the same class of mechanic.
- ⚠️ **The cloak-over-the-head is NOT a cold gesture in Ethiopia.** Donaldson
  Smith (1894–95), PERIOD: *"It is the custom of the Abyssinians to **hide their
  faces under their cloaks when they are eating or drinking**."* This is
  **propriety** — exactly parallel to §2.4's warning that the tagelmust is not a
  hat. If the game pulls a highlander's cloak over the head in cold,
  period-literate eyes read *eating*, not *freezing*. (Parkyns' *"Roll your head
  completely up in your cloth, which will then act as a respirator"* is real and
  *"always adopted by the natives"*, but his stated rationale is **miasma/fever**,
  not warmth.)
- ⚠️ **The Amhara are not the Sidama — and in 1890–91 that is the whole point.**
  The doubled white-and-red *shamma* is solid PERIOD for Abyssinians (Donaldson
  Smith: *"eight feet long and **doubled**… pure white, with a scarlet band…"*,
  matching Parkyns' *"clean white quarry or sheet, with red border"* across 50
  years). But at this coordinate in 1890–91 an Amhara in a shamma is **Menelik's
  conquering soldier** — the Sidama are being conquered in 1891 (§5). Dressing the
  villagers in shammas would put **the invader's uniform on the invaded**.
- The *gabi*-for-cold-months detail remains **MODERN and THIN** — no period
  support found; not upgraded.

#### Baganda (0.75, 32.55 — ~1200 m): nothing, and the record RULES OUT the obvious guess

- **Garments, PERIOD (Roscoe, resident through the 1890s)** — confirms §2.5: *"The
  clothing of the people was universally the picturesque barkcloth. A man wore a
  barkcloth knotted over the right shoulder… like a Roman toga… The women wore
  barkcloths wrapped round their bodies… These cloths were of a rich **terracotta
  tint**."* **Terracotta, not brown** — a free accuracy win for the renderer.
  Skins are the OLDER and COURTLY layer, not the poor one: *"King Semakokiro first
  forced his people to go about clothed; prior to his reign the people wore no
  clothes but small skins"*; gatekeepers wore *"finely-dressed skins"*.
- **Climate, PERIOD, the flattest year of the five:** *"In Uganda there was
  **seldom a full month, even in the driest season, in which some rain did not
  fall**… the rainy season occurring between February and June was termed **Togo
  mukazi**… the second rainy season from August to November was called **Dumbi
  Musajja**, because of the thunder."*
- **§3.4 PARTIAL UPGRADE — the Ganda year is six months long.** Roscoe: *"**A
  season of rain followed by drought made up a year**; accordingly, the people
  regarded the year as consisting of **six months**, or moons, and they called it
  the **mwaka**."* PERIOD, in-world, and the season names are **gendered**
  (*mukazi* = woman, *musajja* = man — the thunder season is the male one). Exactly
  the kind of in-world word design.md §13 wants.
- ⚠️⚠️ **NEW TRAP: a second barkcloth means SACRED, not cold.** The tempting
  inference was "two barkcloths in the cold". It is wrong. Every Roscoe occurrence
  of the second cloth is ritual status: twin-parents (*"the father wore two
  barkcloths, one knotted over each shoulder"*), the King's investiture (*"robed
  him with two barkcloths"*), priests (*"she dressed like one of the priests with
  two barkcloths"*). **Indicia against the cold reading: four independent
  passages, all ritual, none weather.** A game that adds one for warmth writes a
  costume error that a period reader parses as *"this peasant is a priest"*.
- **Baganda seasonal dress: nothing** — no month without rain, no cold season, and
  the record positively argues against the obvious guess. The only period
  dress-state change Roscoe gives is the **work belt** (§7.0).
- ⚠️ Roscoe's index entry *"feeling cold, 287"* is under **Ghosts** — the dead feel
  cold, and graves are lined with thatch *"to keep off the cold"*. Do not let a
  full-text search turn Ganda eschatology into Ganda outerwear.
- ⚠️ Cotton is the anachronism, not barkcloth (§2.5) — reconfirmed.

#### What the game can defensibly show — East and the Horn

| People | What changes with the season |
| --- | --- |
| **Maasai** | **Nothing on the figure — the hides go on the HUT** (Thomson, PERIOD, twice). Compatible with the ochred-leather ruling. Bonus, now PERIOD: the camp moves **up to the highlands in the DRY season**. |
| **Swahili** | **Nothing seasonal — the *joho* goes on for great occasions and FRIDAYS** (New, PERIOD). A weekly rhythm the calendar can already compute. |
| **Somali** | **The one real seasonal dress change: in the karif (Jul–Sep) the tobe is muffled over the head** (Swayne, PERIOD, exact people and years). ✅ That cold is on the **Haud**, and the village was moved there (9.0N 45.0E, 964 m) so the finding applies to it; the game shows the muffle. The other three tobe states are location-free. |
| **Sidama** | **Nothing — GAP.** No period source describes Hawassa dress; the one that seems to (Borelli) means the Omo basin. What CAN be shown: **sleeping outdoors normally, indoors in cold or wet** (Parkyns, Tigray-observed), and the day-cloth as night-blanket. **Never an Amhara shamma — in 1891 that is the invader's dress.** |
| **Baganda** | **Nothing — and the record rules out the obvious guess** (the second barkcloth is priesthood). Only the **work belt**. |

**Bottom line for the east:** §2.6's verdict was broadly right — seasonal *dress*
evidence east of the Nile is thin, and where it exists (Swayne) it is a
**how-worn** signal exactly as §2.6 predicted, not an extra garment. What this
pass adds is that the seasonal signal is real but **displaced**: onto the **hut**
(Maasai), the **sleeping place** (highlands) and the **week** (Swahili).

### 7.2 Sahara and Sahel — ★★ the headline: §2.6's "EVIDENCE ABSENT" is upgradable, and the answer is NOT the tourist image

**Method note that makes the negatives real.** Full texts were downloaded and grepped
locally rather than trusted from search snippets: Barth vols 1–3, Park, Caillié
vols 1–2, Thomson (*Atlas*), Burckhardt (*Nubia*), Ohrwalder, Robinson
(*Hausaland* + *Dictionary*). One trap nearly cost the negatives: **archive.org OCR
uses double spaces, so multi-word greps silently return zero.** Every phrase search
was re-run against whitespace-normalised copies. **The negatives below are
post-normalisation and are therefore real, not artefacts.**

**★★ THE CONVERGENCE.** Across **every** period source read, the recorded response
to cold in this belt is **fire, shelter and architecture** — and where a garment
answers, it is always a **cloak or wrap already on the body**, drawn closer or
doubled as bedding. **Not one period source describes a person visibly putting ON a
seasonal garment** (Thomson's Berber seasonal garments are worn underneath,
below). Seven independent observers, one convergent answer: that is
what makes §2.6's "worn differently, not worn more" reading *defensible* rather
than merely convenient.

#### Tuareg (23.2, 5.8 — Ahaggar, village at 2110 m)

- **Garments, PERIOD (Barth, 1850–51, Kel Owi of Aïr).** The veil under its period
  orthography: *"the black **'tesilgemist'** or lithám, which covers the whole face,
  leaving nothing but the eyes visible, and **the shawls wound over this and round
  the cap**"*. Everyday: *"blue shirts, and a black shawl round the face"*. Over the
  tobes, *"the principal people wear **a red bernus thrown across their
  shoulders**"* — occasion/prestige wear. **The veil is a Kano product**: Barth's
  Kano export list names *"the **ráwani baki, or black lithám**"*. The Tuareg veil
  is *bought*, not made.
- **Climate.** MODERN: Tamanrasset (1400 m) January mean min **5.4 °C**, **frost
  ~29 days/yr**, absolute min −6 °C; Assekrem (2780 m) winter nights regularly
  below freezing, −12 °C recorded. **The game's point at 2110 m sits between the
  two — freezing winter nights are physically certain.** PERIOD MEASURED (Barth,
  February): *"the thermometer in the morning indicating only **5° above
  freezing-point**"*.
- ⚠️ **The harmattan framing does NOT apply here.** Its extent is ~5–20°N; this
  point is at 23.2°N. This is **Saharan winter**, not harmattan — and at ≤10 mm/yr
  there is barely a wet season to contrast with. (`harmattanAt` already returns ~0
  here; that is correct, not a bug.)
- **The reading — INFERRED.** Two Barth passages carry it. **13 December, in the
  mountains:** *"a cold wind made our old friend the chief **shiver** and regard
  with feelings of envy my **thick black bernús**"*. **31 December, on the salt
  caravan:** the companion *"began to complain of the **intense cold**… while I
  seemed to be so comfortable in my warm clothes"*, and presents a cheese as a
  *"**mágani-n-dári**"* — *"**a remedy against the cold**"* — the joke being that
  the real magani-n-dari is Barth's bernus. And Barth's own reaction: the hints
  *"effected nothing more than to make me **draw my warm clothing closer round my
  body**."*
  Indicia: (a) the bernus/cloak is period-attested in Tuareg-country caravans as
  *the* garment against cold, and is coveted and gift-worthy — therefore **not
  universally owned**; (b) an in-language idiom exists for an anti-cold remedy
  (*dari* = cold, confirmed independently in Robinson 1899), and its referent is a
  cloak; (c) the gesture actually recorded is **drawing the existing wrap closer**,
  in the Sahara, in late December; (d) 2110 m freezes.
  → **Same tagelmust and tobe year-round; in the cold months a bernus/shawl about
  the shoulders for those of rank who own one, and the wrap drawn closer. For
  everyone else the change is tightness and posture, not a new garment.**
- ⚠️ **The dust-veil trap, TESTED AND NEGATIVE.** Searching the normalised
  period texts for "over/across/round the face", "cover the face", "conceal the
  face", "muffled" yields **no source describing the tagelmust drawn differently
  against dust, sand or cold**; **"harmattan" occurs ZERO times in Barth vols 1–2.**
  The veil-tightened-against-the-sandstorm image is inference at best — keep it
  modest.
- ⚠️ **Nicolaisen (1963): fieldwork 1947–63 — RETRO-APPLIED**, could not be
  consulted directly, and therefore **no seasonal clothing claim in it is
  verified. Do not cite it for 1890** — it is exactly the retro-application risk.
- ⚠️ **No red fez on a Tuareg.** Barth: red caps *"are an article **quite foreign to
  the original dress of the Tarki**, and are obnoxious to the tribes of pure
  blood"*.
- ⚠️ Barth's Tuareg are **Kel Owi of Aïr**, not Ahaggar (§4.0.1 already flags this
  extrapolation).

#### Berbers (31.7, −7.2 — High Atlas, village at 914 m)

- **Garments — PERIOD, and almost exactly on the game's date: Joseph Thomson,
  *Travels in the Atlas and Southern Morocco* (1889, fieldwork 1888).** Shluh
  women: *"They wear **a single sheet of woollen or cotton cloth wound round the
  body**, the ends meeting over the breast, where they are attached by **two silver
  clasps**… further fastened and adorned by **thick cords in gay colours** coiled
  round the waist."* Men (notables): *"a huge turban, and voluminous haik, and
  enveloped besides in a creamy-coloured burnous"*. The haik itself: *"**nothing
  more nor less than a very large woollen blanket, heavier than any used in
  England**."*
- **Climate — the INVERTED case in this scope.** Per `climate-1890.md`, >~31°N
  coastal is a **winter-rain** regime, so the High Atlas is **cold AND wet**
  Nov–Mar, hot and dry Jun–Aug. **The harmattan does not reach here at all.**
  Thomson's text is saturated with *"snow-clad"*, *"the winter snows of the
  Atlas"*, *"shut in by the snows of winter"*.
- **★ The one people with a DIRECT PERIOD STATEMENT of seasonal dress** — and the
  honest reading is the disappointing one. Thomson, of Shluh women:
  *"**Underneath they wear other garments according to the time of the year.**"*
  **The seasonal change he records is UNDERNEATH the outer sheet — i.e. not
  visible.** The silhouette (wound sheet, silver clasps, cord belt) is **the same
  in both seasons**.
- **What Thomson DOES put on show is the SETTLEMENT.** Berber houses *"are built…
  with the object of **keeping out the winter's cold** at the expense of light and
  ventilation"*; the low doorway *"in inclement winter weather was kept closed"*;
  livestock indoors because *"the quadrupeds help to keep the room cosy and
  comfortable by **their vital fires**"*; a raised bed *"intended to raise the
  sleeper **above the cold damp floor**"*; silos *"for the **winter storage of grain
  and fodder**… goats when shut in by the snows of winter"*; and high-glen men with
  *"eyes bleared and rheumy, as of men who spend half their lives in
  semi-darkness and amidst pungent smoke, as is indeed his fate in some districts
  **for two or three months in the year**."*
- INFERRED (indicia: the haik is a heavy woollen blanket; Thomson records it drawn
  *different ways* — *"drawn round by the chin and held there by the hand"*, at
  Amsmiz *"held by both hands… to form a narrow slit quite a foot long"*, at
  Safi/Mogador *"nothing but one eye is shown"*): the outer sheet is the adjustable
  piece and can defensibly be drawn closer or over the head in the cold-wet months.
  ⚠️ **But Thomson attributes that variation to PLACE, not season** — a seasonal
  draw is inference, not his statement.
- ⚠️ **Do not veil Atlas Berber women.** Thomson is explicit that at Demnat they
  *"**do not veil their faces**… they move about **without the haik**"*. The veiled
  woman belongs to the **towns** (Marrakesh, Safi, Mogador). This matches the
  tourist image of Morocco, so per the bar it needs MORE evidence — and the period
  source says the opposite.
- ⚠️ **No djellaba**: grep for jellab/djellab/jelab across Thomson returns **zero** —
  GAP, do not add one as a winter coat.
- ⚠️ The burnous is period and present but Thomson shows it on a **sheikh/notable**
  — prestige, not universal.

#### Nubians (21.8, 31.6 — Wadi Halfa)

- **PERIOD but DATED (Burckhardt, journey 1813–14 — 77 years early):** north of
  Derr *"the dress is usually **a linen shirt only**… **or the woollen cloak of the
  peasants of Upper Egypt**"*. At Taka: *"Both sexes wear the common Nubian dress,
  **a Dammour shirt, and a cloke of the same stuff thrown over the shoulders**"* —
  **the cloak is part of standard dress, year-round.** ⚠️ And directly on the game's
  coordinate: *"**South of Derr, and principally at Sukkot and in Mahass, grown up
  people go quite naked**"* — Wadi Halfa lies in that reach. **1813,
  pre-Turkiyya/pre-Mahdiyya Islamisation — do NOT project onto 1890.**
- **PERIOD AND ON THE GAME'S DATE (Ohrwalder, *Ten Years' Captivity in the Mahdi's
  Camp*, publ. 1892, eyewitness 1882–92).** The Mahdi *"made curious regulations
  regarding the manufacture of **jibbehs**… they should be made of **damur, a rough
  cotton fabric of the Sudan**, and if torn, they should be mended with new patches
  or old rags, but that **on no account should a new jibbeh ever be worn**"*, and
  *"the poorest of clothes should be worn, the feet bared or in sandals"*. The
  prescribed dress: *"a **takia** (skull cap)… a **turban**… the **jibbeh**; a pair
  of **drawers**; and a **girdle made of straw**."* Drift by ~1890: *"Jibbehs were
  still worn, but their ragged condition… gave way to **as much embellishment as
  such a garment would admit of**."* The patches' origin: Khartoum's looted
  *"coloured stuffs were cut up and utilised for making the patches"*.
- **★ Bonus economy fact (PERIOD, Burckhardt): cloth IS money here.** *"one piece of
  Dammour is exactly sufficient to make one shirt for a full grown man; this is
  called **Tob**… one dollar was paid for two Tob"*; the Tob divides into two
  *Ferde*, the Ferde into two *Fittige*, which *"serve for nothing else than a
  currency"*; blood-money = **1000 Tob Dammour**.
- **Climate.** Effectively rainless (≤10 mm/yr). PERIOD on the cold: Burckhardt — on
  the Nubian desert road *"neither trees nor shrubs are any where found…
  passengers are obliged to **carry wood with them** to dress their meals, and **to
  warm themselves in winter**"*. Ohrwalder, Omdurman: destitute prisoners
  *"remained naked, **scorched under the burning sun by day, and perished with cold
  at night**"* — the diurnal swing, in period, in Sudan; and troops built *"small
  mud shelters, evidently made… to **protect themselves from the cold and strong
  winds**"*. ⚠️ Summer dust here is the **haboob**, not the harmattan.
- **The reading — INFERRED, and unusually clean.** The Mahdist jibbeh is a
  **doctrinally fixed uniform with an explicit religious injunction against better
  clothes**. **A religiously mandated uniform is, by construction, not seasonal.**
  For any Mahdist-aligned figure in 1890 the honest answer is **nothing changes**.
  The cold is real and period-attested — and the recorded responses are **carried
  firewood** and **mud wind-shelters**: architecture and fire, never a garment. The
  one garment indicium: Burckhardt's shoulder-cloak is standard year-round dress, so
  the adjustable piece exists; INFERRED that it is drawn closer on winter nights.
- ⚠️⚠️ **"farwa" is a FALSE FRIEND.** In Arabic elsewhere it is a fur/sheepskin
  *coat*. Ohrwalder shows that in Mahdist Omdurman it is a **sheepskin to sit and
  pray on**: *"One slave is especially told off to carry the '**farwa**' or sheepskin
  **to the mosque**"*; the Khalifa *"seated on his sheepskin"*. **Do not render a
  farwa as a winter coat** — precisely the lexical slip that would manufacture a
  fake winter garment.
- ⚠️ Wadi Halfa in 1890 is the **Anglo-Egyptian garrison frontier** (§1), not
  Mahdist-ruled — the jibbeh is the dress *across the line*. **GAP: no eyewitness of
  ordinary Wadi Halfa villager dress in 1890 was found.**

#### Hausa (12.0, 8.5 — Kano, village at 486 m) — ★ the richest indicia in the pass

- **Garments, PERIOD (Barth, Kano chapter, 1851).** Kano's commerce is *"the cotton
  cloth woven and dyed here… in the form of **tobes or rigona**; **túrkedi**, or the
  oblong piece of dress of dark-blue colour worn by the women; the **zenne** or
  plaid, of various colours; and the **ráwani baki, or black lithám**."*
  PERIOD (Barth, a Hausa town): *"for the man, **a wide shirt and trowsers**, mostly
  of a dark colour… **a light cap of cotton cloth, which is negligently worn**…
  **Only the wealthier amongst them can afford the 'zenne' or shawl, thrown over the
  shoulder like the plaid of the Highlanders.**"*
  PERIOD (Robinson, *Hausaland*, 1896 — on the game's date): *"His turban will take
  perhaps **thirty yards**… an additional garment… **up to a hundred yards**"*;
  Thomson's *"**elephant tobe**… quite sufficient cloth in one of them to cover that
  quadruped"*.
- **★ THE *GWADO* LEAD — chased to a verdict, and it does NOT confirm.** Tested
  against the period lexicon, **Robinson, *Dictionary of the Hausa Language* (1899)
  — PERIOD**:
  * *"**bed**, n. **gad(d)o**"* — Barth's thick zenne *"gádo"* is named for the **bed**.
  * *"**blanket**, n. **bergo** or **burgo**"* — **not** gwado.
  * *"**cloak**, n. **alkebba**"*; *"**shawl, made in strips**, n. **alkil(l)a**"* —
    **the same word Barth lists as a zenne kind in 1851**: two independent period
    sources, 48 years apart, on the same Kano shawl.
  * *"**rug, woollen sleeping-**, n. **kilishi**"*.
  * *"**cold**, n. 1. **dari**, sainyi… 3. **spec. c. felt at night funturu**"*.
  **Verdict: *gwado* is NOT CONFIRMED as "blanket" in the period lexicon** — the
  1899 word for blanket is ***bergo/burgo***. What IS confirmed: Barth's *gádo* zenne
  is *"white and black and of thick thread"*, and *gado* means **bed**. So a
  thick-thread zenne named for the bed is **plausibly a sleeping-cloth** —
  **INFERRED** from the name plus the material note, stated by no source. **Do not
  upgrade it.** (Bargery 1934 is where *gwado* = thick woven blanket would be
  checked — **RETRO-APPLIED by 44 years**, not consulted: **GAP**.)
- **Climate.** Harmattan core late Nov–mid Mar, worst January, diurnal swing
  15–20 °C. Kano January lows 13–14 °C, extremes to 8 °C (MODERN); **Barth measured
  48 °F = 8.9 °C in period.** The **hungry season is the rainy season** (§3.1).
  PERIOD (Barth): a **second, irrigated harvest *"in the middle of the cold
  season"*** — confirmed by normalised grep.
- **★ The reading — INFERRED, and it is WEALTH-STRATIFIED.** The answer is neither
  "nothing" nor "they put on a coat":
  (a) Night-cold is **named in the language**: ***funturu*, "cold felt at
      night"**, a dedicated period lexeme beside *dari* — salient enough to
      lexicalise, not a traveller's fancy (it names the cold, not a season).
  (b) A period **idiom** ties a garment to it: *"**mágani-n-dári**"*, "a remedy
      against the cold", whose real referent is a thick cloak (Barth).
  (c) **The objects exist and Kano makes them**: a thick-thread zenne (*gádo*), a
      strip shawl (*alkilla*), a blanket (*bergo*), a cloak (*alkebba*), a woollen
      sleeping-rug (*kilishi*).
  (d) But the zenne is **wealth-gated**: *"**Only the wealthier** amongst them can
      afford"* it (Barth).
  (e) The period eye-height image is the poor with **nothing extra**: Barth's
      schoolboys *"in the **cold season**, and with **scarcely a rag of a shirt
      on**, sitting round a **miserable fire** as early as four o'clock in the
      morning."*
  (f) The indoor answer is **fire and architecture**: Robinson (1896) — the clay
      bedstead with *"a hollow space where a **fire is lighted**… to prevent **the
      sleeper suffering from cold**"*.
  → **In Kano's harmattan the rich man puts a *zenne* over his shoulder; the poor
  man sits at a pre-dawn fire in the same rag he wears in August.** Note too that
  Hausa dress is **already voluminous year-round** (100 yards) — beyond the rich
  man's zenne there is no "add a layer" room in it.
- ⚠️ **"harmattan" occurs ZERO times in Barth vols 1–2 and ZERO in Robinson's
  *Hausaland*** — the word is old in English, but these two period observers *in the
  exact region* do not use it; **do not put it in a Hausa mouth on their
  authority.**

#### Bambara (13.45, −6.27 — Ségou) and Mandinka (11.5, −9.0)

- **PERIOD but DATED (Mungo Park, 1796–97 — 94 years early):** *"The dress of both
  sexes is composed of **cotton cloth, of their own manufacture**; that of the men
  is **a loose frock, not unlike a surplice**, with **drawers**… and **white cotton
  caps**. The women's dress consists of **two pieces of cloth**… one of these they
  **wrap round the waist**… the other is **thrown negligently over the bosom and
  shoulders**."* And Park generalises on his own authority: *"**This account of
  their clothing is indeed nearly applicable to the natives of all the different
  countries in this part of Africa**"* — which is why one entry covers both peoples.
  PERIOD (Caillié, 1827–28): the ***coussabe*** — *"a piece of cloth two yards long…
  doubled and sewed together, with holes left for the arms… **a sort of shirt
  without sleeves**"*, of blue *pagne*.
  Mandinka head-dress: the ***jalla***, *"a narrow stripe of cotton cloth, **wrapped
  many times round**, immediately over the forehead"*. Cotton is locally made: a
  woman *"will spin from **six to nine garments** of this cloth in one year"*.
  Period Mandinka lexeme from Park's own vocabulary: *"**Cold, *ninno***"* — cold is
  a named thing in the language here too.
- **★ The reading — INFERRED, and the best single indicium is Park's own adverb.**
  The woman's second cloth is *"**thrown negligently** over the bosom and
  shoulders"*. *Negligently* names an arrangement that is **loose by default and can
  therefore be drawn close** — the garment that would change is **already on the
  body, year-round**. And the cold is severe enough to force the issue: **Park,
  17 February** (harmattan), measured — *"the **thermometer being so low as 68°**,
  none of the Negroes could sleep **on account of the cold**."* **20 °C, and people
  cannot sleep.** Park's own explanation is acclimatisation: *"the Africans are
  sensible of the smallest variation in the temperature of the air, and
  **frequently complain of cold when a European is oppressed with heat**."*
  **Park, 6 December** (harmattan onset), the king of Wuli: *"sitting upon a
  **bullock's hide, warming himself before a large fire**"* — the period
  cold-response image for this zone: **a fire, and a hide to sit on.**
- ⚠️ **The honest limit: no period source searched shows a Bambara or Mandinka
  putting ON a garment for the cold season.** Park was there through a December, a
  February *and* a rainy season and never records it.
- **★ A period WET-season behaviour that INVERTS the intuition (Caillié):** caught
  in a storm, *"The Moors **took off their coussabes**… and put them into the pots
  to protect them from the rain: I did the same, so that **we were all naked**…
  When the storm had ceased, we **again put on our coussabes, which were perfectly
  dry**."* **Garments come OFF in the rain.** Park corroborates the why: *"the air
  during the rainy season is so loaded with moisture, that **clothes, shoes,
  trunks… become damp and mouldy**; and the inhabitants may be said to live in a
  sort of **vapour bath**."* ⚠️ Caillié's companions here are **Moors**, not Bambara
  — an indicium, not evidence.
- **★ Park on the harmattan itself — the one period description in this zone, and it
  corroborates the §140 look-trap independently:** *"About this period is commonly
  felt the **harmattan**, a dry and parching wind, blowing from the north-east, and
  accompanied by **a thick smoky haze; through which the sun appears of a dull red
  colour**… Its ill effects are, that it produces **chaps in the lips**, and
  afflicts many of the natives with **sore eyes**."* It is *"reckoned very
  salutary"*. And the dry-season landscape event: *"Whenever the grass is
  sufficiently dry, the Negroes **set it on fire**… In the middle of the night, I
  could see the plains and mountains, as far as my eye could reach, **variegated
  with lines of fire**."*
- ⚠️ **If the game wants a harmattan tell on a Mandinka figure, the one with a
  period citation behind it is ON THE FACE, not the clothes:** chapped lips and sore
  eyes (Park).
- ⚠️ Do not put a veil on Mandinka figures on the strength of Park's **Moors** (the
  head bandage *"serve[s] to conceal the face when they walk **in the sun**"* — sun,
  not dust, and Moors, not Mandinka).
- ⚠️ **Park is 1796, not 1890** — a 94-year gap across which the Umarian conquest
  (1861) and Islamisation ran. **GAP: Mage (1868) and Gallieni (1880s)** — the French
  sources closest to 1890 for Ségou — were not reached, and are the highest-value
  unread sources for this village.

#### ★ 7.2.1 The one place the ADDED-GARMENT model IS period-attested — and why it is only an indicium

**Caillié, Lake Aleg, 10 December — PERIOD, and explicitly seasonal:**

> *"It was now beginning to be cold; the north wind blew violently… **At this
> season** the Moors set up the ***varroi***, a large covering made of tanned
> sheep-skins sewed firmly together; they stretch it over stakes in their tents…
> so as to **keep off the wind during the night**. They have also **woollen
> counterpanes, or cloaks**, which they buy from the Koont traders… **They wrap
> themselves up in these counterpanes at night, and also in the day, when the cold
> is severe.** The slaves sleep also under the varroi, upon the ground, with **no
> other covering than the sheep-skin which serves for their clothing**."*

Caillié's own chapter heading formalises it: *"**Manner of protecting oneself from
cold in the tents.**"* Three things fall out, and all three **independently
reproduce the exact structure §2.6 proved for the Zulu *isipuku***: a seasonal
windbreak added to the **dwelling**; a traded woollen cloak that is **day-coat and
night-blanket at once**; and **class stratification** — slaves have only the skin
that is also their clothing.

⚠️ **But these are Hassaniya Moors on the Senegal (~17°N 14°W) — NOT one of the
game's peoples.** A strong **INDICIUM** for the Saharan/Sahelian pattern and a direct
corroboration of the day-cloak/night-blanket identity in *this* climatic band. It is
**not evidence** for any of the six, and must not be dressed up as such.

One further period gem on the same structural point — the Moorish woman's
***malafa***: seven yards wrapped three times round, *"the third passes over the
head, and forms a head-dress"*, and *"**In mourning, or in the presence of
strangers**… they put it on so as to **show nothing but their eyes**"*. **One cloth,
rearranged by context** — §2.6's insight, period-attested.

#### What the game can defensibly show — Sahara and Sahel

| People | What changes with the season |
| --- | --- |
| **Tuareg** | **Same tagelmust and tobe** — but in the cold months a shawl/bernus about the shoulders **if he is a man of rank**, and the wrap **drawn closer** (the gesture Barth performed and recorded on 31 December). No winter garment; **no dust-tightened veil** (tested, negative); no red cap. |
| **Berbers** | **Nothing changes on the figure** — Thomson's period statement puts the seasonal garments *underneath* the outer sheet, i.e. invisible. Put the season into the **settlement**: closed low doors, smoke, animals indoors, fodder in silos, people shut in for two or three months. The one people whose cold season is also its **wet** season. |
| **Nubians** | **Nothing changes** — the Mahdist jibbeh is a religiously prescribed patched *damur* uniform with an explicit injunction against better clothes; the period cold-response on the Nubian Nile is **carried firewood and mud wind-shelters**. At most the standard shoulder-cloak drawn closer at night. **Never a "farwa coat".** |
| **Hausa** | **A CLASS SPLIT AT DAWN** — the wealthy man wears his *zenne* plaid over the shoulder (*"only the wealthier can afford"* it), the poor sit round a small fire before sunrise in the same rag they wear in August. The cold has a name (*funturu*) and a proverbial remedy (*magani-n-dari*). The honest render is **fire at dawn plus one draped plaid on the rich** — not a village in coats. |
| **Bambara** | The woman's upper cloth, *"thrown **negligently** over the bosom and shoulders"* in the heat, is **drawn close** in the harmattan, and the **dawn fire** is lit — nothing is added. In the rains the intuition may invert: garments come **off** to stay dry (an indicium only — Caillié saw it among **Moors**), and the village reads **emptier** (people out at the field huts, §4.9). |
| **Mandinka** | As Bambara — drawn-close upper cloth, dawn fire — plus the two period-attested bodily tells that cost no garment at all: **chapped lips and sore eyes** (Park), under a sun *"of a dull red colour"*, with the night horizon *"variegated with lines of fire"* from the burning grass. |

**Sources:** Barth vols 1–3 (archive.org) · Park (Gutenberg 74976) · Caillié
vols 1–2 · Thomson, *Travels in the Atlas and Southern Morocco* (1889) ·
Burckhardt, *Travels in Nubia* · Ohrwalder (1892) · Robinson, *Hausaland* (1896) ·
Robinson, *Dictionary of the Hausa Language* (1899) · Nicolaisen (1963) —
RETRO-APPLIED, **not consulted**.

### 7.3 The south — ★★ the cloak-is-bedding pattern is proven, and half the roster BEARS the cold

Two of the project's three "highest-value unread sources" were read in this pass:
**Passarge (1896–98)** in full, and a Pedi equivalent of Mayr in **Merensky**.

#### ★★ 7.3.1 The cloak IS the bedding — four peoples, four independent period sources

§2.6's mechanic (2) was "Mayr's finding". It is now a **documented regional
pattern across the southern third of the continent**:

| People | Source | Statement |
| --- | --- | --- |
| **Zulu** | Mayr 1907 (§2.3) | *isipuku*: *"During the night this cloak served as **sleeping blanket**."* |
| **San** | Passarge 1907, p. 34 | *‡nau*: *"groß genug, um den Buschmann **beim Schlafen zu bedecken**"*; in a storm *"**kriecht man unter den Ledermantel**"*. |
| **Pedi** | Merensky 1899 | ox hide *"früher als **Mantel oder Schlafdecke** gebraucht"*; at night *"**hüllte [sich] in die Decke**"*, no separate bed. |
| **Wayeyi** | Andersson 1856 | goat skins *"converted into **sleeping rugs, and carosses for wear**"* — a *same-material* pairing, **weaker than Mayr's same-object claim; cite it as such**. |

Livingstone independently carried *"a sheep-skin mantle as a blanket"* himself.
Three of the four are same-object claims.

#### ★★ 7.3.2 The honest counter-pattern — for half the roster the cold is BORNE

| People | Source | Statement |
| --- | --- | --- |
| **Bambundu** | Monteiro 1875 | *"**No provision whatever is made** by the bulk of the natives against this great change"* → **fire + huddle**. |
| **San** | Passarge 1907 | *"solche Kälte **nackt**, notdürftig von einem Ledertuch bedeckt, **an einem Feuer** zuzubringen"*; coals dragged to the belly; children often **without a Mantel at all**. |
| **Bemba** | Gouldsbury 1911 | *"**Natives can bear actual cold well enough** … but cold and **wet** weather combined are too much."* |

**★ DESIGN CONSEQUENCE, and it is the most useful line in this research:** for
most of these peoples the defensible seasonal signal is **not a garment swap at
all**. It is **fire, huddling and posture** — which the game already has the
machinery for (§19.10 firelight, and point 120g already makes that firelight
carry further under an overcast sun). **The cheapest CORRECT implementation is a
cold-morning huddle-and-fire vignette, not a winter wardrobe.**

#### Pedi (−24.5, 29.5 — village at 853 m): right answer, WRONG REASON

- **Merensky (1899, in the Transvaal 1859–82) — the Mayr-equivalent, and his
  dating is now pinned:** Gerlachshoop founded 14 Aug 1860, Pedi work from
  c. 1861, Botshabelo 1865 — so his *"at our arrival"* means **c. 1860, thirty
  years before the game**. Verbatim: men *"eine aus feinem, gut gegerbtem Fell
  gefertigte Lendenbedeckung"*, women *"eine Lederschürze und eine Art ledernen
  Fracks"*, upper body mostly bare, with antelope or — **among notables** —
  **leopard** skins worn *"mit vielem Anstand etwa wie bei uns 'Umhänge'"*.
  **And the transition, in his own eyes:** *"**Die gegerbte [Kuh-] oder
  Ochsen-Haut, welche früher als Mantel oder Schlafdecke gebraucht wurde, hatte
  schon bei unserer Ankunft vielfach wollenen oder baumwollenen Decken
  europäischen Fabrikats weichen müssen.**"* The **Pelzmäntel of wealthy men**
  were expected to outlast it.
  Bedding: *"Eine besondere Lagerstätte fand sich im Hause nicht; abends breitete
  man Matten aus, legte ein Stück Holz oder ein zusammengerolltes Fell unter den
  Kopf und **hüllte [sich] in die Decke**."*
- ⚠️⚠️ **THE "HIGHVELD FROST" PREMISE FAILS AT THIS COORDINATE.** The game's own
  measured elevation is **853 m**. Sekhukhune runs ~800 m in the south; the
  Steelpoort valley sits ~900 m with *"dry, mild winters"*. For contrast
  **Lydenburg at 1,430 m** (~60 km NE, the nearest real highveld station) has a
  July mean minimum of **4.4 °C and, on average, ZERO days below 0 °C** (MODERN).
  **`dress.ts` carried the Pedi as a "crosses the coldness threshold, wears
  nothing extra" trap case. The OUTCOME was right and the RATIONALE wrong:** the
  honest reason is not "they endure the frost" but **"frost is rare to absent at
  853 m"**. The comment has since been fixed; the answer is kept.
- **Reading: almost nothing changes.** By 1890 the Pedi everyday outer garment is
  a **plain European trade blanket** (Merensky, PERIOD, ~30 years past the shift)
  which doubles as bedding. **This reaches the same destination as the Basotho
  story by an entirely independent road — which is exactly how §2.2's trap is
  avoided. Cite Merensky; never the Moshoeshoe story.** INFERRED (indicia:
  Merensky's own note that the wealthy man's Pelzmantel will "last longer";
  Livingstone's Sotho-Tswana *"mantle exactly like that of the women"*): a
  **prosperous** Pedi may wear a sewn fur cloak where a poor one wears the
  blanket — **a WEALTH signal, not a season signal. Do not season-gate it.**
  **GAP: no period source describes a Pedi seasonal dress change.**
- ⚠️ **Rinderpest is doubly wrong here**: southern Africa is clean until **1896**
  (§5), and the shift is ~1860 anyway — it predates rinderpest by 36 years.
- ⚠️ Mönnig, *The Pedi* (1967) is RETRO-APPLIED — not consulted, do not backfill.

#### San (−22.5, 21.0 — village at 1175 m): Passarge INVERTS the received claim

- **Passarge, *Die Buschmänner der Kalahari* (1907), fieldwork 1896–98 — the
  project's #1 unread source, now read.** p. 34, verbatim: *"Keinem fehlt das
  **Schamtuch — ‡kai —**, ein Ledertuch mit drei Zipfeln…"*; and the cloak:
  *"Das nächste kaum je fehlende Bekleidungsstück ist der **Ledermantel —
  ‡nau —**, ein rechteckiges Leder, **groß genug, um den Buschmann beim Schlafen
  zu bedecken**. Es wird meist mit Lederbändern… **über der rechten Schulter
  zusammengeknüpft**, so daß es über dem Rücken herabhängt und die linke Schulter
  bedeckt oder auch freiläßt. **Auch über beiden Schultern wird es getragen und
  unter dem Kinn zusammengeknüpft, je nach Laune und Absicht des Trägers.**"*
  Women: the same Ledermantel but often larger, and **infants are carried in
  it**. Children: *"**häufig nicht einmal einen Mantel**"*.
- **Climate — PERIOD, with a number.** Passarge p. ~68: *"Leider sind die Monate
  **Mai bis Juli** morgens meist empfindlich kalt. Es ist ein Elend, diese
  klappernden Gestalten um ein Feuer hocken zu sehen nach einer eisigen
  Sturmnacht **bei 5° unter dem Gefrierpunkt**."* **−5 °C, in period, in the
  game's own region.** Corroborated at Ghanzi (~100 km): July mean min 3.8 °C,
  frost common Jun–Aug, ~9.5 frost days/yr, station extreme **−9.0 °C (Jul
  1926)** (MODERN).
  > **CORRECTION to §4.9 (applied there):** the doc said *"the −10 °C figure is tourism copy — do
  > not use"*. Right for a *typical* night, wrong as a *magnitude*: −9.0 °C is a
  > real station record. Clean formulation: **typical winter nights near
  > freezing, snaps to ~−5 °C (Passarge, PERIOD), extremes to ~−9 °C.**
- **PERIOD seasonal residence:** the Ngami Bushmen have *"**durchweg scharf
  abgetrennte Winter- und Sommerquartiere**"*, and initiation happens *"während
  der Trockenzeit, [in] der kältesten Zeit im Jahr"*. (Supports the *pattern*
  without needing Lee/DeVore's 1960s model — §4.1.)
- ⚠️⚠️ **The tertiary "kaross worn in cold weather" claim was half-right and
  MISLEADING.** Passarge, flatly negative: *"Welche Abhärtung… **solche Kälte
  nackt, notdürftig von einem Ledertuch bedeckt, an einem Feuer zuzubringen!**
  Von Schlafen ist nicht viel die Rede, **man schiebt glühende Kohlen nahe an
  Bauch und Brust heran.** … Leute, namentlich Kinder, die übrigens **häufig
  nicht einmal einen Mantel haben**, mit **Brandwunden auf Leib und Brust**, sind
  eine tagtägliche Erscheinung."* And in a storm: *"dann **kriecht man unter den
  Ledermantel**… **zitternd vor Frost liegen alle zusammengedrängt auf nasser
  Erde unter nassem Mantel**."* **The ‡nau is everyday wear that doubles as what you
  sleep UNDER — not a garment put ON for the cold. "Worn in cold weather"
  misdescribes it.**
- **The one positive seasonal reading — INFERRED, indicia named:** Passarge
  attests **two configurations** of the same garment (right shoulder, left free
  or covered; vs **over both shoulders, knotted under the chin**) but attributes
  the choice to *"**Laune und Absicht**"* — **mood and intention; weather is not
  named**. The weather link comes from an **independent period source on the
  same garment class ~350 km north**: Andersson's Wayeyi caross *"accommodated to
  the body according to the state of the weather"*. On those two indicia a winter
  San figure closing the ‡nau over both shoulders is defensible — **but it stays
  INFERRED: Passarge says mood, not cold.**
- ⚠️ **Source bias, and it is the doc's own live fight.** Passarge is a period
  eyewitness *and* an evolutionist of his era ("Buschmannrasse", the "Paradies"
  of the hunting life, children *"dressiert"*). §4.1's **Kalahari Debate** caveat
  bites exactly here — **Wilmsen's** case that the San were a
  historically-constituted underclass rather than isolates is CONTESTED and
  unresolved. **His observations (the −5 °C morning, the ‡nau's cut, the burns)
  are separable from his interpretation; take the former, refuse the latter.**

#### Wayeyi (−19.0, 22.5 — village at 976 m): ★★ the strongest finding of the run

- **Andersson, *Lake Ngami* (1856), and he ascended the Teoge himself. His
  "Bayeye" are the game's people at the game's coordinate.** Verbatim: the men
  wear the Bechuana waist skin *"and, in addition to this, **they wear a skin, or
  light caross, which they accommodate to the body according to the state of the
  weather.**"* And: *"They are permitted, however, to rear a few goats… **for the
  skins, which are converted into sleeping rugs, and carosses for wear.**"*
  **§2.6's structural insight — the adjustable single piece, worn differently by
  weather — stated VERBATIM by a period eyewitness. For the Wayeyi it needs no
  inference at all.**
- ★★ **AND IT CLOSES §4.0.4's OPEN GAP — the Okavango flood months are now
  PERIOD (Andersson), and the dry-season rise is attested twice.** §4.0.4
  marked the inversion MODERN and §4.1 listed "the flood-pulse timing" as GAP.
  Two independent eyewitnesses close it:
  * **Andersson:** *"**Its annual overflow takes place in June, July, and August,
    and sometimes even later.**"* — and he **did not know the river's source**
    (*"The source of the Teoge is as yet unknown, but it is supposed to be very
    distant"*), which makes his months a **theory-free observation**.
  * **Livingstone, quoted verbatim in Andersson:** *"One remarkable feature in
    this river is, its periodical rise and fall. **It has risen nearly three feet
    since our arrival; and this is the dry season. That the rise is not caused by
    rains, is evident, from the water being so pure.**"* — **he deduced the
    non-rain origin from the water's CLARITY.**
  **The inversion moves MODERN → PERIOD.** (This upgrades TASKS point 139.)
- ★ **A period in-world explanation of the flood, and it is directionally TRUE:**
  *"**The people could give no reason for the rise of the water, further than
  that a chief, who lives in a part of the country to the north, called
  Mazzekiva, kills a man annually, and throws his body into the stream, after
  which the water begins to flow.**"* The flood is attributed to a **distant
  northern agency** — which is where the water actually comes from (the Angolan
  highlands). **The belief encodes true geographic knowledge in mythic form** —
  unusually good material for a game about outsiders' names for insiders'
  realities. ⚠️ Livingstone was on the **Zouga** among Batawana/Bayeye: attribute
  to **the Ngami-area peoples**, not specifically the Wayeyi.
- **Does the dress or work hang on the flood? NO for both.** Andersson: *"**A
  month or two before the rainy season**, the ground for cultivation is
  selected… **After the first heavy rains, they begin to sow the corn.**"* So the
  corn cycle keys to the **RAIN** (Nov–Dec) while the flood is a separate
  **June–August** water event — **decoupled in the period record**. *Molapo*
  (flood-recession) farming is a delta-margin practice Andersson does not
  describe here — **GAP, do not assert it**.
- ⚠️ **Trade blankets in Ngamiland — GAP.** A trade route demonstrably reached
  them before 1880 (Batawana ivory trade, Selous 1879, LMS Khwebe 1893–96) but
  **no source states blankets displaced skins among the Wayeyi**. Andersson's
  skins are 1856. **Depict skins/light caross; do not assert the transition
  either way.**
- ⚠️ Andersson is 1856, 34 years early, and his register is of its time.

#### Bemba (−12.5, 31.0 — village at 1460 m, the highest of the six): the WRONG SIDE of the transition

- **Gouldsbury & Sheane (1911), explicitly retrospective — which is what makes it
  usable:** *"**Before the introduction of calico the Wemba, both men and women,
  usually dressed in bark-cloth.** … **Nowadays** Wemba men wear a **loin-cloth
  of calico**."* Women near Boma stations wear the trade **nkanga**, *"But the
  poorer rustic woman must make shift with **bark-cloth, which, indeed, is
  warmer**"* — worked with fibre thread and reddened with **camwood** — over a
  small apron, the **buchushi**. Bark-cloth is made **by men only**, and *"until
  recently it was the duty of every suitor to make such clothes for his betrothed
  **as part of the dowry**"*.
  A physical property that matters: *"The best trees… are the **mitawa, muombo,
  and ngalati**, since they are **washable**, whereas cloth made from the bark of
  the **ching'anse** or the **misoho** trees **will fall to pieces if wetted in a
  heavy shower**."*
- ★ **INFERRED on a dated hinge: in 1890 the Bemba are PRE-transition, not
  mid-transition.** Indicia: (a) Gouldsbury's own *"before the introduction of
  calico"* / *"nowadays"* contrast, written 1911; (b) §5.1's finding that *"when
  the British arrived on the scene in 1890, the Bemba were still an independent
  political state"*. **Calico arrives WITH the administration; in 1890 it has
  barely begun. The 1890 Bemba figure wears bark-cloth, not calico.** ★ **This is
  a DIFFERENT answer from the Zulu — the mid-transition framing does not
  transfer. It is a date-shifted transition and the game's start sits BEFORE
  it.**
- **Why they have no cloak — two independent lines, same conclusion.** No kaross,
  cloak or mantle is attested for the Bemba anywhere in Gouldsbury; and §5.1
  explains it independently — they settled in **tsetse country and were not a
  cattle people**. **No herds → no cattle-hide cloak economy. Do not give the Bemba a
  cloak.**
- **Climate:** Kasama (~1,380 m): July coldest, minima ~7 °C, Jun–Jul essentially
  rainless (MODERN). **Cool nights, no frost.** And the period-adjacent
  counter-indicium: *"Hence coughs and colds are very prevalent **in the first
  months of the year**"* — **Jan–Mar, the WET season. The Bemba health stress is
  the rains, not the dry winter.**
- **The seasonal signal points BOTH ways and therefore cancels — GAP.**
  Bark-cloth is *warmer* than trade cloth (suits the cool dry) **and** destroyed
  by rain in the poorer grades (fails the wet). A real tension — **but no period
  source says the Bemba changed garments by season, and "natives bear cold well"
  cuts against it. Do not invent the swap.**
- ⚠️ Richards' citemene material is 1930s (RETRO-APPLIED, §3.3). ⚠️ No cattle → no
  rinderpest dress story (§5.1: it destroyed their **game**, and reached the
  region **July 1892**, after the start).

#### Lunda (−10.0, 23.4 — village at 1007 m): the transition runs by RANK, not by date

- **Livingstone (1854–56), a dedicated Balonda dress passage — PERIOD:** *"**The
  dress of the Balonda men consists of the softened skins of small animals, as
  the jackal or wild cat, hung before and behind from a girdle round the
  loins.**"*
- ★ **The chief Manenko — the key passage, because he names the FUNCTION:** *"Her
  body was **smeared all over with a mixture of fat and red ochre, as a
  protection against the weather**; a necessary precaution, for… she was
  otherwise in a state of frightful nudity. **This was not from want of
  clothing**, for, being a chief, she might have been as well clad as any of her
  subjects, **but from her peculiar ideas of elegance in dress**."*
  **Two things fall out: the weather protection is APPLIED TO THE SKIN, not worn
  — and the near-nudity is a deliberate AESTHETIC CHOICE, not poverty.**
  Livingstone states the same function for the neighbouring Sotho-Tswana: fat and
  ochre *"protecting the pores of the skin from the influence of the **sun by day
  and of the cold by night**"*.
- **Reading — PERIOD negative + weakly-held INFERRED.** **No cloak is attested for
  the Lunda at all — do not give them a kaross.** The weather response is a
  **grease-and-ochre coat on the body**. ⚠️ **But Livingstone never says it is
  applied more heavily or more often in any season — a seasonal intensification
  is NOT supported. Mark the mechanic PERIOD; mark any seasonality GAP.**
- ★ **INFERRED (indicia: Arnot, *Garenganze*, 1889 — dated a year before the game's
  start): the transition here is VERTICAL, not horizontal.** Arnot's picture of
  cloth is rank-skewed: an *"important personage, **bedecked with lots of
  calico**, and sitting in state"*; a **96-yard** calico present to a king;
  *"**The difficulties of obtaining calico and goods from the coast**"*; while a
  commoner may receive *"**a paltry yard or two of calico**"*. **Where the Zulu
  transition is a DATE, the Lunda transition is a RANK — model it by station, not
  by year.**
- ⚠️ Livingstone is 35 years early and his "Balonda" spans Shinte to Kazembe.
  ⚠️ **Two different Lunda centres:** §4.0.5's Mwansabombwe note is **Mwata
  Kazembe on the Luapula**, a different capital from the game's point (toward the
  **Mwata Yamvo** heartland). **Do not merge them.**

#### Bambundu (−9.3, 15.3 — Angola/Kwanza): the record says "nothing" OUTRIGHT

- ★★ **The strongest evidence class available — an explicit period negative.**
  **Monteiro, *Angola and the River Congo* (1875), long resident on the Kwanza:**
  *"From the sudden fall of the high temperature of the hot season to the
  '**cacimbo**' the natives, as might be expected, suffer most from diseases of
  the respiratory organs. **No provision whatever is made by the bulk of the
  natives against this great change**, and the quick transition from the clear
  warm nights of the hot season to the cold wet ones of the 'cacimbo', when the
  ground is covered with a heavy mist, tells on their **nearly naked and
  unprotected bodies** with terribly fatal effect."*
  **And blankets were AVAILABLE and simply not used that way** — Monteiro's own
  list of what commerce had spread on this coast: *"Manchester goods, guns,
  gunpowder, **blankets, rugs, coats**, knives…"*. **Supply is not the
  constraint, which makes the negative far stronger than a mere absence.**
- ★ **A period Angolan season calendar with a period NAME — and `climate-1890.md`
  has no Angola row.** Monteiro: *"**cacimbo**" = **June to August**; hot season
  80–86 °F by day, **cacimbo 70–75 °F day / 60–65 °F night**; *"for not less than
  six months in the year a blanket on the bed at night is found comfortable"*;
  *"During the cool or 'cacimbo' season, **the sun is often not visible for days
  together**, a thick uniform white sky preventing its position being seen at any
  time of the day. **A thick white mist covers the ground at night**"*; *"**Rain
  only falls in the hot season**, or from the end of **October** to the beginning
  or middle of **May**"*, with a **January–February break**; *"the last rains are
  the heaviest, and seldom occur after the 12th or 15th of May"*.
- ★ **The mechanic, directly observed — PERIOD:** *"It is a wonderful scene when
  travelling with a caravan in the '**cacimbo**' season, to see perhaps **two or
  three hundred blacks wake up in the cold misty mornings, and crouch in circles
  of ten or a dozen together round a fire, shivering and chattering their
  teeth.**"* **The same answer as Passarge's San, from a wholly independent
  observer ~2,000 km away: fire and huddling, not cloth. Two period sources, two
  regions, one convergent mechanic.**
- ⚠️⚠️ **SOURCE BIAS — SEVERE, and it must be quarantined.** The passage
  immediately following calls the death toll *"a wise provision of nature for
  keeping down the otherwise excessive numbers of the human animal"* and the
  people *"lazy, happy brutes"*; his *"by far the greater part of the blacks die
  from this cause"* is an **impression, not a count**. **Take the observation (no
  extra clothing; fire and huddling; respiratory illness in the cacimbo), discard
  the interpretation entirely, and never put Monteiro's voice in the game.**
- ⚠️⚠️ **NAMING FINDING for §1's rule-list.** At **9.3°S 15.3°E** the people are
  the **Ambundu** (Mbundu, **Kimbundu**-speaking, the Luanda/Kwanza hinterland) —
  **not** the **Ovimbundu** (**Umbundu**-speaking, the Benguela highlands, ~12°S).
  "Bambundu" is ambiguous between them and the two are constantly conflated.
  **Consequence: Arnot's Bihe/Ovimbundu material is the WRONG PEOPLE for this
  coordinate.**

#### What the game can defensibly show — the south

| People | What changes with the season |
| --- | --- |
| **Pedi** | **Nothing seasonal — and fix the driver.** A plain European trade blanket as everyday outer wear (Merensky, PERIOD, the shift ~30 years old by 1890), doubling as bedding; **at 853 m there is hardly any frost to dress against**. The `dress.ts` trap case reached the right answer for the wrong reason (its comment is since fixed). |
| **San** | **The ‡nau closes** — from the right shoulder (left free) in summer to **over both shoulders, knotted under the chin** in the May–July cold (configurations PERIOD; the weather trigger INFERRED from Andersson) — **but the real mechanic is a pre-dawn fire with figures huddled at it**, some with no cloak at all, because Passarge's −5 °C mornings are met **naked at the embers**. |
| **Wayeyi** | **The one people needing NO inference:** the light caross is *"accommodated to the body according to the state of the weather"* (Andersson, PERIOD, verbatim) — drawn tight and closed in the cool dry months, loose or off in the heat. |
| **Bemba** | **Nothing — and they are the wrong side of the transition:** **bark-cloth, not calico** (INFERRED: calico arrives with the British administration, which arrives in 1890), reddened with camwood; **no cloak** (tsetse country, no cattle); the record says they **bear the cold well**, and their hard season is the **wet** one. |
| **Lunda** | **Nothing worn changes:** small-animal skins at the loins year-round, with **fat and red ochre on the body "as a protection against the weather"** (Livingstone, PERIOD) — and if any figure shows cloth, make it **the chief** swathed in calico while commoners have a yard or none: the transition runs **by rank, not by date**. |
| **Bambundu** | **Nothing — and a period source says so outright.** Show the **cacimbo morning** (Jun–Aug): figures crouched in circles of ten round a fire, shivering, in a settlement drowned in white mist under a sky where the sun is invisible for days — though blankets and coats are on offer in the coastal trade goods. |

**Sources:** Merensky, *Erinnerungen aus dem Missionsleben in Transvaal 1859–1882*
(1899) · Passarge, *Die Buschmänner der Kalahari* (1907, fieldwork 1896–98) ·
Andersson, *Lake Ngami* (1856) · Gouldsbury & Sheane, *The Great Plateau of
Northern Rhodesia* (1911) · Livingstone, *Missionary Travels* (1857) · Arnot,
*Garenganze* (1889) · Monteiro, *Angola and the River Congo* (1875).

### 7.4 Equatorial, west coast and central — where "nothing changes" is the ANSWER, and where it is not

The starting position (the basin has no season, so expect nothing) was **half
right, and the wrong half matters**: the basin proper genuinely has no seasonal
dress signal, and this pass can now say *why with a number*. But **Fang country
is not the basin** and has a hard dry season, and the **Banda** sit in a savanna
that is set on fire once or twice a year.

#### ★★ 7.4.1 The find that fixed the model: the Fang coordinate is not the basin

`climate-1890.md`'s row *"Congo 5N–5S → none — rain every month"* is a **basin**
row, and at 11.5°E it produces the wrong year. The game's Fang point is
essentially Oyem (1.6°N 11.6°E), Woleu-Ntem, which classifies **Köppen As —
tropical wet-and-dry**, not Af: **big dry season ~June–September**, small dry
~December–February, rains March–May and September–November (MODERN).

Corroborated by two independent period eyewitnesses on that ground:
- **Kingsley, PERIOD:** *"This bit of country must be **absolutely impassable for
  any human being, black or white, except during the dry season**."*
- **Du Chaillu, PERIOD**, the whole dry-season farming calendar: *"the men had
  been busy **all the dry season cutting down trees**… so that in the wet season
  the women might plant"*; *"let every thing lie till **the dry season has
  sufficiently seasoned the great trees, when they set fire to the whole
  mass**"*; *"This is the dry season, and **now all planting must be done, for in
  a few weeks the rains come on, and then it is too late**."*

> **This finding uncovered a real bug and it is fixed** (commit deb4a4c): the
> game classified the Fang village as **`sahara-north`** — 0.000 wetness all year,
> its March–May and September–November rains included — because the congo rule demands lon >= 12 and the
> guinea-coast rule demands lat >= 4, so every equatorial coordinate west of 12E
> fell through into the desert fallback. There is now an `atlantic-equatorial`
> zone, and a test that no tropical coordinate may ever reach the Saharan
> fallback.

#### Fang (1.8, 11.5 — village at 642 m): the garment does not change; the NIGHT does

- **Du Chaillu (1861, fieldwork 1855–59) — PERIOD, the only substantial pre-1890
  Fang dress description.** Men: *"They had **no cloth about the middle, but used
  instead the soft inside bark of a tree**, over which, in front, was suspended
  **the skin of some wild-cat or tiger**."* The chief: *"naked with exception of
  the usual cloth about the middle, **made of the bark of a tree**, was painted
  red"*, and *"The front of his middle-cloth was **a fine piece of tiger-skin**"*
  — **the skin overlay is the PRESTIGE element, scaling with rank.** Women: *"a
  strip of the Fan cloth, dyed red, and about four inches wide"*. Ceremonial: a
  bridegroom who kills a leopard has *"its skin wrapped about his middle"*.
  **So: beaten bark cloth is the Fang garment; there is a named "Fan cloth"; it
  takes a red dye; cat skin is the status layer.**
- **Kingsley (1897, fieldwork 1893–95) — PERIOD, and dated INSIDE the game's
  window.** She gives no set-piece costume but something better — **the wearing
  rule**: *"Kiva amused me much; **during our march his costume was exceeding
  scant, but when we reached the towns he took from his bag garments, and attired
  himself so resplendently**… and in the morning time he always devoted some time
  to repacking."* **Fang dress is already contextual, and the trigger is
  arrival-in-town, not weather.** She also notes *"the **bark huts** of the Fan"*
  — bark as the general Fang material, building and clothing alike.
- ★ **The reading — INFERRED, and it is this scope's counterpart to Barth's Sahel
  schoolboys.** Du Chaillu, PERIOD: *"we stretched ourselves with our feet to the
  fires, and wrapped up, I in my blankets, and **the men in whatever they could
  get together of leaves and grass. No wonder the poor fellows love a fire. They
  are very lightly dressed, and the winds here, near the equator as it is, in the
  dry season are very bleak and cold when the sun is not up to warm them.** I
  could not rest well for cold, though I had a thick blanket about me."*
  Indicia: (1) **dry-season nights are cold enough to prevent sleep**, measured
  against a European in a thick blanket, near the equator; (2) **the people are
  "very lightly dressed" and answer the cold with a FIRE and improvised leaves
  and grass — no extra garment appears.** That is decisive *negative* evidence:
  the cold is real, the man is cold, and nothing is put on. (3) Kiva's good
  clothes live in a bag and come out at the town, not at the cold.
  → **No seasonal Fang garment is warranted. A dry-season night fire with
  lightly-dressed figures around it IS warranted, from a period source, in the
  right climate zone.**
- ⚠️ **§4.9's "indoor vs outdoor is backwards" rule INVERTS here.** In the Sahel
  the *rains* push people out to field huts; in Gabon it is the **dry season**
  that empties the village to the farms — Du Chaillu on the neighbouring Mpongwe:
  *"**during the dry season the Mpongwe villages are mostly deserted**, all
  hands… being busily engaged on their farms."* (Mpongwe, not Fang — same climate
  zone, adjacent people; marked as extrapolation.) **Do not port the Sahel rule
  to Gabon.**
- ⚠️ **Du Chaillu is 30 years early and is a CONTESTED witness** — the source of
  the Victorian gorilla sensation, publicly attacked in his own lifetime, and his
  Fang chapters are framed as *"real, unmistakable cannibals"*. **The dress
  details are incidental and mundane, which is exactly why they are the credible
  part** — but do not lift his cannibal theatre into the game. The Fang were the
  *sensational* people of 1860s popular print; that is a genre, not an
  ethnography.
- ⚠️ **"Fang wear raffia" would be wrong** — raffia is south of the Congo. North
  and west, including Gabon/Cameroon, the material is **fig-bast bark cloth**.
- ⚠️ **Do not dress Fang in trade cotton by default** — Kingsley's cotton-saturated
  figures are the **Igalwa/M'pongwe coastal trade elite** (European shawls,
  printed cloths, parasols). That is the coast; the Fang at 1.8°N are the
  interior.

#### Mongo (−1.5, 21.0 — village at 372 m): ★★ "nothing changes", argued with a NUMBER

- **Garments — the sources describe the ZONE far better than the people.**
  Johnston, *George Grenfell and the Congo* vol. 2 (1908) — MODERN framing around
  **PERIOD observations by Grenfell**, on that river from the 1880s. The zone
  rule: *"from Stanley Pool to Stanley Falls… **the people are naked**"*; and the
  actual body covering is **pigment, not cloth**: *"most of the naked tribes
  **colour their bodies all over with a crimson paste** made of triturated wood
  and palm oil (**nkula** of the Bakongo, **ngola** of the Babangi…)"* — from
  **Baphia (camwood)**. The material divide: *"**south of the western Congo used
  raphia cloth** ('Kasai cloths')… **north of that great river the common
  material was fig-tree felted cloth ('bark cloth')**."* **The Mongo sit SOUTH →
  raffia.**
  The one direct Mongo sentence is hedged by its own author: *"The simplest
  garment of the women is **a bunch of leaves** [this may be seen in the
  north-east of Congoland **or perhaps among the Mongo tribes in the centre**]."*
  **Dated to the game's exact year — Grenfell via Johnston, PERIOD:** *"The
  nudity of women at Bopoto in 1886 was complete. **In February 1890**, though
  they still wore no cloth, Grenfell records that they '**wear many more strings
  of beads round their necks**.'"* — *the thing that changed in four years was
  beads, not clothes.*
- ★★ **The decisive climate finding.** Mbandaka, the nearest gauged station:
  Köppen **Af**, no dry season, every month >=60 mm, ~1630 mm/yr. **And the
  seasonal temperature fluctuation is 1.6 °C**, against a **~12 °C** diurnal
  range (MODERN). **The day/night axis is roughly EIGHT TIMES the year axis. In
  the Mongo's world, "cold" is a time of DAY, not a time of year.** At 372 m,
  altitude contributes nothing.
- ★ **Why this is a well-argued nothing rather than a shrug: the period record
  CONTAINS the added-cloak mechanic and independently keys it to the DAILY
  cycle.** Johnston on the **Bayanzi** (Kwa/Kasai confluence, same regime) —
  PERIOD: *"The dress of the Bayanzi… consists… solely of a loin-cloth… **On days
  when it is cold and in the evenings, the 'men of leisure' wear in addition a
  piece of cloth of the same kind which they wind round their bodies, and which
  they take care to lay aside when the temperature rises.**"*
  **This is structurally the Zulu isipuku — the same figure, visibly more — but
  the trigger is different, and the difference is the whole finding.** Indicia:
  (1) the added wrap exists in the basin and is period-attested; (2) its stated
  triggers are *"days when it is cold"* and *"in the evenings"* — **weather and
  hour, never a month**; (3) it is explicitly reactive and reversible — *"laid
  aside when the temperature rises"*: **not a wardrobe, a thermostat**; (4) with
  a 1.6 °C seasonal swing there **is no seasonal temperature signal for a garment
  to track**. ⚠️ The Bayanzi are ~450 km WSW of the Mongo point, same regime and
  same raffia zone — applying their rule to the Mongo is **INFERRED**, not
  attested.
  → **If the game ever wires an added wrap in the basin, wire it to DUSK and to
  weather, never to a month.**
- **And the rain does not produce a garment either — a NEGATIVE finding, not an
  absence of looking:** every source in this scope was searched for a rain cape,
  rain covering or leaf-as-rainwear; **none.** What the record gives for rain is
  **shelter** (mat roofs erected over things to be kept dry), never a worn thing.
- ⚠️⚠️ **"Naked" in these sources is a colonial MEASUREMENT, not a description.**
  Johnston's clothing chapter is organised as a *decency ladder* (*"in the next
  stage of costume…"*, *"the germ of breeches"*) — an evolutionary hierarchy with
  Europe at the top. **What he calls nudity, the period record itself shows to be
  an all-over camwood-and-palm-oil ground with beadwork over it. The Mongo figure
  is not "undressed"; the PIGMENT is the dress.** Render the red body ground and
  the beads, or you will have rendered Johnston's prejudice rather than the
  Mongo. (Free accuracy win.)
- ⚠️ **Johnston (1908) is a racial-hierarchy text and must be read through, not
  from** — the same pages that carry Grenfell's dated observations carry
  *"Caucasian (Hamitic) blood"* and the Congo pygmy *"leading a life hardly
  superior to that of a predatory ape"*. **Never let its vocabulary reach the
  game.** ⚠️ Ward's *Five Years with the Congo Cannibals* (1890): the title is his
  thesis; treat everything but the incidental material detail as genre.
- **GAP — the real one:** *there is no period Mongo dress description in this
  research.* Everything is the ZONE. **The Congo Balolo Mission (founded 1889,
  working exactly the Lulonga/Maringa Mongo) is the obvious unread body of period
  material** and the direct fix. Also: a **dated Mongo/Nkundo raffia belt** exists
  at the Met (acc. 319423; fetch returned HTTP 429) — the cheapest high-value
  follow-up in this scope.

#### Mbuti (1.4, 28.6 — village at 785 m): the answer is the HUT — and the sources are the worst in this research

- **One good period datum. Stanley, *In Darkest Africa* vol. 2, Avatiko, dated
  28 October 1888 — PERIOD:** of a man of 4 ft, *"His head-dress was a bonnet of
  a priestly form… **A broad strip of bark cloth covered his nakedness.**"*
  **Corroborated and correctly hedged by Johnston:** *"**Some tribes of Pygmies
  are said to wear no clothing… but this has not characterized those northern
  sections… whereof the men at least conceal the pudenda with a small piece of
  bark cloth.**"* The material is right for the zone (Ituri is north/east of the
  Congo → fig-bast bark cloth), and **Junker gives the period word: "rokko"** —
  *"the rokko of fig-bark girdled round the waist"*. An oblique but strong
  indicium that bark cloth was simply *the* obtainable garment of the Ituri:
  Stanley's own Zanzibari porters, once their trade cloth ran out, *"had been clad
  in **goat skins and strips of bark-cloth**"*.
- **Climate — Stanley measured it, in the game's own year, PERIOD:** *"…569 hours
  of rain… **We shall not be far wrong if we estimate this forest to be the
  rainiest zone on the earth.** For nine months of the year the winds… descend
  upon the forest **almost every alternate day** in copious showers"*, and the
  rains *"lasted **ten or twelve hours at a time**"*.
- ★ **The reading — INFERRED: the answer is ARCHITECTURAL.** Stanley, PERIOD: the
  Mbuti *"pitch their **leafy huts**"*, camps are *"low structures of the shape of
  an oval figure cut lengthways"*; and the material is named — *"cutting
  **phrynia leaves to roof their huts**"*, *"**Both stalks and leaves are useful
  in the construction of native huts and camps**"*, the leaves *"from a foot to
  twenty inches in diameter"*.
  Indicia: (1) **rain every other day, 10–12 hours at a stretch** — a garment
  cannot answer this; nothing worn stays dry; (2) the one attested Mbuti garment
  is a strip of **bark cloth**, the *least* rain-capable thing in the record;
  (3) the **phrynium leaf hut is period-attested, on the spot, in 1888** — a
  shingled, hours-to-build shelter. **This IS the rain technology**; (4) no period
  source describes any Mbuti rain garment. **Negative finding.**
  → **Nothing on the body changes. The mongulu leaf hut and the fire are the
  Ituri's answer to weather — a truthful, specific, renderable finding rather
  than a failure to find one.**
- The one real seasonal signal is **mobility, not dress**: an Ituri *"honey
  season, usually around July and August"* — MODERN, and (as §4.1 flags) the
  source concerns the **Efe**, the Mbuti's neighbours. Mark it.
- ⚠️⚠️ **THE STANLEY DRESS DATUM COMES FROM TWO CAPTIVES.** *"A couple of pigmies
  were **brought to me**"*; Bonny *"conscientiously measured him"*. These were
  people seized, frightened and inspected — Stanley records the man's fear that he
  would be roasted alive. **Generalising "Mbuti women wore nothing" from one
  terrified captive is exactly the inference the record cannot bear.** Take the
  man's bark-cloth strip (independently corroborated by Johnston); **do not take
  the woman's nudity as Mbuti dress.**
- ⚠️⚠️ **Stanley's "history of the pigmies" is not ethnography, it is classical
  fantasy** — Hekataeus, the battle with the storks, the Nassamonians, the
  Mountains of the Moon, and the conclusion that they are *"the oldest types of
  primeval man… eternally exiled by their vice"*. His "two species" claim is race
  typology. **Every interpretive sentence Stanley writes about the Mbuti is
  unusable; only the measured, incidental observations survive.** And **reject the
  pan-pygmy fantasy outright**: *"Their kinsmen are known as **Bushmen in Cape
  Colony**…"* welds the San to the Mbuti as one primeval race — false, and the
  same move that produced the "Bushmen" label §1 already rejects.
- ⚠️ Stanley's ethnography is hostile in a **motivated** way: the Mbuti are *"human
  parasites"* extorting *"turnpike tolls"* — written by a man whose expedition was
  at that moment seizing their food. And when the captive wears a good bonnet,
  Stanley's instinct is that *"it was either a gift or **had been stolen**"* — he
  cannot let a Mbuti simply own a nice thing. **That reflex is the distortion in
  miniature.**
- ✅ **One genuinely valuable correction, and it runs FOR the Mbuti.** Stanley's
  own 1888 account independently attests the forest/farmer entanglement: the Mbuti
  *"plant their village camps at a distance of from two to three miles around a
  tribe of agricultural aborigines"* and trade meat, hides, ivory, honey *"for
  plantains, potatoes, tobacco, spears, knives, and arrows"*. **This means the
  Mbuti–farmer relationship is PERIOD-attested and does not rest on Turnbull
  (1961)** — it removes one leg of §4.1's worry, and cuts the same way as the
  Kalahari Debate does for the San: **the isolated-forest-people image is the
  distorted one. An Mbuti camp in 1890 should read as entangled with its farming
  neighbours, not as a timeless wilderness band.**

#### Banda (6.0, 21.5 — village at 550 m): ★ the country burns

- **Dress: GAP, and the period source says why in his own voice.** Junker, the
  explorer best placed to describe them, reports **not seeing them** — PERIOD:
  *"**Of the surrounding Banda people I had hitherto seen nothing. Their
  settlements lay off the route and close to the Woworo, which they crossed, and
  took refuge in the opposite wilderness on the least alarm.**"*
  **The reason is the 1890 overlay and it belongs in the game as much as any
  garment:** Junker's Dar-Banda is a slave-raiding frontier under the
  Khartoumers; of the neighbouring country — *"The **Krej territory**… had been
  ravaged to such an extent that **a six days' solitude had been created**."*
  **The Banda of 1890 are a raided people who melt into the bush at the sight of a
  column — which is precisely why the explorer literature cannot describe their
  clothes.**
- **The best available evidence is the immediate neighbours on the same river, and
  it is good. Dybowski, *La route du Tchad* (1893; expedition 1891–92) — PERIOD,
  dated INSIDE the window**, on the **Banziri** (~150 km south): the loincloth is
  *"**un pagne, souvent en écorce martelée**, parfois aussi en étoffe… **passé
  entre les jambes et retenu à l'aide d'une ceinture, faite de peau de buffle
  corroyée, et ornée de bagues de fer ou de cuivre**"*; fashion within it — *"les
  élégants portent un pagne très grand, flottant entre les jambes"*; and **the
  hair is the real garment**: *"**Les perles qui ornent les cheveux constituent la
  principale pièce du costume; le reste n'est que l'accessoire**"* — the beaded
  coiffure-plate is a **store of value**, cut off and spent *"pour servir à
  quelque achat ou au paiement d'une dette de jeu"*.
  ★ **And a genuine dress CHANGE, keyed to ACTIVITY:** *"…recouvre-t-il, **pour
  les heures de travail**, ce petit édifice **d'une sorte de bonnet fait d'écorce
  martelée**"*. (Banziri, not Banda — marked.)
- **Climate: the real seasonal zone.** `climate-1890.md`'s **congo-north** row:
  rains Jun–Sep (unimodal), peak July, dry Jan–Mar — and at 6.0°N the game's point
  sits squarely in it. Two additions (MODERN): **the dry season has cold nights**
  (Bangui, *south* of the point: Dec–Feb *"the coolest temperatures… during the
  night"*, January minimum ~15 °C); and **the harmattan reaches them** — it
  *"affects the north of the Central African Republic"* Dec–Mar, and **the game's
  Banda at 6.0°N lie inside the affected belt**. So Banda country gets the Sahel's
  signature: dusty haze, hot days, cold nights, Dec–Mar. ⚠️ **§2.6's caution
  transfers intact: the wind is well attested; nobody's period wrapping is.**
- ★★ **The reading — INFERRED: the LANDSCAPE changes, and it is set on fire.**
  Dybowski, PERIOD, 1891–92, at the game's own latitude: *"Au milieu des grandes
  herbes, des arbres émergent nombreux, mais ils sont lamentablement tristes; **le
  feu qu'une ou deux fois par an, les indigènes mettent à la steppe, a brûlé leurs
  écorces et leurs ramilles, et ils sont tout noirs; tout le paysage a un aspect
  de deuil**; bon nombre de ces grands arbres ne sont plus que des squelettes;
  d'autres, au contraire, portent des touffes de feuilles, mais çà et là, en des
  points où les bourgeons n'ont pas été détruits par les flammes."* And the ground
  truth of moving through it: *"**par un petit chemin dont les indigènes ont
  abattu les herbes à coups de gaule**"*.
  Indicia: (1) **deliberate, annual/biannual savanna burning by the inhabitants**,
  period-attested at the game's latitude, inside the window — a *human*,
  *scheduled*, *dry-season* act, not a weather effect; (2) its visual result is
  described precisely and is **renderable**: blackened bark, skeletal trees,
  scattered surviving leaf-tufts, *"an aspect of mourning"*; (3) the climate
  supplies the window — burning needs cured grass, i.e. **Jan–Mar**, exactly
  congo-north's dry season and exactly the harmattan months.
  → **For the Banda the honest answer is: the PEOPLE do not visibly change with
  the season — the COUNTRY does, catastrophically and on purpose, once or twice a year.
  That is a better seasonal mechanic than a cloak, it is period-sourced at the
  right latitude, and the game already has the systems (ground colour, flora) to
  show it.** (This is the direct evidence behind TASKS point 144.)
- ⚠️ **"Banda" in Junker is usually a MAN, not a people** — Degberra's son *Banda*
  is a district ruler; Dybowski's only "Banda" hits are the chief *Yabanda*.
  Grepping the name produces false positives in both. (Junker's people-sense usage
  is *"Dar-Banda"*, from Arabic *dar* = land.)
- ⚠️ **Do not render the Banda as an untouched savanna village.** A Banda
  settlement that stands placidly open to an approaching stranger contradicts the
  one period observation we have of them.
- ⚠️ Dybowski is a French colonial-expansion agent and *La route du Tchad* is a
  conquest narrative; his material observations are specific (the coiffure-plates
  he bought are objects) but his politics are not neutral.
- **GAP — the largest in this scope: no period description of Banda dress at all.**
  Maistre (1895) and the Dampierre/Kalck Haut-Oubangui scholarship were not
  reached.

#### What the game can defensibly show — the equator and the west

| People | What changes with the season |
| --- | --- |
| **Fang** | **The garment does not change; the NIGHT does.** In the Jun–Sep dry season: lightly-dressed figures close around fires after sundown (leaves and grass pulled over them as they sleep) and the village thinned out to the farms while the trees are felled and burnt (extrapolated from Du Chaillu's neighbouring Mpongwe) — because Du Chaillu recorded that the equatorial dry-season nights are *"very bleak and cold"*, that the people are *"very lightly dressed"*, and that they answered that cold with **a fire and whatever leaves they could gather, never with a coat**. |
| **Mongo** | **Nothing — and there is no year to change with:** a **1.6 °C** seasonal swing against **~12 °C** day/night, rain in every month. The one added-wrap the basin's record gives (Johnston's Bayanzi) is triggered by *"days when it is cold and in the evenings"* and *"laid aside when the temperature rises"* — **if ever wired, wire it to DUSK, never to a month.** What the figure should show all year is the **camwood-red body ground and beadwork** the sources mislabel as nudity. |
| **Mbuti** | **Nothing on the body; the answer to weather is the HUT.** A broad strip of bark cloth year-round (Stanley, Oct 1888), and the Ituri's rain — every other day, 10–12 hours at a time, *"the rainiest zone on the earth"* — met by the **phrynium-leaf hut and the fire**. If anything reads as seasonal it is **movement** (the Jul–Aug honey season; MODERN, Efe-sourced). And the camp should read as **entangled with its farming neighbours** — Stanley himself puts it two to three miles from them, trading. |
| **Banda** | **The people don't change; the COUNTRY burns.** Keep the beaten-bark pagne on its buffalo-hide belt all year (Banziri-attested, marked), and put the season into the **land**: in the Jan–March dry season under a harmattan haze the standing grass goes and the savanna reads as Dybowski saw it at this latitude — **bark and twigs burnt black, many trees mere skeletons, others carrying scattered leaf-tufts, "the whole landscape with an aspect of mourning"** — with narrow paths beaten through the tall grass, and the settlement itself **wary rather than open**. |

#### Confidence ledger

| People | Dress ~1890 | Seasonal dress change | Confidence |
| --- | --- | --- | --- |
| Fang | bark cloth + cat-skin overlay (PERIOD, 1855–59) | **none warranted**; fire + dry-season calendar instead | Medium-good — two period eyewitnesses, one in-window |
| Mongo | raffia zone; camwood body ground; beads (PERIOD-adjacent, zone only) | **none — argued from a 1.6 °C swing**; the added wrap is diurnal | Climate: high. Dress: **GAP** |
| Mbuti | broad strip of bark cloth, men (PERIOD, 1888) | **none**; rain answered by the leaf hut | Low-medium — one captive datum, hostile source |
| Banda | *no period source found*; Banziri: beaten-bark pagne (PERIOD, 1891–92) | **none on the body; annual/biannual savanna burning** | Landscape: good. Dress: **GAP** |

**Three unclosed, ranked:** (1) the **Congo Balolo Mission's period records (from
1889)** — the only body of material written by people resident among the Mongo in
the game's exact years; (2) **Maistre (1895)** and the Dampierre/Kalck
Haut-Oubangui scholarship for Banda dress proper; (3) the Met's **dated
Mongo/Nkundo raffia belt** (acc. 319423).

**Sources:** Du Chaillu, *Explorations and Adventures in Equatorial Africa*
(1861) · Kingsley, *Travels in West Africa* (1897) · Johnston, *George Grenfell
and the Congo* vol. 2 (1908) · Ward, *Five Years with the Congo Cannibals* (1890)
· Stanley, *In Darkest Africa* vol. 2 (1890) · Junker, *Travels in Africa* vol. 3
· Dybowski, *La route du Tchad* (1893).

## 8. Research → game: where the implementation record lives, and the loom (TASKS point 158)

The implementation record (the live seasonal dress table — six peoples, drivers, gates,
sources — and its notes) is kept current in `docs/design-reference.md` §19.15;
design.md §19.15 is the pointer to it. It left this document on the user's
decision (17.07.2026), first for design.md and since 27.07.2026 (point 367) for
design-reference.md: it documents the game design, not the research. This
document remains the underlying research; only the loom, the canoe, the
villager dress table and the figure notes (§8.1–§8.7) stay here.

### 8.1 The weaver's loom: what the sources carry, and what the game adapts

The standing loom this station replaced had no construction source recorded
anywhere. The check below was made before the replacement was built, so the part
of it that IS a Bambara/Mande reconstruction and the part that is a deliberate
game adaptation can be told apart by anyone reading the code later.

- **PERIOD, but early:** [Mungo Park, *Travels in the Interior Districts of
  Africa* (1799), chapter XXI](https://www.gutenberg.org/cache/epub/74976/pg74976.txt),
  the cotton-manufacture passage containing “The weaving is performed by the men”. Park
  describes women spinning, men weaving, a web seldom wider than four inches,
  and a shuttle with a larger chamber for coarse thread. He compares the loom's
  principle to European looms. This supports narrow-strip weaving and a shuttle,
  but does not specify warp length, stakes, heddle supports or the seat's location.
  His observations precede the game's 1890 setting by roughly a century.
- **PERIOD, neighbouring context:** [René Caillié, *Travels through Central
  Africa to Timbuctoo* (1830), vol. I, chapter XI, pp. 303–304](https://www.gutenberg.org/files/69847/69847-h/69847-h.htm),
  describes Wassoulo cloth at most five inches wide, reed slays (beaters), and
  shuttles with small bobbins held by wire or reed. He identifies these inhabitants
  as Foulahs who do not speak Foulah; this is not a Ségou-specific construction
  account. Chapter XII, p. 323, explicitly reports weaving in Bambara villages,
  without describing their loom. Neither passage locates the weaver midway
  between two warp stakes.

**THE SOURCES CARRY** narrow-strip weaving, the shuttle and the reed beater —
and, in Park, male weavers. They do not carry a two-ended warp with a seat at its
middle, and neither passage puts a woman at the loom. That absence does not prove
such a build never existed; it means the sources cannot be cited for one.

**THE GAME ADAPTS, KNOWINGLY.** Two events, in order: the user ordered the station
as built on 21.09.2026 (14:41); the author escalated the source question, and the
owner decided on 22.09.2026 that the build stands as a GAMEPLAY ADAPTATION, not a
sourced reconstruction. Nothing in this document should be read as Park's or
Caillié's account of it. Two things depart from the sources and each is
load-bearing:

- **The seat is at the warp's MIDDLE.** The loom is the second place the player
  can learn UPSTREAM and DOWNSTREAM, and from the middle BOTH of the weaver's
  calls send her helper away from her. Seated at an end — which is how the West
  African strip loom is generally worked; neither source states where the seat
  is — one call would be "toward me" and the other "away from me", and the
  player could learn the pair as come/go and still finish the puzzle.
- **The weaver is the woman the player reported.** She is kept as the figure of
  the 18.09.2026 bug report, whose complaint was that she did not move.

**WHAT IS KEPT FROM THE SOURCES.** The cloth is a narrow strip — a hand's width,
`LOOM_BUILD.stripWidth` — carried by a shuttle thrown across the warp and beaten
down by a reed on each arrival.

**HOW THE GAME RENDERS THAT STRIP** (the game's build, not the sources'): the
warp is stretched horizontally between two stakes, the strip grows from the
weaver's seat ALONG it, and it is taken off when it reaches the stake. Nothing
rises to a top beam, which described the standing frame this station replaced.

**IMPLEMENTATION.** `src/scenes/place/loom.ts` lays the warp on the bank's own
downstream vector and searches the seat; `src/scenes/place/loomWork.ts` runs the
weaving cycle and the sparse named tendings; `Loom` in
`src/scenes/place/PlaceLife.tsx` draws it. The seat is held to a metre-wide
line from the plaza (point 1190), from a stand at most 17 m off (point 1191);
in that line trees, loose stones and the outbuildings (sheds, granaries) give
way first. Where that is not enough, a household gives way too — a compound
whole, with its wall, lane and errand, or a hut standing alone — in the line or
on the ground the station is given, because nothing here fixes where a compound
of the procedural ring stands; the layout names the drop (`gaveWayToLoom`) and
refills the compounds still standing where they have room. A seat is taken only
if the plan can afford it: a compound cluster keeps three enclosures, other
plans six dwellings, a ksar eight houses, and the dressing its way-out floor.
Where no seat near the plaza is affordable, the far seat of point 1190 stands.
The chief's and trading huts and the landmarks stay. The teaching rules are in
`docs/communication-poc-spec.md`, "The weaver's loom".

**PARKED (user 29.09.2026, point 1237).** No village lays the loom any more.
The station, its words and its tests stay in the game, and
`balance.villageLife.loom.placed` switches it back on.

### 8.2 The villager's dugout canoe (point 1237)

At a riverside village two men work a drift net from one dugout, downstream of
the children's bank game, as a second UPSTREAM/DOWNSTREAM picture: the net man
forward calls the direction, the paddler aft answers it with his stroke. The regional reference is
the Niger's specialist river people of 1890, the Bozo fishermen and the Somono
boatmen, whose dugout pirogues worked the river beside the Bambara farming
villages; the Bambara village keeps its own speaker lect. **Provenance
(29.09.2026): GAP — UNVERIFIED.** This anchor is general knowledge, not read
from a source; a web search the same day did not confirm the Somono in Park's
*Travels* (1799). Treat the Bozo/Somono attribution as a working assumption
until a PERIOD source is read. Adapted, and marked as
such: a small fishing pirogue of about 5.5 m paddled kneeling with a single
blade, a drift net worked from the bow, and paces chosen as an educated guess
(0.8 m/s upstream, 1.5 m/s downstream). The bank beside the lane carries the
fishery: baskets, the fishers' fire, a griller, a smoking rack and a pounding
pair. **IMPLEMENTATION.** `src/scenes/place/villagerCanoe.ts` lays the lane and
runs the cycle; `RiverFishery` in `src/scenes/place/RiverFishery.tsx` draws it;
every value is in `balance.villageLife.canoe`.

### 8.3 The villager dress table: people × sex × age × season × year (work-order 1293)

The everyday dress of all 22 peoples now reaches the game through one table,
`src/systems/appearance.ts` (`PEOPLE_DRESS`, `appearanceFor`), drawn on the
skinned figure of `src/render/figureBody.ts` / `figureDress.ts` on the medium
and high presets (low keeps the primitive figure). Every cell names the
section it rests on or carries a GUESS with its reason; the seasonal wrap is
still `systems/dress.ts` (§7), folded in rather than restated: it REPLACES an
everyday shoulder layer (the San ‡nau is re-worn over both shoulders, not
doubled), and is never put on a small child.

**The research of the gaps (04.10.2026), in the order the user set: own
period search first, then a second search by GPT-6 Astra, then guessing.**

*Zulu* — the four named gaps:

- **Men's everyday dress under the cloak — SETTLED (period-attested,
  secondary wording).** The *umutsha*: a thin hide girdle with the *isinene*
  (twisted strips of civet, genet or monkey fur hanging in front) and the
  *ibheshu* (a calf-hide flap behind); married men wear the *isicoco* head-ring
  (Shooter 1857, *The Kafirs of Natal and the Zulu Country*, and Mayr 1907, as
  carried by the Met's umutsha record and the 1879 glossaries; the full texts
  could not be fetched from this container). Astra (B9) adds the caution the
  table follows: the head-ring marks the MARRIED man, not the elder — so the
  young man goes without it and the adult and the elder wear it.
- **Children's dress — PARTLY.** Girls up to about twelve wear only a beaded
  loin-dress (Nkumane 2001, secondary, on the 19th-century dress); unmarried
  girls a short bead/string skirt with bead strings, the upper body bare;
  married women the *isidwaba* (§2.3) and a skin over the breast (*isicwaya*),
  the hair dressed into a topknot. Astra (B3, B5, B12) could not settle small
  boys or the breast cover by a period passage: **small boys = GUESS** (a small
  hide flap); the breast cover stays sourced to the secondary record above.
- **Does Mayr 1907 Natal transfer to Zululand 1890 — UNSETTLED.** Neither
  search found a source; Astra (B6, B7) warns that "Zululand was more
  conservative" is a hypothesis. The table therefore uses Mayr only where §2.3
  already does (the isidwaba, the greased cloaks).
- **Share of hide versus blanket wearers — UNSETTLED → GUESS.** No period
  percentage exists (Astra B8). `VILLAGER_DRESS.zuluBlanketShare` in
  `src/config/balance.ts` (calibratable): 30 % of the cold-weather cloaks are a
  plain trade blanket in 1890, rising linearly to 50 % in 1895 — the direction
  is Mayr's "Skin-Zulu → Blanket-Zulu", the rate is invented.

*Nubians* — girls' leather-strip waist covering (*rahat*): Burckhardt 1819
(travels 1813–14) per Astra B16; dated, so a working assumption for 1890.

*Every other people* — Astra's second search (B13–B42) returned UNKNOWN for the
children's dress and for any elder insignia of the whole roster, and for the
women's dress of the Mongo (beyond §7.4), Mbuti, Banda, Bambundu, Lunda,
Sidama and Wayeyi. Those cells are GUESSES in the table, each with its reason:
a waist string of beads for small children where the record is silent (since
§8.6 always over a hip layer), a small flap or apron of the people's own
material for the rest.

*Elders* — no source gives a garment that marks age (Astra B10, B47), so the
elder wears the adult's dress and is told apart by the BODY: grey hair, a
stoop, a thinner build (`figureBody.ts`). The Maasai elder's fur cloak is the
one sourced exception (§7.1, Hollis Pl. II). Measured in the picture (Zulu
village, the young man and the old man side by side, 4 to 32 m): from the
front a stoop barely shows, so the body carries the read in front view too —
the old man's narrower, sloping shoulders against the young man's square ones,
a give at the knees, the head carried low, and a short grey beard (a GUESS of
the hair, not a garment: no source in this document names an elder's beard,
so it is a readability cue, calibratable). They are told
apart reliably to about 14 m (drawn about 90 px tall at 900 px), still by the
build alone at 22 m (~57 px), and no longer at 32 m (~40 px).

*Year* — Astra (B43) knows no garment that arrives or vanishes inside 1890–1895
for any people. The two year rules are therefore GUESSES, both calibratable:
the Zulu blanket share above, and the white cotton kanzu for a Baganda man of
rank from 1894 (`VILLAGER_DRESS.bagandaCottonFrom`; §2.5: the protectorate
favoured cotton — rank-gated because Astra B44 finds no population-wide
replacement).

*Office* — the Bambara and Mandinka village chief wears a white boubou of finer
cotton in place of the everyday torso garment (`CHIEF_ROBE`; Park 1799 finer
cloth, the Bamana boubou of Ségou per Soleillet — summaries only). Open: no
record of a chief's dress of office for the other peoples; their chief wears
his people's dress at the rank cloth.

Sources of the own search: [Met, Belt (umutsha)](https://www.metmuseum.org/art/collection/search/314793);
[Khumalo 2000, Isicoco as a symbol of Ubudoda](https://phambo.wiser.org.za/files/seminars/Khumalo2000.pdf);
[Nkumane 2001, The traditional dress of Zulu women](https://datalib.usask.ca/iportal/2007.10.17/IKC-2001/IKC-2001-Nkumane.pdf);
[1879 Zulu glossary](https://www.1879zuluwar.com/t36-a-list-of-common-zulu-terms-relevant-to-the-anglo-zulu-war-of-1879);
Shooter 1857 and Mayr 1907 located (Internet Archive; emandulo UCT) but not
readable from this container.

### 8.4 Head loads and the walk (work-order "walking villagers")

This document names no people for whom a head load is steadied by hand rather
than balanced hands-free, so the game's choice is a GUESS, calibratable in
`VILLAGER_MOTION.headLoad` (`src/config/balance.ts`): a brimming water jar is
steadied with one hand on its rim, a dry basket or bundle is balanced with both
arms free. Either way the load rests on the crown of the drawn head (hair or
head cloth included) and rides its bob — the earlier raised arm beside a load
at a fixed height read as neither. The walk, the kneel and the stride values
are educated guesses in the same block; a period source naming a people's
carrying posture would replace the guess for that people.

At its stop a task walker grips the load with both hands, lowers it while
kneeling and stands it on the ground beside it, then grips it again and lifts it
back onto the head while rising; the load is never hidden. Timings and the
ground spot are guesses in `TASK_LOAD_HANDLING`.

### 8.5 The villager's body (work-order "glTF villager body")

On the medium and high presets the villagers — and on the same body at
villager stature the village chief, the Giza plateau's guides and tourists
(dress in `docs/giza-1890.md` §4.1) and the bird's-eye traveller — stand on a
CC0 MakeHuman base body
(`scripts/villager/`, sources and licences in `sources.json`), built headless in
a pinned Blender (`node scripts/blender.mjs`) into `villager.glb` with morph
targets for age, sex and build and a bust from MakeHuman's cup targets; the
low preset keeps the primitive figure and never loads the file
(`figureGltfBody`, `docs/graphics-detail-levels.md`). The dress table of §8.3
is unchanged; on this body every layer is drawn as the pipeline's garment for
its form and wear, fitted round the body over every clip and carried through
its morphs (no code-built layer reaches it; the low preset's primitive figure
keeps the code-built dress). Each foot has an ankle and a ball joint. Proportions per age and sex are
educated guesses in `VILLAGER_ASSET` (`src/config/balance.ts`), calibratable;
this document names no people-specific stature, so one body serves all peoples.

Rendering fit of the garments (villager clothing closure, 05.11.2026; no
change to who wears what): the girdle cord of a loin flap, apron or girdle
tails rides the pelvis and spine only; below the crotch a long wrapper, a
loin flap and an apron blend both thighs' weights within a short way, so the
cloth neither wraps the forward thigh nor lifts off the buttocks; the short
skirt sits close at the hips with little flare, a wrapper tied over the chest
starts close to the bust, and a shirt's short sleeve fits the arm
(`VILLAGER_ASSET.garmentFit`, applied when `villager.glb` is rebuilt). The
covering edges hug the body in every pose: the top edge of a breast cloth,
wrapper or skirt, the top of a loin flap's or apron's flaps and a sleeve's
cap ring lie on the skin with its own weights, and they and the girdle cord
are left out of the clip fit's pushes (which had stood them off as the
union of every pose's body), so no view from above opens onto covered skin
(`edgeHugReach`). The girdle of a flap form is a flat band on the waist,
not a round cord (`flapGirdleBand`); the front flap spans about 17 cm on an
adult (`flapFrontHalfAngle`) and rides both legs alike over the pubic area,
so a stride no longer pulls it onto one hip (`flapHemSymmetry`). At run
time the inside of a hem or sleeve is drawn in the cloth's shade
(`garmentBackShade`) and the place sun's shadow carries a normal bias against
self-shadow patches on light cloth (`sunShadowNormalBias`). No swinging hem or
drape is simulated.

### 8.6 Covered upper body and hip layer: the deliberate deviation (work-order "covered women and children")

Since the body of §8.5 carries a real bust form, a figure dressed by the record
alone showed women with bare breasts and children whose pelvis read as naked.
The game now clothes deliberately AGAINST its source here, and says so (the
caution the backlog recorded: the choice has to be argued, not made silently).
**The rule** (design.md §19.15): youth, adult and elder women never show an
uncovered upper body; children always wear a hip layer; where the source says
otherwise or is silent, the nearest attested layer of the same people is chosen
— never foreign dress, never a uniform shirt. No censorship device stands in for
it: no blur, no toggle, no camera trick. The deviation, people by people:

- *Zulu* — unmarried girls went bare above the bead skirt (§8.3); their bead
  strings are built into a wide, deep collar lying over the breast. Married
  women keep the attested skin over the breast (§8.3).
- *Pedi* — Merensky's women wear "eine Art ledernen Fracks" (§7.3); it is
  drawn as a hide cape tied closed over the breast, for girls too.
- *San* — Passarge's women's Ledermantel, "often larger", knotted under the
  chin over both shoulders (§7.3), is worn so the year round instead of from
  one shoulder; for a share of adult women an infant rides in it on the back
  ("infants are carried in it"; `VILLAGER_DRESS.babySlingShare`, a guess).
- *Wayeyi* — Andersson's light goat-skin caross (§7.3) as a cape tied over the
  breast, all year, not only in the cool months.
- *Bemba* — the camwood-red bark cloth of the "poorer rustic woman" (§7.3) is
  wound from the chest instead of the waist.
- *Fang* — a second strip of the red-dyed "Fan cloth" (§7.4) over the breast.
- *Mongo* — Grenfell's February 1890 women "wear many more strings of beads
  round their necks" (§7.4): the strings are built into a deep collar.
- *Guessed rows* (each with its reason in the table): Lunda women a calico
  breast cloth (Arnot's commoner's yard of calico, §7.3 — never a kaross);
  Bambundu women the village cloth over the breast; Maasai girls and Sidama
  girls a hide over the breast; Nubian girls the women's dark cotton over the
  rahat; Mbuti women a bark-cloth shoulder cape; Banda women a second piece of
  bark pagne.
- *Children* — every child cell without one gets its people's adult hip
  garment, scaled down: hide for Wayeyi, Lunda and Sidama, bark cloth for Bemba
  (the girls' buchushi apron), Fang, Mbuti and Banda, raffia for the Mongo, the
  village cotton for Bambundu, Bambara and Mandinka, the indigo wrapper for
  Hausa girls. The waist beads stay as ornament.

The invariant is pinned by `src/systems/dress.test.ts`. The low preset's
primitive figure draws its trunk in the figure's cloth and so never shows a
bare body. OPEN: the glTF body's bust and the child's pelvis are not yet
stylised in the asset (a Blender re-bake under `scripts/villager/`).

**No sensitive body part exposed** (design.md §19.15, user 05.11.2026,
work-order 1489). Wearing a covering garment is not enough: no figure may show
a female breast, the genital area or the buttocks bare from any camera the game
reaches (steep overhead and close first-person included) or in any pose
(kneeling, bending, pounding, digging, sitting, walking, running). The first
case was a kneeling Bambara woman whose breast cloth stood off the chest like a
stiff ring, the bust bare from above. The glTF figure therefore draws the skin
a covering garment covers as that garment's lining, in its colour and fibre
(`lineCoveredSkin`, render/villagerFigureBody.ts): what its cover mask hides
or pushes, what of the trunk lies behind its panels, and — for the flat hip
cloths (loin flap, apron, girdle tails), which hold no volume — the pelvis band
from just under the hips' head to the girdle, read as the cloth passed between
the legs. The colour is per vertex, so it holds in every pose and from every
camera; `src/render/villagerLining.test.ts` pins it for every covering
garment form on women, men and children.

---

### 8.7 Cloth, hide and skin micro-structure on the figures (design.md line 64)

At first-person eye height the figures carry the same kind of baked surface
structure as the huts: tileable 512² albedo and normal maps for `cloth` (a plain
weave of slubbed threads with soft drape creases), `leather` (pebbled hide grain
with wrinkles) and `skin` (faint pores and fine lines), generated
reproducibly by `scripts/generate-surface-textures.mjs` into `public/tex/`. The
albedo is neutral mid-gray and multiplied onto each figure's own colours, so
the per-figure dress and skin tones and the dress patterns are unchanged; the
normal map carries the relief the light reacts to. Which map a part gets
follows the dress layer's material (`fibreOf` in `src/render/figureDress.ts`):
cotton, wool, blankets, bark cloth and raffia read as cloth, hide as leather,
the body as skin; fur, beads, metal, leaves and the scalp hair stay smooth.
The projection runs in the body's bind pose (the vertex position before
skinning), and each plane's tangent frame is rebuilt per pixel from the
deformed surface, so the weave rides a walking leg instead of sliding across
it. A fragment samples only its own kind's maps (the kinds sit in exclusive
branches on the fibre code, sampled with explicit gradients so mips and
anisotropy stay correct): 12 samples at most, none for the smooth parts.
Tile sizes, relief and albedo strength per kind are calibratable guesses in
`FIGURE_MICRO` (`src/config/balance.ts`). The low preset keeps the primitive
figure without them; far away (the bird's-eye traveller) the mip chain averages
the structure out. Picture evidence: `polish-villagers --section=figure-micro`
(`verification/1380-figure-micro-*.png`).

### 8.8 The village herd: who kept cattle, and the kraal across the rinderpest years (work-order 359)

The question the Zulu screenshot raised (25.07.2026: a kraal with nothing in
it) is answered per people from the sections above; where they were silent
this pass extends them, each verdict labelled. No new source was fetched in
this pass: the labels say what rests on the cited sections, what is general
ethnographic record (MODERN, standard, not re-verified here) and what is a
GUESS with its reason. The game table is `PEOPLE_CATTLE` in
`src/systems/cattle.ts`; the test sweep refuses a people without a decision.

**Four arrangements.** *Kraal* — the cattle stand at night in an enclosure
inside the village the player walks. *Herded* — the people owned cattle, but
they stood elsewhere (with hired herdsmen, out at pasture, in a house byre),
so the village shows none. *Camels* — the herd is camels, immune to
rinderpest (§5.1). *None* — no cattle to speak of.

| People | Arrangement | Basis |
|---|---|---|
| Zulu | kraal | the *isibaya* at the centre of the *umuzi* — the Central Cattle Pattern of the southern Bantu homestead (Kuper 1980, MODERN, standard); the game's ring plan already draws it |
| Pedi | kraal | §1: the vignette's "round huts about the cattle kraal" is "a sound Sotho-Tswana picture"; same pattern |
| Maasai | kraal | §4.0: the *enkang* thorn ring with the cattle inside at night (regionStyles: "a central cattle pen") |
| Somali, Tuareg | camels | §5.1 (FAO: camels are not infected); §4.0.1 (Tuareg camel caravans) |
| Hausa, Bambara, Mandinka | herded | §4.0.1: settled farmers' cattle went out with Fulani herdsmen — MODERN; the herd is not in the compound |
| Nubians | herded | §5.1: Sanat Sitta and the 1889 epizootic took the herds before the window; the riverstrip keeps a few draught oxen at the waterwheel at most |
| Sidama | herded | §5: the Kifu Qen; the enset–cattle highland household keeps its cattle in the house at night (MODERN ethnography, indicium); the game's compound plan has no pen |
| Baganda | herded | §5.1: banana-based, cattle mainly for the groves' manure; the herds were tended by Hima herdsmen (MODERN, standard), not in the compound |
| Berbers | herded | GUESS: High Atlas agro-pastoralists, sheep and goats on the hill pastures, a few cattle stabled in the house |
| Wayeyi | herded | GUESS: cattle held largely as Batawana loan (*mafisa*) cattle on the flood-plain grazing |
| Bemba | none | §5.1: "not a cattle people" — the tsetse belt and citemene millet |
| Fang, Mongo, Banda, Lunda | none | §5.1: Sunseri's rule, "tsetse-belt regions had few cattle anyway"; Lunda also §4.0.5 |
| Mbuti | none | §4.1: forest hunters |
| San | none | §4.1: client herding for Tswana cattle-holders is someone else's herd, away from the camp |
| Bambundu | none | GUESS: the Kwanza valley lies in the tsetse belt; small stock only; the record is silent |
| Swahili | none | GUESS: Lamu is a coral-stone trading town; cattle are not part of its street |

**The herd across the years.** Only a *kraal* people shows cattle, and its
head count follows the rinderpest phase of the VISIT DATE through the same
function the first-visit vignette reads (`rinderpestPhase`, §5). So the Zulu
and Pedi kraals stand full for the whole window (southern Africa is clean
until the Zambezi crossing of March 1896), and the Maasai kraal tells the
emutai: thinned in 1890 by the 1883–87 lung-sickness ("the kraals are wider
than the herds"), empty in 1891–92, and a slow regrowth from 1893 (recovery
took about ten years, §4.0). The counts are calibratable guesses in
`VILLAGE_CATTLE` (`src/config/balance.ts`): four head in a clean year, the
shipped pen (r 3.4 m, shared with the goats) being the ceiling.

**What the game simplifies.** The three peoples share one small Sanga type
in four coat colours, with lyre-curved horns, a broad head and a shoulder hump.
The goats keep their pen as before. The camel peoples' camels are not drawn
in the village: no village camel exists (only Giza's standing camel), so that
stays an open item rather than a new system.

### 8.9 The San camp: grass shelters, not beehive huts (point 1521)

**What the record carries.** For the San around 1890 this document holds the
grass shelter (§4.1, the game's own vignette) and the grass windscreen
(*scherm*) over an open hearth (§9.3): the standard picture of Kalahari camps,
**THIN** — Passarge (1896–98, §7.3) puts the San at an open fire but the passages
read do not describe the windscreen itself, and no source shows a roof over a
San fire. The plan is design.md §4.5 `scatter`: loose family groups, no lanes,
no shared fence.

**What the game builds.** Every San residence is a low half-dome of bent sticks
under grass, open on its front toward its family group (`shelter` in
`src/scenes/place/layout.ts`, form in `roofClearance.ts` `SHELTER`): no wall and
no doorway, unlike the region's walled beehive hut, which stays with the Zulu and
Pedi. The family groups sit at uneven bearings and distances so the camp never
reads as a ring. The chief's and trade spots, which every village carries for
the game (§9/§10 of design.md), are the same shelter drawn larger.

**What stays open.** The shelter's exact period form (closed half-dome vs.
crescent windbreak) is unread in a period source; Passarge's own dwelling
chapter is the source that would settle it.

### 8.10 The Ahaggar ehen

| Use | Source and implementation | Evidence gap |
| --- | --- | --- |
| Tuareg household dwelling | Foucauld describes a sewn hide roof on two parallel wooden arches as one Kel Ahaggar form, with external poles and tension cords, and names a single doorway. Nicolaisen describes arched hide tents and shows the mat screen below the hide roof. The game uses a low, broad dark hide roof, a low perimeter mat screen with one doorway, and visible wooden poles and cords. [Foucauld, “tasdest”, vol. I, pp. 247–248](https://fr.wikisource.org/wiki/Page:Foucauld,_Dictionnaire_touareg.djvu/247), [door and sewn hide on p. 248](https://fr.wikisource.org/wiki/Page:Foucauld,_Dictionnaire_touareg.djvu/248), [Nicolaisen, *Structures politiques et sociales des Touaregs de l’Aïr et de l’Ahaggar*, pp. 76–77, fig. 12 on p. 76](https://horizon.documentation.ird.fr/exl-doc/pleins_textes/divers18-06/01733.pdf#page=73). | The sources document a screened perimeter and a doorway. Exact proportions, colour and pole count are simplified for the game. Leeward siting: no wind bearing in the game; doorway follows the settlement door logic, including clearance rotation. |
| Port market `tent` | Traders use the existing conical canvas canopy. | |

## 9. Keeping the cook-fire alight in the rains (TASKS point 256)

When this was written the game's §19.10 village fire burned unprotected
through the rain, which read wrong; the answer below has since shipped as
`src/systems/cookShelter.ts`. The question behind this section: did ~1890 settlements have
a real answer for keeping a hearth/cooking fire alight through the rainy
season? **They did — two structural answers and one maintenance practice, all
attested**, and which answer applies depends on the people. Every quotation
below was verified against the full text of the named source, not taken from a
summary.

### 9.1 The separate kitchen structure — period-attested, with an open-sided end ✅

The best-attested answer across the compound-building peoples is that **the
cook-fire has a roof of its own**: a kitchen hut, shed or canopy standing apart
from the dwelling.

- **Baganda — the direct period-adjacent attestation.** Roscoe, *The Baganda*
  (1911; resident through the 1890s), p. 435: "In the royal enclosure, and also
  in a chiefs enclosure, there were large houses set apart as kitchens in which
  women-slaves lived… and **almost every peasant had a small hut or shed, where
  his wife could cook outside the house**." Later in the same chapter, plantains
  for beer "were then divided into sections, and **hung in the kitchens or the
  cooking-sheds, where the heat from the fire soon ripened them**"
  ([archive.org](https://archive.org/details/bagandaaccountof00roscuoft)) —
  PERIOD-adjacent. The cook-fire lives under its own roof at every social rank,
  and it burns steadily enough to ripen fruit — in one of the rainiest zones
  the game has.
- **Central Sudan — the courtyard kitchen, twice from Barth.** Barth vol. 2,
  p. 442, surveying a courtyard house at Badanijo (Fulbe/Batta country on the
  Adamawa road): "In the corner, formed between the hut (a) and the wall of the
  courtyard, was the **'fugodi,' or kitchen**, on a small scale." And the plan
  of his own Kukawa residence marks an "inner large courtyard, where, in the
  corner, **the kitchen was established**"
  ([archive.org](https://archive.org/details/travelsdiscoveri02bart_2)) —
  PERIOD. A named, dedicated kitchen spot inside the compound wall is normal
  Central-Sudan house grammar.
- **Lower Ogowé (the Fang's neighbours).** Kingsley, *Travels in West Africa*
  (1897), on the Igalwa houses at Lambaréné: "These houses have usually three,
  sometimes more rooms, and **a separate closed-in little kitchen, built
  apart**" ([Gutenberg](https://www.gutenberg.org/ebooks/5891)) — PERIOD.
- **A roof raised over a fire against rain, as usual practice.** Kingsley again
  (Calabar, describing the slow smoking fires under a corpse-drying platform):
  "slow fires kept going underneath to dry it, **a mat roof being usually
  erected over it to keep off rain**" — PERIOD. ⚠️ The context is funerary, not
  cooking — cited for the *technique*: where a fire had to keep burning through
  rain, the known answer was to roof it.
- **The open-sided form exists and has a name.** The Zambian **insaka/nsaka**
  (a Bemba word, "place to gather") is an open-sided thatched roof on poles,
  with or without a low wall, used for eating, cooking-adjacent work and
  meeting ([Nkwazi, vernacular architecture in Zambia](https://nkwazimagazine.com/vernacular-architectural-heritage-in-zambia/));
  Richards' Bemba fieldwork documents the men's shelter of every village
  ([Richards 1939](https://archive.org/details/landlabourdietin0000rich)) —
  MODERN naming / **RETRO-APPLIED** for 1890 (Richards is 1930s; no 1890s
  attestation of the insaka was found). The Luapula Lunda (Mwata
  Kazembe) have the central meeting shelter noted in §4.0.5 ("circular clay
  houses round a central meeting house") — MODERN, and a different capital from
  the game's Lunda point (§7.3: do not merge them), so for the game it is an
  extrapolation.
- **Hausa.** The standard descriptions of the Hausa compound include the
  **dakin girki** ("hut of cooking") and the **rumfa** (a shade shelter)
  as ordinary compound elements
  ([Hausa architecture](https://en.wikipedia.org/wiki/Hausa_architecture);
  [Something Curated](https://somethingcurated.com/2022/01/11/a-history-of-hausa-architecture/))
  — MODERN; consistent with Barth's period courtyard kitchens above.
- **The spectrum.** A modern field survey of African vernacular building states
  it directly: "Kitchens are a separate structure with varying degrees of
  closure. Some kitchens are fully enclosed, others have half walls and **some
  just have poles supporting a simple roof**"
  ([Sojkowski](https://www.naturalbuildingcollective.com/dynamic-qualities-african-vernacular-architecture/))
  — MODERN, uncited by its author, so THIN as a *universal*; the standard
  scholarly reference is Denyer, *African Traditional Architecture* (1978)
  ([archive.org](https://archive.org/details/africantradition0000deny)) —
  **located, not read**.

### 9.2 The indoor hearth — the beehive- and dome-builders' answer ✅

For the peoples whose dwelling is a single thatched dome, the cook-fire is
**inside the house by construction**, and the rain never touches it. No smoke
vent: the smoke filters through the door and the thatch.

- **Zulu — settled from the period text.** Grout, *Zulu-Land* (1864),
  pp. 98–99: "Near the central pillar, and on the side towards the door, is
  the fire-place, a shallow, basin-like excavation, scooped out in the earth,
  with an elevated rim of molded clay… **In the evening, and through most of
  the day, if the weather is cold or wet, gathered around this fire-place**,
  their only hearth-stone… poking the fire or putting up the brands…
  **cooking and eating their food**"
  ([archive.org](https://archive.org/details/zululandorlifeam00grou)) —
  PERIOD. Wet weather moves the household *around the indoor fire*; the roof
  "commonly abounds" in smoke and soot.
- **Maasai — and the hut itself is re-proofed for the rains.** Thomson,
  *Through Masai Land*, p. 242–3: the hut of interwoven boughs is plastered
  with dung, which "sufficed for the dry season, **but for the rainy one a
  further covering of hides had to be laid upon it**"
  ([archive.org](https://archive.org/details/throughmasailand01thomuoft)) —
  PERIOD. The hearth is a fixture of the Maasai house down to the idiom:
  Hollis (1905) records the fireplace in proverb and the phrase "**the child
  of the fireplace**" for a child born out of wedlock
  ([archive.org](https://archive.org/details/masaitheirlangua00holl)) —
  PERIOD. ⚠️ The interior layout detail (hearth between the sleeping
  platforms) rests on Merker (1904), still unread (§2.1).
- **The regional norm, one hut east of the Maasai.** Thomson on the Wa-teita,
  p. 44: "**A fire is kept burning night and day in the hut**, supplying their
  sole illumination" — PERIOD (a people the game does not show, cited as the
  regional pattern and for the ember discipline of §9.3).
- **Fang.** Kingsley: "the Fan huts are **stoutly built of sheets of flattened
  bark, firmly secured together with bark rope, and thatched**" — PERIOD; a
  closed, weather-tight box. That the hearth sits inside the wife's house is
  the norm reported by the standard Fang ethnography, Tessmann, *Die Pangwe*
  (1913, fieldwork 1904–09,
  [Tessmann](https://en.wikipedia.org/wiki/G%C3%BCnther_Tessmann)) —
  **located, not read**; treat as near-period but unverified in detail.
- **Mbuti.** Dome leaf-huts with a hearth at each; the reports that fire was
  carried camp-to-camp as smouldering embers (and the stronger claim that
  fire-drilling was not practised at all) come from Schebesta (1930s) and
  Turnbull (1950s) — **RETRO-APPLIED and partly CONTESTED**; do not build on
  the stronger claim.
- **Somali.** The **gurgi** mat tent is period-described by Swayne (1895):
  bent poles with mats and skins sewn over, "the skins being tied over the
  loads **to protect them from sun and rain**" on the march
  ([Gutenberg](https://www.gutenberg.org/cache/epub/57907/pg57907.txt)) —
  PERIOD for the rain-shedding skins; **where the hearth sits during the gu
  rains: GAP.**

### 9.3 What rain does to an open fire — and the maintenance layer

- **The problem is period-real, not a modern intuition.** Kingsley, caught by a
  storm on Mount Cameroon: "we had thrown dry wood on to the fire, and it
  blazed just as the rain came down… It could have managed the water fairly
  well, **but the wind came, very nearly putting an end to it**" — PERIOD. An
  unprotected flame in a tropical storm is a fight, and often a lost one.
  Barth's market stalls that "do not exclude the rain" but "retain the
  humidity" (§4.9) are the same physics.
- **Embers are kept, not remade.** The Wa-teita fire burning "night and day"
  (§9.2) is the norm; Thomson's porters letting their fires go out in a hail
  storm (p. 239) is narrated as a symptom of collapse. Keeping live embers
  banked and rekindling from them — rather than fire-drilling anew — is the
  everyday practice everywhere a hearth is described. **PERIOD for the
  keeping; the rekindling mechanics are nowhere described in what was read.**
- **Windbreaks.** The San grass windscreen (*scherm*) with its open hearth is
  the standard picture of Kalahari camps. Passarge (1896–98, read in §7.3)
  puts the San at an open fire and under the ‡nau in a storm, but the passages
  quoted do not describe the windscreen itself: **THIN** for the windbreak. No
  roof over a San fire in any source consulted.
- **Where the problem is moot.** Cairo and the Nubian and Tuareg points get
  effectively no rain at all (`climate-1890.md`); the rain-vs-fire question
  never arises there. The Berber village's cold season is also its wet
  season (§7.2), and its winter answer is the indoor hearth (MODERN, THIN), so
  its fire is indoors when the rain comes.
- ⚠️ **The "banked fire under the eaves" idea is NOT ATTESTED** in anything
  read for this pass — no source shows cooking moved under a dwelling's eaves
  in rain. If used, it is designer invention, not history. **Do not present it
  as period practice.**

### 9.4 The roster, mapped

| People | Rain-season cook-fire answer | Evidence |
| --- | --- | --- |
| Baganda | separate cook-hut / cooking-shed | PERIOD-adjacent (Roscoe p. 435) |
| Hausa | compound kitchen (dakin girki) + shade roof (rumfa) | MODERN, + Barth's period courtyard kitchens nearby |
| Bambara, Mandinka | savanna compound kitchen hut | **INFERRED** from the compound pattern (Denyer located, not read) |
| Bemba | kitchen structure; the open-sided insaka form | RETRO-APPLIED (Richards) / MODERN |
| Lunda | central meeting shelter (§4.0.5, Luapula — extrapolated) + kitchen | MODERN, extrapolated |
| Swahili | interior kitchens of the coast houses | MODERN, THIN |
| Fang | indoor hearth in a closed bark-walled house | PERIOD (Kingsley, construction) + Tessmann located |
| Mbuti | hearth at the leaf-hut; embers carried | RETRO-APPLIED, partly CONTESTED |
| Maasai | indoor hearth; hut re-proofed with hides for the rains | PERIOD (Thomson p. 242–3; Hollis) |
| Zulu | indoor hearth, wet-weather life around it | PERIOD (Grout pp. 98–99) |
| Pedi | indoor hearth + courtyard cooking | **INFERRED** from the Sotho-Tswana pattern; THIN |
| San | open hearth, windbreak only — no roof | open fire PERIOD (Passarge, §7.3); windbreak THIN |
| Somali | mat tent sheds rain; hearth placement | **GAP** |
| Sidama | interior hearth of the domed house | MODERN, THIN |
| Mongo, Banda, Bambundu, Wayeyi | — | **GAP — do not assume** |
| Tuareg, Nubian (and Cairo) | no meaningful rain — moot | `climate-1890.md` |
| Berber | cold-and-wet-season indoor hearth | MODERN, THIN |

### 9.5 Recommendation

**The single most legible, period-accurate, cheap-to-render option is the small
open-sided thatched canopy on posts over the fire — a cook-shelter.** Three
reasons: (a) it is the attested open end of the real kitchen spectrum (§9.1 —
Roscoe's cooking-sheds, the insaka form, the rumfa, Kingsley's mat roof raised
exactly to keep rain off a fire); (b) it is the only option that keeps the fire
*visible* — the indoor hearth is historically the MOST common answer (§9.2) but
renders as nothing at all; (c) it is one cheap primitive: four posts and a
thatch plane over the existing fire, read at a glance.

**Accuracy guard:** for the dome-dwellers — Zulu, Maasai, Mbuti — and the San a
cook-canopy is *not* attested and should not be shown. The dome-dwellers'
accurate picture is the fire indoors (invisible from outside, per §9.2), the
San's an open hearth behind a windbreak (§9.3) — and any fire they do
keep in the open being visibly beaten down by rain, which is exactly what the
period record says happens to an unprotected flame (§9.3).

**Rendering implication.** Recommended in-game shelter: a small open-sided
thatched canopy on posts over the village fire, shown where a kitchen structure
is attested or safely inferable (Baganda, Hausa, Bambara, Mandinka, Bemba,
Lunda, Swahili and the ports — Bemba and Lunda on RETRO-APPLIED/MODERN
evidence only, §9.4). Rain-response rule: under the canopy the fire
burns on through rain, a touch lower and steamier; an UNSHELTERED flame (the
dome-dweller villages, or any fire outside a canopy) is visibly damped by rain;
the rainless desert settlements are unaffected.

### 9.6 Where the cook-fire sat in the rain — the decision per people (point 348)

The point-256 rule left the dome-dwellers' open yard fire burning, only
damped, under rain. The user's screenshots (Zulu village 25.07.2026, Mbuti
village 27.07.2026) showed why that reads wrong: §9.2 says these peoples keep
the hearth INSIDE the dwelling, and in wet weather the household gathers round
it there (Grout, quoted above: "if the weather is cold or wet, gathered around
this fire-place"). The answer is therefore not a smaller yard fire but no yard
fire: the fire is out, its life is indoors, and it is lit again when the rain
passes. No canopy is added for these peoples — none is attested (§9.5).

The decision follows the §19.13 dress rule: a change only where the record
carries it. Four peoples move indoors on the evidence; the THIN/INFERRED
indoor-hearth entries (Pedi, Sidama, Berber) and the GAP peoples are NOT moved —
their fire keeps the point-256 damped open behaviour, recorded as such rather
than guessed.

| People | Rain behaviour (game) | Rests on |
| --- | --- | --- |
| Baganda, Hausa, Bambara, Mandinka, Bemba, Lunda, Swahili | **shelter** — cook-shelter canopy, burns on (point 256) | §9.1/§9.4 |
| Zulu | **indoor** — yard fire out, cook and tender inside | PERIOD, Grout 1864 pp. 98–99 |
| Maasai | **indoor** | PERIOD, Thomson pp. 242–3; Hollis 1905 |
| Fang | **indoor** | PERIOD construction (Kingsley); Tessmann located |
| Mbuti | **indoor** — a hearth at each leaf hut | RETRO-APPLIED (Schebesta, Turnbull); the CONTESTED ember-carrying claim is not used |
| San | **open** — open hearth, damped | PERIOD open hearth (Passarge); no roof in any source |
| Pedi, Sidama, Berber | **open** — damped, unchanged | indoor hearth THIN/INFERRED only — OPEN: a period source would move them |
| Somali, Mongo, Banda, Bambundu, Wayeyi | **open** — damped, unchanged | GAP — do not assume |
| Tuareg, Nubian | **moot** — no rain at the village | `climate-1890.md` |

**Implementation (kept in step with this table).** `src/systems/cookShelter.ts`
`FIRE_RAIN_DECISIONS` holds exactly this table; a unit sweep fails on a roster
people without a decision. `yardFireOut` puts an indoor people's yard fire out
at and above `balance.fire.indoorRainThreshold` (0.15 of the rain amount,
calibratable, debug-editable — below the Zulu village's own wet-season peak of
~0.30, so the answer shows without a forced season); deterministic, relit as
soon as the rain drops back. While it is out the flame and fire light are gone
(stones and logs stay) and the cook, the fire tender and the bundle-carrier are
not in the yard. The dry-weather fire and the point-142 cold/harmattan/karif
blaze are unchanged. No indoor people has a riverside fishers' fire, so a
village never shows two answers. ⚠️ The vignette moves INSIDE (out of sight),
not under the eaves — the eaves reading is not attested (§9.3).
