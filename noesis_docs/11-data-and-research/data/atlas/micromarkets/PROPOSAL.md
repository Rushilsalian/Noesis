# Proposed MMR micro-markets (v1) - for user approval (spec Q4)

Status: APPROVED by the user as proposed, 2026-12-03 (all 39). Author: data-engineer.
Count: **39** micro-markets (spec minimum 30). No boundary has been drawn yet.

## Method (OSM only, ODbL)
No portal, broker or other proprietary micro-market definition was consulted or used. Names are plain place names. Each unit is defined from OpenStreetMap geography only:

1. Start from OSM `boundary=administrative` relations: `admin_level=5` (district), `6/7` (taluka/ULB, e.g. MCGM, TMC, KDMC, MBMC, VVMC, NMMC, Panvel), and `place=suburb|neighbourhood|quarter` relations or nodes (names such as Andheri, Powai, Vashi).
2. Cut at **hard OSM linear features**: railway lines (`railway=rail|light_rail`, Western / Central / Harbour / Trans-Harbour / Vasai-Diva), creeks and rivers (`waterway=river|canal`, `natural=water`, `natural=coastline`), and major roads (`highway=motorway|trunk|primary`, e.g. WEH, EEH, LBS Marg, Ghodbunder Rd, Palm Beach Rd).
3. Clip to the land side of `natural=coastline` and to the district/ULB admin polygons so the units cannot overlap across districts.
4. Where OSM suburb polygons are missing or inconsistent, assign each `place=*` node by nearest-place partition (Voronoi), clipped by the cut lines in step 2 and the ULB polygon. This is still OSM-derived.
5. Overlap is forbidden: resolve conflicts by a fixed priority (admin ULB > hard linear cut > place polygon > Voronoi) and record it in the README. Gaps are allowed (e.g. SGNP forest, salt pans, airport apron, creek mudflats): a project there is `unmatched`, never guessed.
6. Each trace records the OSM relation/way IDs and an Overpass date in `README.md` (not done yet; IDs are resolved at tracing time).

Caveat: boundary bases below are the intended design, not yet verified against OSM data. OSM place coverage in the MMR is uneven, so a few units may need method step 4 instead of relations.

## Proposed list

MahaRERA names are *likely* absorbed values of locality / village / taluka (to be confirmed from real data and curated into `locality-aliases.csv`). District is the MahaRERA district value. "West/East" = side of the Western or Central railway line.

