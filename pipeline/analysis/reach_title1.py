"""Task 5: match school parent groups (PTA, PTO, PTSA, PARENT TEACHER, BOOSTER) to NCES public schools and compare
the school poverty marker for groups with two missing years against groups with none missing.

The CCD 2023-24 characteristics file in the download (ccd_sch_129) has NO Title I field. It has school lunch status
(NSLP_STATUS). We use "school takes part in the Community Eligibility Provision" (NSLPCEO), a high-poverty marker,
as a stand-in. It is not Title I.

Usage: python -I reach_title1.py <scratchpad root> [seed]"""
import sys, random
exec(open(__file__.replace("reach_title1.py", "natlib.py"), encoding="utf-8").read())
root = sys.argv[1]
seed = int(sys.argv[2]) if len(sys.argv) > 2 else 20261213
T = dt.date(2026, 12, 13)
GRP_RE = re.compile(r"\b(PTA|PTO|PTSA|PARENT TEACHERS?|BOOSTERS?)\b")

ABBR = {"ELEM": "ELEMENTARY", "EL": "ELEMENTARY", "ES": "ELEMENTARY", "ELEMEN": "ELEMENTARY", "ELEMENT": "ELEMENTARY",
        "MS": "MIDDLE", "MID": "MIDDLE", "HS": "HIGH", "JR": "JUNIOR", "SR": "SENIOR", "SCH": "SCHOOL", "SCHL": "SCHOOL",
        "MT": "MOUNT", "ST": "SAINT", "STE": "SAINTE", "FT": "FORT", "ACAD": "ACADEMY", "INT": "INTERMEDIATE",
        "INTERMED": "INTERMEDIATE", "CTR": "CENTER", "PREP": "PREPARATORY", "DR": "DOCTOR", "N": "NORTH", "S": "SOUTH",
        "E": "EAST", "W": "WEST", "CO": "COUNTY", "CNTY": "COUNTY", "HTS": "HEIGHTS", "SPGS": "SPRINGS", "PK": "PARK"}
TYPE = {"ELEMENTARY": "E", "PRIMARY": "E", "INTERMEDIATE": "E", "MIDDLE": "M", "HIGH": "H"}
GENERIC = set("SCHOOL SCHOOLS ELEMENTARY PRIMARY INTERMEDIATE MIDDLE JUNIOR SENIOR HIGH ACADEMY MAGNET CHARTER K8 K "
              "PREPARATORY CENTER CAMPUS PUBLIC THE OF AND AT FOR A".split())
NOISE = set("PTA PTO PTSA PTSO PTC PTG PARENT PARENTS TEACHER TEACHERS STUDENT STUDENTS ASSOCIATION ASSN ASSOC "
            "ORGANIZATION ORGANISATION ORG INC INCORPORATED BOOSTER BOOSTERS CLUB CLUBS CONGRESS UNIT COUNCIL "
            "BAND BANDS ATHLETIC ATHLETICS FOOTBALL BASEBALL SOFTBALL BASKETBALL SOCCER CHOIR CHORAL CHORUS ORCHESTRA "
            "DRAMA THEATRE THEATER MUSIC ARTS ART PERFORMING SWIM SWIMMING DIVE WRESTLING TRACK FIELD CROSS COUNTRY "
            "VOLLEYBALL LACROSSE HOCKEY TENNIS GOLF CHEER CHEERLEADING CHEERLEADERS GIRLS BOYS LADY LADIES VARSITY SPORTS "
            "ROBOTICS DANCE GUARD COLOR MARCHING ACADEMIC GRAD GRADUATION PROJECT SENIORS FRIENDS SUPPORT USA "
            "ISD USD".split())

def toks(s):
    s = s.upper().replace("&", " AND ").replace("'", "")
    s = re.sub(r"\bJR\.?\s*HIGH\b|\bJUNIOR\s+HIGH\b", " MIDDLE ", s)
    s = re.sub(r"\bSR\.?\s*HIGH\b|\bSENIOR\s+HIGH\b", " HIGH ", s)
    s = re.sub(r"\bH\s?S\b", " HIGH ", s)          # Texas style "LAKE TRAVIS H S"
    s = re.sub(r"\bJ\s?H\b", " MIDDLE ", s)        # "J H" = junior high
    out = []
    for t in re.sub(r"[^A-Z0-9 ]", " ", s).split():
        t = ABBR.get(t, t)
        out.append(t)
    return out

