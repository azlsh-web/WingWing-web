from pathlib import Path
import re,collections
c=collections.Counter()
for n in [7,8]:
 for line in Path(f'{n}_content.txt').read_text(encoding='utf-8-sig').splitlines():
  for s in line.split('|')[1].split('. '):
   c[s.rstrip('.').split()[-1]]+=1
print(c)
