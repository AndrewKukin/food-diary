#!/usr/bin/env python3
"""Extract reviewed FNDDS 2021–2023 dishes from the official JSON ZIP."""
import csv
import json
import math
from pathlib import Path
import sys
import zipfile

root = Path(__file__).resolve().parents[1]
with zipfile.ZipFile(sys.argv[1]) as archive:
    foods = json.loads(archive.read('surveyDownload.json'))['SurveyFoods']
    foods = {food['fdcId']: food for food in foods}

rows = []
with (root / 'data/fndds.ru.tsv').open(encoding='utf-8') as mapping:
    for fdc, name, variant, aliases in csv.reader(mapping, delimiter='\t'):
        food = foods[int(fdc)]
        values = {}
        for key, nutrient_id, unit in [('kcal', 1008, 'kcal'), ('protein', 1003, 'g'), ('fat', 1004, 'g'), ('carbs', 1005, 'g')]:
            matches = [n['amount'] for n in food['foodNutrients'] if n['nutrient']['id'] == nutrient_id and n['nutrient']['unitName'].lower() == unit]
            if len(matches) != 1 or not math.isfinite(matches[0]) or matches[0] < 0:
                raise ValueError(f'Invalid or missing {key} in {fdc}')
            values[key] = matches[0]
        rows.append(dict(fdcId=int(fdc), name=name, variant=variant, aliases=aliases.split('|'), original=food['description'], values=values))

(root / 'src/fndds.generated.json').write_text(json.dumps(rows, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
