# Discovery genres v10

The evidence for each assignment is the verified artist’s genres array in content/catalog.json. The archive contract stays at v1. The vocabulary in src/genres.js is versioned independently. A parent is a browsing aid, not an extra claim about an artist's work. No classifications come from name, related artists, track titles or biography text.

## Rules

- All genres includes every artist within the current directory and search. EDM, Electronic and generic equivalents resolve to this default. An artist with only umbrella tags remains discoverable.
- Each definition specifies a stable ID, English label, selector group, optional parent and accepted aliases. Normalize Unicode, case, spaces, hyphens and spacing around slashes and ampersands before exact lookup. Never guess from substrings. Retain prior IDs as aliases when changing terminology.
- Bass music includes Dubstep, Melodic bass, Future bass and EDM Trap. Heavy bass is a broad descriptor for Bass music. Dubstep includes Melodic dubstep, Riddim and Metalstep. Bass house belongs under House. Trance, Techno and Drum & Bass stand independently. Only show options supported in the loaded catalog. Favorites shares that vocabulary while restricting results and recovery counts to saved IDs.
- Crossovers remain selectable without implying a parent. Cards and profiles show distinct specific labels in evidence order and omit redundant ancestors. A single selection replaces the previous filter. Combine genres takes the union, visiting each artist once. History accepts older labels and current ID arrays. When a previously unknown tag becomes an alias, restore its provisional ID through the current vocabulary. Missing options drop out on reload.
- Validation, import and build emit genre_review with the original tags and artist ID for unfamiliar terms. Until reviewed, show these under Other tags with a normalized tag: key and no inferred parent. Review the export and evidence before defining an alias or category. Extend the tests and increment taxonomyVersion for rule changes. Preserve raw tags and review historical keys during migration.

## Decorative artwork for combined genres

The directory uses a genre image only when every selection points to the same available artwork. Riddim and Metalstep share Heavy Dubstep art. Adding Future Bass returns the directory to its general hero. Each card and profile considers only selections that match that artist. For example, William Black matches only Future Bass in that combination, so his card and profile keep Future Bass art. When several matching selections conflict, the usual artist fallback order applies. Approved artist media takes precedence. Artwork never changes genre membership.

## December 18 alpha reconciliation

The table shows the specific labels after normalization. The family column lists inherited filters. Original generic tags remain in the archive.

| Artist | Labels | Inherited filters |
| --- | --- | --- |
| Seven Lions | Melodic dubstep, Melodic bass, Trance | Dubstep, Bass music |
| ILLENIUM | Melodic bass, Electronic pop | Bass music |
| Jason Ross | Trance, Melodic bass | Bass music |
| Dabin | Melodic bass, Dance-pop | Bass music |
| Trivecta | Melodic bass, Melodic dubstep, Folk bass, Trance | Dubstep, Bass music |
| Said The Sky | Melodic bass, Future bass, Electronic pop, Alternative pop | Bass music |
| William Black | Melodic bass, Future bass, Melodic dubstep | Dubstep, Bass music |
| SLANDER | Future bass, Trap, Dubstep | Bass music |
| SABAI | Future bass, House, Melodic bass | Bass music |
| Excision | Dubstep | Bass music |
| Ray Volpe | Dubstep, Melodic bass, Bass house | Bass music, House |
| Wooli | Riddim, Melodic bass | Dubstep, Bass music |
| Sullivan King | Metalstep, Rock crossover | Dubstep, Bass music |

All 13 in this snapshot qualify for Bass music through specific tags. That overlap is incidental. A House-only profile would appear in All genres and House. Dabin’s Electronic and Excision’s EDM contribute no narrow classification. Excision’s Heavy bass adds no separate option because Dubstep already supplies Bass music.

## December 19 addition

Zeds Dead revision 2 supplies Dubstep, Drum and bass, House and Trap. The existing drum-and-bass ID resolves the second tag to Drum & Bass. This first verified match activates the option in Discover. Dubstep and Trap both lead to Bass music and count once.

Subtronics revision 3 supplies Dubstep, Riddim and Bass Music. Riddim implies Dubstep and Bass music. Show the specific Riddim label and count the artist once even when all three filters are active.

NGHTMRE revision 4 supplies lowercase trap, dubstep, bass music and house. The first two imply Bass music, so the reader shows Trap, Dubstep and House. The four facets each count this artist once.

## Counts in Combine genres