def parts(tokens, drop_noise):
    ty = {TYPE[t] for t in tokens if t in TYPE}
    core = {t for t in tokens if t not in GENERIC and not (drop_noise and t in NOISE)}
    return core, ty

SPORTY = {"BOOSTER", "BOOSTERS", "ATHLETIC", "ATHLETICS", "BAND", "FOOTBALL", "BASEBALL", "SOFTBALL", "BASKETBALL", "SOCCER",
          "VOLLEYBALL", "LACROSSE", "HOCKEY", "WRESTLING", "SWIM", "TRACK", "CHEER", "CHEERLEADING", "TENNIS", "GOLF", "DIAMOND"}
def cnorm(c): return re.sub(r"[^A-Z]", "", c.upper())

# ---- NCES schools
sch = {}
with open(os.path.join(root, "dl-nces", "ccd_sch_029_2324_w_1a_073124.csv"), encoding="utf-8", errors="replace", newline="") as f:
    for r in csv.DictReader(f):
        core, ty = parts(toks(r["SCH_NAME"]), False)
        sch[r["NCESSCH"]] = dict(name=r["SCH_NAME"], st=r["ST"], city=r["MCITY"], lcity=r["LCITY"],
                                 zips={r["MZIP"][:5], r["LZIP"][:5]}, core=core, ty=ty, status=r["SY_STATUS_TEXT"], level=r["LEVEL"])
nslp = {}
with open(os.path.join(root, "dl-nces", "ccd_sch_129_2324_w_1a_073124.csv"), encoding="utf-8", errors="replace", newline="") as f:
    for r in csv.DictReader(f): nslp[r["NCESSCH"]] = r["NSLP_STATUS"]
by_zip = collections.defaultdict(set); by_city = collections.defaultdict(set); by_z3c = collections.defaultdict(set)
for k, s in sch.items():
    for z in s["zips"]:
        by_zip[(s["st"], z)].add(k)
        for c in (s["city"], s["lcity"]): by_z3c[(s["st"], z[:3], cnorm(c)[:4])].add(k)
    for c in (s["city"], s["lcity"]): by_city[(s["st"], cnorm(c))].add(k)
print("NCES schools:", len(sch), "| with NSLP status:", len(nslp))

# ---- groups
bmf = load_national(root)
pg = [r for r in bmf.values() if GRP_RE.search(r["NAME"].upper()) and must_file(r)]
namecount = collections.Counter(r["NAME"] for r in pg)
def unit_name(r):
    if namecount[r["NAME"]] >= 20 and re.search(r"[A-Z]{3}", r["SORT_NAME"].upper()): return r["SORT_NAME"], True
    return r["NAME"], False

def match(r):
    nm, umb = unit_name(r)
    g, gty = parts(toks(nm), True)
    if not g: return None, "no distinctive name words", nm
    # a booster or sports club with no school type in its name: do not match it to an elementary school
    tk = set(toks(nm))
    booster = bool(tk & SPORTY) and not (tk & {"PTA", "PTO", "PTSA", "PTSO", "TEACHER", "TEACHERS"})
    # district-wide groups (a council of PTAs, "... SCHOOLS", a school district) serve many schools: do not force one
    if tk & {"DISTRICT", "DIST", "SCHOOLS", "ISD", "USD", "ISO", "CISD"} or ("COUNCIL" in tk and not gty):
        return None, "district-wide group (not one school)", nm
    st = r["STATE"].strip(); z = r["ZIP"][:5]; c = cnorm(r["CITY"])
    cands = by_zip[(st, z)] | by_city[(st, c)] | by_z3c[(st, z[:3], c[:4])]
    if not cands: return None, "no school in same city or zip", nm
    scored = []
    for k in cands:
        s = sch[k]
        if not s["core"] or not s["core"] <= g: continue
        if gty and s["ty"] and not (gty & s["ty"]): continue
        if booster and not gty and s["ty"] == {"E"}: continue
        scored.append((len(s["core"]), bool(gty & s["ty"]), booster and "H" in s["ty"], s["core"] == g, k))
    if not scored: return None, "no school name fits", nm
    scored.sort(reverse=True)
    best = scored[0][:4]
    if len(scored) > 1 and scored[1][:4] == best:
        # several schools with the same core name and type: accept only if they share one NSLP status? no, call it ambiguous
        return None, "ambiguous (two or more schools fit equally)", nm
    return scored[0][4], ("exact" if scored[0][3] else "subset"), nm