| # | slug | Name | District | OSM boundary basis | Likely MahaRERA localities / villages |
|---|---|---|---|---|---|
| 1 | `colaba-fort-churchgate` | Colaba, Fort, Churchgate | Mumbai City | suburb relations Colaba, Cuffe Parade, Fort, Churchgate, Marine Lines, Nariman Point; ends at Princess St / Charni Road station line | Colaba, Cuffe Parade, Nariman Point, Fort, Churchgate, Marine Lines, Kalbadevi |
| 2 | `malabar-hill-breach-candy-tardeo` | Malabar Hill, Breach Candy, Tardeo | Mumbai City | suburb Malabar Hill, Cumballa Hill, Breach Candy, Tardeo, Grant Road; coastline to the Western line | Malabar Hill, Walkeshwar, Cumballa Hill, Breach Candy, Tardeo, Grant Road, Girgaon, Nana Chowk |
| 3 | `lower-parel-worli-mahalaxmi` | Lower Parel, Worli, Mahalaxmi | Mumbai City | suburb Lower Parel, Worli, Mahalaxmi, Prabhadevi (south of Dadar TT line); Western line to Worli coastline | Lower Parel, Worli, Mahalaxmi, Prabhadevi, Elphinstone, Currey Road |
| 4 | `byculla-mazgaon-sewri` | Byculla, Mazgaon, Sewri | Mumbai City | suburb Byculla, Mazgaon, Dongri, Sewri, Cotton Green; Central line east of Western line to Eastern waterfront | Byculla, Mazgaon, Dongri, Sewri, Cotton Green, Reay Road, Parel (E), Chinchpokli |
| 5 | `dadar-parel-matunga` | Dadar, Parel, Matunga | Mumbai City | suburb Dadar, Matunga, Parel, Naigaon, Wadala (north limit: Mahim creek rail crossing / Sion); both lines | Dadar (W/E), Matunga (W/E), Parel, Naigaon, Wadala |
| 6 | `mahim-sion-antop-hill` | Mahim, Sion, Antop Hill | Mumbai City | suburb Mahim, Sion, Antop Hill, Koliwada, GTB Nagar; Mithi river / Mahim creek on the north | Mahim, Sion, Antop Hill, GTB Nagar, Koliwada, Dharavi |
| 7 | `bandra-khar-west` | Bandra West, Khar West | Mumbai Suburban | suburb Bandra, Khar, Pali Hill, Bandstand; coastline to Western line; Mahim creek (S) to SV Rd / Santacruz boundary (N) | Bandra West, Khar West, Pali Hill, Bandstand, Mount Mary |
| 8 | `bkc-bandra-east-kalina` | BKC, Bandra East, Kalina | Mumbai Suburban | suburb Bandra East, Bandra Kurla Complex, Kalina, Santacruz East, Vakola; Western line to Mithi river, Kurla on the east | Bandra East, BKC, Kalina, Vakola, Santacruz East, Kherwadi |
| 9 | `santacruz-vile-parle-juhu` | Santacruz West, Vile Parle, Juhu | Mumbai Suburban | suburb Santacruz, Vile Parle, Juhu, JVPD; coastline to Western line; Santacruz (N of Khar) to Irla nullah/Andheri | Santacruz West, Vile Parle (W/E), Juhu, JVPD, Ville Parle |
| 10 | `andheri-west-versova` | Andheri West, Versova, Lokhandwala | Mumbai Suburban | suburb Andheri (W of Western line), Versova, Oshiwara, Lokhandwala, Four Bungalows, Seven Bungalows; coastline to the railway; Oshiwara river on the north | Andheri West, Versova, Oshiwara, Lokhandwala, Four Bungalows, Seven Bungalows, Amboli |
| 11 | `andheri-east-sakinaka-marol` | Andheri East, Sakinaka, Marol | Mumbai Suburban | suburb Andheri East, Marol, Sakinaka, Chakala, MIDC, Mahakali, Saki Naka; Western line to EEH/Jogeshwari-Vikhroli link rd; excludes airport polygon (`aeroway=aerodrome`) | Andheri East, Marol, Sakinaka, Chakala, MIDC, Mahakali Caves, Saki Naka |
| 12 | `jogeshwari-goregaon` | Jogeshwari, Goregaon | Mumbai Suburban | suburb Jogeshwari (E/W), Goregaon (E/W), Oshiwara, Bangur Nagar, Film City edge, Mulund Goregaon link road; coastline to NH48 / Aarey forest edge (`landuse=forest`) | Jogeshwari, Goregaon West, Goregaon East, Bangur Nagar, Aarey, Pahadi Goregaon, Oshiwara |
| 13 | `malad-malvani-marve` | Malad, Malvani, Marve | Mumbai Suburban | suburb Malad (E/W), Malvani, Marve, Mindspace, Madh, Orlem, Mith Chowky; coastline/Mith creek to Malad creek; NH48 east | Malad West, Malad East, Malvani, Marve, Madh, Orlem, Mith Chowky, Mindspace |
| 14 | `kandivali-charkop-mahavir-nagar` | Kandivali, Charkop | Mumbai Suburban | suburb Kandivali (E/W), Charkop, Poisar river, Lokhandwala Township, Thakur Village, Mahavir Nagar; Poisar River N of Malad to Dahisar river | Kandivali West, Kandivali East, Charkop, Thakur Village, Poisar, Mahavir Nagar |
| 15 | `borivali-dahisar` | Borivali, Dahisar, Gorai | Mumbai Suburban | suburb Borivali (E/W), Dahisar (E/W), Gorai, Eksar, IC Colony, Kora Kendra; Dahisar river on N (Mira Bhayandar ULB line); SGNP landuse excluded | Borivali West, Borivali East, Dahisar, Gorai, Eksar, Shimpoli, Kora Kendra |
| 16 | `kurla-ghatkopar-vidyavihar` | Kurla, Ghatkopar, Vidyavihar | Mumbai Suburban | suburb Kurla, Ghatkopar (E/W), Vidyavihar, Kirol, Asalpha, Sakinaka-Kurla edge, Chunabhatti (Harbour line); EEH to Powai edge | Kurla West, Kurla East, Ghatkopar West, Ghatkopar East, Vidyavihar, Asalpha, Kirol, Chunabhatti |
| 17 | `chembur-govandi-mankhurd` | Chembur, Govandi, Mankhurd | Mumbai Suburban | suburb Chembur, Deonar, Tilak Nagar, Govandi, Mankhurd, Trombay, Shivaji Nagar; Harbour line / EEH, Mahul creek and Thane creek to the east | Chembur, Chembur Camp, Tilak Nagar, Deonar, Govandi, Mankhurd, Trombay, Mahul |
| 18 | `powai-chandivali` | Powai, Chandivali | Mumbai Suburban | suburb Powai, Chandivali, Saki Vihar, Hiranandani Gardens, Tunga, Marol Maroshi; `natural=water` Powai Lake, JVLR to LBS Marg | Powai, Chandivali, Saki Vihar Rd, Hiranandani Gardens, Tunga Village, Kanjur (W) |
| 19 | `vikhroli-kanjurmarg-bhandup` | Vikhroli, Kanjurmarg, Bhandup | Mumbai Suburban | suburb Vikhroli (E/W), Kanjurmarg (E/W), Bhandup (E/W), Nahur boundary on north; Central line to Thane creek | Vikhroli West, Vikhroli East, Kanjurmarg, Bhandup West, Bhandup East, Tagore Nagar, Parksite |
| 20 | `mulund-nahur` | Mulund, Nahur | Mumbai Suburban | suburb Mulund (E/W), Nahur, Mulund Colony; city boundary with Thane (admin_level 6 line along Mulund checknaka) as north cut | Mulund West, Mulund East, Nahur, Mulund Colony, Hari Om Nagar |
| 21 | `thane-west-majiwada-naupada` | Thane West (Majiwada, Naupada) | Thane | suburb Thane, Majiwada, Naupada, Charai, Panchpakhadi, Wagle Estate (Thane West of Central line); Thane creek and Yeoor hill landuse edge | Thane West, Majiwada, Naupada, Panchpakhadi, Wagle Estate, Vartak Nagar, Lokmanya Nagar, Charai |
| 22 | `thane-ghodbunder-road` | Thane Ghodbunder Road | Thane | place Kasarvadavali, Owale, Waghbil, Manpada, Dongripada, Brahmand, Anand Nagar; corridor of Ghodbunder Rd (`highway=primary`) north of Majiwada to Gaimukh | Kasarvadavali, Owale, Waghbil, Manpada, Brahmand, Anand Nagar, Dongripada, Gaimukh, Bhayandarpada |
| 23 | `thane-east-kopri-kalwa` | Thane East, Kopri, Kalwa | Thane | suburb Thane East, Kopri, Kalwa, Airoli-Katai Road edge; Central line to Thane creek (Kalwa creek) | Thane East, Kopri, Kalwa, Vitawa, Kharegaon, Mumbra Bypass (N) |
| 24 | `mumbra-diva` | Mumbra, Diva, Shil | Thane | place Mumbra, Kausa, Diva, Shil-Phata, Daighar, Dativali; Thane/KDMC ULB lines and Ulhas creek | Mumbra, Kausa, Diva, Shil, Daighar, Dativali, Kalher (Thane) |
| 25 | `dombivli` | Dombivli | Thane | suburb Dombivli (E/W), Thakurli, Nilje, Kopar, Palava Phase boundary; ULB KDMC south of Kalyan, Central line and Ulhas river | Dombivli East, Dombivli West, Thakurli, Nilje, Kopar, Sagaon, Sonarpada |
| 26 | `kalyan` | Kalyan | Thane | suburb Kalyan (E/W), Titwala, Shahad, Mohone, Adharwadi, Khadakpada; Ulhas river S, Kalyan Rd to Titwala | Kalyan West, Kalyan East, Shahad, Titwala, Adharwadi, Khadakpada, Mohone, Wayale |
| 27 | `ulhasnagar-ambernath` | Ulhasnagar, Ambernath | Thane | UMC and Ambernath MC admin boundary (admin_level 7/8), Ulhas river, Central line corridor | Ulhasnagar, Ambernath (E/W), Kulgaon (W), Vithalwadi, Shahad (S) |
| 28 | `badlapur` | Badlapur | Thane | Kulgaon-Badlapur ULB admin boundary and Ulhas river; extends to Katrap/Neral edge | Badlapur East, Badlapur West, Katrap, Belavali, Kulgaon, Mohone |
| 29 | `bhiwandi` | Bhiwandi | Thane | BMC ULB boundary and surroundings, Bhiwandi-Kalyan Rd, NH48 / Mumbra bypass, Kamvari creek (`waterway=river`) | Bhiwandi, Anjur, Kalher, Padgha, Kon, Purna, Rahanal, Temghar |
| 30 | `mira-bhayandar` | Mira Road, Bhayandar | Thane | MBMC admin boundary (admin_level 8) clipped from Dahisar river (S) to Vasai creek (N), coastline W, Ghodbunder Rd E | Mira Road (E/W), Bhayandar (E/W), Kashimira, Uttan, Penkarpada, Navghar, Dongri, Chene |
| 31 | `airoli-ghansoli-rabale` | Airoli, Ghansoli, Rabale | Thane | NMMC part north of Koparkhairane: suburb Airoli, Rabale, Ghansoli, Digha, Thane-Belapur Rd; Thane creek W to hills E | Airoli, Rabale, Ghansoli, Digha, Mahape (N), Koparkhairane (N), Navi Mumbai MIDC |
| 32 | `koparkhairane-turbhe` | Koparkhairane, Turbhe | Thane | suburb Koparkhairane, Turbhe, Mahape (S), Pawane, Bonsari, Thane-Belapur Rd; Palm Beach Rd | Koparkhairane, Turbhe, Mahape, Pawane, Bonsari, Juinagar (N) |
| 33 | `vashi-sanpada-juinagar` | Vashi, Sanpada, Juinagar | Thane | suburb Vashi, Sanpada, Juinagar; Harbour line, Palm Beach Rd, Vashi creek; Thane creek (W) | Vashi, Sanpada, Juinagar, Agroli, Turbhe (S) |
| 34 | `nerul-seawoods-belapur` | Nerul, Seawoods, Belapur | Thane | suburb Nerul, Seawoods, Darave, CBD Belapur, Shirwane, Karave, Ghansoli S edge; Palm Beach Rd, Harbour line, Thane creek | Nerul, Seawoods, Darave, Karave, CBD Belapur, Sector 15/20/50 Nerul, Shirwane |
| 35 | `kharghar-taloja` | Kharghar, Taloja | Raigad | suburb Kharghar, Taloja, Kopra, Belpada, Owe; Panvel creek boundary, Sion-Panvel Hwy (`highway=trunk`), hills to the east | Kharghar, Taloja, Kopra, Belpada, Owe, Pethali, Tondre |
| 36 | `ulwe-dronagiri-uran` | Ulwe, Dronagiri, Uran | Raigad | place Ulwe, Dronagiri, Bokadvira, Funde, Uran; Panvel creek on north, Dharamtar creek on east; NH 348 | Ulwe, Dronagiri, Uran, Bokadvira, Funde, Pagote, Kopar (Uran), Jasai |
| 37 | `panvel-kamothe-kalamboli` | Panvel, Kamothe, Kalamboli | Raigad | PMC ULB and Kamothe, Kalamboli, Khanda Colony, New Panvel, Roadpali, Navade; hills east | Panvel, New Panvel, Kamothe, Kalamboli, Khanda Colony, Navade, Roadpali, Kalundre, Palaspe, Dhansar |
| 38 | `vasai-naigaon` | Vasai, Naigaon | Palghar | VVMC south portion: suburb Vasai (E/W), Naigaon (E/W), Vasai Road, Papdy, Bhuigaon; Vasai creek N edge to Nalasopara limit (railway) | Vasai West, Vasai East, Naigaon East, Naigaon West, Papdy, Bhuigaon, Giriz, Sativali |
| 39 | `nalasopara-virar` | Nalasopara, Virar | Palghar | VVMC north portion: suburb Nalasopara, Virar, Achole, Evershine, Bolinj, Agashi, Arnala; coastline W, Virar-Alibaug corridor E | Nalasopara East, Nalasopara West, Virar East, Virar West, Achole, Bolinj, Agashi, Manvelpada, Narangi |