Each number counts distinct artists in the current directory matching the current search, including track and alias matches. Count each canonical ID once per artist before applying the selected genres. This keeps other choices comparable when combining filters. For example, Excision contributes one match each to Dubstep and Bass music, and one artist to their combined results. A zero can appear for a catalog genre outside the current search or Favorites. Keep that control available so the user can change a selection without losing the search.

## Search by genre

A complete genre name or alias expands a search to include artists in that facet, including its descendants. For example, DnB includes Drum & Bass artists and Dubstep includes Riddim artists. EDM and Electronic include the whole current directory. Favorites and selected filters still narrow the results. Partial searches continue matching artist names, aliases and track titles. When both a genre and a title match, show the artist once and keep the track shortcut. A genre match alone never creates a track shortcut. This uses the current mappings and leaves history and export formats unchanged.

When no filters are active, a full genre or alias match offers a Filter by button. It moves the canonical genre into the selector and clears the search field for an artist or track. This narrows results to genre members, so unrelated title matches can disappear. Umbrellas and partial matches offer no button. An existing selection always stays intact.

## Vocabulary v2

GRiZ revision 4 supplies future funk, electro-soul, dubstep and bass music. Future funk (future-funk, futurefunk) and Electro-soul (electro-soul, electrosoul) share the Funk & soul selector group. Neither implies the other, Future bass or Dubstep. GRiZ qualifies for Dubstep directly, which also covers Bass music. Saved provisional keys such as tag:future funk and tag:electro soul resolve to the stable IDs. Existing v1 IDs and the archive schema stay unchanged.

## Vocabulary v3

Porter Robinson revision 3 supplies Electro house, Indie electronic, Electropop and the umbrella Electronic. Electro house (electro-house, electrohouse) belongs under House. Indie electronic (indie-electronic) stands alone among Crossovers and implies neither House nor Electronic pop. Electropop supplies that last label independently. Saved tag:electro house and tag:indie electronic filters migrate to these IDs.

## Vocabulary v4

Calvin Harris revision 4 supplies Disco (disco), House, Electro house, Dance-pop and Trance. Disco stands independently in More genres. Neither House nor Future funk implies Disco. The card shows Electro house once and suppresses its redundant parent. Saved tag:disco filters resolve to disco.

## Vocabulary v5

E.D.M, E D M, EDM (Electronic Dance Music), Dance and Electronic, and Electronic and Dance resolve to All genres. Separator-only searches such as a dash or underscores no longer trigger All genres. Literal artist and track matches still apply.

Drum ‘n’ Bass, Drum’n’Bass, Drum n’ Bass and their straight-apostrophe forms resolve to drum-and-bass, as do Drum n bass music and Drum and bass music. These are exact aliases. A longer label such as Drum’n’Bass crossover remains a separate term for review. Saved provisional IDs migrate through the same table. Zeds Dead and Blanke both supply this facet. Catalogs without a matching record still omit it.

## Vocabulary v6

Blanke revision 3 supplies Midtempo bass directly. The archive also connects Mixed Signals with REZZ to that sound. Midtempo bass and Mid tempo bass share the stable midtempo-bass ID under Bass music. The unqualified tempo description “midtempo” remains subject to review. The new facet alone implies neither Dubstep nor Melodic bass. Blanke qualifies independently through both tags and also carries Drum & Bass. Previously saved tag:midtempo bass values migrate to the new ID. The original archive record is unchanged.

## Vocabulary v7

INZO revision 3 supplies Future bass, Experimental bass and Downtempo. Experimental bass belongs to Bass music. Downtempo (also Down tempo) stands alone because the tempo label supplies no evidence for a bass family. Neither tag implies Dubstep. House releases mentioned in the story do not change the archive-based facets.

## Vocabulary v8

Ninajirachi revision 2 explicitly lists Electro alongside Trance and the Dance-pop crossover. Electro stands alone. It implies neither Electro house nor Electro-soul. Electronic remains an umbrella and a childhood encounter with dubstep supplies no facet.

## Vocabulary v9

Above & Beyond revision 3 supplies both Progressive house and Progressive trance. Each belongs only to its named family. The redundant Trance tag remains in the archive and counts once in the parent filter. A drum and bass track does not add an artist facet without an archive genre tag. Bare “progressive” remains unclassified.

## Vocabulary v10

Martin Garrix revision 3 explicitly lists Big room house, Progressive house and Dance-pop. Big room house (big-room-house, also bigroom house) and Progressive house both lead to House, counting each artist once. Dance-pop remains a separate crossover. Bare “big room” stays under review because it does not specify a family.
