"""Run only on the trusted, official CMS reference download."""
import csv
import os
import json
import sys
from pathlib import Path
from datetime import date

_, cms, folder = sys.argv
os.chdir(cms)
sys.path.insert(0,str(Path(cms) / 'software'))
from CMS_HCC_v28.transform import transform_bene_hcc
from CMS_HCC_v28.config import main_filepaths, run_spec

work = Path(folder)
with (work / 'tests.json').open() as f:
    tests = json.load(f)
with (work / 'members.csv').open('w') as a, (work / 'diagnoses.csv').open('w') as b:
    members = csv.writer(a)
    diagnoses = csv.writer(b)
    members.writerow(['ID','DOB','SEX','OREC','LTIMCAID','NEMCAID'])
    diagnoses.writerow(['ID','ICD10'])
    for t in tests:
        members.writerow([t['id'], date.fromisoformat(t['dob']).strftime('%m/%d/%Y'), 2 if t['sex']=='F' else 1, 0, 0, 0])
        for code in t['codes']:
            diagnoses.writerow([t['id'],code.replace('.','')])

paths = dict(main_filepaths, beneficiaries_filepath=str(work/'members.csv'), diagnoses_filepath=str(work/'diagnoses.csv'),
             score_output_filepath=str(work/'scores.csv'),log_output_filepath=str(work/'log'))
transform_bene_hcc(run_spec,paths)
with (work/'scores.csv').open() as f:
    results={int(row['ID']): float(row['SCORE_COMMUNITY_NA']) for row in csv.DictReader(f)}
failed=[(t, results.get(t['id'])) for t in tests if abs(results.get(t['id'],-1)-t['score'])>0.00001]
print(f"{len(tests)-len(failed)} of {len(tests)} raw scores match CMS 2026 v28 COMMUNITY_NA")
if failed:
    print(*failed[:8],sep='\n')
    sys.exit(1)
