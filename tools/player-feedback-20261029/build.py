from pathlib import Path
import json,sys,subprocess,uuid
R=Path(__file__).resolve().parents[2];sys.path.insert(0,str(R/'tools/project-reader'))
from common import game_fingerprint,now
E=R/'.cache/iphone-quick/player-feedback-20261029';fp,rows=game_fingerprint(R)
stamp={'build_id':'wechat-'+uuid.uuid4().hex[:12],'code_fingerprint':fp,'produced_at':now(),'target':'wechatgame_development','configuration':'Release','app_version':'0.12.14','build_number':'2026102904'}
(R/'assets/scripts/formal/BridgeBuild.ts').write_text('// Generated before Cocos export.\nexport const BRIDGE_BUILD='+json.dumps(stamp)+';\n')
(E/'build-manifest.json').write_text(json.dumps({**stamp,'source_files':rows},indent=2))
(E/'source-receipt.json').write_text(json.dumps({'source_files':[{'path':p.as_posix(),'sha256':__import__('hashlib').sha256(p.read_bytes()).hexdigest()} for p in sorted((R/'assets/scripts/formal').glob('*.ts')) if p.name!='BridgeBuild.ts']},indent=2))
with (E/'export.log').open('w') as log:
 proc=subprocess.run(['/Applications/CocosCreator/Creator/3.8.8/CocosCreator.app/Contents/MacOS/CocosCreator','--project',str(R),'--build','configPath='+str(E/'build-config.json')],stdout=log,stderr=subprocess.STDOUT)
print('Creator exit',proc.returncode)
if proc.returncode not in (0,36):raise SystemExit(1)
p=R/'build/wechat-feedback-20261029/game.json';assert json.loads(p.read_text()).get('deviceOrientation')=='portrait'
print(stamp['build_id'],fp)
