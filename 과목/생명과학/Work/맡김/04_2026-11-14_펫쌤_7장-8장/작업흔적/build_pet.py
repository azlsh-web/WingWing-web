from pathlib import Path
import re,json
base=Path('source_pet'); out=Path('finished_pet'); out.mkdir(exist_ok=True)
bridges={}
for row in Path('bridges.txt').read_text(encoding='utf-8-sig').splitlines():
 ch,key,*v=row.split('|'); bridges[(ch,key)]=v

def casual(t):
 t=t.replace('이에요','이야').replace('예요','야')
 return re.sub(r'요(?=[.!?]|$)','',t)

emphasis={
'7': [('a08','2026-10-29','교수님은 퀴비에의 격변설, 허튼의 점진주의, 라이엘의 동일과정설을 제안한 학자와 연결해 기억하라고 짚으셨어요.')],
'8': [('b01','2026-11-05','교수님은 접합 전과 접합 후 격리가 함께 작용할 수 있다고 짚으셨어요. 사례를 보고 격리기구를 구별하는 문제를 낼 수 있다고 하셨어요.'),('d02','2026-11-05','교수님은 고생대 캄브리아기 대폭발을 기억하라고 하셨어요. 생물의 다양성이 크게 늘어난 시기와 연결해 두어요.'),('d03','2026-11-05','교수님은 반감기가 주어지면 남은 비율에서 절반으로 줄어든 횟수를 세어 연대를 계산하는 문제를 설명하셨어요.'),('e07','2026-11-05','교수님은 페름기 말의 삼엽충 멸종과 백악기 말의 공룡 멸종 사례를 기억하라고 하셨어요. 페름기 말에 사라진 종의 비율이 더 컸어요.')]}
report=[]
for ch in ['7','8']:
 folder=out/(ch+'장'); folder.mkdir(exist_ok=True)
 skeleton=(base/(ch+'장')/'뼈대.md').read_text(encoding='utf-8')
 keys=re.findall(r'^▸ (\w+)',skeleton,re.M)
 starts=[re.search(r'^▸ (\w+)',part,re.M).group(1) for part in re.split(r'^### ',skeleton,flags=re.M)[1:]]
 blocks=json.loads((base/(ch+'장')/'blocks.json').read_text(encoding='utf-8'))
 dates={k:d for k,kind,d,body in blocks if kind=='설명'}
 rows=[r.split('|') for r in Path(ch+'_content.txt').read_text(encoding='utf-8-sig').splitlines()]
 assert [r[0] for r in rows]==keys
 for mode,name in enumerate(['딱쌤','다정쌤','야야쌤']):
  pieces=[]
  for key,core,q,a,hook in rows:
   if key in starts: pieces.append(f'▸ {key} 브릿지\n'+bridges[(ch,key)][mode])
   sentences=re.split(r'(?<=\.) ',core)
   if mode==0: body=core
   elif mode==1:
    cut=min(2,len(sentences))
    body=' '.join(sentences[:cut])+' '+q+'\n\n'+a
    if sentences[cut:]: body+=' '+' '.join(sentences[cut:])
   else:
    body=hook+' '+casual(' '.join(sentences[1:]))+' '+casual(sentences[0])
   pieces.append(f'▸ {key} 설명{dates[key]}\n'+body)
  path=folder/f'펫쌤_{name}.md'; path.write_text('\n\n'.join(pieces)+'\n',encoding='utf-8')
  text=path.read_text(encoding='utf-8')
  actual=re.findall(r'^▸ (\w+) 설명([^\n]*)',text,re.M)
  assert [k for k,d in actual]==keys
  assert dict(actual)==dates
  assert re.findall(r'^▸ (\w+) 브릿지',text,re.M)==starts
  assert '강조' not in text
  assert '\ufffd' not in text
  if mode==2: assert not re.search(r'요[.!?]',text)
  report.append({'file':str(path),'bridges':len(starts),'explanations':len(keys),'key_order_dates':'PASS'})
 (folder/'강조.md').write_text('\n\n'.join(f'▸ {k} 강조 {d}\n{body}' for k,d,body in emphasis[ch])+'\n',encoding='utf-8')
Path('verification.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(report,ensure_ascii=True))
