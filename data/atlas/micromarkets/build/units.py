"""Micro-market definitions v1 (approved list, PROPOSAL.md). Names are plain place names.

Each unit lists OSM `place=*` names used as seeds, plus a coarse acceptance circle
(lat, lon, radius_km) that only disambiguates same-named OSM places (e.g. several "Dongri").
The geometry itself is derived from OSM data only (see build_mmr.py). `reach_m` limits how far a
unit extends from its own seeds (gaps are allowed and become `unmatched` projects).
"""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class Unit:
    slug: str
    name: str
    district: str
    seeds: tuple[str, ...]
    centre: tuple[float, float]  # lat, lon
    radius_km: float
    reach_m: float = 1800.0
    aliases: tuple[str, ...] = field(default=())  # extra locality names for the alias CSV


U = Unit
UNITS: tuple[Unit, ...] = (
    U("colaba-fort-churchgate", "Colaba, Fort, Churchgate", "Mumbai City",
      ("Colaba", "Cuffe Parade", "Nariman Point", "Fort", "Churchgate", "Marine Lines", "Kalbadevi", "Cotton Green Fort"),
      (18.935, 72.832), 3.2, 1500),
    U("malabar-hill-breach-candy-tardeo", "Malabar Hill, Breach Candy, Tardeo", "Mumbai City",
      ("Malabar Hill", "Walkeshwar", "Cumballa Hill", "Breach Candy", "Tardeo", "Grant Road", "Girgaon", "Nana Chowk", "Kemps Corner"),
      (18.968, 72.812), 2.2, 1500),
    U("lower-parel-worli-mahalaxmi", "Lower Parel, Worli, Mahalaxmi", "Mumbai City",
      ("Lower Parel", "Worli", "Mahalaxmi", "Prabhadevi", "Elphinstone", "Currey Road", "Mahalakshmi"),
      (19.000, 72.826), 2.6, 1500),
    U("byculla-mazgaon-sewri", "Byculla, Mazgaon, Sewri", "Mumbai City",
      ("Byculla", "Mazgaon", "Dongri", "Sewri", "Cotton Green", "Reay Road", "Chinchpokli", "Mazagon"),
      (18.985, 72.847), 2.8, 1500),
    U("dadar-parel-matunga", "Dadar, Parel, Matunga", "Mumbai City",
      ("Dadar", "Matunga", "Parel", "Naigaon", "Wadala", "Dadar West", "Dadar East"),
      (19.015, 72.845), 2.6, 1500),
    U("mahim-sion-antop-hill", "Mahim, Sion, Antop Hill", "Mumbai City",
      ("Mahim", "Sion", "Antop Hill", "GTB Nagar", "Koliwada", "Dharavi", "Shivaji Park"),
      (19.040, 72.850), 2.6, 1500),
    U("bandra-khar-west", "Bandra West, Khar West", "Mumbai Suburban",
      ("Bandra", "Khar", "Pali Hill", "Bandstand", "Mount Mary", "Bandra West", "Khar West"),
      (19.062, 72.830), 2.3, 1500),
    U("bkc-bandra-east-kalina", "BKC, Bandra East, Kalina", "Mumbai Suburban",
      ("Bandra East", "Bandra Kurla Complex", "Kalina", "Vakola", "Santacruz East", "Kherwadi", "BKC", "Kherwadi"),
      (19.068, 72.862), 2.4, 1500),
    U("santacruz-vile-parle-juhu", "Santacruz West, Vile Parle, Juhu", "Mumbai Suburban",
      ("Santacruz", "Vile Parle", "Juhu", "JVPD", "Ville Parle", "Santacruz West", "Vile Parle West"),
      (19.095, 72.836), 2.5, 1500),
    U("andheri-west-versova", "Andheri West, Versova, Lokhandwala", "Mumbai Suburban",
      ("Andheri", "Versova", "Oshiwara", "Lokhandwala", "Four Bungalows", "Seven Bungalows", "Amboli", "Andheri West"),
      (19.128, 72.830), 3.0, 1500),
    U("andheri-east-sakinaka-marol", "Andheri East, Sakinaka, Marol", "Mumbai Suburban",
      ("Andheri East", "Marol", "Sakinaka", "Chakala", "MIDC", "Mahakali Caves", "Saki Naka", "Mahakali", "Marol Naka"),
      (19.115, 72.872), 2.8, 1500),
    U("jogeshwari-goregaon", "Jogeshwari, Goregaon", "Mumbai Suburban",
      ("Jogeshwari", "Goregaon", "Bangur Nagar", "Pahadi Goregaon", "Jogeshwari West", "Goregaon West", "Goregaon East", "Jogeshwari East"),
      (19.160, 72.850), 3.4, 1800),
    U("malad-malvani-marve", "Malad, Malvani, Marve", "Mumbai Suburban",
      ("Malad", "Malvani", "Marve", "Madh", "Orlem", "Mith Chowky", "Mindspace", "Malad West", "Malad East", "Madh Island", "Mith Chowki"),
      (19.190, 72.845), 3.6, 1800),
    U("kandivali-charkop-mahavir-nagar", "Kandivali, Charkop", "Mumbai Suburban",
      ("Kandivali", "Charkop", "Thakur Village", "Poisar", "Mahavir Nagar", "Kandivali West", "Kandivali East", "Lokhandwala Township"),
      (19.208, 72.845), 3.0, 1800),
    U("borivali-dahisar", "Borivali, Dahisar, Gorai", "Mumbai Suburban",
      ("Borivali", "Dahisar", "Gorai", "Eksar", "Shimpoli", "Kora Kendra", "IC Colony", "Borivali West", "Borivali East", "Dahisar East", "Dahisar West"),
      (19.245, 72.855), 4.5, 1800),
    U("kurla-ghatkopar-vidyavihar", "Kurla, Ghatkopar, Vidyavihar", "Mumbai Suburban",
      ("Kurla", "Ghatkopar", "Vidyavihar", "Asalpha", "Kirol", "Chunabhatti", "Kurla West", "Ghatkopar West", "Ghatkopar East", "Vidya Vihar"),
      (19.080, 72.897), 3.6, 1500),
    U("chembur-govandi-mankhurd", "Chembur, Govandi, Mankhurd", "Mumbai Suburban",
      ("Chembur", "Chembur Camp", "Tilak Nagar", "Deonar", "Govandi", "Mankhurd", "Trombay", "Mahul", "Shivaji Nagar", "Anushakti Nagar"),
      (19.048, 72.920), 3.6, 1800),
    U("powai-chandivali", "Powai, Chandivali", "Mumbai Suburban",
      ("Powai", "Chandivali", "Saki Vihar", "Hiranandani Gardens", "Tunga", "Kanjur", "Marol Maroshi", "Saki Vihar Road"),
      (19.120, 72.905), 2.8, 1800),
    U("vikhroli-kanjurmarg-bhandup", "Vikhroli, Kanjurmarg, Bhandup", "Mumbai Suburban",
      ("Vikhroli", "Kanjurmarg", "Bhandup", "Tagore Nagar", "Parksite", "Vikhroli West", "Vikhroli East", "Kanjurmarg West", "Kanjurmarg East", "Bhandup West", "Bhandup East", "Kanjur Marg"),
      (19.130, 72.935), 3.6, 1800),
    U("mulund-nahur", "Mulund, Nahur", "Mumbai Suburban",
      ("Mulund", "Nahur", "Mulund Colony", "Hari Om Nagar", "Mulund West", "Mulund East"),
      (19.170, 72.955), 3.0, 1800),
    U("thane-west-majiwada-naupada", "Thane West (Majiwada, Naupada)", "Thane",
      ("Thane", "Majiwada", "Naupada", "Panchpakhadi", "Wagle Estate", "Vartak Nagar", "Lokmanya Nagar", "Charai", "Thane West", "Majiwade"),
      (19.208, 72.975), 3.4, 1800),
    U("thane-ghodbunder-road", "Thane Ghodbunder Road", "Thane",
      ("Kasarvadavali", "Owale", "Waghbil", "Manpada", "Brahmand", "Anand Nagar", "Dongripada", "Gaimukh", "Bhayandarpada", "Kasar Vadavali", "Ovale", "Hiranandani Estate"),
      (19.255, 72.970), 5.0, 2200),
    U("thane-east-kopri-kalwa", "Thane East, Kopri, Kalwa", "Thane",
      ("Thane East", "Kopri", "Kalwa", "Vitawa", "Kharegaon", "Kalva", "Vitava"),
      (19.190, 72.995), 3.6, 1800),
    U("mumbra-diva", "Mumbra, Diva, Shil", "Thane",
      ("Mumbra", "Kausa", "Diva", "Shil Phata", "Shil", "Daighar", "Dativali", "Kalher", "Shilphata", "Diva Junction"),
      (19.185, 73.040), 5.5, 2200),
    U("dombivli", "Dombivli", "Thane",
      ("Dombivli", "Thakurli", "Nilje", "Kopar", "Sagaon", "Sonarpada", "Dombivli East", "Dombivli West", "Dombivali"),
      (19.215, 73.090), 4.5, 2200),
    U("kalyan", "Kalyan", "Thane",
      ("Kalyan", "Shahad", "Titwala", "Adharwadi", "Khadakpada", "Mohone", "Wayale", "Kalyan West", "Kalyan East"),
      (19.240, 73.130), 5.5, 2200),
    U("ulhasnagar-ambernath", "Ulhasnagar, Ambernath", "Thane",
      ("Ulhasnagar", "Ambernath", "Vithalwadi", "Kulgaon", "Ambernath East", "Ambernath West", "Ulhasnagar Camp"),
      (19.205, 73.170), 5.5, 2200),
    U("badlapur", "Badlapur", "Thane",
      ("Badlapur", "Katrap", "Belavali", "Badlapur East", "Badlapur West", "Kulgaon Badlapur"),
      (19.165, 73.240), 5.0, 2200),
    U("bhiwandi", "Bhiwandi", "Thane",
      ("Bhiwandi", "Anjur", "Padgha", "Kon", "Purna", "Rahanal", "Temghar", "Anjurphata", "Kamatghar"),
      (19.295, 73.060), 7.0, 2400),
    U("mira-bhayandar", "Mira Road, Bhayandar", "Thane",
      ("Mira Road", "Bhayandar", "Bhayander", "Kashimira", "Uttan", "Penkarpada", "Navghar", "Dongri", "Chene", "Mira Road East", "Bhayander East", "Bhayander West", "Kashigaon", "Mira Bhayandar"),
      (19.280, 72.865), 5.5, 2200),
    U("airoli-ghansoli-rabale", "Airoli, Ghansoli, Rabale", "Thane",
      ("Airoli", "Rabale", "Ghansoli", "Digha", "Mahape", "Koparkhairane", "Navi Mumbai MIDC"),
      (19.150, 72.995), 4.0, 1800),
    U("koparkhairane-turbhe", "Koparkhairane, Turbhe", "Thane",
      ("Koparkhairane", "Kopar Khairane", "Turbhe", "Mahape", "Pawane", "Bonsari", "Juinagar"),
      (19.100, 73.000), 3.6, 1800),
    U("vashi-sanpada-juinagar", "Vashi, Sanpada, Juinagar", "Thane",
      ("Vashi", "Sanpada", "Juinagar", "Agroli", "Turbhe"),
      (19.075, 72.998), 3.6, 1800),
    U("nerul-seawoods-belapur", "Nerul, Seawoods, Belapur", "Thane",
      ("Nerul", "Seawoods", "Darave", "CBD Belapur", "Belapur", "Shirwane", "Karave", "Belapur CBD"),
      (19.030, 73.020), 4.2, 1800),
    U("kharghar-taloja", "Kharghar, Taloja", "Raigad",
      ("Kharghar", "Taloja", "Kopra", "Belpada", "Owe", "Pethali", "Tondre", "Taloja Phase 1"),
      (19.040, 73.070), 6.0, 2200),
    U("ulwe-dronagiri-uran", "Ulwe, Dronagiri, Uran", "Raigad",
      ("Ulwe", "Dronagiri", "Uran", "Bokadvira", "Funde", "Pagote", "Jasai", "Kopar"),
      (18.930, 72.985), 9.0, 2200),
    U("panvel-kamothe-kalamboli", "Panvel, Kamothe, Kalamboli", "Raigad",
      ("Panvel", "New Panvel", "Kamothe", "Kalamboli", "Khanda Colony", "Navade", "Roadpali", "Kalundre", "Palaspe", "Dhansar", "Khanda Colony New Panvel"),
      (19.000, 73.110), 7.5, 2200),
    U("vasai-naigaon", "Vasai, Naigaon", "Palghar",
      ("Vasai", "Naigaon", "Vasai Road", "Papdy", "Bhuigaon", "Giriz", "Sativali", "Vasai West", "Vasai East", "Naigaon East", "Naigaon West"),
      (19.375, 72.830), 6.0, 2200),
    U("nalasopara-virar", "Nalasopara, Virar", "Palghar",
      ("Nalasopara", "Nallasopara", "Virar", "Achole", "Evershine", "Bolinj", "Agashi", "Arnala", "Manvelpada", "Narangi", "Nala Sopara", "Virar West", "Virar East", "Nalasopara East", "Nalasopara West"),
      (19.435, 72.810), 7.5, 2200),
)

assert len(UNITS) == 39
assert len({u.slug for u in UNITS}) == 39
