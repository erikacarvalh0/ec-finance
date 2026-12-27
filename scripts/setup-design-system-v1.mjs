import { mkdtempSync, rmSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
const root = process.cwd();
const temp = mkdtempSync(join(tmpdir(), 'ecds-v1-'));
const revision = 'df4cf2844a33f2fdac7db89e8b36dc4a5c7d9360';
const run = (command,args,cwd=temp) => execFileSync(command,args,{cwd,stdio:'inherit'});
try {
  run('git',['init','--quiet']);
  run('git',['fetch','--depth','1','https://github.com/erikacarvalh0/erikacarvalho-ds-v1.git',revision]);
  run('git',['checkout','--detach','FETCH_HEAD']);
  // The package always says 1.0.0, and webpack's persistent cache (kept between
  // Vercel builds) treats node_modules packages as unchanged while their version
  // is the same, so a new pin could ship the old code. Put the revision in the
  // installed version to make every pin a new package version.
  const manifest = join(temp, 'package.json');
  const pkg = JSON.parse(readFileSync(manifest, 'utf8'));
  pkg.version = `${pkg.version.split('-')[0]}-${revision.slice(0, 7)}`;
  writeFileSync(manifest, JSON.stringify(pkg, null, 2) + '\n');
  run('yarn',['install','--frozen-lockfile','--production=false']);
  run('npm',['pack']);
  const packs = readdirSync(temp).filter(name=>name.endsWith('.tgz'));
  if(packs.length!==1) throw Error('Expected exactly one package');
  // Reads package-lock.json, so the other packages keep their locked versions; --no-save leaves it unchanged.
  run('npm',['install','--include=dev','--no-save',join(temp,packs[0])],root);
} finally { rmSync(temp,{recursive:true,force:true}); }
