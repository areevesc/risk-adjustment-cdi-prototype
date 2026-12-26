"""Rebuild the V28 aged community reference from CMS's two 2026 final ZIP downloads."""
import csv, io, json, sys, zipfile
from pathlib import Path
from collections import defaultdict

def archive(folder, match):
    return folder.read(next(n for n in folder.namelist() if match in n))

def rows(data, encoding="utf-8-sig"):
    return list(csv.reader(io.StringIO(data.decode(encoding))))

software = zipfile.ZipFile(io.BytesIO(archive(zipfile.ZipFile(sys.argv[1]), "CMS_HCC_v28")))
def table(name):
    return rows(archive(software, name))[1:]

factors = {key:[label.strip(),int(round(float(na)*1000))] for key,label,na,*_ in table("V28_CE_Relative") if na}
def hccs(columns):
    return [int(x[3:]) for x in columns if x]

hierarchy = {int(row[0][3:]):hccs(row[1:]) for row in table("V28_HCC_Hierarchies") if row[1]}
groups = {row[0]:hccs(row[1:]) for row in table("V28_Diagnosis_Categories")}
interactions = [(key,groups.get(a) or hccs([a]),groups.get(b) or hccs([b])) for key,a,b in table("V28_Interactions") if key in factors]
# Evaluate the cohort's age rules for age 65 and up. D66/D67 are sex dependent.
mappings = defaultdict(list)
for code,cc,mce,edit,sex in table("ICD10_CC_mappings"):
    if mce not in ("","age >= 15") or edit.startswith("age <") or sex == "2.0": continue
    if 'HCC'+str(int(float(cc))) not in factors: continue
    if int(float(cc)) not in mappings[code]:
        mappings[code].append(int(float(cc)))

description = {row[0]:row[1] for row in rows(archive(zipfile.ZipFile(sys.argv[2]), ".csv"),"cp1252")[4:] if len(row)>1 and row[0] in mappings}
def dotted(code):
    return code[:3]+"."+code[3:] if len(code)>3 else code

root = Path(__file__).resolve().parents[1]/"src"/"domain"
def save(name, value):
    (root/(name+".json")).write_text(json.dumps(value, ensure_ascii=False, separators=(',',':'), sort_keys=True)+"\n")

save("cms-model",dict(factors=factors,hierarchy=hierarchy,interactions=interactions,mappings={dotted(c):v for c,v in mappings.items()}))
save("diagnoses",{dotted(c):v for c,v in description.items()})
print(len(mappings),"V28 age 65+ codes,",len(description),"labels,",len(factors),"variables")
