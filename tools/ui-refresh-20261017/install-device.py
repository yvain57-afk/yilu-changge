"""Scoped same-bundle replacement, with a fresh Documents backup and exact readback."""
import argparse,datetime,hashlib,json,pathlib,plistlib,sqlite3,subprocess,time
R=pathlib.Path(__file__).resolve().parents[2]
p=argparse.ArgumentParser(description='Back up and update this game without uninstalling or clearing its saves.')
p.add_argument('--device',required=True);p.add_argument('--phase',choices=['prepare','install'],required=True)
p.add_argument('--evidence-dir',default='.cache/iphone-quick/ui-phone-20261017')
p.add_argument('--version',default='0.12.9');p.add_argument('--build-number',default='2026101701');a=p.parse_args()
E=(R/a.evidence_dir).resolve();private=E/'private';private.mkdir(parents=True,exist_ok=True);private.chmod(0o700)
pointer=private/'current-install.json';bundle='com.yvainair.yiluchangge'
target={'version':a.version,'build_number':a.build_number,'device_sha256':hashlib.sha256(a.device.encode()).hexdigest()}
if a.phase=='prepare':
 folder=private/('install-'+datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%S%fZ'));folder.mkdir();pointer.write_text(json.dumps({'folder':str(folder),'target':target}))
else:
 prepared_pointer=json.loads(pointer.read_text());assert prepared_pointer.get('target')==target,'run prepare for this target version and phone first'
 folder=pathlib.Path(prepared_pointer['folder']).resolve();assert folder.is_relative_to(private),'backup must belong to this evidence directory'
def run(name,args,timeout=35,required=True):
 out=folder/(name+'.json');res=subprocess.run(['xcrun','devicectl',*args[:3],'--device',a.device,'--quiet','--timeout',str(timeout),'--json-output',str(out),*args[3:]],capture_output=True,text=True,timeout=timeout+8)
 (folder/(name+'.log')).write_text(res.stdout+res.stderr)
 data=json.loads(out.read_text()) if out.exists() else {}
 if required and res.returncode:raise RuntimeError(name+' failed; private diagnostic retained')
 return res.returncode,data
def apps(name):return run(name,['device','info','apps','--bundle-id',bundle])[1]['result']['apps'][0]
def manifest(path):return [{'path':str(f.relative_to(path)),'bytes':f.stat().st_size,'sha256':hashlib.sha256(f.read_bytes()).hexdigest()} for f in sorted(path.rglob('*')) if f.is_file()]
def copy(tag):
 dest=folder/(tag+'-Documents');run('copy-'+tag,['device','copy','from','--domain-type','appDataContainer','--domain-identifier',bundle,'--source','Documents','--destination',str(dest)])
 rows=manifest(dest);(folder/(tag+'-manifest.json')).write_text(json.dumps(rows,indent=2));return rows
if a.phase=='prepare':
 info=apps('apps-before');proc=run('processes-before',['device','info','processes'])[1]
 # The running executable must belong to this exact app container.
 for q in proc['result']['runningProcesses']:
  if q.get('executable','').startswith(info['url']):run('terminate',['device','process','terminate','--pid',str(q['processIdentifier'])])
 rows=copy('before');db=folder/'before-Documents/jsb.sqlite';assert db.is_file(),'existing save required before replacement'
 con=sqlite3.connect(db.as_uri()+'?mode=ro',uri=True);check=con.execute('pragma quick_check').fetchone()[0];con.close();assert check=='ok'
 (folder/'prepared.json').write_text(json.dumps({'before':{'version':info['version'],'build':info['bundleVersion']},'sqlite_quick_check':check}))
 print(json.dumps({'phase':'prepared','version':info['version'],'build':info['bundleVersion'],'files':len(rows),'sqlite':check}))
else:
 signed=json.loads((E/'signing.json').read_text());before=json.loads((folder/'prepared.json').read_text());build_manifest=json.loads((E/'bridge-build-manifest.json').read_text())
 assert (signed['version'],signed['build_number'])==(a.version,a.build_number),'signature receipt version differs from target'
 assert (build_manifest['app_version'],build_manifest['build_number'])==(a.version,a.build_number),'manifest version differs from target'
 assert signed['bundle_id']==bundle and signed['codesign']=='passed' and signed['profile_contains_phone'] is True
 assert signed.get('verified_device_sha256')==target['device_sha256'],'verify this package for the current phone first'
 assert signed['build']=={k:build_manifest[k] for k in ['build_id','code_fingerprint','target','configuration','produced_at']},'signature receipt and source manifest differ'
 assert signed['build']['target']=='physical_device'
 assert datetime.datetime.fromisoformat(signed['profile_expiry_utc'].replace('Z','+00:00'))>datetime.datetime.now(datetime.timezone.utc),'signing profile expired'
 app=pathlib.Path(signed['app_path']);package_info=plistlib.loads((app/'Info.plist').read_bytes())
 assert (package_info['CFBundleIdentifier'],package_info['CFBundleShortVersionString'],package_info['CFBundleVersion'])==(bundle,a.version,a.build_number),'package changed after verification'
 assert hashlib.sha256((app/package_info['CFBundleExecutable']).read_bytes()).hexdigest()==signed['executable_sha256'],'executable changed after verification'
 for rel,expected in build_manifest['source_files']:
  if rel and expected:assert hashlib.sha256((R/rel).read_bytes()).hexdigest()==expected,'source changed after verification: '+rel
 assert any(signed['build']['code_fingerprint'] in (app/rel).read_text(errors='ignore') for rel in signed['embedded_fingerprint_files']),'packaged source fingerprint changed'
 check_signature=subprocess.run(['codesign','--verify','--deep','--strict',str(app)],capture_output=True,text=True)
 (folder/'codesign-preinstall.log').write_text(check_signature.stdout+check_signature.stderr);assert check_signature.returncode==0,'strict signature verification failed'
 run('install',['device','install','app',signed['app_path']],120)
 info=apps('apps-after');assert (info['version'],info['bundleVersion'])==(a.version,a.build_number)
 rows=copy('after');old=json.loads((folder/'before-manifest.json').read_text());same=rows==old
 assert same,'Documents changed before first launch; retain both backups for investigation'
 rc,launch=run('launch',['device','process','launch',bundle],required=False)
 pid=launch.get('result',{}).get('process',{}).get('processIdentifier');alive=False
 if rc==0:
  time.sleep(3);_,proc=run('processes-after',['device','info','processes'],required=False);alive=any(q.get('processIdentifier')==pid for q in proc.get('result',{}).get('runningProcesses',[]))
 result={'produced_at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'bundle_id':bundle,'device_type':'physical iPhone','before':before['before'],'after':{'version':info['version'],'build':info['bundleVersion']},'build':signed['build'],'installed':'passed','version_readback':'passed','signature':'strict verified','save_protection':{'status':'passed','before_after_exact_equal':same,'file_count':len(rows),'sqlite_quick_check':before['sqlite_quick_check'],'private_backup':True,'comparison_before_first_launch':True},'launch':{'status':'passed' if rc==0 and alive else 'blocked','exit':rc,'pid':pid,'alive_after_3s':alive,'diagnostic':'private launch logs' if rc else None},'visual_touch_performance':'not_tested_in_this_install','camera_uninstall_publish':False}
 (E/'physical-install.json').write_text(json.dumps(result,indent=2,ensure_ascii=False));print(json.dumps(result,ensure_ascii=False))