By district: Mumbai City 6, Mumbai Suburban 14, Thane 14, Raigad 3, Palghar 2 (39 total; "Mumbai City" here is the MahaRERA district name, not the municipal city).

## Notes and exclusions
- **Excluded by design** (projects there are `unmatched`, counted in the footnote): outer Raigad (Karjat, Khopoli, Alibag, Uran-rural), Palghar town / Boisar / Dahanu / Wada, Shahapur, Murbad, rural Bhiwandi/Kalyan taluka beyond the named ULBs. They can be added in v2 by the same method.
- Boundary lines between neighbours that share a rail line (e.g. 9/10, 10/11, 13/14) follow the railway centreline: east side vs west side are different units.
- Names in the table are place names only; "likely MahaRERA" values are guesses until the first backfill gives real locality counts. The alias CSV is curated from the unmatched report.
- Issues for your review: (a) Navi Mumbai nodes 31-34 are in Thane district and 35-37 in Raigad on MahaRERA, hence the district mix; (b) 17 and 19 combine two to three sub-areas each because MahaRERA locality granularity is coarse there; (c) 22 and 21 split Thane West along the Ghodbunder corridor (a hard OSM road line).

## Decision requested
Approve as-is, or tell me which slugs to merge, split, add or drop (keep 30 <= count <= 40). Tracing starts only after approval.