def run(groups, label, sample_n=20):
    res = collections.Counter(); matched = []
    for r in groups:
        k, how, nm = match(r)
        res[how if k is None else "matched " + how] += 1
        if k: matched.append((r, k, how, nm))
    n = len(groups)
    print(f"\n===== {label}: school parent groups (must-file) {n}")
    for kx, v in res.most_common(): print(f"   {kx:45s} {v:6d} {pct(v, n)}")
    print(f"   MATCH RATE {len(matched)} of {n} ({pct(len(matched), n)})")
    def cls_of(r):
        s = strikes(r, T); return "none" if s is None else min(s[0], 3)
    ga_ = collections.Counter(cls_of(r) for r in groups); gm_ = collections.Counter(cls_of(r) for r, k, how, nm in matched)
    print("   match rate by class: " + "; ".join(f"{c}: {gm_[c]} of {ga_[c]} ({pct(gm_[c], ga_[c])})" for c in (0, 1, 2, 3, "none")))
    rnd = random.Random(seed)
    print(f"   random sample of {sample_n} matches (seed {seed}): group unit name | city | -> school | school city")
    for r, k, how, nm in rnd.sample(matched, min(sample_n, len(matched))):
        s = sch[k]; print(f"     [{how}] {nm} | {r['CITY']} {r['ZIP'][:5]} -> {s['name']} | {s['city']} {sorted(s['zips'])[0]}")
    # missing-year class
    tab = collections.defaultdict(collections.Counter)
    for r, k, how, nm in matched:
        s = strikes(r, T); cls = "no filing on record" if s is None else f"{min(s[0], 3)} missing"
        tab[cls][nslp.get(k, "no NSLP record")] += 1
    print("   class | matched | with NSLP status known | at CEO (high-poverty) schools | share")
    for cls in ("0 missing", "1 missing", "2 missing", "3 missing", "no filing on record"):
        t = tab[cls]; m = sum(t.values())
        known = sum(v for kk, v in t.items() if kk not in ("no NSLP record", "MISSING", "Not reported"))
        print(f"   {cls:20s} {m:6d} {known:6d} {t['NSLPCEO']:6d} {pct(t['NSLPCEO'], known)}")
    # same comparison within school level (elementary schools are more often CEO than high schools)
    lv = collections.defaultdict(collections.Counter)
    for r, k, how, nm in matched:
        s = strikes(r, T)
        if s is None or s[0] not in (0, 2): continue
        st = nslp.get(k, "")
        if st in ("", "MISSING", "Not reported"): continue
        lv[(sch[k]["level"], s[0])]["n"] += 1; lv[(sch[k]["level"], s[0])]["ceo"] += st == "NSLPCEO"
    print("   by NCES school level: level | 0 missing n, CEO share | 2 missing n, CEO share")
    for L in sorted({a for a, b in lv}):
        a, b = lv[(L, 0)], lv[(L, 2)]
        print(f"     {L:14s} {a['n']:6d} {pct(a['ceo'], a['n']):>6s} | {b['n']:5d} {pct(b['ceo'], b['n']):>6s}")
    # robustness: exact name matches only; parent-teacher groups only (no booster or sports words)
    for lab, keep in (("exact matches only", lambda r, how, nm: how == "exact"),
                      ("PTA/PTO/PTSA/PARENT TEACHER only", lambda r, how, nm: not (set(toks(nm)) & SPORTY))):
        cc = collections.defaultdict(collections.Counter)
        for r, k, how, nm in matched:
            s = strikes(r, T); st = nslp.get(k, "")
            if s is None or s[0] not in (0, 2) or st in ("", "MISSING", "Not reported") or not keep(r, how, nm): continue
            cc[s[0]]["n"] += 1; cc[s[0]]["ceo"] += st == "NSLPCEO"
        print(f"   {lab}: 0 missing {cc[0]['n']} at CEO {pct(cc[0]['ceo'], cc[0]['n'])} | 2 missing {cc[2]['n']} at CEO {pct(cc[2]['ceo'], cc[2]['n'])}")
    two = [(r, k, how, nm) for r, k, how, nm in matched if (lambda s: s is not None and s[0] == 2)(strikes(r, T))]
    print(f"   random sample of {min(sample_n, len(two))} matches among 2-missing groups:")
    for r, k, how, nm in rnd.sample(two, min(sample_n, len(two))):
        sc = sch[k]; print(f"     [{how}] {nm} | {r['CITY']} {r['ZIP'][:5]} -> {sc['name']} | {sc['city']}")
    return matched

ga = [r for r in pg if r["STATE"].strip() == "GA"]
run(ga, "GEORGIA")
run(pg, "NATIONAL")
