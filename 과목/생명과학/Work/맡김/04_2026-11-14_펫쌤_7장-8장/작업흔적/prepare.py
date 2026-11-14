from pathlib import Path
import re,json
root=Path('source_pet')
for ch in ['7장','8장']:
 t=(root/ch/'이전_펫쌤.md').read_text(encoding='utf-8')
 blocks=re.findall(r'▸ (\w+) (브릿지|설명|강조)([^\n]*)\n(.*?)(?=\n▸ |\Z)',t,re.S)
 (root/ch/'blocks.json').write_text(json.dumps(blocks,ensure_ascii=False),encoding='utf-8')
